import { describe, expect, test } from "vitest";
import {
  formatFactor, formatSuns, hoverTimeFactor, nearMaxOrbitFactor, schwarzschildRadiusM, tearRadiusM, tidalStretch,
} from "../src/physics/calc";

describe("time", () => {
  test("hovering near the horizon slows your clock", () => {
    expect(hoverTimeFactor(2)).toBeCloseTo(Math.SQRT2, 6);
    expect(hoverTimeFactor(1e9)).toBeCloseTo(1, 6);
  });
  test("Miller's planet: spin 1.3e-14 below maximum gives 1 hour = 7 years", () => {
    const sevenYearsInHours = 7 * 365.25 * 24;
    expect(nearMaxOrbitFactor(1.3e-14) / sevenYearsInHours).toBeCloseTo(1, 1);
  });
  test("factors stay readable at slider extremes", () => {
    expect(formatFactor(1.00002)).toBe("1.00002");
    expect(formatFactor(100.005)).toBe("100");
    expect(formatFactor(1.4142)).toBe("1.41");
  });
});

describe("tides", () => {
  test("horizon size and stretch", () => {
    expect(schwarzschildRadiusM(1e8) / 2.953e11).toBeCloseTo(1, 2);
    expect(tidalStretch(1e8, 1.8, schwarzschildRadiusM(1e8)) / 1.86e-6).toBeCloseTo(1, 1);
    expect(tidalStretch(10, 1.8, schwarzschildRadiusM(10)) / 1.86e8).toBeCloseTo(1, 1);
  });
  test("small holes tear you apart outside, Gargantua only inside", () => {
    expect(tearRadiusM(10, 1.8)).toBeGreaterThan(schwarzschildRadiusM(10));
    expect(tearRadiusM(1e8, 1.8)).toBeLessThan(schwarzschildRadiusM(1e8));
  });
});

test("masses read as words, never exponents", () => {
  expect(formatSuns(1e10)).toBe("10 billion");
  expect(formatSuns(1e8)).toBe("100 million");
  expect(formatSuns(4e6)).toBe("4 million");
  expect(formatSuns(19953)).toBe("19,953");
});
