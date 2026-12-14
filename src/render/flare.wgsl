// What a film camera would be given around a white hole, added to the scene before it is tone
// mapped: rays, shockwaves, the flash of switching to it and a lens streak. None of it is physics.

struct Flare {
  /** Radius of the hole's glow, in halves of the picture's height. */
  radius: f32,
  time: f32,
  /** Seconds since the view became a white hole. */
  age: f32,
}

@group(0) @binding(0) var<uniform> flare: Flare;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;

/** Seconds from one shockwave to the next. */
const PULSE: f32 = 7.0;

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

/** A thin bright ring at radius `at`, in units of the hole's. */
fn ring(r: f32, at: f32, width: f32) -> f32 {
  let d = (r - at) / width;
  return exp(-d * d);
}

/** Light streaming out of the hole, past its rim. */
fn rays(around: vec2f, r: f32) -> vec3f {
  // Noise by direction, carried outwards with time, draws shafts of light.
  let wide = noise(vec3f(around * 7.0, r * 0.7 - flare.time * 0.8));
  let fine = noise(vec3f(around * 23.0 + 9.0, r * 1.6 - flare.time * 1.7));
  let shafts = pow(wide, 4.0) * 1.6 + pow(fine, 6.0) * 1.3;
  let reach = smoothstep(0.95, 1.5, r) * exp(-(r - 1.0) * 0.85);
  return mix(vec3f(1.0, 0.82, 0.6), vec3f(0.6, 0.75, 1.0), smoothstep(1.2, 3.0, r)) * shafts * reach * 0.34;
}

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  var at = uv;
  var light = vec3f(0.0);
  let size = vec2f(textureDimensions(scene));
  let aspect = vec2f(size.x / size.y, 1.0);
  let p = (uv * 2.0 - 1.0) * aspect;
  let r = length(p) / flare.radius;
  let around = p / max(length(p), 1e-4);

  let age = fract(flare.time / PULSE) * PULSE;
  let wave = ring(r, 1.0 + age * 1.6, 0.06 + 0.04 * age) * exp(-age * 0.55) * smoothstep(0.0, 0.25, age);
  // The flash of switching to it, and the blast that leaves with the flash.
  let flash = smoothstep(0.0, 0.12, flare.age) * exp(-flare.age * 1.8);
  let blast = ring(r, 1.0 + flare.age * 5.0, 0.35) * exp(-flare.age * 1.2);
  // A shockwave drags the picture behind it as it passes.
  at -= around / aspect * (wave + blast * 1.5) * 0.006;

  light = rays(around, r) + vec3f(0.55, 0.72, 1.0) * wave * 0.45 + vec3f(0.9, 0.93, 1.0) * blast * 0.8;
  light += vec3f(1.0, 0.95, 0.9) * flash * 1.6 * exp(-r * 0.6);
  // An anamorphic lens smears the brightest thing in view sideways.
  let flicker = 0.85 + 0.3 * noise(vec3f(flare.time * 2.5, 0.0, 0.0));
  let along = exp(-abs(p.x) / (flare.radius * 3.2));
  let streak = exp(-abs(p.y) / 0.007) + 0.22 * exp(-abs(p.y) / 0.05);
  light += vec3f(0.3, 0.52, 1.0) * streak * along * flicker * (1.1 + 2.5 * flash);
  return vec4f(textureSampleLevel(scene, samp, at, 0.0).rgb + light, 1.0);
}
