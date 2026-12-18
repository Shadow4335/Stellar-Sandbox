// Sharpens the gas a little, lays the stars' light over it and rolls off the brightest parts.
@group(0) @binding(0) var gas: texture_2d<f32>;
@group(0) @binding(1) var light: texture_2d<f32>;
@group(0) @binding(2) var smooth_: sampler;

fn tap(uv: vec2f) -> vec3f { return clamp(textureSampleLevel(gas, smooth_, uv, 0.0).rgb, vec3f(0.0), vec3f(1.0)); }

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let d = 1.0 / vec2f(textureDimensions(gas));
  let middle = tap(uv);
  let around = (tap(uv + vec2f(d.x, 0.0)) + tap(uv - vec2f(d.x, 0.0)) + tap(uv + vec2f(0.0, d.y)) + tap(uv - vec2f(0.0, d.y))) * 0.25;
  var c = clamp(middle + (middle - around) * 0.35, vec3f(0.0), vec3f(1.0));
  // A little more contrast, so that dark dust reads as dark.
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
  c = 1.0 - (1.0 - c) * exp(-textureSampleLevel(light, smooth_, uv, 0.0).rgb);
  return vec4f(c / (1.0 + c * c * 0.08) * 1.06, 1.0);
}
