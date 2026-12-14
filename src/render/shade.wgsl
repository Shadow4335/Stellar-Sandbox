// Per-frame shading: march the gas along the baked passes through the disk layer.

import { milkyWay, starField } from "./sky.wgsl";
import { fbm, readStreaks } from "./streaks.wgsl";

struct Shade {
  time: f32,
  spin: f32,
  isco: f32,
  diskOuter: f32,
  physics: f32,
  samples: f32,
  peakKelvin: f32,
  gasMin: f32,
  gasMax: f32,
  white: f32,
  horizon: f32,
}

@group(0) @binding(0) var<uniform> shade: Shade;
@group(0) @binding(1) var rays: texture_2d_array<f32>;
@group(0) @binding(2) var lattice: texture_3d<f32>;
@group(0) @binding(3) var wrap: sampler;
@group(0) @binding(4) var<storage, read> profile: array<f32>;
@group(0) @binding(5) var<storage, read> colours: array<vec4f>;
// Simulated gas: (density, heat * density) on a grid of 192 rings by 512 cells.
@group(0) @binding(6) var<storage, read> gas: array<vec4f>;
// The streak pattern by angle, radius and height; see streaks.wgsl.
@group(0) @binding(7) var streakTable: texture_3d<f32>;

const PERIOD: f32 = 60.0;
const FLOW: f32 = 4.0;
const FLARE: f32 = 0.02;
const GAIN: f32 = 1.5;
const DEPTH: f32 = 2.2;
// The film painted its disk at one temperature; keep that look from fading out at extreme spin.
const FILM_FLOOR: f32 = 0.62;
const MIN_KELVIN: f32 = 800.0;
const MAX_KELVIN: f32 = 20000.0;

/** Gas streaks carried around at the orbital rate of their radius. */
fn streaks(r: f32, phi: f32, height: f32, age: f32) -> f32 {
  let angle = phi - age * FLOW / (r * sqrt(r) + shade.spin);
  // Out of a white hole the pattern is carried outwards as well as round.
  return readStreaks(streakTable, wrap, angle, r + shade.white * (8.0 - 0.25 * age), height);
}

/** Two phases crossfaded so differential rotation never winds the pattern into noise. */
fn turbulence(r: f32, phi: f32, height: f32) -> f32 {
  let a = fract(shade.time / PERIOD);
  let b = fract(a + 0.5);
  let weight = abs(1.0 - 2.0 * a);
  return mix(
    streaks(r, phi, height, (a - 0.5) * PERIOD),
    // The second phase takes another part of the pattern.
    streaks(r + 13.0 * (1.0 - shade.white), phi + 2.4 * shade.white, height, (b - 0.5) * PERIOD),
    weight,
  );
}

fn radiusOf(x: vec3f) -> f32 {
  let a2 = shade.spin * shade.spin;
  let b = dot(x, x) - a2;
  return sqrt(max(0.5 * (b + sqrt(b * b + 4.0 * a2 * x.z * x.z)), 1e-4));
}

/** Frequency seen by the camera over frequency emitted by gas orbiting at r. */
fn shift(r: f32, lambda: f32, eCam: f32) -> f32 {
  let a = shade.spin;
  let omega = 1.0 / (r * sqrt(r) + a);
  let gtt = -(1.0 - 2.0 / r);
  let gtf = -2.0 * a / r;
  let gff = r * r + a * a + 2.0 * a * a / r;
  let ut = 1.0 / sqrt(max(-(gtt + 2.0 * gtf * omega + gff * omega * omega), 1e-4));
  return eCam / (ut * max(1.0 - omega * lambda, 1e-3));
}

fn temperature(r: f32) -> f32 {
  let t = clamp((r - shade.isco) / (shade.diskOuter - shade.isco), 0.0, 1.0) * 255.0;
  let i = u32(min(t, 254.0));
  let value = mix(profile[i], profile[i + 1u], clamp(t - f32(i), 0.0, 1.0));
  // The profile is zero at the inner edge; keep a warm floor so plunging gas still shows.
  return max(value, 0.55 * (1.0 - smoothstep(shade.isco, shade.isco * 1.5, r)));
}

fn blackbody(kelvin: f32) -> vec3f {
  let t = clamp((kelvin - MIN_KELVIN) / (MAX_KELVIN - MIN_KELVIN), 0.0, 1.0) * 255.0;
  let i = u32(min(t, 254.0));
  return mix(colours[i].rgb, colours[i + 1u].rgb, t - f32(i));
}

/** Light given off by gas at this temperature. */
fn glow(kelvin: f32) -> vec3f {
  let colour = blackbody(kelvin);
  let heat = kelvin / shade.peakKelvin;
  return colour * heat * heat * heat * heat * GAIN;
}

fn cell(i: i32, j: i32) -> vec2f {
  return gas[u32(clamp(i, 0, 191) * 512 + (j + 512) % 512)].xy;
}

/** Surface density and heat of the simulated gas, smoothly interpolated. */
fn gasAt(r: f32, phi: f32) -> vec2f {
  let ring = log(max(r, shade.gasMin) / shade.gasMin) / log(shade.gasMax / shade.gasMin) * 192.0 - 0.5;
  let turn = fract(phi / 6.28318530718) * 512.0 - 0.5;
  let i = i32(floor(ring));
  let j = i32(floor(turn));
  let u = fract(ring);
  let v = fract(turn);
  let value = mix(mix(cell(i, j), cell(i, j + 1), v), mix(cell(i + 1, j), cell(i + 1, j + 1), v), u);
  // Fade out towards the outer edge of the disk.
  let t = clamp((r - shade.isco) / (shade.diskOuter - shade.isco), 0.0, 1.0);
  let fade = 1.0 - smoothstep(0.5, 1.0, t);
  return vec2f(value.x * fade, value.y / max(value.x, 1e-3));
}

struct Light {
  emitted: vec3f,
  through: f32,
}

fn march(light: Light, start: vec3f, end: vec3f, lambda: f32, eCam: f32, jitter: f32) -> Light {
  var out = light;
  let length3 = distance(start, end);
  let mid = radiusOf(mix(start, end, 0.5));
  let steps = clamp(ceil(length3 / max(0.6 * FLARE * mid, 0.04)), 4.0, shade.samples);
  let ds = length3 / steps;
  for (var i = 0.0; i < steps; i += 1.0) {
    if (out.through < 0.01) {
      break;
    }
    let x = mix(start, end, (i + 0.5 + 0.55 * (jitter - 0.5)) / steps);
    let r = radiusOf(x);
    let half = FLARE * r;
    let height = x.z / half;
    let phi = atan2(x.y, x.x);
    let flow = gasAt(r, phi);
    if (flow.x < 0.003) {
      continue;
    }
    // Freshly disturbed gas holds together as a bright knot instead of following the fine texture.
    let heat = clamp(flow.y, 0.0, 1.0);
    // Detail finer than one step across the radius cannot be sampled: it would weave a pattern into the
    // disk, so it fades to its average instead.
    let fine = smoothstep(0.15, 0.6, ds * abs(dot(normalize(x.xy), (end - start).xy / length3)));
    let texture = mix(smoothstep(0.36, 0.66, turbulence(r, phi, height)), 0.5, fine);
    let n = mix(texture, 1.0, 0.85 * heat);
    // Turbulent gas billows: denser patches stand taller.
    let puff = height / (0.35 + 0.8 * n);
    let density = flow.x * exp(-0.5 * puff * puff) * (0.04 + 1.8 * n * n * n);
    if (density < 0.002) {
      continue;
    }
    let tau = density * DEPTH * ds / (2.5 * half);
    let g = mix(1.0, shift(max(r, shade.isco), lambda, eCam), shade.physics);
    let base = temperature(r);
    let warmth = mix(max(base, FILM_FLOOR), base, shade.physics);
    let kelvin = shade.peakKelvin * warmth * (1.0 + 0.3 * heat) * g;
    let absorbed = 1.0 - exp(-tau);
    out.emitted += glow(kelvin) * (0.3 + 1.6 * n * n) * absorbed * out.through;
    out.through *= 1.0 - absorbed;
  }
  return out;
}

fn hash(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

/** Seconds for a fresh upwelling to replace the last on a white hole. */
const WELL: f32 = 6.0;

fn boil(p: vec3f, age: f32) -> f32 {
  let warp = fbm(lattice, wrap, p * 1.6 + age * 0.1);
  return fbm(lattice, wrap, p * 2.6 + warp * 3.0 - age * 0.13);
}

/**
 * The light coming out of a white hole, from the point of its horizon the ray runs back to. The
 * horizon turns with the hole, so one side of it comes towards us. What truly comes out is unknown:
 * the churning fire is a picture of it, the bending and the frequency shift are not.
 */
fn emerging(point: vec3f, lambda: f32, eCam: f32) -> vec3f {
  let omega = shade.spin / (2.0 * shade.horizon);
  let turn = omega * FLOW * shade.time;
  let c = cos(turn);
  let s = sin(turn);
  let q = vec3f(c * point.x + s * point.y, c * point.y - s * point.x, point.z);
  let a = fract(shade.time / WELL);
  let b = fract(a + 0.5);
  let n = mix(boil(q, a * WELL), boil(q + 7.3, b * WELL), abs(1.0 - 2.0 * a));
  let hot = smoothstep(0.4, 0.64, n);
  // Bright seams where one upwelling meets the next.
  let seam = pow(1.0 - abs(2.0 * fbm(lattice, wrap, q * 3.5 + n * 4.0) - 1.0), 10.0);
  let g = mix(1.0, clamp(eCam / max(1.0 - omega * lambda, 0.2), 0.5, 1.7), shade.physics);
  return blackbody((4200.0 + 11000.0 * hot) * g) * (0.12 + 1.4 * hot * hot + 1.6 * seam) * g * g * g;
}

const GALAXY: vec3f = vec3f(0.254, 0.356, 0.899);

fn stars(direction: vec3f, across: vec3f, down: vec3f) -> vec3f {
  // The Milky Way gives the lensing something large to warp.
  let cloud = fbm(lattice, wrap, direction * 5.0);
  let dust = fbm(lattice, wrap, direction * 11.0 + 3.0);
  return milkyWay(direction, GALAXY, cloud, dust) + starField(direction, across, down, GALAXY);
}

fn escapes(at: vec2i) -> bool {
  return all(at >= vec2i(0)) && all(at < vec2i(textureDimensions(rays))) && textureLoad(rays, at, 0, 0).w > 0.5;
}

/** How the sky direction changes from one pixel to the next. Two pixels each way steadies the half floats. */
fn skyStep(at: vec2i, step: vec2i, own: vec3f) -> vec3f {
  let ahead = at + 2 * step;
  let behind = at - 2 * step;
  let forwards = escapes(ahead);
  let backwards = escapes(behind);
  let a = select(own, textureLoad(rays, ahead, 1, 0).xyz, forwards);
  let b = select(own, textureLoad(rays, behind, 1, 0).xyz, backwards);
  let pixels = select(0.0, 2.0, forwards) + select(0.0, 2.0, backwards);
  // With nothing to compare against, call the pixel huge, which leaves it without stars.
  return select(vec3f(1.0), (a - b) / pixels, pixels > 0.0);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let at = vec2i(position.xy);
  let header = textureLoad(rays, at, 0, 0);
  let lambda = header.x;
  let eCam = header.y;
  let count = i32(header.z + 0.5);
  let jitter = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715))));

  var light = Light(vec3f(0.0), 1.0);
  for (var k = 0; k < count; k++) {
    let start = textureLoad(rays, at, 2 + 2 * k, 0).xyz;
    let end = textureLoad(rays, at, 3 + 2 * k, 0).xyz;
    light = march(light, start, end, lambda, eCam, jitter);
  }

  var color = light.emitted;
  if (header.w > 0.5) {
    // Starlight falling towards the camera arrives slightly blueshifted.
    let boost = mix(1.0, eCam * eCam * eCam, shade.physics);
    let sky = textureLoad(rays, at, 1, 0).xyz;
    let across = skyStep(at, vec2i(1, 0), sky);
    let down = skyStep(at, vec2i(0, 1), sky);
    color += stars(normalize(sky), across, down) * boost * light.through;
  } else if (shade.white > 0.5) {
    color += emerging(textureLoad(rays, at, 1, 0).xyz, lambda, eCam) * light.through;
  }
  return vec4f(color, 1.0);
}
