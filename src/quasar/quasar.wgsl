// A quasar in one picture: the black hole and its disk, the dust torus, the jets and their lobes, and the host
// galaxy, seen from anywhere between the inner disk and well beyond the jets.
//
// Lengths are gravitational radii (GM/c^2). The camera's distance spans about nine powers of ten, so each part
// is worked out in whatever form keeps it exact at that distance: light paths are integrated near the hole,
// jets and lobes are found from where each ray passes closest, and the torus is marched in its own units.

import { starField } from "../render/sky.wgsl";

struct Scene {
  forward: vec3f,
  /** Camera distance in gravitational radii. */
  dist: f32,
  right: vec3f,
  /** log10 of the same. */
  zoom: f32,
  up: vec3f,
  spin: f32,
  /** Unit vector from the hole to the camera. The jets lie along z. */
  eye: vec3f,
  time: f32,
  view: vec2f,
  resolution: vec2f,
  diskInner: f32,
  diskOuter: f32,
  peakKelvin: f32,
  lift: f32,
  /** Where the dust torus begins. */
  torus: f32,
  jetLength: f32,
  galaxy: f32,
  gamma: f32,
  /** How strong the jets are, 0 to 1. */
  jet: f32,
  /** How much of the core shows past the dust from here. */
  coreShow: f32,
  /** How far the knots have travelled along the approaching and receding jets. */
  knots: vec2f,
  /** Size of the half-size picture the dust is worked out on. */
  dustSize: vec2f,
}

@group(0) @binding(0) var<uniform> scene: Scene;
/** Disk temperature as a share of the hottest, evenly spaced in log r. */
@group(0) @binding(1) var<storage, read> profile: array<f32>;
/** Blackbody colour at unit luminance, evenly spaced in log temperature from 1000 K to 100,000 K. */
@group(0) @binding(2) var<storage, read> blackbody: array<vec4f>;
/** The dust torus, from fs_dust: its light, and how much shows through it. */
@group(0) @binding(3) var dustMap: texture_2d<f32>;
@group(0) @binding(4) var dustSampler: sampler;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn hash(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3f(1, 0, 0)), u.x), mix(hash(i + vec3f(0, 1, 0)), hash(i + vec3f(1, 1, 0)), u.x), u.y),
    mix(mix(hash(i + vec3f(0, 0, 1)), hash(i + vec3f(1, 0, 1)), u.x), mix(hash(i + vec3f(0, 1, 1)), hash(i + vec3f(1, 1, 1)), u.x), u.y),
    u.z,
  );
}

fn colourAt(kelvin: f32) -> vec3f {
  let n = arrayLength(&blackbody);
  let x = clamp(log(max(kelvin, 1000.0) / 1000.0) / log(100.0), 0.0, 1.0) * f32(n - 1u);
  let i = min(u32(x), n - 2u);
  return mix(blackbody[i].rgb, blackbody[i + 1u].rgb, x - f32(i));
}

fn temperatureAt(r: f32) -> f32 {
  let n = arrayLength(&profile);
  let x = clamp(log(r / scene.diskInner) / log(scene.diskOuter / scene.diskInner), 0.0, 1.0) * f32(n - 1u);
  let i = min(u32(x), n - 2u);
  return mix(profile[i], profile[i + 1u], x - f32(i));
}

/** Frequency seen over frequency sent, for gas on a circular orbit round a spinning hole. */
fn shift(r: f32, lambda: f32) -> f32 {
  let a = scene.spin;
  let omega = 1.0 / (r * sqrt(r) + a);
  let gtt = -(1.0 - 2.0 / r);
  let gtf = -2.0 * a / r;
  let gff = r * r + a * a + 2.0 * a * a / r;
  let under = -(gtt + 2.0 * gtf * omega + gff * omega * omega);
  return sqrt(max(under, 0.02)) / max(1.0 - omega * lambda, 0.05);
}

/**
 * Magnetic turbulence: eddies drawn out by the shear into trailing spirals, at several sizes, carried round at
 * each radius's own speed. Two copies, each re-made before it winds up, cross-fade. `fine` drops the smallest
 * eddies where a pixel could not hold them.
 */
fn churn(r: f32, phi: f32, fine: f32) -> f32 {
  let omega = TAU / 7.0 * pow(r / scene.diskInner, -1.5);
  var sum = 0.0;
  for (var k = 0; k < 2; k++) {
    let cycle = fract(scene.time / 9.0 + f32(k) * 0.5);
    let weight = 1.0 - abs(2.0 * cycle - 1.0);
    let wound = phi - omega * cycle * 9.0 + f32(k) * 2.4 + 2.8 * log(r);
    let ring = vec2f(cos(wound), sin(wound));
    let depth = log(r) * 4.5;
    let big = noise(vec3f(ring * 1.7, depth));
    let bent = depth + big * 1.6;
    let middle = noise(vec3f(ring * 4.3, bent * 2.3 + 7.0));
    let small = mix(0.5, noise(vec3f(ring * 10.5, bent * 5.1 + 13.0)), fine);
    let finest = mix(0.5, noise(vec3f(ring * 19.0, bent * 9.0 + 29.0)), fine * fine);
    sum += weight * (big * 0.4 + middle * 0.3 + small * 0.19 + finest * 0.11);
  }
  return sum;
}

/** Light leaving the disk where a ray crosses it: colour, and how much it hides what is behind. */
fn disk(point: vec3f, lambda: f32, mu: f32, pixel: f32) -> vec4f {
  let r = length(point.xy);
  let g = shift(r, lambda);
  let fine = 1.0 - smoothstep(0.008, 0.03, scene.dist * pixel / r);
  let n = churn(r, atan2(point.y, point.x), fine);
  // Denser streams run hotter, so colour varies with brightness.
  let seen = temperatureAt(r) * g * (0.78 + 0.44 * n);
  // Shown compressed: the true fall in brightness would leave only a dot. The last factor is the beaming.
  let bright = pow(max(seen, 0.0), 1.8) * g * 1.3;
  // Light scattering out of a hot atmosphere is dimmer seen at a slant (Chandrasekhar).
  let limb = (1.0 + 2.06 * mu) / 2.5;
  let contrast = smoothstep(0.3, 0.72, n);
  let texture = 0.18 + 1.7 * contrast * contrast;
  // The edge frays rather than ending on a circle.
  let frayed = r * (0.82 + 0.36 * n);
  let cover = 0.95 * smoothstep(scene.diskOuter, scene.diskOuter * 0.3, frayed) * smoothstep(scene.diskInner, scene.diskInner * 1.12, r);
  return vec4f(colourAt(seen * scene.peakKelvin * 0.85) * bright * texture * limb, cover);
}

struct Traced {
  light: vec3f,
  /** How much of what lies behind shows. */
  clear: f32,
  dir: vec3f,
}

/** Follows light back from the camera round a hole that is not spinning, gathering the disk as it crosses. */
fn trace(dir: vec3f, jitter: f32, pixel: f32) -> Traced {
  let origin = scene.eye * scene.dist;
  let along = -dot(origin, dir);
  let impact = length(origin + dir * along);
  let edge = scene.diskOuter * 1.15;
  if (impact > edge || (along < 0.0 && scene.dist > edge)) {
    // Far from the hole the bending is small: 4/b.
    var bent = dir;
    if (along > 0.0) {
      let inward = -normalize(origin + dir * along);
      bent = normalize(dir + inward * min(4.0 / max(impact, 1.0), 0.5));
    }
    return Traced(vec3f(0.0), 1.0, bent);
  }
  var p = origin;
  if (scene.dist > edge) {
    p = origin + dir * (along - sqrt(max(edge * edge - impact * impact, 0.0)));
  }
  var v = dir;
  let h = cross(p, v);
  let h2 = dot(h, h);
  let lambda = -h.z;
  var light = vec3f(0.0);
  var clear = 1.0;
  for (var i = 0; i < 240; i++) {
    let r = length(p);
    if (r < 2.02) {
      return Traced(light, 0.0, v);
    }
    if (r > edge && dot(p, v) > 0.0) {
      break;
    }
    // Short steps near the hole, long ones far out.
    let step = clamp(r * 0.085, 0.07, 16.0) * select(1.0, 0.7 + 0.6 * jitter, i == 0);
    let r2 = r * r;
    v += p * (-3.0 * h2 / (r2 * r2 * r)) * step;
    let next = p + v * step;
    if (p.z * next.z < 0.0) {
      let cross_at = mix(p, next, p.z / (p.z - next.z));
      let rc = length(cross_at.xy);
      if (rc > scene.diskInner && rc < scene.diskOuter) {
        let lit = disk(cross_at, lambda, abs(v.z) / length(v), pixel);
        light += clear * lit.rgb * lit.a;
        clear *= 1.0 - lit.a;
        if (clear < 0.01) {
          return Traced(light, clear, v);
        }
      }
    }
    p = next;
  }
  return Traced(light, clear, normalize(v));
}

fn widthAt(height: f32) -> f32 {
  // Narrowing near the base, like a parabola, then a steady cone.
  let knee = 1e5;
  if (height < knee) {
    return 2.6 * pow(height, 0.58);
  }
  return 2.6 * pow(knee, 0.58) * height / knee;
}

/**
 * One jet, side +1 or -1, along the ray. It is thin, so instead of marching, find where the ray passes closest
 * to its axis and how far off it is there. `pixel` is one pixel's angle.
 */
fn jetLight(dir: vec3f, side: f32, pixel: f32, travelled: f32) -> vec3f {
  let origin = scene.eye * scene.dist;
  let slope = dir.z;
  let sin2 = max(1.0 - slope * slope, 0.003);
  let nearest = (slope * origin.z - dot(origin, dir)) / sin2;
  // What lies very close to the camera, against the scale being looked at, fades away: no cut where it passes behind.
  let clear_ = smoothstep(0.02, 0.45, nearest / scene.dist);
  if (clear_ <= 0.0) {
    return vec3f(0.0);
  }
  let at = origin + dir * nearest;
  let height = abs(at.z);
  if (at.z * side <= 0.0 || height < 3.0 || height > scene.jetLength * 1.15) {
    return vec3f(0.0);
  }
  let width = widthAt(height);
  // A helical kink that grows along the way, as the instability that causes it does.
  let u = log(height);
  let turn = u * 2.3 - travelled * 0.6 + side;
  let kink = width * (0.25 + 0.75 * smoothstep(5.0, 16.0, u));
  let offset = at.xy - vec2f(cos(turn), sin(turn)) * kink;
  let shown = max(width, pixel * nearest * 1.1);
  let x = length(offset) / shown;
  // A fast spine inside a brighter rim, where the jet rubs on what is round it.
  let rim = x - 0.8;
  let shape = 0.75 * exp(-x * x * 2.2) + 0.55 * exp(-rim * rim * 11.0) + 0.13 * exp(-x * x * 0.14);
  // Thinner than a pixel, it dims rather than vanishing.
  let thin = sqrt(width / shown);

  // Shocked knots at uneven spacing, carried outward in the logarithm of height so they read at every scale.
  let along = u * 2.4 - travelled * 2.4;
  let lump = noise(vec3f(along, side * 7.0, 0.5));
  let knot = pow(smoothstep(0.35, 0.85, lump), 2.0);
  // Threads of magnetised gas twisting along it.
  let across = offset / max(width, 1e-3);
  let thread = noise(vec3f(across * 2.1, u * 3.5 - travelled * 3.5));
  let grain = noise(vec3f(across * 5.0 + 3.0, u * 6.0 - travelled * 6.0));
  let body = (0.22 + 1.9 * knot) * (0.25 + 1.5 * thread * thread) * (0.7 + 0.6 * grain);

  // The jet speeds up over thousands of gravitational radii, then slows to a gentle pace on the way out.
  let gamma = mix(mix(1.3, scene.gamma, smoothstep(2.3, 8.0, u)), 2.0, smoothstep(9.0, 17.0, u));
  let b = sqrt(max(1.0 - 1.0 / (gamma * gamma), 0.0));
  let delta = 1.0 / (gamma * (1.0 - b * side * scene.eye.z));
  let boosted = pow(clamp(pow(delta, 2.7), 6e-4, 40.0), 0.42);

  let fade = smoothstep(0.7, 2.8, log(height) / log(10.0)) * (1.0 - smoothstep(scene.jetLength * 0.75, scene.jetLength * 1.15, height));
  let column = min(1.0 / sqrt(sin2), 2.2) * clear_;
  // Looking straight down it from close in, it would blot out the disk: held back there.
  let down = 1.0 - 0.75 * smoothstep(0.92, 0.999, abs(scene.eye.z)) * (1.0 - smoothstep(3.0, 5.0, scene.zoom));
  // Synchrotron light: blue-white, bluer in the knots.
  let tint = mix(vec3f(0.5, 0.68, 1.0), vec3f(0.85, 0.92, 1.0), knot);
  return tint * shape * thin * body * boosted * fade * column * down * scene.jet * (0.42 + 0.4 * smoothstep(9.0, 14.0, u));
}

/** A soft cloud of light at a point, however small on screen. */
fn puff(centre: vec3f, size: vec2f, dir: vec3f, pixel: f32) -> f32 {
  let rel = centre - scene.eye * scene.dist;
  let along = dot(rel, dir);
  if (along <= 0.0) {
    return 0.0;
  }
  let miss = rel - dir * along;
  let wide = max(size.x, pixel * along);
  let tall = max(size.y, pixel * along);
  return exp(-(dot(miss.xy, miss.xy) / (wide * wide) + miss.z * miss.z / (tall * tall))) * min(size.x / wide, 1.0);
}

/** Threads in a cloud of magnetised plasma: bright where the noise crosses its middle. */
fn threads(q: vec3f) -> f32 {
  let bend = vec3f(noise(q * 0.7), noise(q * 0.7 + 11.0), noise(q * 0.7 + 23.0)) * 1.8;
  let a = 1.0 - abs(noise(q + bend) * 2.0 - 1.0);
  let b = 1.0 - abs(noise(q * 2.3 + bend * 1.6) * 2.0 - 1.0);
  return pow(a, 4.0) * 0.75 + pow(b, 5.0) * 0.5;
}

/** Where the jets run into the gas around the galaxy: a hot spot, and a lobe of tangled spent particles. */
fn lobes(dir: vec3f, pixel: f32) -> vec3f {
  var light = vec3f(0.0);
  let length_ = scene.jetLength;
  let origin = scene.eye * scene.dist;
  let size = vec3f(length_ * 0.13, length_ * 0.13, length_ * 0.19);
  for (var i = 0; i < 2; i++) {
    let side = select(-1.0, 1.0, i == 0);
    let spot = puff(vec3f(0.0, 0.0, side * length_), vec2f(length_ * 0.012), dir, pixel);
    let halo = puff(vec3f(0.0, 0.0, side * length_ * 0.985), vec2f(length_ * 0.045, length_ * 0.028), dir, pixel);
    light += vec3f(0.85, 0.9, 1.0) * spot * 0.8 + vec3f(0.5, 0.62, 1.0) * halo * 0.16;

    // Two slices through the lobe, placed in space, so its threads turn as the view does.
    let rel = vec3f(0.0, 0.0, side * length_ * 0.86) - origin;
    let along = dot(rel, dir);
    for (var k = 0; k < 2; k++) {
      let depth = along + length_ * (f32(k) * 0.12 - 0.06);
      if (depth > 0.0) {
        let local = (dir * depth - rel) / size;
        let body = exp(-dot(local, local) * 1.4);
        if (body > 0.01) {
          let weave = threads(local * 3.2 + side * 5.0 + f32(k) * 2.0);
          light += mix(vec3f(0.55, 0.34, 0.6), vec3f(0.45, 0.6, 1.0), weave) * body * (0.012 + 0.11 * weave);
        }
      }
    }
  }
  return light * scene.jet;
}

/** The galaxy round the quasar: a smooth ball of old stars, far fainter than the core. */
fn host(dir: vec3f) -> vec3f {
  let origin = scene.eye * scene.dist;
  let along = -dot(origin, dir);
  let miss = origin + dir * max(along, 0.0);
  // Flattened a little, so it has a shape as the view turns.
  let b = length(vec3f(miss.xy, miss.z * 1.5)) / scene.galaxy;
  // The steep centre and long faint skirt of an elliptical galaxy.
  let glow = exp(-7.67 * (pow(b * 3.2 + 1e-4, 0.25) - 1.0)) * 0.0016 + exp(-b * 4.0) * 0.07;
  // From inside, the stars are all round and there is no ball to see.
  let outside = smoothstep(0.08, 0.9, scene.dist / scene.galaxy);
  return vec3f(1.0, 0.8, 0.57) * min(glow, 0.42) * outside;
}

/** Other galaxies, far behind: what fills the sky once outside this one. */
fn deepField(dir: vec3f, pixel: f32) -> vec3f {
  var light = vec3f(0.0);
  for (var layer = 0; layer < 2; layer++) {
    let scale = select(34.0, 90.0, layer == 1);
    let p = dir * scale;
    let cell = floor(p);
    let pick = hash(cell + f32(layer) * 17.0);
    if (pick > 0.93) {
      let jitter = vec3f(hash(cell + 3.1), hash(cell + 5.7), hash(cell + 9.2));
      let centre = normalize(cell + 0.2 + 0.6 * jitter) * scale;
      let d = p - centre;
      // Each tipped its own way, so they are ellipses.
      let axis = normalize(cross(centre, jitter - 0.5));
      let long_ = dot(d, axis);
      let size = 0.05 + 0.16 * hash(cell + 13.0) * hash(cell + 19.0);
      let grain = pixel * scale * 0.8;
      let a = max(size, grain);
      let c = max(size * (0.3 + 0.7 * hash(cell + 7.0)), grain);
      let q = long_ * long_ / (a * a) + max(dot(d, d) - long_ * long_, 0.0) / (c * c);
      let colour = mix(vec3f(1.0, 0.6, 0.4), vec3f(0.6, 0.72, 1.0), hash(cell + 29.0));
      light += colour * exp(-q * 1.6) * (0.05 + 0.5 * pow(hash(cell + 41.0), 4.0)) * min(size / grain, 1.0);
    }
  }
  return light;
}

/** How much of the torus is in view at this zoom. */
fn dustWeight() -> f32 {
  let lt = log(scene.torus) / log(10.0);
  return smoothstep(-0.25, 0.35, scene.zoom - lt) * (1.0 - smoothstep(2.3, 3.0, scene.zoom - lt));
}

/**
 * Density of dust at a point, in units of the torus's inner radius: clumps within clumps, filling a doughnut
 * whose hole opens 55 degrees from the axis. `octaves` is how fine to go.
 */
fn dustAt(p: vec3f, octaves: i32) -> f32 {
  let flat_ = length(p.xy);
  let r = length(p);
  let rise = abs(p.z) / max(flat_, 1e-3);
  if (r <= 0.9 || r >= 3.4 || rise >= 0.85) {
    return 0.0;
  }
  // Each ring turns at its own orbital rate, slowly.
  let turn = scene.time * 0.09 * pow(max(flat_, 1.0), -1.5);
  let c = cos(turn);
  let s = sin(turn);
  let q = vec3f(c * p.x + s * p.y, -s * p.x + c * p.y, p.z * 1.6);
  let big = noise(q * 2.3);
  let ragged = r + (big - 0.5) * 1.5;
  let body = smoothstep(0.95, 1.15, r) * (1.0 - smoothstep(1.6, 3.0, ragged))
    * (1.0 - smoothstep(0.4, 0.75, rise + (big - 0.5) * 0.45));
  if (body <= 0.0) {
    return 0.0;
  }
  let bent = q + vec3f(big - 0.5) * 0.35;
  var clump = noise(bent * 5.2 + 4.0) * 0.5 + noise(bent * 11.5 + 9.0) * 0.28;
  clump += select(0.11, noise(bent * 25.0 + 2.0) * 0.22, octaves > 2);
  return body * smoothstep(0.47, 0.63, clump) * 11.0;
}

/** Marches the torus: light reaching the camera from it, and how much shows through. */
fn dustMarch(dir: vec3f, jitter: f32) -> vec4f {
  let weight = dustWeight();
  if (weight <= 0.0) {
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  // In units of the inner radius.
  let origin = scene.eye * (scene.dist / scene.torus);
  let along = -dot(origin, dir);
  let miss = origin + dir * along;
  let half = 12.0 - dot(miss, miss);
  if (half <= 0.0) {
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let start = max(along - sqrt(half), 0.0);
  let stop = along + sqrt(half);
  let step = (stop - start) / 56.0;
  let away = scene.dist / scene.torus;
  var light = vec3f(0.0);
  var clear = 1.0;
  for (var i = 0; i < 56; i++) {
    let t = start + step * (f32(i) + jitter);
    let p = origin + dir * t;
    // Dust close to the camera thins, so from inside the torus it is clumps and not a wall.
    let dens = dustAt(p, 3) * smoothstep(0.1, 0.75, t / away);
    if (dens <= 0.0) {
      continue;
    }
    let swallow = 1.0 - exp(-dens * step);
    let r = length(p);
    // The core is the only lamp: clumps nearer it shade those behind.
    let inward = -p / r;
    let shade = exp(-(dustAt(p + inward * 0.09, 2) * 0.16 + dustAt(p + inward * 0.3, 2) * 0.32));
    let flux = shade / (r * r);
    // Warmed grains glow by their temperature, falling as the square root of distance from the lamp.
    let glow = colourAt(2300.0 / sqrt(r)) * pow(flux, 1.5) * 0.95;
    // A little of the core's blue light scatters off the lit faces.
    let scatter = vec3f(0.3, 0.42, 0.65) * flux * 0.13;
    let cold = vec3f(0.022, 0.011, 0.01) * (0.4 + 1.2 * noise(p * 4.0));
    light += clear * (glow + scatter + cold) * swallow;
    clear *= 1.0 - swallow;
    if (clear < 0.02) {
      break;
    }
  }
  return vec4f(light * weight, mix(1.0, clear, weight));
}

/** The engine as a point, once it is too small to draw: the brightest thing in the picture. */
fn glare(dir: vec3f, pixel: f32) -> vec3f {
  let weight = smoothstep(2.9, 3.7, scene.zoom);
  if (weight <= 0.0) {
    return vec3f(0.0);
  }
  let angle = length(cross(dir, scene.eye));
  if (dot(dir, scene.eye) > 0.0) {
    return vec3f(0.0);
  }
  let spread = angle / pixel;
  let core = exp(-spread * spread / 6.0) * 7.0 + exp(-spread / 9.0) * 0.22;
  // The cross a telescope's mirror supports put on anything this bright and small.
  let toward = dir + scene.eye;
  let x = dot(toward, scene.right) / pixel;
  let y = dot(toward, scene.up) / pixel;
  let spikes = (exp(-abs(x) / 1.0 - abs(y) / 22.0) + exp(-abs(y) / 1.0 - abs(x) / 22.0)) * 0.2;
  return colourAt(scene.peakKelvin * 0.8) * (core + spikes) * weight * scene.coreShow;
}

@vertex fn vs_main(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / scene.resolution;
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0 - 2.0 * scene.lift) * scene.view;
  let dir = normalize(scene.forward + scene.right * screen.x + scene.up * screen.y);
  let pixel = 2.0 * scene.view.y / scene.resolution.y;
  let jitter = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715))));

  // The engine: drawn while it is big enough to see, and handed over to the glare as it shrinks to a point.
  let near = 1.0 - smoothstep(3.0, 3.7, scene.zoom);
  var core = Traced(vec3f(0.0), 1.0, dir);
  if (near > 0.0) {
    core = trace(dir, jitter, pixel);
  }

  let across = normalize(core.dir + scene.right * pixel) - core.dir;
  let down = normalize(core.dir - scene.up * pixel) - core.dir;
  // Stars belong to the galaxy: they thin out on leaving it, and other galaxies show instead.
  let gone = smoothstep(-0.4, 0.8, scene.zoom - log(scene.galaxy) / log(10.0));
  var sky = starField(core.dir, across, down, vec3f(0.3, 0.5, 0.81)) * 0.55 * (1.0 - 0.8 * gone);
  if (gone > 0.0) {
    sky += deepField(core.dir, pixel) * gone;
  }
  var colour = sky * core.clear;
  colour += host(dir) * core.clear + lobes(dir, pixel) * core.clear;
  colour += core.light * near * scene.coreShow;

  // The disk hides the jet behind it, not the one in front.
  let front = select(-1.0, 1.0, scene.eye.z >= 0.0);
  colour += jetLight(dir, front, pixel, select(scene.knots.y, scene.knots.x, front > 0.0));
  colour += jetLight(dir, -front, pixel, select(scene.knots.y, scene.knots.x, front < 0.0)) * core.clear;

  var veil = vec4f(0.0, 0.0, 0.0, 1.0);
  if (dustWeight() > 0.0) {
    let off = 0.75 / scene.dustSize;
    veil = 0.25 * (textureSampleLevel(dustMap, dustSampler, uv + off, 0.0)
      + textureSampleLevel(dustMap, dustSampler, uv - off, 0.0)
      + textureSampleLevel(dustMap, dustSampler, uv + off * vec2f(1.0, -1.0), 0.0)
      + textureSampleLevel(dustMap, dustSampler, uv - off * vec2f(1.0, -1.0), 0.0));
  }
  // Dust takes more blue than red, so what shows through it is reddened.
  colour = colour * pow(vec3f(veil.a), vec3f(0.72, 1.0, 1.4)) + veil.rgb + glare(dir, pixel);
  return vec4f(colour, 1.0);
}

/** The dust alone, on a half-size picture: it is soft, and costs far more than the rest. */
@fragment fn fs_dust(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / scene.dustSize;
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0 - 2.0 * scene.lift) * scene.view;
  let dir = normalize(scene.forward + scene.right * screen.x + scene.up * screen.y);
  let jitter = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715))));
  return dustMarch(dir, 0.3 + 0.4 * jitter);
}
