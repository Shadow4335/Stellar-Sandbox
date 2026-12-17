// A thin-shell gravastar (or, for comparison, a black hole): light followed back from the camera round it.
// Lengths are horizon radii. Outside is Schwarzschild; inside the shell is de Sitter space, where a light path
// is a straight chord in (r, angle), so it needs no stepping at all.

import { milkyWay, starField } from "../render/sky.wgsl";

struct Scene {
  forward: vec3f,
  /** Shell radius. */
  shell: f32,
  right: vec3f,
  seeThrough: f32,
  up: vec3f,
  /** The shell's own temperature. */
  kelvin: f32,
  eye: vec3f,
  time: f32,
  view: vec2f,
  resolution: vec2f,
  lift: f32,
  /** 1 draws the disk. */
  disk: f32,
  /** 1 swaps the gravastar for a black hole of the same mass. */
  hole: f32,
  /** 1 while the ripple is drawn. */
  ripple: f32,
  /** √(f inside / f outside) at the shell: how sharply a ray bends on crossing it. */
  lapse: f32,
}

@group(0) @binding(0) var<uniform> scene: Scene;
/** Disk temperature as a share of the hottest, evenly spaced from the inner edge to the outer. */
@group(0) @binding(1) var<storage, read> profile: array<f32>;
/** Blackbody colour at unit luminance, evenly spaced in log temperature from 1000 K to 100,000 K. */
@group(0) @binding(2) var<storage, read> blackbody: array<vec4f>;
/** The recorded wave, the newest first, spread outwards across the picture. */
@group(0) @binding(3) var<storage, read> wave: array<f32>;

const TAU: f32 = 6.28318530718;
const DISK_INNER: f32 = 3.0;
const DISK_OUTER: f32 = 10.0;
const POLE: vec3f = vec3f(0.3, 0.5, 0.81);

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

/** Gas turbulence drawn out into trailing streaks; two copies cross-fade so it never winds up. */
fn churn(r: f32, phi: f32) -> f32 {
  let omega = 2.2 * pow(r / DISK_INNER, -1.5);
  var sum = 0.0;
  for (var k = 0; k < 2; k++) {
    let cycle = fract(scene.time / 9.0 + f32(k) * 0.5);
    let weight = 1.0 - abs(2.0 * cycle - 1.0);
    let wound = phi - omega * cycle * 9.0 + f32(k) * 2.4 + 2.8 * log(r);
    let ring = vec2f(cos(wound), sin(wound));
    let depth = log(r) * 5.0;
    sum += weight * (noise(vec3f(ring * 1.7, depth)) * 0.5 + noise(vec3f(ring * 5.0, depth * 2.4 + 7.0)) * 0.32
      + noise(vec3f(ring * 12.0, depth * 5.0 + 13.0)) * 0.18);
  }
  return sum;
}

/** Light leaving the thin disk: colour, and how much it hides. `lambda` is the ray's angular momentum. */
fn diskLight(point: vec3f, lambda: f32) -> vec4f {
  let r = length(point.xy);
  // Circular orbit round a mass that does not spin: gravity's redshift and the Doppler shift together.
  let g = sqrt(1.0 - 1.5 / r) / max(1.0 - sqrt(0.5 / (r * r * r)) * lambda, 0.05);
  let n = arrayLength(&profile);
  let x = clamp((r - DISK_INNER) / (DISK_OUTER - DISK_INNER), 0.0, 1.0) * f32(n - 1u);
  let i = min(u32(x), n - 2u);
  let gas = churn(r, atan2(point.y, point.x));
  let seen = mix(profile[i], profile[i + 1u], x - f32(i)) * g * (0.78 + 0.44 * gas);
  let contrast = smoothstep(0.3, 0.72, gas);
  let frayed = r * (0.85 + 0.3 * gas);
  let cover = 0.92 * smoothstep(DISK_OUTER, DISK_OUTER * 0.45, frayed) * smoothstep(DISK_INNER, DISK_INNER * 1.15, r);
  return vec4f(colourAt(seen * 7500.0) * pow(max(seen, 0.0), 1.8) * g * (0.2 + 1.7 * contrast * contrast) * 1.6, cover);
}

/** The shell's own heat, seen through gravity: cooler by √f, and dimmer by the fourth power of that. */
fn glow(point: vec3f) -> vec3f {
  let shift = sqrt(1.0 - 1.0 / scene.shell);
  let d = point / scene.shell;
  let turn = scene.time * 0.05;
  let spun = vec3f(d.x * cos(turn) - d.y * sin(turn), d.x * sin(turn) + d.y * cos(turn), d.z);
  // Painted mottling: nobody knows what such a surface would look like.
  let mottle = 0.55 + 0.9 * (noise(spun * 7.0) * 0.65 + noise(spun * 19.0 + 5.0) * 0.35);
  let seen = scene.kelvin * shift;
  // Compressed, as the disk is: the true range would be black or blinding.
  let bright = pow(seen / 6000.0, 1.5) * 0.6;
  return colourAt(seen) * bright * mottle * smoothstep(900.0, 2000.0, seen);
}

struct Traced {
  light: vec3f,
  /** How much of what lies behind shows. */
  clear: f32,
  dir: vec3f,
}

fn trace(dir: vec3f, jitter: f32) -> Traced {
  let origin = scene.eye;
  let dist = length(origin);
  let radial = origin / dist;
  // As a still observer there sees it, so that the shadow has its true size from any distance.
  let out = dot(dir, radial);
  var v = radial * out + (dir - radial * out) / sqrt(1.0 - 1.0 / dist);
  var p = origin;
  let h = cross(p, v);
  let h2 = dot(h, h);
  let lambda = -h.z;
  let edge = DISK_OUTER * 1.5;
  let impact = sqrt(h2);
  if (impact > edge) {
    // Far from the hole the bending is small: 2/b.
    let inward = -normalize(p - v * dot(p, v) / dot(v, v));
    let ahead = select(0.0, 1.0, dot(origin, dir) < 0.0);
    return Traced(vec3f(0.0), 1.0, normalize(dir + inward * (2.0 / impact) * ahead));
  }
  var light = vec3f(0.0);
  var clear = 1.0;
  var crossed = false;
  for (var i = 0; i < 320; i++) {
    let r = length(p);
    if (r > max(edge, dist) && dot(p, v) > 0.0) {
      return Traced(light, clear, normalize(v));
    }
    var step = clamp(r * 0.075, 0.015, 6.0) * select(1.0, 0.7 + 0.6 * jitter, i == 0);
    if (!crossed) {
      // Land close to the shell rather than stepping far inside it.
      step = min(step, max(r - scene.shell, 0.02));
    }
    let r2 = r * r;
    var turned = v + p * (-1.5 * h2 / (r2 * r2 * r)) * step;
    var next = p + turned * step;
    if (p.z * next.z < 0.0 && scene.disk > 0.5) {
      let cross_at = mix(p, next, p.z / (p.z - next.z));
      let rc = length(cross_at.xy);
      if (rc > DISK_INNER && rc < DISK_OUTER) {
        let lit = diskLight(cross_at, lambda);
        light += clear * lit.rgb * lit.a;
        clear *= 1.0 - lit.a;
      }
    }
    if (scene.hole > 0.5) {
      if (length(next) < 1.002) {
        return Traced(light, 0.0, v);
      }
    } else if (!crossed && length(next) <= scene.shell) {
      crossed = true;
      // Where the step meets the sphere.
      let along = next - p;
      let a = dot(along, along);
      let b = dot(p, along);
      let c = dot(p, p) - scene.shell * scene.shell;
      let entry = p + along * clamp((-b - sqrt(max(b * b - a * c, 0.0))) / a, 0.0, 1.0);
      light += clear * (1.0 - scene.seeThrough) * glow(entry);
      clear *= scene.seeThrough;
      if (clear < 0.01) {
        return Traced(light, 0.0, v);
      }
      // Straight across the core, and out through the far side. A still observer on either face sees the
      // same angle, so in (r, angle) the radial part of the motion grows by the lapse ratio going in.
      let normal = normalize(entry);
      let unit = normalize(turned + normal * ((scene.lapse - 1.0) * dot(turned, normal)));
      let exit = entry - unit * (2.0 * dot(entry, unit));
      light += clear * (1.0 - scene.seeThrough) * glow(exit);
      clear *= scene.seeThrough;
      // Going out, the radial part of the motion is the mirror of coming in.
      let away = normalize(exit);
      let inward = dot(turned, normalize(entry));
      let sideways = cross(h, away) / scene.shell;
      turned = sideways - away * inward;
      next = exit;
    }
    p = next;
    v = turned;
  }
  return Traced(light, 0.0, v);
}

@vertex fn vs_main(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / scene.resolution;
  var screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0 - 2.0 * scene.lift) * scene.view;
  if (scene.ripple > 0.5) {
    // The computed wave, enormously exaggerated, nudging the view as it passes outwards.
    let rho = length(screen);
    let n = arrayLength(&wave);
    let x = clamp(rho / 1.2, 0.0, 1.0) * f32(n - 1u);
    let i = min(u32(x), n - 2u);
    let height = mix(wave[i], wave[i + 1u], x - f32(i));
    screen *= 1.0 + 0.045 * height / (1.0 + 3.0 * rho * rho);
  }
  let dir = normalize(scene.forward + scene.right * screen.x + scene.up * screen.y);
  let pixel = 2.0 * scene.view.y / scene.resolution.y;
  let jitter = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715))));
  let core = trace(dir, jitter);

  let across = normalize(core.dir + scene.right * pixel) - core.dir;
  let down = normalize(core.dir - scene.up * pixel) - core.dir;
  let cloud = noise(core.dir * 5.0) * 0.6 + noise(core.dir * 13.0) * 0.4;
  let dust = noise(core.dir * 7.0 + 3.0) * 0.6 + noise(core.dir * 17.0) * 0.4;
  let sky = starField(core.dir, across, down, POLE) * 0.8 + milkyWay(core.dir, normalize(POLE), cloud, dust) * 2.2;
  return vec4f(sky * core.clear + core.light, 1.0);
}
