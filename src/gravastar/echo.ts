/**
 * Axial gravitational waves (l = 2) from a struck gravastar, beside those from a black hole of the same mass.
 * In the tortoise coordinate x the wave obeys ψ_tt = ψ_xx - Vψ, with Regge-Wheeler's potential outside,
 * V = f (6/r² - 3/r³). In the de Sitter core time runs `a` = lapseRatio times slower than outside, so x there
 * is stretched by a and V = 6f/(a r)². The two faces of the shell must agree on the metric: with u = ψ/a
 * inside, u is continuous and its slope jumps by (a - 1) f/R times u, a spike in the potential. With no mass
 * in the shell a is 1 and there is no spike. Units: horizon radius and its light-crossing time.
 */
import { interiorF, lapseRatio, LIGHT_RING, shellRadius } from "./physics";

/** x at radius r for a shell `gap` outside the horizon radius; 0 at the centre. */
export function tortoise(r: number, gap: number, share = 0): number {
  const R = shellRadius(gap);
  const L = Math.sqrt(R ** 3 / (1 - share));
  const a = lapseRatio(gap, share);
  if (r <= R) return a * L * Math.atanh(r / L);
  return a * L * Math.atanh(R / L) + (r - R) + Math.log((r - 1) / gap);
}

/** How long a wave takes from the light ring to the centre and back, or nothing if there is no such cavity. */
export function echoDelay(gap: number, share = 0): number | null {
  if (shellRadius(gap) >= LIGHT_RING) return null;
  return 2 * (tortoise(LIGHT_RING, gap, share) - tortoise(0, gap, share));
}

/** The radius at x outside the shell, from r + ln(r - 1) = y. */
function outsideRadius(y: number): number {
  // Solved in s = ln(r - 1), which stays accurate right down to the horizon radius.
  let s = y > 2 ? Math.log(y - 1) : y - 1;
  for (let i = 0; i < 30; i++) {
    const e = Math.exp(s);
    const step = (1 + e + s - y) / (e + 1);
    s -= step;
    if (Math.abs(step) < 1e-12) break;
  }
  return 1 + Math.exp(s);
}

const outsidePotential = (r: number) => (1 - 1 / r) * (6 / r ** 2 - 3 / r ** 3);

export interface Ringing {
  /** Times at the detector, and what it records from the gravastar and from the black hole. */
  t: Float64Array;
  star: Float64Array;
  hole: Float64Array;
  /** When the first bounce off the light ring arrives. */
  first: number;
  /** When a wave that reached the shell can first be back. */
  shellReturn: number;
  /** The wait between echoes; for a shell outside the light ring, the time across the core and back. */
  delay: number;
}

const WIDTH = 2;
/** The finest grid step, and the most steps in time a record is worked out in. */
const FINE = 0.1;
const MOST_STEPS = 8000;

export function ringing(gap: number, share = 0): Ringing {
  const R = shellRadius(gap);
  const a = lapseRatio(gap, share);
  const L = Math.sqrt(R ** 3 / (1 - share));
  const shellX = tortoise(R, gap, share);
  const ringX = tortoise(Math.max(LIGHT_RING, R), gap, share);
  const delay = 2 * ringX;
  const start = ringX + 12, detector = ringX + 30;
  const first = start - ringX + (detector - ringX);
  // Four echoes' worth, or two when the waits are very long.
  const duration = first + (delay > 200 ? 2.3 : 4) * delay + 20;
  const h = Math.max(FINE, duration / MOST_STEPS);
  const steps = Math.ceil(duration / h);

  /** Runs the wave on a grid from `left`, held at zero at both ends, and records it at the detector. */
  function run(left: number, potential: (x: number) => number, spike = 0) {
    // Far enough that nothing bounced off the outer end gets back in time.
    const right = detector + duration / 2 + 10;
    const n = Math.ceil((right - left) / h);
    const V = new Float64Array(n);
    for (let i = 1; i < n; i++) V[i] = potential(left + i * h);
    if (spike) {
      const at = (shellX - left) / h, i = Math.floor(at);
      V[i] += (spike / h) * (1 - (at - i));
      V[i + 1] += (spike / h) * (at - i);
    }
    // Stepping time as far as space carries a free wave exactly; dividing by the potential keeps it steady.
    const damp = V.map((v) => 1 / (1 + (h * h * v) / 2));
    let past = new Float64Array(n), now = new Float64Array(n), next = new Float64Array(n);
    // An inward-moving pulse: ψ(x, t) = pulse(x + t).
    const pulse = (x: number) => Math.exp(-((x - start) ** 2) / (2 * WIDTH ** 2));
    for (let i = 1; i < n - 1; i++) {
      now[i] = pulse(left + i * h);
      past[i] = pulse(left + i * h - h);
    }
    const at = Math.round((detector - left) / h);
    const record = new Float64Array(steps);
    for (let s = 0; s < steps; s++) {
      record[s] = now[at];
      for (let i = 1; i < n - 1; i++) next[i] = (now[i + 1] + now[i - 1]) * damp[i] - past[i];
      [past, now, next] = [now, next, past];
    }
    return record;
  }

  const shellY = R + Math.log(gap);
  const outside = (x: number) => outsidePotential(outsideRadius(x - shellX + shellY));
  const star = run(0, (x) => {
    if (x >= shellX) return outside(x);
    const r = L * Math.tanh(x / (a * L));
    return (interiorF(r, R, share) * 6) / (a * r) ** 2;
  }, ((a - 1) * gap) / R ** 2);
  // The black hole's grid runs on inwards, far enough that its end is never heard from.
  const hole = run(-Math.ceil((duration / 2 + 40 - ringX) / h) * h, outside);

  const t = Float64Array.from({ length: steps }, (_, i) => i * h);
  return { t, star, hole, first, shellReturn: start - shellX + (detector - shellX), delay };
}
