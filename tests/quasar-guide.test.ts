import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { PAGE, QUESTIONS } from "../src/quasar/guide";
import { verdict } from "../src/quasar/guide/angle";
import { flashes } from "../src/quasar/guide/faster";
import { parts } from "../src/quasar/guide/parts";
import { apparentSpeed } from "../src/quasar/physics";
import { STOPS } from "../src/tour/stops";

const DEG = Math.PI / 180;
const html = readFileSync("index.html", "utf8");

describe("the quasar field guide", () => {
  test("every question opens a section that exists, and fits the pill", () => {
    expect(new Set(QUESTIONS.map(([topic]) => topic)).size).toBe(QUESTIONS.length);
    for (const [topic, text] of QUESTIONS) {
      expect(PAGE).toContain(`data-topic="${topic}"`);
      expect(text.length).toBeLessThan(40);
    }
  });

  test("it has its figures and offers all three real quasars", () => {
    for (const id of ["quasar-parts", "quasar-angle", "quasar-faster"]) expect(PAGE).toContain(`id="${id}"`);
    for (const id of ["3c273", "3c279", "ton618"]) expect(PAGE).toContain(`data-preset="${id}"`);
  });

  test("the parts climb from the horizon to the jets, and each can be flown to", () => {
    const list = parts();
    const lengths = list.map((p) => p.length);
    expect([...lengths].sort((a, b) => a - b)).toEqual(lengths);
    expect(list[0].id).toBe("hole");
    expect(list[list.length - 1].id).toBe("jets");
    for (const p of list) if (p.zoom !== undefined) {
      expect(p.zoom).toBeGreaterThanOrEqual(0);
      expect(p.zoom).toBeLessThanOrEqual(1);
    }
  });

  test("the two flashes add up to the apparent speed", () => {
    const f = flashes(14, 12 * DEG);
    expect(f.sideways / f.gap).toBeCloseTo(apparentSpeed(14, 12 * DEG), 8);
    expect(f.gap).toBeCloseTo(10 - f.towards, 8);
    expect(f.gap).toBeLessThan(1);
  });

  test("the verdict names what is seen from each angle", () => {
    expect(verdict(3 * DEG)).toContain("blazar");
    expect(verdict(30 * DEG)).toContain("quasar");
    expect(verdict(85 * DEG)).toContain("hidden");
  });
});

describe("the quasar in the tour and intro", () => {
  test("the tour points only at things on the page", () => {
    expect(STOPS.quasar.length).toBeGreaterThan(5);
    for (const stop of STOPS.quasar) {
      for (const selector of stop.at ?? []) {
        for (const [, id] of selector.matchAll(/#([\w-]+)/g)) expect(html).toContain(`id="${id}"`);
      }
    }
  });

  test("the intro has a fourth door", () => {
    expect([...html.matchAll(/data-enter="(\w+)"/g)].map((m) => m[1])).toEqual(["sim", "solar", "pulsar", "quasar"]);
    expect(html).toContain("Four destinations");
  });
});
