// A neutron star and its magnetosphere. The soft glow round the star is marched at half size (fs_volume), and
// the star and sky are drawn at full size over it (fs_main). Distances are in stellar radii (12 km). The star
// is at the centre, spinning about z; its magnetic axis is tilted from z and turns with it.
//
// The surface is placed by the bent paths light takes round a compact star. The magnetic field is the
// dipole's, drawn as the shells and meridians its lines trace. The radio beams are hollow cones about the
// magnetic axis, delayed by the time light takes to travel out and by the time it takes to cross to us,
// so they curl into the spirals a real lighthouse makes.

import { milkyWay, starField } from "../render/sky.wgsl";

struct Scene {
  forward: vec3f,
  phase: f32,
  right: vec3f,
  tilt: f32,
  up: vec3f,
  /** 2GM/(Rc^2): the star's Schwarzschild radius as a share of its own. */
  compactness: f32,
  eye: vec3f,
  /** Turn of the star, in radians, that light loses crossing one stellar radius. */
  lag: f32,
  view: vec2f,
  resolution: vec2f,
  lightCylinder: f32,
  emission: f32,
  rho: f32,
  cap: f32,
  time: f32,
  volume: f32,
  glow: f32,
  /** How far the star is lifted off the middle of the screen, as a share of its height. */
  lift: f32,
  /** The speed of the equator as a share of light's. Fast stars look brighter on the side turning towards us. */
  beta: f32,
  /** How much of a supernova remnant fills the sky: the Crab and Vela sit inside theirs. */
  nebula: f32,
}

@group(0) @binding(0) var<uniform> scene: Scene;
/** The magnetosphere's light, and how much of what lies behind shows through. */
@group(0) @binding(1) var airMap: texture_2d<f32>;
@group(0) @binding(2) var airSampler: sampler;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
const STEPS: i32 = 128;
const SHELLS: f32 = 1.55;
const MERIDIANS: f32 = 12.0;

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

fn fbm(p: vec3f) -> f32 {
  return noise(p) * 0.53 + noise(p * 2.1 + 5.0) * 0.27 + noise(p * 4.3 + 9.0) * 0.13 + noise(p * 8.7) * 0.07;
}

const GALAXY: vec3f = vec3f(0.0, 0.868, 0.497);

/** Gas thrown off by the supernova: red hydrogen filaments, green-blue oxygen, and a faint blue haze of fast electrons. */
fn remnant(dir: vec3f) -> vec3f {
  let q = dir * 2.4;
  let warp = vec3f(fbm(q + 1.7), fbm(q + 5.2), fbm(q + 9.1)) - 0.5;
  // Thin strands lie along the ridges of a warped noise.
  let ridge = 1.0 - abs(2.0 * fbm(q * 3.4 + warp * 3.0) - 1.0);
  let strands = pow(smoothstep(0.9, 0.995, ridge), 1.5) * (0.4 + 0.6 * fbm(q * 1.5 + 11.0));
  let oxygen = smoothstep(0.45, 0.8, fbm(q * 1.3 + 6.0));
  let haze = vec3f(0.008, 0.016, 0.045) * (0.4 + 1.4 * fbm(q * 0.8 + 2.0));
  return haze + mix(vec3f(1.0, 0.22, 0.12), vec3f(0.15, 0.85, 0.7), oxygen) * strands * 0.55;
}

fn sky(dir: vec3f, across: vec3f, down: vec3f) -> vec3f {
  let cloud = fbm(dir * 5.0);
  let dust = fbm(dir * 11.0 + 3.0);
  var light = milkyWay(dir, GALAXY, cloud, dust) * 0.7 + starField(dir, across, down, GALAXY) * 0.8;
  if (scene.nebula > 0.0) {
    light += remnant(dir) * scene.nebula;
  }
  return light;
}

fn spinBy(p: vec3f, angle: f32) -> vec3f {
  let c = cos(angle);
  let s = sin(angle);
  return vec3f(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

/** A point carried into the frame in which the magnetic axis is z. `phase` is how far the star has turned. */
fn magnetic(p: vec3f, phase: f32) -> vec3f {
  let q = spinBy(p, -phase);
  let c = cos(scene.tilt);
  let s = sin(scene.tilt);
  // Undo the tilt, which leans the magnetic axis from z towards x.
  return vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z);
}

/** The magnetic axis in the spin frame. */
fn axisAt(phase: f32) -> vec3f {
  return spinBy(vec3f(sin(scene.tilt), 0.0, cos(scene.tilt)), phase);
}

/** Brightness across a hollow cone, as in physics.ts. */
fn cone(theta: f32, rho: f32) -> f32 {
  let x = (theta - rho) / min(0.3 * rho, 0.12);
  return exp(-0.5 * x * x);
}

/** The hot patch on the surface: bright where the field lines leave, fading into a warm halo. */
fn cap(m: vec3f) -> vec2f {
  let theta = acos(clamp(abs(m.z), 0.0, 1.0));
  let size = max(scene.cap, 0.07);
  let core = 1.0 - smoothstep(size * 0.6, size * 1.35, theta);
  let halo = exp(-theta * theta / (size * size * 18.0));
  return vec2f(core, halo);
}

/**
 * The light of the surface. `n` is the point, `emission` the cosine of the angle at which light leaves it for us,
 * `toward` the direction to the camera. The star's own turn matters when it is fast: the side moving towards us
 * is Doppler boosted and the side moving away dimmed.
 */
fn surface(n: vec3f, emission: f32, toward: vec3f) -> vec3f {
  let spots = cap(magnetic(n, scene.phase));
  // Fine mottling, so the face is not a flat disc.
  let grain = 0.88 + 0.24 * noise(n * 14.0) * noise(n * 5.0 + 2.0);
  var face = vec3f(0.26, 0.42, 0.95) * 0.30 * grain;
  face += vec3f(0.5, 0.7, 1.3) * spots.y * 0.75 + vec3f(1.7, 1.85, 2.3) * spots.x;

  // The photon leaves the surface at the emission angle, towards where the camera is.
  let along = toward - n * dot(toward, n);
  let tangent = select(normalize(along), vec3f(0.0), length(along) < 1e-5);
  let photon = n * emission + tangent * sqrt(max(1.0 - emission * emission, 0.0));
  let velocity = scene.beta * cross(vec3f(0.0, 0.0, 1.0), n);
  let gamma = 1.0 / sqrt(max(1.0 - scene.beta * scene.beta, 0.01));
  let doppler = 1.0 / (gamma * (1.0 - dot(velocity, photon)));
  // Colour follows temperature: boosted light is bluer, dimmed light redder.
  let tint = mix(vec3f(1.25, 0.9, 0.7), vec3f(0.8, 0.95, 1.2), smoothstep(0.7, 1.3, doppler));

  // Gravity dims what leaves the surface (by the redshift to the fourth, for a whole spectrum), and the limb darkens.
  let g = sqrt(max(1.0 - scene.compactness, 0.01));
  let limb = pow(max(emission, 0.0), 0.7);
  // A thin bright rim where the hot atmosphere is seen edge-on.
  let rim = vec3f(0.35, 0.55, 1.0) * pow(1.0 - clamp(emission, 0.0, 1.0), 5.0) * 0.5;
  return (face * limb + rim) * tint * pow(doppler, 4.0) * g * g * g * g * 3.0;
}

/**
 * What lies along a ray from the camera: the glow of field lines and plasma, and the beams. Returns light,
 * and how much of what lies behind shows through.
 */
fn magnetosphere(origin: vec3f, dir: vec3f, farthest: f32, jitter: f32) -> vec4f {
  var light = vec3f(0.0);
  var clear = 1.0;
  let toward = normalize(scene.eye);
  let closed = scene.lightCylinder;
  var t = 0.0;
  for (var i = 0; i < STEPS; i++) {
    let p = origin + dir * t;
    let r = length(p);
    // Past the far edge of the picture, or into the star, there is nothing more to add.
    if (t > farthest || r < 1.0 || (r > scene.volume && t > -dot(origin, dir))) {
      break;
    }
    // The offset changes from step to step, so the noise that hides banding is grain and not a pattern.
    let step = max(0.055 * r, 0.04) * (0.8 + 0.4 * fract(jitter + f32(i) * 0.618034));

    // Light from here left earlier than the camera sees it, and the beams were turning when they left.
    let delay = (r - dot(p, toward)) * scene.lag;
    let m = magnetic(p, scene.phase);
    let cosT = clamp(m.z / r, -1.0, 1.0);
    let sin2 = max(1.0 - cosT * cosT, 1e-4);
    let sinT = sqrt(sin2);
    let theta = acos(abs(cosT));
    let azimuth = atan2(m.y, m.x);

    // Closed field lines: shells L = r / sin^2(theta), cut by meridian planes. Warm and bright near the star, cool far out.
    let L = r / sin2;
    var lines = 0.0;
    var plasma = 0.0;
    if (L < closed) {
      let shell = log(L) / log(SHELLS);
      let near = abs(shell - round(shell));
      let across = azimuth * MERIDIANS / TAU;
      let side = abs(across - round(across)) * TAU / MERIDIANS * sinT;
      lines = exp(-near * near / 0.010) * exp(-side * side / 0.0065) * smoothstep(1.0, 1.4, L);
      // Beads of light run along the lines, from one footprint to the other.
      lines *= (0.55 + 0.45 * sin(10.0 * theta * sign(cosT) - scene.time * 2.0 + azimuth * 3.0)) / pow(1.0 + r / 5.0, 1.4);
      // Trapped plasma fills the closed region as a faint glow, denser near the star.
      plasma = exp(-r / 2.6) * smoothstep(1.0, 1.3, r) * smoothstep(1.0, 3.0, L) * 0.55;
    }

    // Open field lines: charged particles stream away from the polar caps in thin bright threads.
    var funnel = 0.0;
    if (r < closed) {
      let edge = asin(clamp(sqrt(r / closed), 0.0, 1.0));
      let inside = 1.0 - smoothstep(edge * 0.5, edge, theta);
      let threads = noise(vec3f(r * 0.55 - scene.time * 2.5, azimuth * 5.0, theta / max(edge, 0.02) * 4.0));
      funnel = inside * (0.35 + 0.9 * threads * threads) * smoothstep(1.0, 1.6, r) * exp(-r / 9.0);
    }

    // The radio beams, along the magnetic axis as it was when the light that reaches us set out. A hollow cone,
    // with a fainter core, lit as dust scatters it.
    var beam = 0.0;
    let height = scene.emission;
    {
      let axis = axisAt(scene.phase - delay);
      let ca = clamp(dot(p / r, axis), -1.0, 1.0);
      let angle = min(acos(ca), acos(-ca));
      let wall = cone(angle, scene.rho);
      let core = 0.12 * exp(-0.5 * pow(angle / min(0.3 * scene.rho + 0.02, 0.3), 2.0));
      // The light is made at `height` and dims as it spreads. Close in, only a trace of it is drawn.
      let fade = smoothstep(1.5, height * 1.8, r) * exp(-r / (1.5 * closed + 40.0));
      let dust = 0.65 + 0.7 * noise(p * 0.22 + vec3f(0.0, 0.0, scene.time * 0.03));
      beam = (wall + core) * fade * pow(min(height / r, 1.0), 1.5) * dust;
    }

    let density = lines * 0.7 + plasma * 0.25 + funnel * 0.4 + beam * 0.55;
    if (density > 0.0005) {
      let warmth = 1.0 - smoothstep(1.5, 9.0, L);
      let lineColour = mix(vec3f(0.3, 0.5, 1.0), vec3f(0.95, 0.9, 1.0), warmth);
      let streamColour = vec3f(0.62, 0.45, 1.0);
      let beamColour = mix(vec3f(0.4, 0.75, 1.0), vec3f(0.3, 0.4, 1.0), smoothstep(2.0, 70.0, r));
      let colour = lineColour * lines * 1.1 + vec3f(0.35, 0.5, 1.0) * plasma + streamColour * funnel * 0.6 + beamColour * beam * 0.7;
      light += clear * colour * density * step * scene.glow * 0.5;
      clear *= exp(-density * step * 0.15);
    }
    t += step;
  }
  return vec4f(light, clear);
}

/** The light cylinder, where co-rotation would need light's speed, as a thin dashed ring in the equator. */
fn cylinder(origin: vec3f, dir: vec3f, limit: f32, pixel: f32) -> vec3f {
  if (abs(dir.z) < 1e-5) {
    return vec3f(0.0);
  }
  let t = -origin.z / dir.z;
  if (t <= 0.0 || t > limit) {
    return vec3f(0.0);
  }
  let p = origin + dir * t;
  let radius = length(p.xy);
  let width = max(0.004 * scene.lightCylinder, pixel * t * 1.6);
  let ring = exp(-pow((radius - scene.lightCylinder) / width, 2.0));
  let dashes = 0.5 + 0.5 * sin(atan2(p.y, p.x) * 48.0);
  // Seen edge-on the ring would be a hair; fade it where it is thinner than a pixel.
  return vec3f(0.45, 0.6, 1.0) * ring * dashes * 0.16 * smoothstep(0.0, 0.2, abs(dir.z));
}

@vertex fn vs_main(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

/** The ray through a point of the picture, given as shares of its width and height. */
fn rayAt(uv: vec2f) -> vec3f {
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0 - 2.0 * scene.lift) * scene.view;
  return normalize(scene.forward + scene.right * screen.x + scene.up * screen.y);
}

/** How far a ray runs before the star takes it, or to the far side of the picture if it misses. */
fn reach(origin: vec3f, dir: vec3f) -> f32 {
  let along = -dot(origin, dir);
  let b = length(origin + dir * along);
  if (b < 1.0 / sqrt(max(1.0 - scene.compactness, 0.01)) && along > 0.0) {
    // Rays that bend onto the star from outside its true edge are lost to it at their closest approach.
    return select(along, along - sqrt(max(1.0 - b * b, 0.0)), b < 1.0);
  }
  return 2.0 * scene.volume;
}

@fragment fn fs_volume(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let dir = rayAt(position.xy / scene.resolution);
  // Interleaved gradient noise hides banding in the steps.
  let jitter = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715))));
  return magnetosphere(scene.eye, dir, reach(scene.eye, dir), jitter);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / scene.resolution;
  let dir = rayAt(uv);
  let pixel = 2.0 * scene.view.y / scene.resolution.y;
  let origin = scene.eye;

  // Where the ray passes the star, and how wide the star's disc looks.
  let along = -dot(origin, dir);
  let closest = origin + dir * along;
  let b = length(closest);
  let edge = 1.0 / sqrt(max(1.0 - scene.compactness, 0.01));
  let toward = normalize(origin);

  var colour = vec3f(0.0);
  var behind = 1.0;

  if (b < edge && along > 0.0) {
    // A ray that lands on the star: find the point from how far light is bent round it.
    let sinE = b / edge;
    let cosE = sqrt(max(1.0 - sinE * sinE, 0.0));
    let cosPsi = 1.0 - (1.0 - cosE) / (1.0 - scene.compactness);
    let psi = acos(clamp(cosPsi, -1.0, 1.0));
    var side = closest - toward * dot(closest, toward);
    side = select(normalize(side), normalize(cross(toward, vec3f(0.0, 0.0, 1.0))), length(side) < 1e-5);
    let n = toward * cos(psi) + side * sin(psi);
    let cover = clamp((edge - b) / (pixel * max(along, 1.0)) + 0.5, 0.0, 1.0);
    colour = surface(n, cosE, toward) * cover;
    behind = 1.0 - cover;
  }

  // The sky is bent round the star, so stars crowd into a ring just outside its edge.
  if (behind > 0.0) {
    var bent = dir;
    if (b >= edge && along > 0.0) {
      let rs = scene.compactness;
      let beta = min(2.0 * rs / b + 2.95 * rs * rs / (b * b), 1.45);
      bent = normalize(dir * cos(beta) - normalize(closest) * sin(beta));
    }
    let across = normalize(bent + scene.right * pixel) - bent;
    let down = normalize(bent - scene.up * pixel) - bent;
    colour += sky(bent, across, down) * behind;
  }

  let air = textureSampleLevel(airMap, airSampler, uv, 0.0);
  colour = colour * air.a + air.rgb + cylinder(origin, dir, reach(origin, dir), pixel) * air.a;
  return vec4f(colour, 1.0);
}
