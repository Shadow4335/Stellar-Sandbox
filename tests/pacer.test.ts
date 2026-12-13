import { describe, expect, test } from "vitest";
import { createPacer } from "../src/ui/pacer";

/** How many of one second's screen refreshes get drawn. */
function drawn(hz: number, jitter = 0) {
  const pace = createPacer(60);
  let count = 0;
  for (let i = 0; i < hz; i++) if (pace(1000 + (i * 1000) / hz + (i % 2 ? jitter : -jitter))) count++;
  return count;
}

describe("frame pacing", () => {
  test("a 60 Hz screen draws every refresh, even with uneven timing", () => {
    expect(drawn(60, 1.5)).toBe(60);
  });
  test("a 120 Hz screen draws half", () => {
    expect(drawn(120, 1)).toBe(60);
  });
  test("a 144 Hz screen still averages 60", () => {
    expect(drawn(144)).toBeGreaterThanOrEqual(58);
    expect(drawn(144)).toBeLessThanOrEqual(62);
  });
  test("a long gap does not cause a burst of catch-up frames", () => {
    const pace = createPacer(60);
    pace(0);
    expect([5000, 5004, 5008, 5012].filter(pace)).toEqual([5000]);
  });
});
