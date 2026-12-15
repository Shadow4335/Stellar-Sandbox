import { describe, expect, test } from "vitest";
import { PAGE, QUESTIONS } from "../src/pulsar/guide";
import { describe as explain, pulses } from "../src/pulsar/guide/lighthouse";
import { lightCurve } from "../src/pulsar/physics";

const DEG = Math.PI / 180;
const curve = (tilt: number, view: number) => lightCurve({ period: 1, periodDot: 1e-15, tilt: tilt * DEG, view: view * DEG }, 360);

describe("the pulsar field guide", () => {
  test("every question opens a section that exists", () => {
    for (const [topic] of QUESTIONS) expect(PAGE).toContain(`data-topic="${topic}"`);
  });

  test("every question is distinct, and short enough for the pill", () => {
    expect(new Set(QUESTIONS.map(([topic]) => topic)).size).toBe(QUESTIONS.length);
    for (const [, text] of QUESTIONS) expect(text.length).toBeLessThan(40);
  });

  test("the page has a mount point for each figure", () => {
    for (const id of ["pulsar-anatomy", "pulsar-lighthouse", "pulsar-gravity", "pulsar-slowing"]) {
      expect(PAGE).toContain(`id="${id}"`);
    }
  });

  test("it offers all four real pulsars", () => {
    for (const id of ["crab", "vela", "first", "msp"]) expect(PAGE).toContain(`data-preset="${id}"`);
  });
});

describe("counting pulses", () => {
  test("a pulsar whose beams never reach Earth is dark", () => {
    expect(pulses(curve(0, 47)).count).toBe(0);
    expect(explain(curve(0, 47))).toContain("dark to us");
  });

  test("a tilted pulsar seen side-on blinks twice a turn, once for each pole", () => {
    expect(pulses(curve(90, 90)).count).toBe(2);
    expect(explain(curve(90, 90))).toContain("one from each magnetic pole");
  });

  test("a beam crossing close to its axis gives one pulse, double-peaked, and not two", () => {
    const close = curve(45, 47);
    expect(pulses(close)).toEqual({ count: 1, double: true });
    expect(explain(close)).toContain("two peaks");
  });

  test("a line of sight that skims one edge of the cone gives one plain pulse", () => {
    const skim = pulses(curve(60, 50));
    expect(skim.count).toBe(1);
  });
});
