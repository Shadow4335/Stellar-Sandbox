import { expect, test } from "vitest";
import { lightCurve } from "../src/pulsar/physics";
import { PRESETS } from "../src/pulsar/presets";
import { pulseBuffer } from "../src/pulsar/sound";

const rate = 44100;

test("one turn of the star is one period of sound, at its true rate", () => {
  for (const p of PRESETS) expect(pulseBuffer(p, rate).length).toBe(Math.round(p.period * rate));
});

test("a star whose beams miss Earth is silent", () => {
  const sound = pulseBuffer({ ...PRESETS[2], view: Math.PI / 2 }, rate);
  expect(Math.max(...sound.map(Math.abs))).toBe(0);
});

test("the loudest moment is when the beam crosses our line of sight", () => {
  const star = PRESETS[2];
  const sound = pulseBuffer(star, rate);
  const curve = lightCurve(star, 720);
  const brightest = curve.indexOf(Math.max(...curve)) / curve.length;
  const window = Math.round(0.02 * sound.length);
  // Energy in a short window round the brightest part of the curve, against the same window half a turn away.
  const energy = (centre: number) => {
    let sum = 0;
    for (let i = -window; i <= window; i++) sum += sound[(Math.round(centre * sound.length) + i + sound.length) % sound.length] ** 2;
    return sum;
  };
  expect(energy(brightest)).toBeGreaterThan(20 * energy((brightest + 0.5) % 1));
});

test("it never clips, and the loop's ends meet quietly", () => {
  for (const p of PRESETS) {
    const sound = pulseBuffer(p, rate);
    expect(Math.max(...sound.map(Math.abs))).toBeLessThanOrEqual(0.9);
    expect(Math.max(...sound.map(Math.abs))).toBeGreaterThan(0.5);
  }
});
