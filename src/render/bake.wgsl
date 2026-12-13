import { traceRay } from "./trace.wgsl";

struct Bake {
  position: vec3f,
  spin: f32,
  forward: vec3f,
  isco: f32,
  right: vec3f,
  rPlus: f32,
  up: vec3f,
  diskOuter: f32,
  view: vec2f,
}

@group(0) @binding(0) var<uniform> bake: Bake;

struct GBuffer {
  @location(0) hit1: vec4f,
  @location(1) hit2: vec4f,
  @location(2) sky: vec4f,
}

@fragment fn fs_main(@location(0) uv: vec2f) -> GBuffer {
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * bake.view;
  let direction = normalize(bake.forward + bake.right * screen.x + bake.up * screen.y);
  let traced = traceRay(bake.position, direction, bake.spin, bake.isco, bake.rPlus, bake.diskOuter);
  return GBuffer(traced.hit1, traced.hit2, traced.sky);
}
