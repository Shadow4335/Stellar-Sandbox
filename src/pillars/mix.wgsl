// Folds the newest sample of a resting view into those before it.
struct Mix { weight: f32 }
@group(0) @binding(0) var<uniform> mixing: Mix;
@group(0) @binding(1) var newest: texture_2d<f32>;
@group(0) @binding(2) var before: texture_2d<f32>;

@fragment fn fs_main(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let px = vec2i(at.xy);
  return mix(textureLoad(before, px, 0), textureLoad(newest, px, 0), mixing.weight);
}
