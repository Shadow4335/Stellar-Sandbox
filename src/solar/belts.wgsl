// The belts, drawn over the ray-cast scene. A body far off is a point of reflected sunlight. One near
// enough to show its shape is a solid: a lumpy, cratered, tumbling rock traced ray by ray, lit and
// shadowed by the Sun.

import { Small, onOrbit } from "./small.wgsl";

struct View {
  forward: vec3f,
  mixReal: f32,
  right: vec3f,
  compress: f32,
  up: vec3f,
  days: f32,
  sun: vec3f,
  clock: f32,
  view: vec2f,
  resolution: vec2f,
  count: u32,
  disturbed: u32,
}

struct Body {
  center: vec3f,
  radius: f32,
  pole: vec3f,
  spin: f32,
  color: vec3f,
  surface: f32,
  layer: f32,
}

struct State {
  position: vec3f,
  velocity: vec3f,
}

@group(0) @binding(0) var<uniform> camera: View;
@group(0) @binding(1) var<storage, read> small: array<Small>;
@group(0) @binding(2) var<storage, read> states: array<State>;
@group(0) @binding(3) var<storage, read> bodies: array<Body>;

const TAU: f32 = 6.28318530718;
/** Pixels in radius from which a body is drawn as a solid. */
const SOLID: f32 = 2.2;
/** No part of a rock is farther from its middle than this, in its nominal radii. */
const BOUND: f32 = 1.3;

fn hash(n: f32) -> f32 {
  var x = fract(n * 0.1031);
  x *= x + 33.33;
  x *= x + x;
  return fract(x);
}

fn hash3(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

/** Smooth value noise from -1 to 1. */
fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3f(1, 0, 0)), u.x), mix(hash3(i + vec3f(0, 1, 0)), hash3(i + vec3f(1, 1, 0)), u.x), u.y),
    mix(mix(hash3(i + vec3f(0, 0, 1)), hash3(i + vec3f(1, 0, 1)), u.x), mix(hash3(i + vec3f(0, 1, 1)), hash3(i + vec3f(1, 1, 1)), u.x), u.y),
    u.z,
  ) * 2.0 - 1.0;
}

/**
 * The colour of a body. Stony near the inner edge of the main belt, dark with carbon farther out,
 * a few of bare metal, reddened ice beyond the planets.
 */
fn tone(kind: u32, a: f32, shade: f32) -> vec3f {
  switch kind {
    case 0u: {
      let stony = mix(vec3f(0.34, 0.25, 0.18), vec3f(0.55, 0.42, 0.29), fract(shade * 7.0));
      let carbon = mix(vec3f(0.13, 0.12, 0.11), vec3f(0.27, 0.25, 0.23), fract(shade * 11.0));
      let metal = vec3f(0.46, 0.44, 0.43);
      let colour = select(carbon, stony, shade > smoothstep(2.1, 3.1, a));
      return select(colour, metal, fract(shade * 29.0) > 0.93);
    }
    case 1u: { return mix(vec3f(0.2, 0.13, 0.09), vec3f(0.4, 0.26, 0.17), shade); }
    case 2u: { return mix(vec3f(0.17, 0.12, 0.1), vec3f(0.36, 0.25, 0.18), shade); }
    case 3u: { return mix(vec3f(0.55, 0.32, 0.24), vec3f(0.62, 0.6, 0.62), shade); }
    case 4u: { return mix(vec3f(0.6, 0.34, 0.22), vec3f(0.55, 0.62, 0.72), shade); }
    case 5u, 6u: { return mix(vec3f(0.45, 0.55, 0.7), vec3f(0.7, 0.74, 0.8), shade); }
    default: { return vec3f(0.5); }
  }
}

struct Seen {
  /** From the camera. */
  at: vec3f,
  /** Radius on screen, pixels. */
  size: f32,
  /** How large it is drawn, pixels. */
  shown: f32,
  colour: vec3f,
  hidden: bool,
}

/** Where body i is, how large it looks and what colour it is. */
fn look(i: u32) -> Seen {
  var out: Seen;
  let p = small[i];
  var helio: vec3f;
  // How far a body has been thrown from the orbit it had.
  var thrown = 0.0;
  if (camera.disturbed == 1u) {
    helio = states[i].position;
    let v = states[i].velocity;
    let inverse = 2.0 / length(helio) - dot(v, v) / 0.00029591220;
    thrown = smoothstep(0.03, 0.4, abs(inverse * p.a - 1.0));
  } else {
    helio = onOrbit(p, camera.days, p.n).position;
  }
  let au = length(helio);
  let drawn = mix(camera.compress * sqrt(au), au, camera.mixReal);
  out.at = helio * (drawn / au) + camera.sun;
  let depth = dot(out.at, camera.forward);
  let distance = length(out.at);
  let toward = out.at / distance;

  // Behind the camera, or behind a planet or moon.
  out.hidden = depth <= 0.0;
  for (var b = 0u; b < camera.count; b++) {
    let c = bodies[b].center;
    let along = dot(toward, c);
    if (along > 0.0 && along < distance && length(c - toward * along) < bodies[b].radius) {
      out.hidden = true;
    }
  }

  let pixel = 2.0 * camera.view.y / camera.resolution.y;
  // Far larger than the truth in the visible scale, or nothing could be seen at all.
  let radius = p.size * pow(0.011, 1.0 - camera.mixReal) * pow(0.0004, camera.mixReal);
  out.size = radius / (max(depth, 1e-6) * pixel);
  out.shown = clamp(out.size, 0.7 + 0.3 * p.size, 300.0);
  out.colour = mix(tone(u32(p.kind), p.a, hash(f32(i) + 7.3)), vec3f(1.3, 0.5, 0.15), thrown);
  return out;
}

/** The corners of a square facing the camera, `half` pixels from middle to edge. */
fn square(seen: Seen, corner: u32, half: f32, depth: f32) -> vec4f {
  var quad = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  let screen = vec2f(dot(seen.at, camera.right), dot(seen.at, camera.up)) / dot(seen.at, camera.forward) / camera.view;
  return vec4f(screen + quad[corner] * (half * 2.0 / camera.resolution), depth, 1.0);
}

fn corners(corner: u32) -> vec2f {
  var quad = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  return quad[corner];
}

/** Nearer bodies take lower depths, so that rocks cover one another rightly. */
fn depthOf(at: vec3f) -> f32 {
  let d = length(at);
  return d / (d + 1.0);
}

const OFF: vec4f = vec4f(2.0, 2.0, 2.0, 1.0);

struct Point {
  @builtin(position) position: vec4f,
  @location(0) at: vec2f,
  @location(1) colour: vec3f,
  @location(2) alpha: f32,
}

@vertex fn vs_point(@builtin(vertex_index) corner: u32, @builtin(instance_index) i: u32) -> Point {
  var out: Point;
  let seen = look(i);
  out.position = OFF;
  if (seen.hidden || seen.shown >= SOLID) {
    return out;
  }
  let seed = hash(f32(i) + 0.5);
  out.position = square(seen, corner, seen.shown, depthOf(seen.at));
  out.at = corners(corner);
  // Full in the Sun as seen from behind it, thin when looked at against the light.
  let phase = 0.5 + 0.5 * dot(normalize(camera.sun - seen.at), -normalize(seen.at));
  // Most are faint and a few stand out, as their sizes do.
  let bright = 0.5 + 0.9 * pow(hash(f32(i) + 3.1), 4.0);
  out.colour = seen.colour * bright * (0.55 + 0.6 * phase) * 1.25;
  // A sub-pixel body gives less light than a whole pixel. It glints as it turns.
  let covered = clamp(sqrt(seen.size / seen.shown), 0.5, 1.0);
  out.alpha = covered * (0.85 + 0.25 * sin(camera.clock * (0.6 + 2.0 * seed) + seed * 40.0));
  return out;
}

@fragment fn fs_point(v: Point) -> @location(0) vec4f {
  return vec4f(v.colour, (1.0 - smoothstep(0.35, 1.0, length(v.at))) * v.alpha);
}

struct Rock {
  @builtin(position) position: vec4f,
  @location(0) at: vec2f,
  @location(1) colour: vec3f,
  /** Towards the Sun, on the screen's axes and towards the viewer. */
  @location(2) light: vec3f,
  /** The axis it tumbles about, on the same axes, and how far round it is. */
  @location(3) @interpolate(flat) spin: vec4f,
  /** Its three half-widths. */
  @location(4) @interpolate(flat) stretch: vec3f,
  @location(5) @interpolate(flat) seed: f32,
  @location(6) @interpolate(flat) pixels: f32,
}

@vertex fn vs_rock(@builtin(vertex_index) corner: u32, @builtin(instance_index) i: u32) -> Rock {
  var out: Rock;
  let seen = look(i);
  out.position = OFF;
  if (seen.hidden || seen.shown < SOLID) {
    return out;
  }
  let seed = hash(f32(i) + 0.5);
  out.position = square(seen, corner, seen.shown * BOUND, depthOf(seen.at));
  out.at = corners(corner) * BOUND;
  out.colour = seen.colour;
  let toward = normalize(seen.at);
  let sunward = normalize(camera.sun - seen.at);
  out.light = vec3f(dot(sunward, camera.right), dot(sunward, camera.up), -dot(sunward, toward));
  let axis = normalize(vec3f(hash(f32(i) + 1.3), hash(f32(i) + 2.9), hash(f32(i) + 4.1)) - 0.5);
  // A whole number of turns in the clock's cycle of a thousand, so that nothing jumps when it wraps.
  let turns = floor(20.0 + 70.0 * hash(f32(i) + 5.7));
  out.spin = vec4f(axis, fract(camera.clock * turns / 1000.0 + seed) * TAU);
  out.stretch = vec3f(1.0, 0.58 + 0.34 * hash(f32(i) + 6.1), 0.48 + 0.3 * hash(f32(i) + 8.9));
  out.seed = seed * 97.0;
  out.pixels = seen.shown;
  return out;
}

/** v turned about the unit axis k by -angle: from the screen's axes into the rock's own. */
fn untumble(v: vec3f, spin: vec4f) -> vec3f {
  let k = spin.xyz;
  let c = cos(spin.w);
  let s = -sin(spin.w);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

/** One size of crater on the unit ball: a bowl with a raised rim, in some cells only. */
fn crater(q: vec3f, scale: f32, seed: f32) -> f32 {
  let p = q * scale + seed;
  let cell = floor(p);
  if (hash3(cell + 3.7) > 0.55) {
    return 0.0;
  }
  let centre = cell + 0.5 + 0.24 * (vec3f(hash3(cell + 1.7), hash3(cell + 4.3), hash3(cell + 9.1)) - 0.5);
  let width = 0.16 + 0.2 * hash3(cell + 2.9);
  let d = length(p - centre) / width;
  if (d > 1.6) {
    return 0.0;
  }
  let bowl = -(1.0 - d * d) * step(d, 1.0);
  return (bowl + 0.45 * exp(-(d - 1.0) * (d - 1.0) * 12.0)) * width / scale;
}

/** The broad shape: how far outside the rock p is, roughly. */
fn shape(p: vec3f, stretch: vec3f, seed: f32) -> f32 {
  let q = p / stretch;
  let r = length(q);
  let n = q / max(r, 1e-4);
  let lumps = 0.22 * noise(n * 1.4 + seed) + 0.11 * noise(n * 2.9 + seed * 1.7);
  return (r - (0.86 + lumps)) * stretch.z;
}

/** The shape with its craters and grit, which only the lighting needs to see. */
fn surface(p: vec3f, stretch: vec3f, seed: f32) -> f32 {
  let n = normalize(p / stretch);
  let pits = crater(n, 2.3, seed) + crater(n, 5.0, seed + 11.0) + crater(n, 11.0, seed + 23.0);
  return shape(p, stretch, seed) - 1.3 * pits - 0.035 * noise(n * 8.0 + seed) - 0.016 * noise(n * 19.0 + seed);
}

@fragment fn fs_rock(v: Rock) -> @location(0) vec4f {
  // The ray in the rock's own frame. A rock is small on screen, so its rays run parallel.
  let origin = untumble(vec3f(v.at, BOUND), v.spin);
  let dir = untumble(vec3f(0.0, 0.0, -1.0), v.spin);
  let light = untumble(normalize(v.light), v.spin);
  let soft = 1.0 / v.pixels;
  var t = 0.0;
  var closest = 1e9;
  var near = 0.0;
  var hit = false;
  for (var i = 0; i < 48; i++) {
    let d = shape(origin + dir * t, v.stretch, v.seed);
    if (d < closest) {
      closest = d;
      near = t;
    }
    if (d < 0.25 * soft) {
      hit = true;
      break;
    }
    t += d * 0.7;
    if (t > 2.0 * BOUND) {
      break;
    }
  }
  // A ray that only grazes it covers part of the pixel.
  var cover = 1.0;
  if (!hit) {
    cover = 1.0 - closest / soft;
    t = near;
    if (cover <= 0.0) {
      discard;
    }
  }
  let p = origin + dir * t;
  // Detail finer than a pixel would only sparkle.
  let e = max(1.2 * soft, 0.006);
  let k = vec2f(1.0, -1.0);
  let normal = normalize(
    k.xyy * surface(p + k.xyy * e, v.stretch, v.seed) + k.yyx * surface(p + k.yyx * e, v.stretch, v.seed) +
    k.yxy * surface(p + k.yxy * e, v.stretch, v.seed) + k.xxx * surface(p + k.xxx * e, v.stretch, v.seed),
  );
  let facing = dot(normal, light);
  let toViewer = max(dot(normal, -dir), 0.0);
  var lit = max(facing, 0.0);
  // Loose dust reflects more evenly than a smooth ball would.
  lit = mix(lit, 2.0 * lit / (lit + toViewer + 0.05), 0.35);
  // Shadows of the rock's own bulges.
  var sunlit = 1.0;
  var s = 0.06;
  for (var i = 0; i < 10 && lit > 0.0; i++) {
    let d = shape(p + light * s, v.stretch, v.seed);
    sunlit = min(sunlit, clamp(0.5 + d / (0.12 * s), 0.0, 1.0));
    s += max(d, 0.09);
    if (s > BOUND) {
      break;
    }
  }
  let n = normalize(p / v.stretch);
  let floors = crater(n, 2.3, v.seed) + crater(n, 5.0, v.seed + 11.0);
  let mottled = 0.8 + 0.3 * noise(n * 3.0 + v.seed + 5.0) + 0.22 * noise(n * 13.0 + v.seed) + 0.16 * noise(n * 31.0);
  let albedo = v.colour * mottled * clamp(1.0 + 5.0 * floors, 0.6, 1.35);
  // A breath of light from the dust around, so the night side is not a hole in the sky.
  let colour = albedo * (0.025 + 1.5 * lit * sunlit);
  return vec4f(colour, cover);
}
