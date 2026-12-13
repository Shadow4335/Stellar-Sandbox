// Fills a small 3D texture with random values once; sampling it gives value noise in one fetch.

@group(0) @binding(0) var lattice: texture_storage_3d<rgba8unorm, write>;

fn hash(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

@compute @workgroup_size(4, 4, 4)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec3f(id);
  textureStore(lattice, id, vec4f(hash(p), hash(p + 19.7), hash(p + 47.1), 1.0));
}
