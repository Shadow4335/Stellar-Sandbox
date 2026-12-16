import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { PAGE, QUESTIONS } from "../src/magnetar/guide";
import { powers } from "../src/magnetar/guide/power";
import { strengths } from "../src/magnetar/guide/strength";
import { lines } from "../src/magnetar/guide/twist-figure";
import { QUANTUM_FIELD } from "../src/magnetar/physics";
import { STOPS } from "../src/tour/stops";

const html = readFileSync("index.html", "utf8");

describe("the magnetar field guide", () => {
  test("every question opens a section that exists, and fits the pill", () => {
    expect(new Set(QUESTIONS.map(([topic]) => topic)).size).toBe(QUESTIONS.length);
    for (const [topic, text] of QUESTIONS) {
      expect(PAGE).toContain(`data-topic="${topic}"`);
      expect(text.length).toBeLessThan(40);
    }
  });

  test("it has its figures and offers all four real magnetars", () => {
    for (const id of ["magnetar-strength", "magnetar-power", "magnetar-twist", "magnetar-flare"]) expect(PAGE).toContain(`id="${id}"`);
    for (const id of ["1806", "1900", "2259", "j1818"]) expect(PAGE).toContain(`data-preset="${id}"`);
  });

  test("the fields climb from the Earth's to the strongest magnetar's, past the quantum limit", () => {
    const list = strengths();
    const gauss = list.map((s) => s.gauss);
    expect([...gauss].sort((a, b) => a - b)).toEqual(gauss);
    expect(list[0].id).toBe("earth");
    expect(list.at(-1)!.id).toBe("magnetar");
    expect(list.find((s) => s.id === "quantum")!.gauss).toBe(QUANTUM_FIELD);
  });

  test("the power figure sets spin against X-rays for each real one", () => {
    const list = powers();
    expect(list).toHaveLength(4);
    expect(list.filter((p) => p.xray && p.xray > p.spin)).toHaveLength(3);
    expect(list.find((p) => p.id === "j1818")!.xray).toBeUndefined();
  });

  test("seen from above, a line is straight until twisted and then curls", () => {
    const sideways = (twist: number) => Math.max(...lines(twist)[0].above.map(([, y]) => Math.abs(y)));
    expect(sideways(0)).toBeLessThan(1e-3);
    expect(sideways(1.5)).toBeGreaterThan(0.3);
    // From the side every line starts and ends on the star.
    for (const { side } of lines(1)) for (const end of [side[0], side.at(-1)!]) expect(Math.hypot(...end)).toBeCloseTo(1, 1);
  });
});

describe("the magnetar in the tour and intro", () => {
  test("the tour points only at things on the page", () => {
    expect(STOPS.magnetar.length).toBeGreaterThan(5);
    for (const stop of STOPS.magnetar) {
      for (const selector of stop.at ?? []) {
        for (const [, id] of selector.matchAll(/#([\w-]+)/g)) expect(html).toContain(`id="${id}"`);
      }
    }
  });

  test("the intro has a fifth door", () => {
    expect([...html.matchAll(/data-enter="(\w+)"/g)].map((m) => m[1])).toEqual(["sim", "solar", "pulsar", "quasar", "magnetar"]);
    expect(html).toContain("Five destinations");
  });
});
