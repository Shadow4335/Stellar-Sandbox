// Kerr light rays in Cartesian Kerr-Schild coordinates. G = c = M = 1, spin along +z,
// disk in z = 0. This is the reference implementation; src/render/trace.wgsl mirrors it.

export type Vec3 = [number, number, number];

export interface Hit {
  r: number;
  phi: number;
  g: number;
}

export interface TraceOptions {
  diskOuter?: number;
  maxSteps?: number;
  recordPath?: boolean;
}

export interface TraceResult {
  outcome: "captured" | "escaped";
  hits: Hit[];
  direction: Vec3;
  path: Vec3[];
  /** Largest |H| seen; only tracked with recordPath. */
  maxDrift: number;
}

export const horizonRadius = (a: number) => 1 + Math.sqrt(1 - a * a);

export function iscoRadius(a: number): number {
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  return 3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
}

export function ksRadius([x, y, z]: Vec3, a: number): number {
  const b = x * x + y * y + z * z - a * a;
  return Math.sqrt(0.5 * (b + Math.sqrt(b * b + 4 * a * a * z * z)));
}

/** Metric terms at x, with spin s. */
function fields([x, y, z]: Vec3, s: number) {
  const r = ksRadius([x, y, z], s);
  const D = r ** 4 + s * s * z * z;
  const A = r * r + s * s;
  return {
    r,
    D,
    A,
    f: (2 * r ** 3) / D,
    l: [(r * x + s * y) / A, (r * y - s * x) / A, z / r] as Vec3,
  };
}

/** dx/dλ and dp/dλ for a photon with p_t = -1. */
function derivative(pos: Vec3, p: Vec3, s: number): [Vec3, Vec3] {
  const [x, y, z] = pos;
  const [px, py, pz] = p;
  const { r, D, A, f, l } = fields(pos, s);
  const k = 1 + l[0] * px + l[1] * py + l[2] * pz;

  const dr: Vec3 = [(x * r ** 3) / D, (y * r ** 3) / D, (z * r * A) / D];
  const N = r * (x * px + y * py) + s * (y * px - x * py);
  const xp = x * px + y * py;
  const dN: Vec3 = [dr[0] * xp + r * px - s * py, dr[1] * xp + r * py + s * px, dr[2] * xp];

  const dp: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const dD = 4 * r ** 3 * dr[i] + (i === 2 ? 2 * s * s * z : 0);
    const df = (6 * r * r * dr[i]) / D - (2 * r ** 3 * dD) / (D * D);
    const dlp =
      dN[i] / A - (2 * r * N * dr[i]) / (A * A) + (i === 2 ? pz / r : 0) - (z * pz * dr[i]) / (r * r);
    dp[i] = 0.5 * df * k * k + f * k * dlp;
  }
  return [[px - f * k * l[0], py - f * k * l[1], pz - f * k * l[2]], dp];
}

export function hamiltonian(x: Vec3, p: Vec3, a: number): number {
  const { f, l } = fields(x, -a);
  const k = 1 + l[0] * p[0] + l[1] * p[1] + l[2] * p[2];
  return 0.5 * (-1 + p[0] ** 2 + p[1] ** 2 + p[2] ** 2) - 0.5 * f * k * k;
}

/**
 * Backward ray from a camera at pos looking along dir. A backward ray in spin a is a
 * forward ray in spin -a, which stays regular at the horizon.
 */
export function initRay(pos: Vec3, dir: Vec3, a: number): { x: Vec3; p: Vec3 } {
  const len = Math.hypot(...dir);
  const n: Vec3 = [dir[0] / len, dir[1] / len, dir[2] / len];
  const { f, l } = fields(pos, -a);
  const m = l[0] * n[0] + l[1] * n[1] + l[2] * n[2];
  const q = 1 - f * m * m;
  const k = (f * m + Math.sqrt(f * f * m * m + q * (1 + f))) / q;
  return { x: [...pos], p: [n[0] * k, n[1] * k, n[2] * k] };
}

/** Observed/emitted frequency for gas on a prograde circular orbit, photon L_z/E = lambda. */
export function redshift(r: number, a: number, lambda: number): number {
  const omega = 1 / (r ** 1.5 + a);
  const gtt = -(1 - 2 / r);
  const gtf = (-2 * a) / r;
  const gff = r * r + a * a + (2 * a * a) / r;
  const ut = 1 / Math.sqrt(-(gtt + 2 * gtf * omega + gff * omega * omega));
  return 1 / (ut * (1 - omega * lambda));
}

const add = (a: Vec3, b: Vec3, h: number): Vec3 => [a[0] + b[0] * h, a[1] + b[1] * h, a[2] + b[2] * h];

export function traceRay(pos: Vec3, dir: Vec3, a: number, opts: TraceOptions = {}): TraceResult {
  const { diskOuter = 20, maxSteps = 2000, recordPath = false } = opts;
  const s = -a;
  let { x, p } = initRay(pos, dir, a);
  const lambda = -(x[0] * p[1] - x[1] * p[0]);
  const rPlus = horizonRadius(a);
  const rIn = iscoRadius(a);
  const escape = Math.max(100, Math.hypot(...pos) + 10);
  const hits: Hit[] = [];
  const path: Vec3[] = recordPath ? [[...x]] : [];
  let maxDrift = 0;
  let outcome: TraceResult["outcome"] = "captured";
  let velocity: Vec3 = dir;

  for (let step = 0; step < maxSteps; step++) {
    const r = ksRadius(x, s);
    if (r < 1.02 * rPlus) break;
    const h = Math.min(Math.max(0.08 * (r - 0.9 * rPlus), 0.005), 0.08 * r);

    const [k1x, k1p] = derivative(x, p, s);
    const [k2x, k2p] = derivative(add(x, k1x, h / 2), add(p, k1p, h / 2), s);
    const [k3x, k3p] = derivative(add(x, k2x, h / 2), add(p, k2p, h / 2), s);
    const [k4x, k4p] = derivative(add(x, k3x, h), add(p, k3p, h), s);
    const next: Vec3 = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      next[i] = x[i] + (h / 6) * (k1x[i] + 2 * k2x[i] + 2 * k3x[i] + k4x[i]);
      p[i] += (h / 6) * (k1p[i] + 2 * k2p[i] + 2 * k3p[i] + k4p[i]);
    }
    velocity = k4x;

    if (hits.length < 2 && x[2] * next[2] < 0) {
      const t = x[2] / (x[2] - next[2]);
      const cross: Vec3 = [x[0] + (next[0] - x[0]) * t, x[1] + (next[1] - x[1]) * t, 0];
      const rc = ksRadius(cross, s);
      if (rc >= rIn && rc <= diskOuter) {
        hits.push({ r: rc, phi: Math.atan2(cross[1], cross[0]), g: redshift(rc, a, lambda) });
      }
    }
    x = next;

    if (recordPath) {
      path.push([...x]);
      maxDrift = Math.max(maxDrift, Math.abs(hamiltonian(x, p, a)));
    }
    if (Math.hypot(...x) > escape && x[0] * velocity[0] + x[1] * velocity[1] + x[2] * velocity[2] > 0) {
      outcome = "escaped";
      break;
    }
  }

  const len = Math.hypot(...velocity);
  return {
    outcome,
    hits,
    direction: [velocity[0] / len, velocity[1] / len, velocity[2] / len],
    path,
    maxDrift,
  };
}
