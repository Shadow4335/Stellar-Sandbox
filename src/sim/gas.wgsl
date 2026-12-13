// Gas on a ring-shaped grid (logarithmic in radius). Each cell holds (density, heat * density).
// A simplified transport model: orbital shear, inward drift and divergence-free stirring.

struct Params {
  rMin: f32,
  rMax: f32,
  spin: f32,
  isco: f32,
  dt: f32,
  time: f32,
  turbulence: f32,
  infall: f32,
  clump: vec2f,
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> src: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> dst: array<vec4f>;

const NR: i32 = 192;
const NPHI: i32 = 512;
const TAU: f32 = 6.28318530718;
const DENSEST: f32 = 6.0;

fn index(i: i32, j: i32) -> u32 {
  return u32(i * NPHI + ((j % NPHI) + NPHI) % NPHI);
}

/** Radius of ring edge i, from 0 to NR. */
fn edge(i: i32) -> f32 {
  return params.rMin * pow(params.rMax / params.rMin, f32(i) / f32(NR));
}

fn centre(i: i32) -> f32 {
  return sqrt(edge(i) * edge(i + 1));
}

fn hash(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3f(1, 0, 0)), u.x), mix(hash(i + vec3f(0, 1, 0)), hash(i + vec3f(1, 1, 0)), u.x), u.y),
    mix(mix(hash(i + vec3f(0, 0, 1)), hash(i + vec3f(1, 0, 1)), u.x), mix(hash(i + vec3f(0, 1, 1)), hash(i + vec3f(1, 1, 1)), u.x), u.y),
    u.z,
  );
}

/** The gas the disk settles back towards: clumpy, and slowly changing. */
fn supply(r: f32, phi: f32) -> f32 {
  let body = smoothstep(params.isco * 0.8, params.isco * 1.15, r);
  let angle = phi - params.time / (r * sqrt(r) + params.spin) * 0.25;
  let patches = noise(vec3f(cos(angle) * 5.0, sin(angle) * 5.0, r * 0.9 + params.time * 0.004));
  return mix(0.12, 0.45 + 1.1 * patches, body);
}

@compute @workgroup_size(8, 8)
fn seed(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.y);
  let j = i32(id.x);
  let phi = (f32(j) + 0.5) / f32(NPHI) * TAU;
  dst[index(i, j)] = vec4f(supply(centre(i), phi), 0.0, 0.0, 0.0);
}

/** Orbital motion: every ring turns as a whole, which moves gas without creating or losing any. */
@compute @workgroup_size(8, 8)
fn orbit(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.y);
  let j = i32(id.x);
  let r = centre(i);
  let cells = params.dt / (r * sqrt(r) + params.spin) / TAU * f32(NPHI);
  let from_ = f32(j) - cells;
  let base = i32(floor(from_));
  let t = from_ - floor(from_);
  dst[index(i, j)] = mix(src[index(i, base)], src[index(i, base + 1)], t);
}

/** Stream function of the stirring, at ring edge i and cell edge j. Zero on both rims. */
fn stream(i: i32, j: i32) -> f32 {
  if (i <= 0 || i >= NR) {
    return 0.0;
  }
  let r = edge(i);
  let phi = f32(((j % NPHI) + NPHI) % NPHI) / f32(NPHI) * TAU - params.time * 0.02;
  let eddies = noise(vec3f(cos(phi) * 9.0, sin(phi) * 9.0, f32(i) * 0.09 + params.time * 0.02));
  return (eddies - 0.5) * 0.012 * r * params.turbulence;
}

fn area(i: i32) -> f32 {
  return 0.5 * (edge(i + 1) * edge(i + 1) - edge(i) * edge(i)) * TAU / f32(NPHI);
}

/** Outward flow (area per time) across the inner edge of cell (i, j). */
fn radialFlow(i: i32, j: i32) -> f32 {
  var flow = stream(i, j + 1) - stream(i, j);
  if (i < NR) {
    let r = edge(i);
    let plunge = max(1.0 - r / params.isco, 0.0);
    flow -= params.infall * (0.012 + 0.25 * plunge) * r * TAU / f32(NPHI);
  }
  return flow;
}

/** Flow across the edge between cells j - 1 and j, towards increasing phi. */
fn turnFlow(i: i32, j: i32) -> f32 {
  return stream(i, j) - stream(i + 1, j);
}

fn radialCarry(i: i32, j: i32) -> vec4f {
  let flow = radialFlow(i, j);
  // Nothing enters from beyond the rims; the supply term refills the disk instead.
  let donor = select(i, i - 1, flow > 0.0);
  if (donor < 0 || donor >= NR) {
    return vec4f(0.0);
  }
  return src[index(donor, j)] * flow;
}

fn turnCarry(i: i32, j: i32) -> vec4f {
  let flow = turnFlow(i, j);
  return src[index(i, select(j, j - 1, flow > 0.0))] * flow;
}

/** Upwind finite-volume step for drift and stirring, then cooling and refilling. */
@compute @workgroup_size(8, 8)
fn flux(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.y);
  let j = i32(id.x);
  let gained = radialCarry(i, j) - radialCarry(i + 1, j) + turnCarry(i, j) - turnCarry(i, j + 1);
  var cell = max(src[index(i, j)] + gained * (params.dt / area(i)), vec4f(0.0));
  let phi = (f32(j) + 0.5) / f32(NPHI) * TAU;
  cell.x += (supply(centre(i), phi) - cell.x) * min(params.dt / 260.0, 1.0);
  cell.y *= exp(-params.dt / 120.0);
  cell.x = min(cell.x, DENSEST);
  cell.y = min(cell.y, cell.x);
  dst[index(i, j)] = cell;
}

@compute @workgroup_size(8, 8)
fn drop(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.y);
  let j = i32(id.x);
  let r = centre(i);
  let phi = (f32(j) + 0.5) / f32(NPHI) * TAU;
  let at = params.clump.x * vec2f(cos(params.clump.y), sin(params.clump.y));
  let away = distance(r * vec2f(cos(phi), sin(phi)), at);
  let blob = 3.0 * exp(-away * away / 0.72);
  var cell = src[index(i, j)];
  let density = min(cell.x + blob, DENSEST);
  cell.y = min(cell.y + (density - cell.x), density);
  cell.x = density;
  dst[index(i, j)] = cell;
}
