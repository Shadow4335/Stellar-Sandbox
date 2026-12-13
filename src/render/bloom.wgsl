// One downsample step of the bloom chain. The first step keeps only bright light.

struct Bloom {
  texel: vec2f,
  threshold: f32,
}

@group(0) @binding(0) var<uniform> bloom: Bloom;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let o = bloom.texel;
  var color = textureSampleLevel(src, samp, uv, 0.0).rgb * 4.0;
  color += textureSampleLevel(src, samp, uv + vec2f(o.x, o.y), 0.0).rgb;
  color += textureSampleLevel(src, samp, uv + vec2f(-o.x, o.y), 0.0).rgb;
  color += textureSampleLevel(src, samp, uv + vec2f(o.x, -o.y), 0.0).rgb;
  color += textureSampleLevel(src, samp, uv + vec2f(-o.x, -o.y), 0.0).rgb;
  color /= 8.0;
  let level = max(color.r, max(color.g, color.b));
  color *= max(level - bloom.threshold, 0.0) / max(level, 1e-4);
  return vec4f(color, 1.0);
}
