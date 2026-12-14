// Kerr light rays in Cartesian Kerr-Schild coordinates. Mirrors src/physics/kerr.ts.
// M = 1, spin along +z. `s` is the integration spin, the negative of the hole's spin.

export struct Trace {
  /** Escaped flag, segment count. */
  escaped: f32,
  count: f32,
  sky: vec3f,
  from0: vec3f,
  to0: vec3f,
  from1: vec3f,
  to1: vec3f,
  from2: vec3f,
  to2: vec3f,
}

struct Fields {
  r: f32,
  d: f32,
  a2: f32,
  f: f32,
  l: vec3f,
}

struct State {
  x: vec3f,
  p: vec3f,
}

const MAX_STEPS: i32 = 700;
const TOLERANCE: f32 = 2e-5;
const FLARE: f32 = 0.02;
const MAX_BEND: f32 = 0.939373;

fn fields(x: vec3f, s: f32) -> Fields {
  let b = dot(x, x) - s * s;
  let root = sqrt(b * b + 4.0 * s * s * x.z * x.z);
  let r = sqrt(max(0.5 * (b + root), 1e-4));
  let r3 = r * r * r;
  let d = r3 * r + s * s * x.z * x.z;
  let a2 = r * r + s * s;
  let l = vec3f((r * x.x + s * x.y) / a2, (r * x.y - s * x.x) / a2, x.z / r);
  return Fields(r, d, a2, 2.0 * r3 / d, l);
}

fn derivative(state: State, s: f32) -> State {
  let x = state.x;
  let p = state.p;
  let m = fields(x, s);
  let r = m.r;
  let r3 = r * r * r;
  let k = 1.0 + dot(m.l, p);
  let dr = vec3f(x.x * r3, x.y * r3, x.z * r * m.a2) / m.d;
  let n = r * (x.x * p.x + x.y * p.y) + s * (x.y * p.x - x.x * p.y);
  let xp = x.x * p.x + x.y * p.y;
  let dn = dr * xp + vec3f(r * p.x - s * p.y, r * p.y + s * p.x, 0.0);
  var dd = dr * (4.0 * r3);
  dd.z += 2.0 * s * s * x.z;
  let df = dr * (6.0 * r * r / m.d) - dd * (2.0 * r3 / (m.d * m.d));
  var dlp = dn / m.a2 - dr * (2.0 * r * n / (m.a2 * m.a2)) - dr * (x.z * p.z / (r * r));
  dlp.z += p.z / r;
  return State(p - m.l * (m.f * k), df * (0.5 * k * k) + dlp * (m.f * k));
}

fn combine(a: State, ca: f32, b: State, cb: f32) -> State {
  return State(a.x * ca + b.x * cb, a.p * ca + b.p * cb);
}

fn offset(y: State, k: State, h: f32) -> State {
  return State(y.x + k.x * h, y.p + k.p * h);
}

export fn traceRay(position: vec3f, momentum: vec3f, spin: f32, rPlus: f32, diskOuter: f32) -> Trace {
  let s = -spin;
  let layerIn = 1.1 * rPlus;
  let escapeRadius = max(100.0, length(position) + 10.0);

  var result: Trace;
  var entry: array<vec3f, 3>;
  var leave: array<vec3f, 3>;
  var count = 0;

  var y = State(position, momentum);
  var r = fields(y.x, s).r;
  var k1 = derivative(y, s);
  var outside = max(abs(y.x.z) - 2.0 * FLARE * r, max(layerIn - r, r - diskOuter));
  var open = outside < 0.0;
  var start = position;
  var heading = normalize(k1.x);
  var h = 0.1;
  let horizon = 1.02 * rPlus;
  var before = y.x;
  var beforeR = r;

  for (var i = 0; i < MAX_STEPS; i++) {
    if (r < horizon) {
      break;
    }
    var limit = 0.25 * r;
    if (r < diskOuter * 1.2) {
      limit = min(limit, max(0.5 * abs(y.x.z), FLARE * r));
    }
    h = min(h, limit);

    // Dormand-Prince 5(4).
    let k2 = derivative(offset(y, k1, h * 0.2), s);
    let k3 = derivative(offset(y, combine(k1, 3.0 / 40.0, k2, 9.0 / 40.0), h), s);
    var sum = combine(k1, 44.0 / 45.0, k2, -56.0 / 15.0);
    sum = combine(sum, 1.0, k3, 32.0 / 9.0);
    let k4 = derivative(offset(y, sum, h), s);
    sum = combine(k1, 19372.0 / 6561.0, k2, -25360.0 / 2187.0);
    sum = combine(sum, 1.0, k3, 64448.0 / 6561.0);
    sum = combine(sum, 1.0, k4, -212.0 / 729.0);
    let k5 = derivative(offset(y, sum, h), s);
    sum = combine(k1, 9017.0 / 3168.0, k2, -355.0 / 33.0);
    sum = combine(sum, 1.0, k3, 46732.0 / 5247.0);
    sum = combine(sum, 1.0, k4, 49.0 / 176.0);
    sum = combine(sum, 1.0, k5, -5103.0 / 18656.0);
    let k6 = derivative(offset(y, sum, h), s);
    sum = combine(k1, 35.0 / 384.0, k3, 500.0 / 1113.0);
    sum = combine(sum, 1.0, k4, 125.0 / 192.0);
    sum = combine(sum, 1.0, k5, -2187.0 / 6784.0);
    sum = combine(sum, 1.0, k6, 11.0 / 84.0);
    let next = offset(y, sum, h);
    let k7 = derivative(next, s);

    var miss = combine(k1, 71.0 / 57600.0, k3, -71.0 / 16695.0);
    miss = combine(miss, 1.0, k4, 71.0 / 1920.0);
    miss = combine(miss, 1.0, k5, -17253.0 / 339200.0);
    miss = combine(miss, 1.0, k6, 22.0 / 525.0);
    miss = combine(miss, 1.0, k7, -1.0 / 40.0);
    let ex = abs(miss.x) * h / (1.0 + abs(y.x));
    let ep = abs(miss.p) * h / (1.0 + abs(y.p));
    let error = max(max(ex.x, max(ex.y, ex.z)), max(ep.x, max(ep.y, ep.z)));
    let scale = clamp(0.9 * pow(TOLERANCE / max(error, 1e-12), 0.2), 0.2, 4.0);
    if (error > TOLERANCE && h > 0.002) {
      h *= scale;
      continue;
    }

    let nextR = fields(next.x, s).r;
    let nextOutside = max(abs(next.x.z) - 2.0 * FLARE * nextR, max(layerIn - nextR, nextR - diskOuter));
    let velocity = normalize(k7.x);
    if (count < 3) {
      let boundary = mix(y.x, next.x, outside / (outside - nextOutside));
      if (!open && nextOutside < 0.0) {
        open = true;
        start = boundary;
        heading = velocity;
      } else if (open && nextOutside >= 0.0) {
        entry[count] = start;
        leave[count] = boundary;
        count++;
        open = false;
      } else if (open && dot(heading, velocity) < MAX_BEND) {
        entry[count] = start;
        leave[count] = next.x;
        count++;
        start = next.x;
        heading = velocity;
      }
    }

    before = y.x;
    beforeR = r;
    y = next;
    r = nextR;
    k1 = k7;
    outside = nextOutside;
    h *= scale;

    if (length(y.x) > escapeRadius && dot(y.x, k1.x) > 0.0) {
      result.sky = normalize(k1.x);
      result.escaped = 1.0;
      break;
    }
  }
  // A ray that never gets away ends at the horizon. Where it does so is where a white hole's light
  // comes out; the direction is kept in the place of the sky direction.
  // Taken exactly where the ray crosses it, or the steps it got there in would show as stripes.
  if (result.escaped < 0.5) {
    let part = clamp((beforeR - horizon) / max(beforeR - r, 1e-4), 0.0, 1.0);
    result.sky = normalize(mix(before, y.x, part));
  }
  if (open && count < 3) {
    entry[count] = start;
    leave[count] = y.x;
    count++;
  }
  result.count = f32(count);
  result.from0 = entry[0];
  result.to0 = leave[0];
  result.from1 = entry[1];
  result.to1 = leave[1];
  result.from2 = entry[2];
  result.to2 = leave[2];
  return result;
}
