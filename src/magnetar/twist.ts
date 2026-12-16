/**
 * The twisted dipole of Thompson, Lyutikov and Kulkarni (2002): a force-free field that keeps its shape at
 * every radius, B falling as r^-(2+p). Its angular part F(mu), with mu = cos(colatitude), obeys
 *
 *     (1 - mu²) F'' + p(p+1) F + C F^(1+2/p) = 0,   F(1) = 0,  F'(1) = -2,  F'(0) = 0
 *
 * and B_phi / B_theta = sqrt(C / p(p+1)) F^(1/p). At p = 1, C = 0 and F = 1 - mu²: the plain dipole.
 */
/** Enough for the boundary conditions to hold to four figures, and quick enough to follow a slider. */
const STEPS = 400;

export interface Twisted {
  p: number;
  c: number;
  /** F at evenly spaced mu from 0 (equator) to 1 (pole). */
  f: number[];
  /** F' at the equator, which symmetry wants to be zero. */
  slope: number;
}

/** Integrates from the pole, where x = 1 - mu is 0, to the equator, for a trial C. */
function shoot(p: number, c: number) {
  const power = 1 + 2 / p;
  const second = (x: number, g: number) => {
    // At the pole itself the equation is 0/0; its limit is -p(p+1).
    if (x === 0) return -p * (p + 1);
    const held = Math.max(g, 0);
    return -(p * (p + 1) * g + c * held ** power) / (x * (2 - x));
  };
  const h = 1 / STEPS;
  const g = [0];
  // dG/dx, with G(x) = F(1 - x).
  let d = 2, y = 0;
  for (let i = 0; i < STEPS; i++) {
    const x = i * h;
    const a1 = second(x, y), v1 = d;
    const a2 = second(x + h / 2, y + (h / 2) * v1), v2 = d + (h / 2) * a1;
    const a3 = second(x + h / 2, y + (h / 2) * v2), v3 = d + (h / 2) * a2;
    const a4 = second(x + h, y + h * v3), v4 = d + h * a3;
    y += (h / 6) * (v1 + 2 * v2 + 2 * v3 + v4);
    d += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
    g.push(y);
  }
  return { g, slope: -d };
}

/** Finds the C that makes the field symmetric about the equator. */
export function solve(p: number): Twisted {
  let low = 0, high = 1;
  // More C bends F over sooner. Widen until the equator is overshot, then halve.
  while (shoot(p, high).slope < 0 && high < 1000) high *= 2;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (shoot(p, mid).slope < 0) low = mid;
    else high = mid;
  }
  const c = p >= 1 ? 0 : (low + high) / 2;
  const { g, slope } = shoot(p, c);
  return { p, c, f: g.reverse(), slope };
}

/** B_phi / B_theta where the angular part is f. */
const lean = (s: Twisted, f: number) => Math.sqrt(s.c / (s.p * (s.p + 1))) * Math.max(f, 0) ** (1 / s.p);

/** How far round a field line has turned by each mu, counting from the equator. */
function turns(s: Twisted): number[] {
  const n = s.f.length - 1;
  const rate = (i: number) => (i === n ? 0 : lean(s, s.f[i]) / (1 - (i / n) ** 2));
  const out = [0];
  for (let i = 1; i <= n; i++) out.push(out[i - 1] + (rate(i - 1) + rate(i)) / (2 * n));
  return out;
}

/** The angle between a line's two ends, for a line leaving close to the pole. */
export const twistOf = (s: Twisted) => 2 * turns(s).at(-1)!;

const found = new Map<number, number>();
/** The radial power whose field is twisted by this much, in radians. */
export function powerFor(twist: number): number {
  if (twist <= 0) return 1;
  const key = Math.round(twist * 1000);
  let p = found.get(key);
  if (p === undefined) {
    let low = 0.15, high = 1;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      if (twistOf(solve(mid)) > twist) low = mid;
      else high = mid;
    }
    p = (low + high) / 2;
    found.set(key, p);
  }
  return p;
}

/**
 * The field as the shaders read it, at `size` values of mu from equator to pole: how far out a line is, as a
 * share of where it crosses the equator; how far round it has turned from there; and its lean B_phi / B_theta.
 */
export function fieldTable(twist: number, size: number) {
  const p = powerFor(twist);
  const s = solve(p);
  const turned = turns(s);
  const n = s.f.length - 1;
  const values = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) {
    const at = (i / (size - 1)) * n;
    const j = Math.min(Math.floor(at), n - 1), k = at - j;
    const mix = (list: number[]) => list[j] + (list[j + 1] - list[j]) * k;
    const f = Math.max(mix(s.f), 0);
    values.set([(f / s.f[0]) ** (1 / p), mix(turned), lean(s, f), 0], i * 4);
  }
  return { p, values };
}
