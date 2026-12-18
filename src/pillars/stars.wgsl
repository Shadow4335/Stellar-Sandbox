// Stars as small quads, gathered as light. Those behind the gas are dimmed by it.
struct Sky {
  eye: vec3f, fov: f32, right: vec3f, aspect: f32, up: vec3f, reach: f32, forward: vec3f, lift: f32,
  resolution: vec2f, pad: vec2f,
}
// gain below nought marks a faint far star, whose position is only a direction.
struct Star { position: vec3f, strength: f32, colour: vec3f, gain: f32 }
@group(0) @binding(0) var<uniform> sky: Sky;
@group(0) @binding(1) var<storage, read> stars: array<Star>;
@group(0) @binding(2) var gas: texture_2d<f32>;
@group(0) @binding(3) var smooth_: sampler;

struct Corner {
  @builtin(position) at: vec4f,
  @location(0) offset: vec2f,
  @location(1) @interpolate(flat) strength: f32,
  @location(2) @interpolate(flat) colour: vec3f,
  @location(3) @interpolate(flat) gain: f32,
  @location(4) @interpolate(flat) scale: f32,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> Corner {
  let star = stars[n];
  let far = star.gain < 0.0;
  let d = select(star.position - sky.eye, star.position, far);
  let ahead = dot(d, sky.forward);
  let ndc = vec2f(dot(d, sky.right) / (ahead * sky.fov * sky.aspect), dot(d, sky.up) / (ahead * sky.fov) + 2.0 * sky.lift);
  let scale = sky.resolution.y / 1000.0;
  var half = 1.6;
  if (!far) { half = (5.0 + select(0.0, 70.0 * star.strength, star.strength > 0.6)) * scale; }
  var through = 1.0;
  // Stars well in front of the pillars are not dimmed.
  if (far || ahead > sky.reach - 12.0) {
    let uv = clamp(vec2f(ndc.x + 1.0, 1.0 - ndc.y) * 0.5, vec2f(0.0), vec2f(1.0));
    through = textureSampleLevel(gas, smooth_, uv, 0.0).a * 0.92 + 0.08;
  }
  let quad = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  var out: Corner;
  out.at = select(vec4f(0.0, 0.0, 2.0, 1.0), vec4f(ndc + quad[v] * half * 2.0 / sky.resolution, 0.0, 1.0), ahead > 0.0);
  // Pixels from the star's centre, y downwards.
  out.offset = vec2f(quad[v].x, -quad[v].y) * half;
  out.strength = star.strength;
  out.colour = star.colour;
  out.gain = abs(star.gain) * through;
  out.scale = scale;
  return out;
}

@fragment fn fs_main(in: Corner) -> @location(0) vec4f {
  let r2 = dot(in.offset, in.offset);
  if (in.strength < 0.0) { return vec4f(in.colour * exp(-r2 / 0.8) * in.gain, 0.0); }
  let s = in.strength;
  let core = (0.3 + 1.8 * pow(s, 1.3)) * in.scale;
  var v = exp(-r2 / (core * core)) * in.gain + exp(-sqrt(r2) / (core * 1.6)) * 0.12 * s * step(r2, 25.0 * core * core * 4.0);
  // Webb's six points, and the short bar across them.
  if (s > 0.6) {
    let turns = array<vec3f, 4>(vec3f(0.0, 1.0, 1.0), vec3f(0.866, 0.5, 1.0), vec3f(0.866, -0.5, 1.0), vec3f(1.0, 0.0, 0.45));
    for (var i = 0; i < 4; i++) {
      let t = turns[i];
      let along = abs(in.offset.x * t.x + in.offset.y * t.y);
      let off = abs(in.offset.x * t.y - in.offset.y * t.x) / (0.8 * in.scale);
      v += exp(-off * off) * exp(-along / (26.0 * in.scale * s * s * t.z)) * 0.55 * s;
    }
  }
  return vec4f(in.colour * v * min(in.gain * 4.0, 1.0), 0.0);
}
