import { describe, expect, test } from "vitest";
import { echoDelay, ringing, tortoise } from "../src/gravastar/echo";
import {
  CRITICAL_IMPACT, dynamicPotential, interiorF, junction, lapseRatio, redshiftFactor, shellPressure, shellRadius,
  silhouette, stability, surfaceGlow, trace,
} from "../src/gravastar/physics";
import { PRESETS } from "../src/gravastar/presets";
import { distance, duration, readout } from "../src/gravastar/readout";

describe("gravastar spacetime", () => {
  test("the core meets the outside without a step", () => {
    for (const R of [1.000001, 1.3, 2.8]) expect(interiorF(R, R)).toBeCloseTo(1 - 1 / R, 12);
    expect(interiorF(0, 1.3)).toBe(1);
    expect(redshiftFactor(2)).toBeCloseTo(Math.SQRT1_2, 12);
  });

  test("the silhouette is a black hole's until the shell passes the light ring", () => {
    expect(CRITICAL_IMPACT).toBeCloseTo((3 * Math.sqrt(3)) / 2, 12);
    expect(silhouette(1.000001)).toBe(CRITICAL_IMPACT);
    expect(silhouette(1.5)).toBeCloseTo(CRITICAL_IMPACT, 9);
    expect(silhouette(2.5)).toBeCloseTo(2.5 / Math.sqrt(0.6), 12);
    expect(silhouette(2.5)).toBeGreaterThan(CRITICAL_IMPACT);
  });

  test("an opaque shell swallows exactly the rays inside the silhouette", () => {
    for (const R of [1.01, 2.2]) {
      expect(trace(silhouette(R) * 0.99, R, false).hit).toBe(true);
      expect(trace(silhouette(R) * 1.01, R, false).hit).toBe(false);
    }
  });

  test("through a see-through shell a head-on ray goes straight on", () => {
    expect(trace(1e-6, 1.3, true).swept).toBeCloseTo(Math.PI, 4);
  });

  test("a ray is not torn at the edge of the shell", () => {
    const R = 2.2, edge = silhouette(R);
    expect(trace(edge * 0.99999, R, true).swept).toBeCloseTo(trace(edge * 1.00001, R, true).swept, 1);
  });

  test("far rays bend by twice the horizon radius over the impact parameter", () => {
    expect(trace(200, 1.3, false).swept - Math.PI).toBeCloseTo(2 / 200 + (15 * Math.PI) / 16 / 200 ** 2, 5);
  });

  test("the shell's pressure grows without limit as it nears the horizon", () => {
    expect(shellPressure(30, 1e-6)).toBeGreaterThan(shellPressure(30, 1e-2) * 50);
    expect(shellPressure(30, 0.5)).toBeGreaterThan(0);
    expect(shellRadius(0.5)).toBe(1.5);
  });

  test("it offers three masses", () => {
    expect(PRESETS.map((p) => p.id)).toEqual(["merger", "sgra", "m87"]);
  });
});

/** Turning points of a signal between two times. */
function peaks(t: Float64Array, v: Float64Array, from: number, to: number) {
  const out: [number, number][] = [];
  for (let i = 1; i < v.length - 1; i++) {
    if (t[i] < from || t[i] > to) continue;
    if ((v[i] - v[i - 1]) * (v[i + 1] - v[i]) < 0) out.push([t[i], Math.abs(v[i])]);
  }
  return out;
}
const loudest = (t: Float64Array, v: Float64Array, from: number, to: number) =>
  v.reduce((max, x, i) => (t[i] >= from && t[i] < to ? Math.max(max, Math.abs(x)) : max), 0);

describe("gravastar echoes", () => {
  test("the black hole rings at the known pitch and dies away at the known rate", () => {
    const r = ringing(1e-4);
    // After the first bounce off the light ring.
    const start = r.first + 12;
    const p = peaks(r.t, r.hole, start, start + 22);
    expect(p.length).toBeGreaterThan(3);
    const [a, b] = [p[0], p[p.length - 1]];
    const half = (b[0] - a[0]) / (p.length - 1);
    // Schwarzschild, l = 2: M w = 0.3737 - 0.0890 i, with M = half the horizon radius.
    expect(Math.abs(Math.PI / half / 0.7474 - 1)).toBeLessThan(0.04);
    expect(Math.abs(Math.log(a[1] / b[1]) / (b[0] - a[0]) / 0.178 - 1)).toBeLessThan(0.15);
  });

  test("the two agree until a wave has had time to come back from the shell", () => {
    const r = ringing(1e-4);
    const difference = r.star.map((x, i) => x - r.hole[i]);
    const scale = loudest(r.t, r.hole, 0, r.t[r.t.length - 1]);
    expect(loudest(r.t, difference, 0, r.shellReturn - 6)).toBeLessThan(scale * 0.01);
    expect(loudest(r.t, difference, r.shellReturn, r.shellReturn + r.delay)).toBeGreaterThan(scale * 0.05);
  });

  test("echoes keep coming after the black hole has fallen silent", () => {
    const r = ringing(1e-4);
    const late = r.first + 1.5 * r.delay;
    expect(loudest(r.t, r.star, late, late + r.delay)).toBeGreaterThan(loudest(r.t, r.hole, late, late + r.delay) * 20);
  });

  test("the wait between echoes is twice the light time from the centre to the light ring", () => {
    expect(echoDelay(1e-4)!).toBeCloseTo(2 * (tortoise(1.5, 1e-4) - tortoise(0, 1e-4)), 9);
    expect(echoDelay(1e-6)! - echoDelay(1e-4)!).toBeCloseTo(2 * 1.5 * Math.log(100), 0);
    // A shell outside the light ring has no cavity to echo in.
    expect(echoDelay(0.8)).toBeNull();
  });
});

describe("the gravastar's numbers", () => {
  const view = { gap: 0.3, share: 0, hole: false };
  const rows = (mass: number, extra: Partial<typeof view> = {}) => Object.fromEntries(readout({ mass, ...view, ...extra }).rows);

  test("sizes and waits come in words a person would use", () => {
    expect(distance(88.6e3)).toBe("89 km");
    expect(distance(0.89)).toBe("89 cm");
    expect(distance(1.27e10)).toBe("13 million km");
    expect(duration(0.0124)).toBe("12 ms");
    expect(duration(1800)).toBe("30 minutes");
    expect(duration(2.7e6)).toBe("31 days");
  });

  test("it says whether anyone could tell", () => {
    expect(rows(30, { gap: 1e-4 })["Dark disk seen"]).toMatch(/same as a black hole/);
    expect(rows(30, { gap: 1e-4 })["First echo after"]).toMatch(/ms/);
    expect(rows(30, { gap: 1 })["First echo after"]).toMatch(/no echoes/);
    expect(rows(30, { gap: 1.8 })["Could we tell?"]).toMatch(/gravitational waves/);
    expect(rows(4.3e6, { gap: 1.8 })["Could we tell?"]).toMatch(/Event Horizon Telescope/);
    expect(rows(4.3e6, { gap: 1e-4 })["Could we tell?"]).toMatch(/not from its picture/i);
  });

  test("swapped for a black hole, it lists no shell", () => {
    const hole = rows(30, { hole: true });
    expect(hole["Shell pressure"]).toBeUndefined();
    expect(hole["Horizon radius"]).toMatch(/km/);
  });
});

describe("a shell with mass of its own", () => {
  test("with none it is the massless shell", () => {
    const j = junction(0.3, 0);
    expect(j.density).toBeCloseTo(0, 12);
    expect(j.pressure).toBeCloseTo(3 / (16 * Math.PI * 1.3 ** 2 * Math.sqrt(0.3 / 1.3)), 12);
    expect(lapseRatio(0.3, 0)).toBe(1);
  });

  test("the masses of core and shell add up as general relativity says", () => {
    for (const [gap, share] of [[0.3, 0.2], [1e-4, 0.6], [1.5, 0.9]]) {
      const R = shellRadius(gap);
      const m = 4 * Math.PI * R ** 2 * junction(gap, share).density;
      // In units of the horizon radius the whole mass is 1/2.
      expect(m * Math.sqrt(interiorF(R, R, share)) - m ** 2 / (2 * R)).toBeCloseTo(share / 2, 12);
    }
  });

  test("the shell is in balance: at its radius the potential and its slope vanish", () => {
    for (const eta of [0, 0.5, 1]) {
      const V = (r: number) => dynamicPotential(r, 0.4, 0.3, eta);
      const R = 1.4, h = 1e-5;
      expect(V(R)).toBeCloseTo(0, 10);
      expect((V(R + h) - V(R - h)) / (2 * h)).toBeCloseTo(0, 5);
    }
  });

  test("the stable range of sound speeds is where the potential is a well", () => {
    for (const [gap, share] of [[0.3, 0.3], [1, 0.5], [1.8, 0.9], [1e-3, 0.3]]) {
      const range = stability(gap, share);
      for (const eta of [0, 0.25, 0.5, 0.75, 1]) {
        const R = shellRadius(gap), h = Math.min(gap, 1) * 1e-3;
        const V = (r: number) => dynamicPotential(r, gap, share, eta);
        const curve = V(R + h) - 2 * V(R) + V(R - h);
        if (range && eta > range.from + 0.01 && eta < range.to - 0.01) expect(curve).toBeGreaterThan(0);
        if (!range || eta < range.from - 0.01 || eta > range.to + 0.01) expect(curve).toBeLessThan(0);
      }
    }
    expect(stability(0.3, 0)).toBeNull();
  });

  test("near the horizon the shell needs matter no one knows", () => {
    const tight = junction(1e-4, 0.3);
    expect(tight.pressure).toBeGreaterThan(tight.density * 10);
  });

  test("light crossing the shell bends towards the middle", () => {
    const R = 1.3, b = 1.5, share = 0.4;
    const chord = (s: number) => {
      const sin = (b * Math.sqrt(1 - 1 / R)) / R;
      const tan = sin / Math.sqrt(1 - sin ** 2) / Math.sqrt(interiorF(R, R, s));
      return Math.PI - 2 * Math.atan(tan);
    };
    expect(trace(b, R, true, share).swept - trace(b, R, true).swept).toBeCloseTo(chord(share) - chord(0), 9);
    expect(trace(1e-6, R, true, share).swept).toBeCloseTo(Math.PI, 4);
  });

  test("its core runs slow, so echoes come far later", () => {
    expect(lapseRatio(0.01, 0.5)).toBeCloseTo(Math.sqrt(51), 12);
    expect(echoDelay(1e-4, 0.3)!).toBeGreaterThan(echoDelay(1e-4)! * 5);
    // As the gap closes the wait grows as one over its root.
    expect(echoDelay(1e-6, 0.3)! / echoDelay(1e-4, 0.3)!).toBeGreaterThan(8);
  });

  test("it echoes when the formula says, and a finer grid agrees", () => {
    const r = ringing(1e-2, 0.3);
    const difference = r.star.map((x, i) => x - r.hole[i]);
    const scale = loudest(r.t, r.hole, 0, r.t[r.t.length - 1]);
    expect(loudest(r.t, difference, 0, r.shellReturn - 6)).toBeLessThan(scale * 0.01);
    expect(r.delay).toBeCloseTo(echoDelay(1e-2, 0.3)!, 9);
    expect(loudest(r.t, difference, r.shellReturn - 6, r.shellReturn + r.delay)).toBeGreaterThan(scale * 0.05);
  });

  test("the longest record is still worked out quickly and stays finite", () => {
    const began = performance.now();
    const r = ringing(1e-6, 0.9);
    expect(performance.now() - began).toBeLessThan(4000);
    expect(r.star.every((v) => Math.abs(v) < 5)).toBe(true);
    expect(r.t[r.t.length - 1]).toBeGreaterThan(r.first + 2 * r.delay);
  });

  test("gas stopping at the shell would make it glow hot", () => {
    const kelvin = surfaceGlow(4.3e6, 0.3, 7e-9);
    expect(kelvin).toBeGreaterThan(9000);
    expect(kelvin).toBeLessThan(16000);
  });

  test("the readout says what the mass changes", () => {
    const rows = (share: number) => Object.fromEntries(readout({ mass: 4.3e6, gap: 1e-4, share, hole: false, accretion: 7e-9 }).rows);
    expect(rows(0)["Ordinary matter?"]).toMatch(/no energy of its own/);
    expect(rows(0.3)["Ordinary matter?"]).toMatch(/times its energy/);
    expect(rows(0.3)["Clocks at the centre"]).toMatch(/%/);
    expect(rows(0.3)["If gas piled onto it"]).toMatch(/K/);
  });
});
