import { describe, expect, test } from "vitest";
import { BODIES, body } from "../src/solar/bodies";
import { layout, mapDistance, planetPosition, solveKepler } from "../src/solar/orbits";

/** The direction of a body's map longitude 0, as solar.wgsl turns it. */
function facing(pole: number[], spin: number) {
  const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const e1 = unit(cross([0, 1, 0], pole));
  const e2 = cross(pole, e1);
  return e1.map((v, k) => v * Math.cos(spin) + e2[k] * Math.sin(spin));
}

const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("orbits", () => {
  test.each([0, 0.2, 0.9])("Kepler's equation is solved at e = %f", (e) => {
    for (const M of [-3, -1, 0.1, 2, 3.1]) {
      const E = solveKepler(M, e);
      expect(E - e * Math.sin(E)).toBeCloseTo(M, 10);
    }
  });

  // Heliocentric ecliptic positions on 2000-01-01 12:00, in AU.
  test.each([
    ["Earth", [-0.1771, 0.9672, 0], 0.005],
    ["Mars", [1.3907, -0.0134, -0.0345], 0.01],
    ["Jupiter", [4.0012, 2.9382, -0.1018], 0.03],
  ])("%s is where it was at J2000", (name, known, tolerance) => {
    expect(gap(planetPosition(body(name), 0), known)).toBeLessThan(tolerance);
  });

  test.each([0, 0.5, 1])("distance keeps its order at scale mix %f", (mix) => {
    const mapped = [0.1, 0.39, 0.72, 1, 1.5, 5.2, 9.5, 19, 30].map((au) => mapDistance(au, mix));
    for (let i = 1; i < mapped.length; i++) expect(mapped[i]).toBeGreaterThan(mapped[i - 1]);
  });

  test("real scale uses true distances and radii", () => {
    const earth = layout(0, 1).find((p) => p.body.name === "Earth")!;
    expect(Math.hypot(...earth.center)).toBeCloseTo(0.9833, 3);
    expect(earth.radius).toBeCloseTo(6371 / 149_597_870.7, 8);
  });

  test.each([0, 0.5, 1])("moons stay outside their parent and its rings at mix %f", (mix) => {
    for (const days of [0, 3.3, 100, 9000]) {
      const placed = layout(days, mix);
      for (const moon of placed.filter((p) => p.body.kind === "moon")) {
        const parent = placed.find((p) => p.body.name === moon.body.parent)!;
        const edge = parent.radius * (parent.body.rings?.outer ?? 1);
        expect(gap(moon.center, parent.center)).toBeGreaterThan(edge + moon.radius);
      }
    }
  });

  test("large moons keep the same face to their planet", () => {
    for (const days of [0, 1.3, 40]) {
      const placed = layout(days, 0);
      for (const moon of placed.filter((p) => p.body.parent === "Earth" || p.body.parent === "Jupiter")) {
        const parent = placed.find((p) => p.body.name === moon.body.parent)!;
        const toParent = parent.center.map((v, k) => v - moon.center[k]);
        const length = Math.hypot(...toParent);
        const front = facing(moon.pole, moon.spin);
        const cos = front.reduce((s, v, k) => s + (v * toParent[k]) / length, 0);
        expect(cos).toBeGreaterThan(0.9);
      }
    }
  });

  test("planets turn on their own clock, so fast time does not spin them into a blur", () => {
    const earth = (spinDays: number) => layout(100, 0, spinDays).find((p) => p.body.name === "Earth")!;
    expect(earth(0).spin).toBeCloseTo(0, 6);
    expect(earth(0).center).toEqual(earth(5).center);
    expect(earth(0.25).spin).toBeGreaterThan(1);
  });

  test("has the Sun, eight planets, five dwarf planets and eight moons, planets listed before moons", () => {
    expect(["star", "planet", "dwarf", "moon"].map((k) => BODIES.filter((b) => b.kind === k).length)).toEqual([1, 8, 5, 8]);
    expect(BODIES.slice(-8).every((b) => b.kind === "moon")).toBe(true);
  });

  // Distance from the Sun on 2000-01-01, from each body's published orbit, in AU.
  test.each([["Ceres", 2.55], ["Pluto", 30.22], ["Haumea", 51.2], ["Makemake", 52.3], ["Eris", 96.9]])(
    "%s is as far out as it was at J2000", (name, au) => {
      expect(Math.abs(Math.hypot(...planetPosition(body(name), 0)) / au - 1)).toBeLessThan(0.02);
    });

  test.each([0, 1])("Pluto and Charon swing about a point between them at mix %f", (mix) => {
    for (const days of [0, 1.6, 3.2]) {
      const placed = layout(days, mix);
      const [pluto, charon] = ["Pluto", "Charon"].map((n) => placed.find((p) => p.body.name === n)!);
      const sun = planetPosition(body("Pluto"), days);
      const k = mapDistance(Math.hypot(...sun), mix) / Math.hypot(...sun);
      const middle = sun.map((v) => v * k);
      const share = gap(pluto.center, middle) / gap(pluto.center, charon.center);
      expect(share).toBeCloseTo(0.109, 3);
      expect(gap(charon.center, middle) / gap(pluto.center, charon.center)).toBeCloseTo(0.891, 3);
    }
  });
});
