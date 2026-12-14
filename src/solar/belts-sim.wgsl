// Gravity for the belts once a rogue planet is loose: each body is pulled by the Sun and the rogue.

import { Small, onOrbit } from "./small.wgsl";

struct State {
  position: vec3f,
  velocity: vec3f,
}

struct Step {
  rogue: vec3f,
  mass: f32,
  drift: vec3f,
  days: f32,
  h: f32,
  substeps: u32,
  count: u32,
}

@group(0) @binding(0) var<uniform> step: Step;
@group(0) @binding(1) var<storage, read> bodies: array<Small>;
@group(0) @binding(2) var<storage, read_write> states: array<State>;

const GM: f32 = 0.00029591220;

/** Takes every body off its orbit as it is at `days`, ready to be pushed about. */
@compute @workgroup_size(64) fn seed(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= step.count) {
    return;
  }
  let p = bodies[id.x];
  let at = onOrbit(p, step.days, sqrt(GM / (p.a * p.a * p.a)));
  states[id.x] = State(at.position, at.velocity);
}

/** Softened, so that a near miss does not fling a body to infinity in one step. */
fn pull(offset: vec3f, gm: f32, soft: f32) -> vec3f {
  let d = dot(offset, offset) + soft;
  return offset * (-gm / (d * sqrt(d)));
}

fn gravity(x: vec3f, rogue: vec3f) -> vec3f {
  return pull(x, GM, 0.001) + pull(x - rogue, GM * step.mass, 0.09);
}

@compute @workgroup_size(64) fn advance(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= step.count) {
    return;
  }
  var x = states[id.x].position;
  var v = states[id.x].velocity;
  for (var s = 0u; s < step.substeps; s++) {
    v += gravity(x, step.rogue + step.drift * (f32(s) * step.h)) * (0.5 * step.h);
    x += v * step.h;
    v += gravity(x, step.rogue + step.drift * (f32(s + 1u) * step.h)) * (0.5 * step.h);
  }
  states[id.x] = State(x, v);
}
