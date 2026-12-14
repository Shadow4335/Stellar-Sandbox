/**
 * The asteroid and Kuiper belts: thousands of bodies, each on its own orbit round the Sun. Their
 * arrangement follows the real one: the gaps Jupiter clears, its Trojans and Hildas, and the
 * objects Neptune holds in step. small.wgsl reads the same numbers and mirrors smallPosition.
 */
import type { Vec3 } from "../physics/kerr";
import { body } from "./bodies";
import { SUN_GM } from "./rogue";

const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;

const planet = (name: string) => {
  const [[a, , , L], [, , , rate]] = body(name).elements!;
  return { a, L: L * DEG, n: (rate * DEG) / 36525 };
};
export const JUPITER = planet("Jupiter");
export const NEPTUNE = planet("Neptune");

export const KINDS = ["main", "hilda", "trojan", "plutino", "classical", "twotino", "scattered"] as const;
export type Kind = (typeof KINDS)[number];

/** Floats per body, in the order of the fields of `Small`. */
export const STRIDE = 12;

export interface Small {
  a: number;
  e: number;
  inc: number;
  node: number;
  peri: number;
  /** Mean anomaly at J2000. */
  anomaly: number;
  /** Mean motion, radians a day. */
  n: number;
  size: number;
  kind: Kind;
  /** A slow swing to either side, for Trojans: size and speed (radians, radians a day) and phase. */
  swing: number;
  swingRate: number;
  phase: number;
}

/** A Trojan takes about 150 years to swing round its point and back. */
const TROJAN_SWING = TAU / (148 * 365.25);

export function generateBelts(): Float32Array<ArrayBuffer> {
  let seed = 20261214;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const between = (lo: number, hi: number) => lo + (hi - lo) * random();
  /** Spread like the tilts and eccentricities of small bodies: mostly near `typical`. */
  const rayleigh = (typical: number, most: number) => Math.min(typical * Math.sqrt(-2 * Math.log(random())), most);
  const rows: number[] = [];

  function add(kind: Kind, a: number, e: number, incline: number, longitude: number, peri: number, more: {
    n?: number; swing?: number; swingRate?: number;
  } = {}) {
    const node = between(0, TAU);
    rows.push(
      a, e, incline * DEG, node, peri - node, longitude - peri, more.n ?? Math.sqrt(SUN_GM / a ** 3),
      // Many small ones, few large.
      0.4 + 2.6 * random() ** 7,
      KINDS.indexOf(kind), more.swing ?? 0, more.swingRate ?? 0, between(0, TAU),
    );
  }

  // Jupiter has swept clear the distances whose periods fit simply into its own.
  const gaps: [number, number][] = [[2.065, 0.025], [2.502, 0.045], [2.825, 0.035], [2.958, 0.022], [3.278, 0.055]];
  for (let made = 0; made < 12_000; ) {
    const a = between(2.08, 3.33);
    if (gaps.some(([at, half]) => Math.abs(a - at) < half && random() > 0.02)) continue;
    // Denser through the middle.
    if (random() > 0.45 + 0.55 * Math.sin((Math.PI * (a - 2.05)) / 1.32)) continue;
    add("main", a, rayleigh(0.09, 0.28), rayleigh(6, 28), between(0, TAU), between(0, TAU));
    made++;
  }

  // Hildas go round three times to Jupiter's two, timed so that they are farthest out, or nearest
  // Jupiter's distance, only when Jupiter is elsewhere. Together they make a slowly turning triangle.
  for (let i = 0; i < 900; i++) {
    const peri = between(0, TAU);
    const longitude = (3 * JUPITER.L - peri + between(-0.5, 0.5) + TAU * (i % 2)) / 2;
    add("hilda", 3.97 + between(-0.012, 0.012), between(0.12, 0.24), rayleigh(5, 16), longitude, peri, { n: 1.5 * JUPITER.n });
  }

  // Trojans share Jupiter's orbit, gathered 60 degrees ahead of it and behind.
  for (let i = 0; i < 2200; i++) {
    const side = i % 5 < 3 ? 1 : -1;
    add("trojan", JUPITER.a + between(-0.08, 0.08), rayleigh(0.05, 0.12), rayleigh(10, 30),
      JUPITER.L + (side * TAU) / 6 + between(-0.12, 0.12), between(0, TAU),
      { n: JUPITER.n, swing: rayleigh(0.12, 0.3), swingRate: TROJAN_SWING });
  }

  // Plutinos go round twice to Neptune's three, so even those that cross its orbit never meet it.
  for (let i = 0; i < 1500; i++) {
    const peri = between(0, TAU);
    const longitude = (Math.PI + between(-0.9, 0.9) + 2 * NEPTUNE.L + peri + TAU * (i % 3)) / 3;
    add("plutino", 39.4 + between(-0.2, 0.2), between(0.1, 0.27), rayleigh(10, 30), longitude, peri,
      { n: (2 / 3) * NEPTUNE.n });
  }

  // The Kuiper belt proper: a flat, calm ring with a puffier one through it.
  for (let i = 0; i < 6000; i++) {
    const calm = random() < 0.55;
    add("classical", calm ? between(42.4, 45.5) : between(41, 47), rayleigh(calm ? 0.045 : 0.08, 0.13),
      calm ? rayleigh(2, 6) : rayleigh(12, 35), between(0, TAU), between(0, TAU));
  }
  // Those that take exactly two of Neptune's years.
  for (let i = 0; i < 250; i++) {
    add("twotino", 47.8 + between(-0.2, 0.2), between(0.1, 0.25), rayleigh(8, 25), between(0, TAU), between(0, TAU),
      { n: 0.5 * NEPTUNE.n });
  }
  // Flung outwards by Neptune, on long, tilted loops.
  for (let i = 0; i < 900; i++) {
    const near = between(33, 39);
    const a = between(50, 100);
    add("scattered", a, 1 - near / a, rayleigh(14, 40), between(0, TAU), between(0, TAU));
  }
  return new Float32Array(rows);
}

export function unpack(data: Float32Array): Small[] {
  return Array.from({ length: data.length / STRIDE }, (_, i) => {
    const [a, e, inc, node, peri, anomaly, n, size, kind, swing, swingRate, phase] = data.subarray(i * STRIDE);
    return { a, e, inc, node, peri, anomaly, n, size, kind: KINDS[kind], swing, swingRate, phase };
  });
}

/** A big main-belt rock, lying near the planets' plane, with plenty of neighbours. */
export const rockToRide = (all: readonly Small[]) =>
  all.find((p) => p.kind === "main" && p.size > 1.5 && p.a > 2.6 && p.a < 2.75 && p.inc < 0.03 && p.e < 0.08)!;

/** Heliocentric position in AU. */
export function smallPosition(p: Small, days: number): Vec3 {
  const M = p.anomaly + p.n * days + p.swing * Math.sin(p.swingRate * days + p.phase);
  let E = M;
  for (let i = 0; i < 8; i++) E -= (E - p.e * Math.sin(E) - M) / (1 - p.e * Math.cos(E));
  const [cw, sw, cn, sn, ci, si] = [
    Math.cos(p.peri), Math.sin(p.peri), Math.cos(p.node), Math.sin(p.node), Math.cos(p.inc), Math.sin(p.inc),
  ];
  const x = p.a * (Math.cos(E) - p.e), y = p.a * Math.sqrt(1 - p.e * p.e) * Math.sin(E);
  return [
    x * (cw * cn - sw * sn * ci) - y * (sw * cn + cw * sn * ci),
    x * (cw * sn + sw * cn * ci) - y * (sw * sn - cw * cn * ci),
    x * sw * si + y * cw * si,
  ];
}
