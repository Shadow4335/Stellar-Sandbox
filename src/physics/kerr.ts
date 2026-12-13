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
  /** Allowed error per step. */
  tolerance?: number;
}

/** A stretch of the ray inside the disk layer, nearest the camera first. */
export interface Segment {
  from: Vec3;
  to: Vec3;
}

export interface TraceResult {
  outcome: "captured" | "escaped";
  hits: Hit[];
  direction: Vec3;
  path: Vec3[];
  segments: Segment[];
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
export function fields([x, y, z]: Vec3, s: number) {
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

/** The disk layer is |z| < 2H with H = DISK_FLARE * r. */
export const DISK_FLARE = 0.02;
const MAX_SEGMENTS = 3;
const MAX_BEND = Math.cos(0.35);

// Dormand-Prince 5(4) tableau.
const STAGES = [
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const ERROR = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

type State = number[]; // x, y, z, px, py, pz

const rate = (y: State, s: number): State => {
  const [dx, dp] = derivative([y[0], y[1], y[2]], [y[3], y[4], y[5]], s);
  return [...dx, ...dp];
};

export function traceRay(pos: Vec3, dir: Vec3, a: number, opts: TraceOptions = {}): TraceResult {
  const { x, p } = initRay(pos, dir, a);
  return traceState(x, p, a, opts);
}

/** Follows a backward ray from position x with momentum p (p_t = -1). */
export function traceState(x: Vec3, p: Vec3, a: number, opts: TraceOptions = {}): TraceResult {
  const { diskOuter = 20, maxSteps = 4000, recordPath = false, tolerance = 1e-8 } = opts;
  const s = -a;
  const lambda = -(x[0] * p[1] - x[1] * p[0]);
  const rPlus = horizonRadius(a);
  const rIn = iscoRadius(a);
  const layerIn = 1.1 * rPlus;
  const escape = Math.max(100, Math.hypot(...x) + 10);
  const hits: Hit[] = [];
  const segments: Segment[] = [];
  const path: Vec3[] = recordPath ? [[...x]] : [];
  let maxDrift = 0;
  let outcome: TraceResult["outcome"] = "captured";

  /** Negative inside the disk layer. */
  const depth = (q: State, r: number) =>
    Math.max(Math.abs(q[2]) - 2 * DISK_FLARE * r, layerIn - r, r - diskOuter);

  let y: State = [...x, ...p];
  let r = ksRadius(x, s);
  let k1 = rate(y, s);
  let outside = depth(y, r);
  let open: { from: Vec3; velocity: Vec3 } | null = null;
  const velocityOf = (k: State): Vec3 => {
    const len = Math.hypot(k[0], k[1], k[2]);
    return [k[0] / len, k[1] / len, k[2] / len];
  };
  if (outside < 0) open = { from: [...x], velocity: velocityOf(k1) };
  let h = 0.1;

  for (let step = 0; step < maxSteps; step++) {
    if (r < 1.02 * rPlus) break;
    // Never step over the disk layer, and never so far that the chord misrepresents the path.
    let limit = 0.25 * r;
    if (r < diskOuter * 1.2) limit = Math.min(limit, Math.max(0.5 * Math.abs(y[2]), DISK_FLARE * r));
    h = Math.min(h, limit);

    const k: State[] = [k1];
    let next: State = y;
    for (const row of STAGES) {
      next = y.map((v, i) => v + h * row.reduce((sum, c, j) => sum + c * k[j][i], 0));
      k.push(rate(next, s));
    }
    let error = 0;
    for (let i = 0; i < 6; i++) {
      const e = h * ERROR.reduce((sum, c, j) => sum + c * k[j][i], 0);
      error = Math.max(error, Math.abs(e) / (1 + Math.abs(y[i])));
    }
    const scale = Math.min(4, Math.max(0.2, 0.9 * (tolerance / Math.max(error, 1e-30)) ** 0.2));
    if (error > tolerance && h > 1e-4) {
      h *= scale;
      continue;
    }

    const nextR = ksRadius([next[0], next[1], next[2]], s);
    const mix = (t: number): Vec3 => [0, 1, 2].map((i) => y[i] + (next[i] - y[i]) * t) as Vec3;

    if (hits.length < 2 && y[2] * next[2] < 0) {
      const cross = mix(y[2] / (y[2] - next[2]));
      const rc = ksRadius(cross, s);
      if (rc >= rIn && rc <= diskOuter) {
        hits.push({ r: rc, phi: Math.atan2(cross[1], cross[0]), g: redshift(rc, a, lambda) });
      }
    }

    const nextOutside = depth(next, nextR);
    const velocity = velocityOf(k[6]);
    if (segments.length < MAX_SEGMENTS) {
      const boundary = () => mix(outside / (outside - nextOutside));
      if (!open && nextOutside < 0) {
        open = { from: boundary(), velocity };
      } else if (open && nextOutside >= 0) {
        segments.push({ from: open.from, to: boundary() });
        open = null;
      } else if (open && open.velocity[0] * velocity[0] + open.velocity[1] * velocity[1] + open.velocity[2] * velocity[2] < MAX_BEND) {
        // The path has curved too far for one chord: close it here and start another.
        segments.push({ from: open.from, to: mix(1) });
        open = { from: mix(1), velocity };
      }
    }

    y = next;
    r = nextR;
    k1 = k[6]; // first same as last
    outside = nextOutside;
    h *= scale;

    if (recordPath) {
      path.push([y[0], y[1], y[2]]);
      maxDrift = Math.max(maxDrift, Math.abs(hamiltonian([y[0], y[1], y[2]], [y[3], y[4], y[5]], a)));
    }
    if (Math.hypot(y[0], y[1], y[2]) > escape && y[0] * k1[0] + y[1] * k1[1] + y[2] * k1[2] > 0) {
      outcome = "escaped";
      break;
    }
  }
  if (open && segments.length < MAX_SEGMENTS) segments.push({ from: open.from, to: [y[0], y[1], y[2]] });

  return { outcome, hits, segments, direction: velocityOf(k1), path, maxDrift };
}
