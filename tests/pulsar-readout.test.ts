import { expect, test } from "vitest";
import { customPulsar } from "../src/pulsar/presets";
import { PRESETS } from "../src/pulsar/presets";
import { age, period, readout, scientific, suns } from "../src/pulsar/readout";

const crab = PRESETS[0];

test("periods are in milliseconds below a second", () => {
  expect(period(0.033392)).toBe("33.4 ms");
  expect(period(0.005757)).toBe("5.76 ms");
  expect(period(1.3373)).toBe("1.337 s");
  expect(period(7.9)).toBe("7.90 s");
});

test("big numbers use powers of ten", () => {
  expect(scientific(3.79e12)).toBe("3.8 × 10¹²");
  expect(scientific(4.5e38)).toBe("4.5 × 10³⁸");
  expect(scientific(9.97e-5)).toBe("1.0 × 10⁻⁴");
});

test("ages are in the units a person would use", () => {
  expect(age(1257)).toBe("1,260 years");
  expect(age(11_300)).toBe("11,300 years");
  expect(age(5.2e6)).toBe("5.2 million years");
  expect(age(1.8e9)).toBe("1.8 billion years");
});

test("power is compared with the Sun", () => {
  expect(suns(4.5e38)).toBe("118,000 Suns");
  expect(suns(3.9e33)).toBe("1.0 Suns");
});

test("the readout names what the star is and what Earth sees", () => {
  const rows = Object.fromEntries(readout(crab).rows);
  expect(rows["Spin"]).toContain("33.4 ms");
  expect(rows["Spin"]).toContain("29.9 turns a second");
  expect(rows["Field"]).toContain("3.8 × 10¹²");
  expect(rows["Seen from Earth"]).toContain("pulse");
  expect(rows["Seen from Earth"]).not.toContain("miss");
  expect(rows["In a million years"]).toContain("ms");
});

test("a star whose beam misses Earth says so", () => {
  const missed = { ...crab, view: 0 };
  expect(Object.fromEntries(readout(missed).rows)["Seen from Earth"]).toContain("miss");
});

test("a pulsar of your own has the field of a typical young one", () => {
  const own = customPulsar(0.5, 30 * Math.PI / 180, 40 * Math.PI / 180);
  const field = Object.fromEntries(readout(own).rows)["Field"];
  expect(field).toContain("1.0 × 10¹²");
});

test("a dim pulsar is a small share of the Sun, not zero", () => {
  expect(suns(2.2e31)).toBe("0.0057 Suns");
});
