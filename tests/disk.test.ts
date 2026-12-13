import { describe, expect, test } from "vitest";
import { blackbodyRGB, blackbodyTable } from "../src/physics/blackbody";
import { pageThorneFlux, temperatureProfile } from "../src/physics/disk";
import { iscoRadius } from "../src/physics/kerr";

const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe("Page-Thorne disk", () => {
  test("no flux at or inside the innermost stable orbit", () => {
    expect(pageThorneFlux(iscoRadius(0.6), 0.6)).toBeCloseTo(0, 8);
    expect(pageThorneFlux(2, 0.6)).toBe(0);
  });
  test("non-spinning disk peaks at r = 9.55", () => {
    let best = 6, flux = 0;
    for (let r = 6; r < 20; r += 0.01) {
      if (pageThorneFlux(r, 0) > flux) [best, flux] = [r, pageThorneFlux(r, 0)];
    }
    expect(Math.abs(best - 9.55)).toBeLessThan(0.15);
  });
  test("falls off as r^-3 far out", () => {
    const ratio = pageThorneFlux(2000, 0) / pageThorneFlux(1000, 0);
    expect(Math.abs(ratio * 8 - 1)).toBeLessThan(0.05);
  });
  test.each([0, 0.6, 0.999])("temperature profile is finite and peaks at 1, spin %f", (a) => {
    const profile = temperatureProfile(a, 256);
    expect(profile.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
    expect(Math.max(...profile)).toBeCloseTo(1, 6);
  });
});

describe("blackbody colour", () => {
  test("6500 K is near white", () => {
    const rgb = blackbodyRGB(6500);
    expect(Math.min(...rgb) / Math.max(...rgb)).toBeGreaterThan(0.85);
    expect(luminance(rgb)).toBeCloseTo(1, 2);
  });
  test("cool is red, hot is blue", () => {
    const [r, g, b] = blackbodyRGB(3000);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    const hot = blackbodyRGB(15000);
    expect(hot[2]).toBeGreaterThan(hot[0]);
  });
  test("hotter is brighter", () => {
    let previous = 0;
    for (let t = 1500; t <= 20000; t += 500) {
      const y = luminance(blackbodyRGB(t));
      expect(y).toBeGreaterThan(previous);
      previous = y;
    }
  });
  test("table holds colour only, at unit luminance", () => {
    const table = blackbodyTable(64, 1000, 20000);
    expect(table.length).toBe(256);
    for (let i = 0; i < 64; i++) {
      const [r, g, b] = table.subarray(i * 4, i * 4 + 3);
      expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(0);
      expect(luminance([r, g, b])).toBeCloseTo(1, 1);
    }
  });
});
