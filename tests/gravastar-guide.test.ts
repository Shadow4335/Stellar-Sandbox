import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { echoDelay } from "../src/gravastar/echo";
import { PAGE, QUESTIONS } from "../src/gravastar/guide";
import { clockRates } from "../src/gravastar/guide/clocks-figure";
import { echoSeconds } from "../src/gravastar/guide/echo-figure";
import { pressureRatios } from "../src/gravastar/guide/hold-figure";
import { horizonMetres, junction } from "../src/gravastar/physics";
import { STOPS } from "../src/tour/stops";

const html = readFileSync("index.html", "utf8");

describe("the gravastar field guide", () => {
  test("every question opens a section that exists, and fits the pill", () => {
    expect(new Set(QUESTIONS.map(([topic]) => topic)).size).toBe(QUESTIONS.length);
    for (const [topic, text] of QUESTIONS) {
      expect(PAGE).toContain(`data-topic="${topic}"`);
      expect(text.length).toBeLessThan(40);
    }
  });

  test("it has its figures, sources, and drives the view", () => {
    for (const name of ["anatomy", "clocks", "hold", "echo"]) expect(PAGE).toContain(`id="gravastar-${name}"`);
    for (const id of ["merger", "sgra", "m87"]) expect(PAGE).toContain(`data-preset="${id}"`);
    expect(PAGE).toContain("arxiv.org/abs/gr-qc/0310107");
  });

  test("clocks stop at a black hole's horizon but never round a gravastar", () => {
    const rates = clockRates(0.3, 0.2);
    expect(Math.min(...rates.map((p) => p.star))).toBeGreaterThan(0);
    expect(rates.filter((p) => p.r <= 1).every((p) => p.hole === 0)).toBe(true);
    // Outside the shell the two are the same space.
    for (const p of rates.filter((p) => p.r > 1.3)) expect(p.star).toBeCloseTo(p.hole, 12);
    // With mass in the shell the centre runs slow; without, it keeps a distant clock's time.
    expect(rates[0].star).toBeCloseTo(1 / Math.sqrt(1 + 0.2 / 0.3), 6);
    expect(clockRates(0.3, 0)[0].star).toBeCloseTo(1, 6);
  });

  test("the pressure figure climbs without limit towards the horizon radius", () => {
    const list = pressureRatios(0.5);
    expect(list[0].ratio).toBeGreaterThan(list.at(-1)!.ratio * 5);
    const { pressure, density } = junction(list[0].gap, 0.5);
    expect(list[0].ratio).toBeCloseTo(pressure / density, 9);
  });

  test("the echo figure turns the wait into seconds", () => {
    const rs = horizonMetres(30);
    expect(echoSeconds(30, 1e-4, 0.2)).toBeCloseTo((echoDelay(1e-4, 0.2)! * rs) / 2.99792458e8, 12);
    expect(echoSeconds(30, 1, 0.2)).toBeNull();
  });
});

describe("the gravastar in the tour and intro", () => {
  test("the intro has a door for every view", () => {
    expect([...html.matchAll(/data-enter="(\w+)"/g)].map((m) => m[1])).toEqual(["sim", "solar", "pulsar", "quasar", "magnetar", "gravastar", "pillars"]);
    expect(html).toContain("Seven destinations");
    expect(html).not.toMatch(/six (destinations|ways)/i);
  });

  test("the tour points only at things on the page", () => {
    expect(STOPS.gravastar.length).toBeGreaterThan(5);
    for (const stop of STOPS.gravastar) {
      for (const selector of stop.at ?? []) {
        for (const [, id] of selector.matchAll(/#([\w-]+)/g)) expect(html).toContain(`id="${id}"`);
      }
    }
  });
});
