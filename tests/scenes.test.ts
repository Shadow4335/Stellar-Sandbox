import { describe, expect, it } from "vitest";
import { ACTS, dot, HOLE, seeds, type Dot } from "../src/intro/scenes";

const COUNT = 1200;
const seed = seeds(COUNT);
const title: [number, number][] = Array.from({ length: 300 }, (_, i) => [-0.9 + (i % 60) * 0.03, -0.6 + Math.floor(i / 60) * 0.03]);
const frame = (t: number): Dot[] =>
  Array.from({ length: COUNT }, (_, i) => ({ ...dot(i, seed, t, title, { x: 0, y: 0, size: 0, alpha: 0, tint: 0 }) }));
const radius = (d: Dot) => Math.hypot(d.x, d.y);
const mean = (dots: Dot[]) => dots.reduce((sum, d) => sum + radius(d), 0) / dots.length;

describe("intro scenes", () => {
  it("lasts longer than the old nine seconds", () => expect(ACTS.arrive).toBeGreaterThanOrEqual(18));

  it("starts as a single point that bursts outwards", () => {
    expect(Math.max(...frame(1).map(radius))).toBeLessThan(0.1);
    expect(mean(frame(ACTS.bang + 0.4))).toBeGreaterThan(0.25);
    expect(mean(frame(ACTS.bang + 1.6))).toBeGreaterThan(mean(frame(ACTS.bang + 0.4)));
  });

  it("ends the story on a black hole: a dark shadow with light bent over it", () => {
    const dots = frame(ACTS.title - 0.2);
    expect(dots.filter((d) => Math.abs(d.y) > 0.12 && radius(d) < HOLE * 0.95)).toHaveLength(0);
    expect(dots.filter((d) => d.y < -HOLE && Math.abs(d.x) < HOLE).length).toBeGreaterThan(COUNT * 0.05);
  });

  it("then gathers every particle into the title", () => {
    for (const d of frame(ACTS.arrive - 0.1))
      expect(Math.min(...title.map(([x, y]) => Math.hypot(d.x - x, d.y - y)))).toBeLessThan(0.03);
  });

  it("never makes a particle jump", () => {
    let before = frame(0);
    for (let t = 1 / 60; t < ACTS.arrive + 3; t += 1 / 60) {
      const after = frame(t);
      for (let i = 0; i < COUNT; i += 7) {
        expect(Number.isFinite(after[i].x + after[i].y + after[i].size + after[i].alpha)).toBe(true);
        expect(Math.hypot(after[i].x - before[i].x, after[i].y - before[i].y), `particle ${i} at ${t.toFixed(2)} s`).toBeLessThan(0.2);
      }
      before = after;
    }
  });
});
