import { traceRay } from "./trace.wgsl";

// The camera's four-velocity and axes, already lowered: components are (t, x, y, z).
struct Bake {
  position: vec3f,
  spin: f32,
  u: vec4f,
  right: vec4f,
  up: vec4f,
  forward: vec4f,
  view: vec2f,
  rPlus: f32,
  diskOuter: f32,
}

@group(0) @binding(0) var<uniform> bake: Bake;
@group(0) @binding(1) var rays: texture_storage_2d_array<rgba16float, write>;

@compute @workgroup_size(8, 8)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(rays);
  if (id.x >= size.x || id.y >= size.y) {
    return;
  }
  let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * bake.view;
  let n = normalize(vec3f(screen, 1.0));
  let photon = bake.u + bake.right * n.x + bake.up * n.y + bake.forward * n.z;
  let energy = -photon.x;
  let momentum = photon.yzw / energy;
  let lambda = -(bake.position.x * momentum.y - bake.position.y * momentum.x);
  let traced = traceRay(bake.position, momentum, bake.spin, bake.rPlus, bake.diskOuter);

  let at = vec2i(id.xy);
  textureStore(rays, at, 0, vec4f(lambda, 1.0 / energy, traced.count, traced.escaped));
  textureStore(rays, at, 1, vec4f(traced.sky, 0.0));
  textureStore(rays, at, 2, vec4f(traced.from0, 0.0));
  textureStore(rays, at, 3, vec4f(traced.to0, 0.0));
  textureStore(rays, at, 4, vec4f(traced.from1, 0.0));
  textureStore(rays, at, 5, vec4f(traced.to1, 0.0));
  textureStore(rays, at, 6, vec4f(traced.from2, 0.0));
  textureStore(rays, at, 7, vec4f(traced.to2, 0.0));
}
