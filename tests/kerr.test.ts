import { describe, expect, test } from "vitest";
import {
  hamiltonian, horizonRadius, initRay, iscoRadius, redshift, traceRay, type Vec3,
} from "../src/physics/kerr";

/** Physical impact parameter of the backward ray initRay builds. */
const lambdaOf = (pos: Vec3, dir: Vec3, a: number) => {
  const { x, p } = initRay(pos, dir, a);
  return -(x[0] * p[1] - x[1] * p[0]);
};

/** Equatorial ray from (60,0,0) aimed so its impact parameter is exactly b. */
function aimed(b: number, a: number): [Vec3, Vec3, number] {
  const pos: Vec3 = [60, 0, 0];
  const dirAt = (t: number): Vec3 => [-Math.cos(t), Math.sin(t), 0];
  let lo = -0.6, hi = 0.6;
  const rising = lambdaOf(pos, dirAt(hi), a) > lambdaOf(pos, dirAt(lo), a);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (lambdaOf(pos, dirAt(mid), a) < b === rising) lo = mid;
    else hi = mid;
  }
  return [pos, dirAt(lo), a];
}

const pro = (a: number) => -a + 6 * Math.cos(Math.acos(-a) / 3);
const retro = (a: number) => -a - 6 * Math.cos(Math.acos(a) / 3);

describe("radii", () => {
  test("horizon and ISCO", () => {
    expect(horizonRadius(0)).toBeCloseTo(2, 10);
    expect(iscoRadius(0)).toBeCloseTo(6, 6);
    expect(iscoRadius(0.6)).toBeCloseTo(3.829, 2);
  });
});

describe("traceRay", () => {
  test.each([0, 0.6, 0.999])("shadow edges match exact Kerr values, a=%f", (a) => {
    for (const edge of [pro(a), retro(a)]) {
      expect(traceRay(...aimed(edge * 0.98, a)).outcome).toBe("captured");
      expect(traceRay(...aimed(edge * 1.02, a)).outcome).toBe("escaped");
    }
  });

  test("H stays near zero along a strongly bent ray", () => {
    const [pos, dir, a] = aimed(pro(0.9) * 1.05, 0.9);
    const tilted: Vec3 = [dir[0], dir[1], 0.03];
    const start = initRay(pos, tilted, a);
    expect(Math.abs(hamiltonian(start.x, start.p, a))).toBeLessThan(1e-9);
    const out = traceRay(pos, tilted, a, { recordPath: true });
    expect(out.outcome).toBe("escaped");
    expect(out.maxDrift).toBeLessThan(1e-5);
  });

  test("a ray at the disk records an equatorial hit inside the disk", () => {
    const out = traceRay([40, 0, 8], [-25, 0, -8], 0.6, { diskOuter: 20 });
    expect(out.hits[0].r).toBeGreaterThanOrEqual(iscoRadius(0.6));
    expect(out.hits[0].r).toBeLessThanOrEqual(20);
  });
});

describe("redshift", () => {
  test("approaching side is blueshifted, receding side redshifted", () => {
    expect(redshift(10, 0, 9)).toBeGreaterThan(1);
    expect(redshift(10, 0, -9)).toBeLessThan(0.75);
  });
});
