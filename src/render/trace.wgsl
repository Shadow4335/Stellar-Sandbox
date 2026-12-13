// Kerr light rays in Cartesian Kerr-Schild coordinates. Mirrors src/physics/kerr.ts.
// M = 1, spin along +z. `s` is the integration spin, the negative of the hole's spin.

export struct Trace {
  hit1: vec4f,
  hit2: vec4f,
  sky: vec4f,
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

const MAX_STEPS: i32 = 500;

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

fn advance(state: State, rate: State, h: f32) -> State {
  return State(state.x + rate.x * h, state.p + rate.p * h);
}

fn redshift(r: f32, a: f32, lambda: f32) -> f32 {
  let omega = 1.0 / (r * sqrt(r) + a);
  let gtt = -(1.0 - 2.0 / r);
  let gtf = -2.0 * a / r;
  let gff = r * r + a * a + 2.0 * a * a / r;
  let ut = 1.0 / sqrt(max(-(gtt + 2.0 * gtf * omega + gff * omega * omega), 1e-4));
  return 1.0 / (ut * max(1.0 - omega * lambda, 1e-3));
}

export fn traceRay(
  position: vec3f, direction: vec3f, spin: f32, isco: f32, rPlus: f32, diskOuter: f32,
) -> Trace {
  let s = -spin;
  let start = fields(position, s);
  let along = dot(start.l, direction);
  let q = 1.0 - start.f * along * along;
  let speed = (start.f * along + sqrt(start.f * start.f * along * along + q * (1.0 + start.f))) / q;
  var state = State(position, direction * speed);
  let lambda = -(state.x.x * state.p.y - state.x.y * state.p.x);
  let escapeRadius = max(100.0, length(position) + 10.0);

  var result = Trace(vec4f(0.0), vec4f(0.0), vec4f(0.0));
  var hits = 0;
  var velocity = direction;

  for (var i = 0; i < MAX_STEPS; i++) {
    let r = fields(state.x, s).r;
    if (r < 1.02 * rPlus) {
      break;
    }
    let h = min(max(0.08 * (r - 0.9 * rPlus), 0.005), 0.08 * r);

    let k1 = derivative(state, s);
    let k2 = derivative(advance(state, k1, 0.5 * h), s);
    let k3 = derivative(advance(state, k2, 0.5 * h), s);
    let k4 = derivative(advance(state, k3, h), s);
    let next = State(
      state.x + (k1.x + 2.0 * k2.x + 2.0 * k3.x + k4.x) * (h / 6.0),
      state.p + (k1.p + 2.0 * k2.p + 2.0 * k3.p + k4.p) * (h / 6.0),
    );
    velocity = k4.x;

    if (hits < 2 && state.x.z * next.x.z < 0.0) {
      let t = state.x.z / (state.x.z - next.x.z);
      var crossing = mix(state.x, next.x, t);
      crossing.z = 0.0;
      let rc = fields(crossing, s).r;
      if (rc >= isco && rc <= diskOuter) {
        let hit = vec4f(rc, atan2(crossing.y, crossing.x), redshift(rc, spin, lambda), 1.0);
        if (hits == 0) {
          result.hit1 = hit;
        } else {
          result.hit2 = hit;
        }
        hits += 1;
      }
    }
    state = next;

    if (length(state.x) > escapeRadius && dot(state.x, velocity) > 0.0) {
      result.sky = vec4f(normalize(velocity), 1.0);
      break;
    }
  }
  return result;
}
