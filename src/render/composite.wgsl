// Adds the bloom levels to the scene, tone maps (ACES fit) and gamma encodes.

@group(0) @binding(0) var scene: texture_2d<f32>;
@group(0) @binding(1) var b1: texture_2d<f32>;
@group(0) @binding(2) var b2: texture_2d<f32>;
@group(0) @binding(3) var b3: texture_2d<f32>;
@group(0) @binding(4) var b4: texture_2d<f32>;
@group(0) @binding(5) var b5: texture_2d<f32>;
@group(0) @binding(6) var samp: sampler;

fn aces(x: vec3f) -> vec3f {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}

/** 3x3 tent filter, so the small bloom levels upscale without visible blocks. */
fn tent(level: texture_2d<f32>, uv: vec2f) -> vec3f {
  let o = 1.0 / vec2f(textureDimensions(level));
  var sum = vec3f(0.0);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let weight = f32((2 - abs(x)) * (2 - abs(y)));
      sum += textureSampleLevel(level, samp, uv + vec2f(f32(x), f32(y)) * o, 0.0).rgb * weight;
    }
  }
  return sum / 16.0;
}

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  var glow = tent(b1, uv) * 0.30;
  glow += tent(b2, uv) * 0.20;
  glow += tent(b3, uv) * 0.11;
  glow += tent(b4, uv) * 0.05;
  glow += tent(b5, uv) * 0.02;
  let hdr = textureSampleLevel(scene, samp, uv, 0.0).rgb + glow * 0.7;
  let color = pow(aces(hdr * 0.9), vec3f(1.0 / 2.2));
  let dither = (fract(52.9829189 * fract(dot(uv, vec2f(1234.5, 6789.1)))) - 0.5) / 255.0;
  return vec4f(color + dither, 1.0);
}
