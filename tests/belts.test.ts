import { describe, expect, test } from "vitest";
import { generateBelts, JUPITER, NEPTUNE, rockToRide, smallPosition, unpack } from "../src/solar/belts";
import { advanceRogue, launchRogue } from "../src/solar/rogue";

const all = unpack(generateBelts());
const of = (kind: string) => all.filter((p) => p.kind === kind);
const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** A planet's place on a circle, near enough to judge resonances by. */
const circle = (planet: typeof JUPITER, days: number) => {
  const l = planet.L + planet.n * days;
  return [planet.a * Math.cos(l), planet.a * Math.sin(l), 0];
};
const YEARS = Array.from({ length: 200 }, (_, i) => i * 1.7 * 365.25);

describe("belts", () => {
  test("are the same every time, and many", () => {
    expect(generateBelts()).toEqual(generateBelts());
    expect(all.length).toBeGreaterThan(15_000);
  });

  test.each([2.5, 2.82, 3.27])("Jupiter has cleared the gap at %f AU", (au) => {
    const near = (centre: number) => of("main").filter((p) => Math.abs(p.a - centre) < 0.02).length;
    expect(near(au)).toBeLessThan(0.2 * near(au - 0.08));
  });

  test("Trojans stay well ahead of or behind Jupiter", () => {
    for (const p of of("trojan").filter((_, i) => i % 40 === 0)) {
      for (const days of [0, 20_000, 53_000]) {
        const at = smallPosition(p, days);
        const jupiter = JUPITER.L + JUPITER.n * days;
        const lead = Math.atan2(at[1], at[0]) - jupiter;
        const degrees = Math.abs((Math.atan2(Math.sin(lead), Math.cos(lead)) * 180) / Math.PI);
        expect(degrees).toBeGreaterThan(25);
        expect(degrees).toBeLessThan(105);
      }
    }
  });

  test.each([["hilda", JUPITER, 1.2], ["plutino", NEPTUNE, 9]] as const)(
    "resonance keeps every %s away from the planet it is locked to", (kind, planet, clear) => {
      for (const p of of(kind).filter((_, i) => i % 40 === 0)) {
        for (const days of YEARS) expect(gap(smallPosition(p, days), circle(planet, days))).toBeGreaterThan(clear);
      }
    });

  test("the rock to ride beside is a large one in the thick of the belt", () => {
    const rock = rockToRide(all);
    expect(rock.kind).toBe("main");
    expect(rock.size).toBeGreaterThan(1.5);
    expect(rock.a).toBeGreaterThan(2.55);
    expect(rock.a).toBeLessThan(2.8);
    expect(rock.inc).toBeLessThan(0.05);
  });

  test("the Kuiper belt lies beyond Neptune", () => {
    for (const p of of("classical")) expect(p.a * (1 - p.e)).toBeGreaterThan(34);
  });
});

describe("rogue planet", () => {
  test("falls in from outside, passes through the belts and leaves", () => {
    let rogue = launchRogue();
    const distances = [Math.hypot(...rogue.position)];
    for (let i = 0; i < 2000; i++) {
      rogue = advanceRogue(rogue, 5);
      distances.push(Math.hypot(...rogue.position));
    }
    expect(distances[0]).toBeGreaterThan(40);
    expect(Math.min(...distances)).toBeLessThan(6);
    expect(distances.at(-1)!).toBeGreaterThan(100);
  });
});
