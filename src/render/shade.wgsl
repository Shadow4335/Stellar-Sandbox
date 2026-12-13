// Per-frame shading: march the gas along the baked passes through the disk layer.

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
}

@group(0) @binding(0) var<uniform> shade: Shade;
@group(0) @binding(1) var rays: texture_2d_array<f32>;
@group(0) @binding(2) var lattice: texture_3d<f32>;
@group(0) @binding(3) var wrap: sampler;
@group(0) @binding(4) var<storage, read> profile: array<f32>;
@group(0) @binding(5) var<storage, read> colours: array<vec4f>;
// Simulated gas: (density, heat * density) on a grid of 192 rings by 512 cells.
@group(0) @binding(6) var<storage, read> gas: array<vec4f>;

const PERIOD: f32 = 60.0;
const FLOW: f32 = 4.0;
const FLARE: f32 = 0.02;
const GAIN: f32 = 1.5;
const DEPTH: f32 = 2.2;
// The film painted its disk at one temperature; keep that look from fading out at extreme spin.
const FILM_FLOOR: f32 = 0.62;
const MIN_KELVIN: f32 = 800.0;
const MAX_KELVIN: f32 = 20000.0;

fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return textureSampleLevel(lattice, wrap, (i + u + 0.5) / 64.0, 0.0).x;
}

fn fbm(p: vec3f) -> f32 {
  return (noise(p) * 0.57 + noise(p * 2.03 + 7.1) * 0.29 + noise(p * 4.11 + 3.3) * 0.14);
}

/** Gas streaks carried around at the orbital rate of their radius. */
fn streaks(r: f32, phi: f32, height: f32, age: f32) -> f32 {
  let angle = phi - age * FLOW / (r * sqrt(r) + shade.spin);
  let ring = vec2f(cos(angle), sin(angle));
  let warp = noise(vec3f(ring * 3.0, r * 0.45 + height * 0.5)) - 0.5;
  let clumps = fbm(vec3f(ring * 6.0 + height * 0.7, r * 1.1 + warp * 3.0));
  let bands = fbm(vec3f(ring * 1.4, r * 1.25 + warp * 2.0 + height * 0.4 + 31.0));
  return mix(bands, clumps, 0.45);
}

/** Two phases crossfaded so differential rotation never winds the pattern into noise. */
fn turbulence(r: f32, phi: f32, height: f32) -> f32 {
  let a = fract(shade.time / PERIOD);
  let b = fract(a + 0.5);
  let weight = abs(1.0 - 2.0 * a);
  return mix(
    streaks(r, phi, height, (a - 0.5) * PERIOD),
    streaks(r + 13.0, phi, height, (b - 0.5) * PERIOD),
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

/** Light given off by gas at this temperature. */
fn glow(kelvin: f32) -> vec3f {
  let t = clamp((kelvin - MIN_KELVIN) / (MAX_KELVIN - MIN_KELVIN), 0.0, 1.0) * 255.0;
  let i = u32(min(t, 254.0));
  let colour = mix(colours[i].rgb, colours[i + 1u].rgb, t - f32(i));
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
    let n = mix(smoothstep(0.36, 0.66, turbulence(r, phi, height)), 1.0, 0.85 * heat);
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

fn starLayer(direction: vec3f, scale: f32, density: f32) -> vec3f {
  let p = direction * scale;
  let cell = floor(p);
  if (hash(cell) > density) {
    return vec3f(0.0);
  }
  let centre = cell + 0.25 + 0.5 * vec3f(hash(cell + 1.7), hash(cell + 4.3), hash(cell + 9.1));
  let spot = smoothstep(0.22, 0.0, length(p - centre));
  let tint = mix(vec3f(0.7, 0.8, 1.0), vec3f(1.0, 0.85, 0.65), hash(cell + 2.9));
  return tint * spot * (0.15 + 2.0 * pow(hash(cell + 5.5), 6.0));
}

fn stars(direction: vec3f) -> vec3f {
  // A faint tilted band of gas, so the lensing has something large to warp.
  let tilted = dot(direction, normalize(vec3f(0.25, 0.35, 0.9)));
  let band = exp(-tilted * tilted * 18.0);
  let cloud = fbm(direction * 5.0);
  let nebula = vec3f(0.018, 0.022, 0.036) * band * cloud * cloud * 2.5;
  return nebula + starLayer(direction, 60.0, 0.09) + starLayer(direction, 140.0, 0.08) * 0.6;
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
    color += stars(normalize(textureLoad(rays, at, 1, 0).xyz)) * boost * light.through;
  }
  return vec4f(color, 1.0);
}
