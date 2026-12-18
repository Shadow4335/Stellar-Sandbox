import { describe, expect, it } from "vitest";
import { ACTS, dot, FLARE_AT, HOLE, KNOCK_AT, SHELL, LEAN, MILKY_WAY, seeds, STAR_AT, TOWERS, type Dot } from "../src/intro/scenes";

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

  it("draws the Milky Way: a central bar and four spiral arms", () => {
    const { tilt, lean, bar, pitch } = MILKY_WAY;
    // Turned back to face on.
    const face = frame(ACTS.system - 0.2).map((d) => {
      const x = d.x * Math.cos(lean) + d.y * Math.sin(lean), y = (d.y * Math.cos(lean) - d.x * Math.sin(lean)) / tilt;
      return { r: Math.hypot(x, y), angle: Math.atan2(y, x), x, y };
    });
    // The middle is longer one way than the other.
    const middle = face.filter((d) => d.r < bar);
    const sum = (of: (d: (typeof middle)[number]) => number) => middle.reduce((s, d) => s + of(d), 0) / middle.length;
    const xx = sum((d) => d.x * d.x), yy = sum((d) => d.y * d.y), xy = sum((d) => d.x * d.y);
    const spread = Math.hypot(xx - yy, 2 * xy);
    expect((xx + yy + spread) / (xx + yy - spread)).toBeGreaterThan(2.5);
    // Unwound along the arms' pitch, the stars outside the bar bunch in fours, not threes.
    const outer = face.filter((d) => d.r > bar * 1.15 && d.r < 1.1);
    const bunching = (m: number) => {
      const phases = outer.map((d) => m * (d.angle + Math.log(d.r / bar) / Math.tan(pitch)));
      return Math.hypot(phases.reduce((s, p) => s + Math.cos(p), 0), phases.reduce((s, p) => s + Math.sin(p), 0)) / outer.length;
    };
    expect(bunching(4)).toBeGreaterThan(0.35);
    expect(bunching(3)).toBeLessThan(0.15);
  });

  it("shows a black hole: a dark shadow with light bent over it", () => {
    const dots = frame(ACTS.pulsar - 0.2);
    expect(dots.filter((d) => Math.abs(d.y) > 0.12 && radius(d) < HOLE * 0.95)).toHaveLength(0);
    expect(dots.filter((d) => d.y < -HOLE && Math.abs(d.x) < HOLE).length).toBeGreaterThan(COUNT * 0.05);
  });

  it("tells of all seven destinations in the doors' order", () => {
    expect(ACTS.system).toBeLessThan(ACTS.hole);
    expect(ACTS.hole).toBeLessThan(ACTS.pulsar);
    expect(ACTS.pulsar).toBeLessThan(ACTS.quasar);
    expect(ACTS.quasar).toBeLessThan(ACTS.magnetar);
    expect(ACTS.magnetar).toBeLessThan(ACTS.gravastar);
    expect(ACTS.gravastar).toBeLessThan(ACTS.pillars);
    expect(ACTS.pillars).toBeLessThan(ACTS.title);
  });

  it("then a pulsar: a small star with two beams sweeping round it", () => {
    const dots = frame(ACTS.quasar - 0.2);
    expect(dots.filter((d) => radius(d) < 0.1).length).toBeGreaterThan(COUNT * 0.12);
    const reach = dots.filter((d) => radius(d) > 0.9);
    expect(reach.some((d) => d.y < 0)).toBe(true);
    expect(reach.some((d) => d.y > 0)).toBe(true);
    // Half a second on, the beams have swung.
    const before = frame(ACTS.quasar - 0.7);
    const moved = dots.filter((d, i) => radius(d) > 0.9 && Math.abs(d.x - before[i].x) > 0.1);
    expect(moved.length).toBeGreaterThan(COUNT * 0.02);
  });

  it("then a quasar: a bright disk with a jet each way, square to it", () => {
    const dots = frame(ACTS.magnetar - 0.2);
    // Along the jets' axis, and across it.
    const along = (d: Dot) => d.x * Math.sin(LEAN) - d.y * Math.cos(LEAN);
    const across = (d: Dot) => d.x * Math.cos(LEAN) + d.y * Math.sin(LEAN);
    const jets = dots.filter((d) => Math.abs(along(d)) > 0.8);
    expect(jets.filter((d) => along(d) > 0).length).toBeGreaterThan(COUNT * 0.04);
    expect(jets.filter((d) => along(d) < 0).length).toBeGreaterThan(COUNT * 0.04);
    expect(Math.max(...jets.map((d) => Math.abs(across(d))))).toBeLessThan(0.3);
    expect(dots.filter((d) => Math.abs(across(d)) > 0.35 && Math.abs(along(d)) < 0.25).length).toBeGreaterThan(COUNT * 0.05);
  });

  it("then a magnetar: a star wrapped in loops, which throws off a shell", () => {
    const before = frame(ACTS.magnetar + FLARE_AT - 0.1);
    expect(before.filter((d) => radius(d) < 0.1).length).toBeGreaterThan(COUNT * 0.12);
    expect(before.filter((d) => radius(d) > 0.4).length).toBeGreaterThan(COUNT * 0.2);
    expect(ACTS.magnetar + FLARE_AT + 1.2).toBeLessThan(ACTS.gravastar);
    const after = frame(ACTS.magnetar + FLARE_AT + 1.2);
    const flung = after.filter((d, i) => radius(before[i]) < 0.12 && radius(d) > 0.6);
    expect(flung.length).toBeGreaterThan(COUNT * 0.1);
  });

  it("then a gravastar: a full shell where the hole was dark, which echoes when struck", () => {
    const before = frame(ACTS.gravastar + KNOCK_AT - 0.1);
    // Unlike the black hole, its middle is filled.
    expect(before.filter((d) => radius(d) < SHELL * 0.6).length).toBeGreaterThan(COUNT * 0.12);
    expect(before.filter((d) => Math.abs(radius(d) - SHELL) < 0.03).length).toBeGreaterThan(COUNT * 0.1);
    // A wave comes out through it, then a fainter one, and each pushes what it passes.
    const push = (wave: number) => {
      const at = ACTS.gravastar + KNOCK_AT + wave * 0.75 + 0.4;
      const still = before.map((d) => radius(d));
      return Math.max(...frame(at).map((d, i) => (still[i] < SHELL * 0.8 ? radius(d) - still[i] : 0)));
    };
    expect(push(0)).toBeGreaterThan(0.02);
    expect(push(1)).toBeGreaterThan(0.01);
  });

  it("then the pillars: three towers of gas, the tallest on the left", () => {
    const dots = frame(ACTS.pillars + STAR_AT - 0.1);
    // Across the middle height there is gas at each tower and dark sky between them.
    const band = dots.filter((d) => d.y > -0.08 && d.y < 0.04);
    const between = (from: number, to: number) => band.filter((d) => d.x > from && d.x < to).length;
    for (const [from, to] of [[-0.44, -0.16], [0.07, 0.27], [0.49, 0.62]]) expect(between(from, to)).toBeGreaterThan(8);
    expect(between(-0.1, 0.01)).toBeLessThan(4);
    expect(between(0.34, 0.43)).toBeLessThan(4);
    const [left, middle, right] = TOWERS.map((tower) => tower.tip[1]);
    expect(left).toBeLessThan(middle);
    expect(middle).toBeLessThan(right);
  });

  it("where stars light at the tips of the towers", () => {
    const born = (t: number) => frame(t).filter((d) => d.tint === 0 && d.size > 3
      && TOWERS.some(({ tip }) => Math.hypot(d.x - tip[0], d.y - tip[1]) < 0.12));
    expect(born(ACTS.pillars + STAR_AT - 0.1)).toHaveLength(0);
    expect(born(ACTS.pillars + STAR_AT + 1).length).toBeGreaterThan(COUNT * 0.02);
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
