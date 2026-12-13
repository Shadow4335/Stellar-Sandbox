// The gas streak pattern, and the table that stores it so it is calculated only once.
// The pattern depends on three things: angle around the disk, radius and height.

const TAU: f32 = 6.28318530718;
const RADIUS_MIN: f32 = 1.0;
const RADIUS_MAX: f32 = 34.0;
const HEIGHT_MAX: f32 = 2.2;
/** Each table layer holds four height slices, so neighbouring slices come from one fetch. */
const LAYERS: f32 = 11.0;

export fn valueNoise(lattice: texture_3d<f32>, wrap: sampler, p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return textureSampleLevel(lattice, wrap, (i + u + 0.5) / 64.0, 0.0).x;
}

export fn fbm(lattice: texture_3d<f32>, wrap: sampler, p: vec3f) -> f32 {
  return valueNoise(lattice, wrap, p) * 0.57
    + valueNoise(lattice, wrap, p * 2.03 + 7.1) * 0.29
    + valueNoise(lattice, wrap, p * 4.11 + 3.3) * 0.14;
}

export fn streakPattern(lattice: texture_3d<f32>, wrap: sampler, ring: vec2f, r: f32, height: f32) -> f32 {
  let warp = valueNoise(lattice, wrap, vec3f(ring * 3.0, r * 0.45 + height * 0.5)) - 0.5;
  let clumps = fbm(lattice, wrap, vec3f(ring * 6.0 + height * 0.7, r * 1.1 + warp * 3.0));
  let bands = fbm(lattice, wrap, vec3f(ring * 1.4, r * 1.25 + warp * 2.0 + height * 0.4 + 31.0));
  return mix(bands, clumps, 0.45);
}

/** The four pattern values stored in one table texel. */
export fn tableTexel(lattice: texture_3d<f32>, wrap: sampler, id: vec3u, size: vec3u) -> vec4f {
  let angle = (f32(id.x) + 0.5) / f32(size.x) * TAU;
  let r = mix(RADIUS_MIN, RADIUS_MAX, (f32(id.y) + 0.5) / f32(size.y));
  let ring = vec2f(cos(angle), sin(angle));
  var value: vec4f;
  for (var c = 0u; c < 4u; c++) {
    let slice = f32(id.z * 3u + c) / (LAYERS * 3.0);
    value[c] = streakPattern(lattice, wrap, ring, r, mix(-HEIGHT_MAX, HEIGHT_MAX, slice));
  }
  return value;
}

export fn readStreaks(table: texture_3d<f32>, wrap: sampler, angle: f32, r: f32, height: f32) -> f32 {
  let rows = f32(textureDimensions(table).y);
  let v = clamp((r - RADIUS_MIN) / (RADIUS_MAX - RADIUS_MIN), 0.5 / rows, 1.0 - 0.5 / rows);
  let k = clamp(height / HEIGHT_MAX * 0.5 + 0.5, 0.0, 1.0) * LAYERS * 3.0;
  let layer = min(floor(k / 3.0), LAYERS - 1.0);
  let four = textureSampleLevel(table, wrap, vec3f(angle / TAU, v, (layer + 0.5) / LAYERS), 0.0);
  let t = k - layer * 3.0;
  let i = u32(min(t, 2.0));
  return mix(four[i], four[i + 1u], t - f32(i));
}
