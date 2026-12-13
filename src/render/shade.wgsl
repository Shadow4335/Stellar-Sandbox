// Per-frame shading from the baked G-buffer: stars behind, then the two disk hits.

struct Shade {
  time: f32,
  spin: f32,
  isco: f32,
  diskOuter: f32,
  physics: f32,
}

@group(0) @binding(0) var<uniform> shade: Shade;
@group(0) @binding(1) var gHit1: texture_2d<f32>;
@group(0) @binding(2) var gHit2: texture_2d<f32>;
@group(0) @binding(3) var gSky: texture_2d<f32>;

const PERIOD: f32 = 60.0;
const FLOW: f32 = 4.0;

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
  var sum = 0.0;
  var amplitude = 0.5;
  var q = p;
  for (var i = 0; i < 4; i++) {
    sum += amplitude * noise(q);
    q = q * 2.03 + 7.1;
    amplitude *= 0.5;
  }
  return sum / 0.9375;
}

/** Gas streaks carried around at the orbital rate of their radius. */
fn streaks(r: f32, phi: f32, age: f32) -> f32 {
  let angle = phi - age * FLOW / (r * sqrt(r) + shade.spin);
  let ring = vec2f(cos(angle), sin(angle));
  // Warp the radius so the bands break up into filaments instead of even grooves.
  let warp = fbm(vec3f(ring * 3.0, r * 0.45)) - 0.5;
  let clumps = fbm(vec3f(ring * 6.0, r * 1.1 + warp * 3.0));
  let bands = fbm(vec3f(ring * 1.4, r * 1.25 + warp * 2.0 + 31.0));
  return mix(bands, clumps, 0.45);
}

/** Two phases crossfaded so differential rotation never winds the pattern into noise. */
fn turbulence(r: f32, phi: f32) -> f32 {
  let a = fract(shade.time / PERIOD);
  let b = fract(a + 0.5);
  let weight = abs(1.0 - 2.0 * a);
  return mix(streaks(r, phi, (a - 0.5) * PERIOD), streaks(r + 13.0, phi, (b - 0.5) * PERIOD), weight);
}

/** Returns premultiplied emission and coverage. */
fn disk(hit: vec4f) -> vec4f {
  if (hit.w < 0.5) {
    return vec4f(0.0);
  }
  let r = hit.x;
  let u = clamp((r - shade.isco) / (shade.diskOuter - shade.isco), 0.0, 1.0);
  let n = smoothstep(0.28, 0.72, turbulence(r, hit.y));
  let edge = smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.55, 1.0, u));
  let alpha = clamp(edge * (0.45 + 0.75 * n), 0.0, 0.97);

  var color = mix(vec3f(1.0, 0.84, 0.62), vec3f(1.0, 0.52, 0.19), smoothstep(0.0, 0.4, u));
  color = mix(color, vec3f(0.55, 0.18, 0.05), smoothstep(0.4, 1.0, u));
  var light = 3.2 * pow(shade.isco / r, 1.4) * (0.25 + 1.5 * n * n);

  if (shade.physics > 0.5) {
    let g = hit.z;
    color = mix(color, vec3f(0.62, 0.76, 1.0), clamp((g - 1.0) * 2.2, 0.0, 0.9));
    color = mix(color, vec3f(0.6, 0.1, 0.02), clamp((1.0 - g) * 1.8, 0.0, 0.85));
    light *= g * g * g;
  }
  return vec4f(color * light * alpha, alpha);
}

fn starLayer(direction: vec3f, scale: f32, density: f32) -> vec3f {
  let p = direction * scale;
  let cell = floor(p);
  let chance = hash(cell);
  if (chance > density) {
    return vec3f(0.0);
  }
  let centre = cell + 0.25 + 0.5 * vec3f(hash(cell + 1.7), hash(cell + 4.3), hash(cell + 9.1));
  let glow = smoothstep(0.22, 0.0, length(p - centre));
  let tint = mix(vec3f(0.7, 0.8, 1.0), vec3f(1.0, 0.85, 0.65), hash(cell + 2.9));
  return tint * glow * (0.15 + 2.0 * pow(hash(cell + 5.5), 6.0));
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
  let texel = vec2i(position.xy);
  let sky = textureLoad(gSky, texel, 0);
  var color = vec3f(0.0);
  if (sky.w > 0.5) {
    color = stars(normalize(sky.xyz));
  }
  let back = disk(textureLoad(gHit2, texel, 0));
  color = back.rgb + color * (1.0 - back.a);
  let front = disk(textureLoad(gHit1, texel, 0));
  color = front.rgb + color * (1.0 - front.a);
  return vec4f(color, 1.0);
}
