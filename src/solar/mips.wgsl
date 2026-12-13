// Halves a stack of maps, so bodies far away are read from a smaller copy and do not shimmer.

@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba8unorm, write>;

@compute @workgroup_size(8, 8)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(dst);
  if (id.x >= size.x || id.y >= size.y) {
    return;
  }
  let at = vec2i(id.xy) * 2;
  let layer = i32(id.z);
  let sum = textureLoad(src, at, layer, 0) + textureLoad(src, at + vec2i(1, 0), layer, 0)
    + textureLoad(src, at + vec2i(0, 1), layer, 0) + textureLoad(src, at + vec2i(1, 1), layer, 0);
  textureStore(dst, id.xy, layer, sum * 0.25);
}
