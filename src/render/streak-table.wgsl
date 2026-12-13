import { tableTexel } from "./streaks.wgsl";

@group(0) @binding(0) var lattice: texture_3d<f32>;
@group(0) @binding(1) var wrap: sampler;
@group(0) @binding(2) var table: texture_storage_3d<rgba8unorm, write>;

@compute @workgroup_size(8, 8, 1)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  textureStore(table, id, tableTexel(lattice, wrap, id, textureDimensions(table)));
}
