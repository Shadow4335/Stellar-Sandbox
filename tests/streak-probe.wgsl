import { readStreaks, streakPattern } from "../src/render/streaks.wgsl";

@group(0) @binding(0) var lattice: texture_3d<f32>;
@group(0) @binding(1) var wrap: sampler;
@group(0) @binding(2) var table: texture_3d<f32>;
@group(0) @binding(3) var<storage, read_write> errors: array<f32>;

@compute @workgroup_size(64)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  // Well-spread sample points over every angle, radius and height the disk uses.
  let n = f32(id.x);
  let angle = fract(n * 0.61803399) * 20.0 - 10.0;
  let r = 1.2 + fract(n * 0.75487767) * 31.8;
  let height = fract(n * 0.56984029) * 4.0 - 2.0;
  let direct = streakPattern(lattice, wrap, vec2f(cos(angle), sin(angle)), r, height);
  errors[id.x] = abs(readStreaks(table, wrap, angle, r, height) - direct);
}
