import { describe, expect, test } from "vitest";
import {
  angleToAxis, apparentRadius, beamHalfAngle, characteristicAge, compactness, dutyCycle, fieldStrength, lightCurve,
  lightCylinder, polarCap, redshift, schwarzschildRadius, seesPulses, spinDownPower, surfaceAngle, visibleFraction,
  yearsToPeriod, type Pulsar,
} from "../src/pulsar/physics";
import { PRESETS } from "../src/pulsar/presets";

const DEG = Math.PI / 180;
const R = 12;
const crab = PRESETS.find((p) => p.id === "crab")!;

describe("the neutron star", () => {
  test("1.4 solar masses has a Schwarzschild radius of about 4.13 km", () => {
    expect(schwarzschildRadius(1.4)).toBeCloseTo(4.134, 2);
  });

  test("its light is reddened by about a quarter and its edge appears 23% wider", () => {
    const rs = schwarzschildRadius(1.4);
    expect(redshift(R, rs)).toBeCloseTo(0.234, 2);
    expect(apparentRadius(R, rs)).toBeCloseTo(14.82, 1);
    expect(compactness(R, rs)).toBeCloseTo(0.3445, 3);
  });

  test("bending lets us see 76% of the surface, and the centre of the disc is the point facing us", () => {
    const rs = schwarzschildRadius(1.4);
    expect(visibleFraction(R, rs)).toBeCloseTo(0.763, 2);
    expect(surfaceAngle(0, R, rs)).toBeCloseTo(0, 6);
    // The rim of the disc is the far side of the visible cap, more than 90 degrees round.
    const rim = surfaceAngle(apparentRadius(R, rs) * 0.99999, R, rs)!;
    expect(rim / DEG).toBeGreaterThan(115);
    expect(rim / DEG).toBeLessThan(125);
  });

  test("a ray that passes wide of the disc never lands on the star", () => {
    const rs = schwarzschildRadius(1.4);
    expect(surfaceAngle(apparentRadius(R, rs) * 1.001, R, rs)).toBeNull();
  });

  test("the surface angle grows steadily from the centre to the rim", () => {
    const rs = schwarzschildRadius(1.4);
    const edge = apparentRadius(R, rs);
    let last = -1;
    for (let i = 0; i <= 20; i++) {
      const psi = surfaceAngle((edge * i) / 20 * 0.9999, R, rs)!;
      expect(psi).toBeGreaterThan(last);
      last = psi;
    }
  });

  test("without gravity the disc is the star's true outline", () => {
    expect(surfaceAngle(R * 0.5, R, 0)! / DEG).toBeCloseTo(30, 4);
  });
});

describe("what the spin and slowing tell us", () => {
  test("the Crab: a 3.8 trillion gauss field, 1,260 years old, 4.5e38 erg/s", () => {
    expect(fieldStrength(crab)).toBeGreaterThan(3.6e12);
    expect(fieldStrength(crab)).toBeLessThan(4.0e12);
    expect(characteristicAge(crab)).toBeGreaterThan(1200);
    expect(characteristicAge(crab)).toBeLessThan(1300);
    expect(spinDownPower(crab) / 4.5e38).toBeGreaterThan(0.95);
    expect(spinDownPower(crab) / 4.5e38).toBeLessThan(1.05);
  });

  test("the light cylinder is where co-rotation would need light speed", () => {
    expect(lightCylinder(1)).toBeCloseTo(47_713, -1);
    expect(lightCylinder(0.001)).toBeCloseTo(47.7, 0);
  });

  test("a slower star has a narrower polar cap and a narrower beam", () => {
    expect(polarCap(1, R) / DEG).toBeCloseTo(0.91, 1);
    expect(polarCap(0.01, R)).toBeGreaterThan(polarCap(1, R));
    expect(beamHalfAngle(1.337, R) / DEG).toBeGreaterThan(5);
    expect(beamHalfAngle(1.337, R) / DEG).toBeLessThan(7);
    expect(beamHalfAngle(5, R)).toBeLessThan(beamHalfAngle(1, R));
  });

  test("a millisecond pulsar's beam is wide but never more than 80 degrees", () => {
    expect(beamHalfAngle(0.0057, R) / DEG).toBeGreaterThan(25);
    expect(beamHalfAngle(0.0001, R) / DEG).toBeLessThanOrEqual(80);
  });

  test("its period squared grows steadily, so the Crab is at 44.8 ms after a thousand years", () => {
    const later = yearsToPeriod(crab, 1000);
    expect(later * later - crab.period * crab.period).toBeCloseTo(2 * crab.period * crab.periodDot * 1000 * 31_557_600, 9);
    expect(later * 1000).toBeCloseTo(44.75, 1);
    expect(yearsToPeriod(crab, 0)).toBe(crab.period);
  });
});

describe("the lighthouse", () => {
  const slow: Pulsar = { period: 1.337, periodDot: 1.35e-15, tilt: 45 * DEG, view: 47 * DEG };

  test("the angle between our line of sight and the magnetic axis swings with the spin", () => {
    // Half a turn on, the axis is on the far side of the spin axis.
    expect(angleToAxis(slow, 0)).toBeCloseTo(2 * DEG, 6);
    expect(angleToAxis(slow, Math.PI)).toBeCloseTo(92 * DEG, 6);
  });

  test("one beam sweeps past us each turn when the tilt and view are close", () => {
    const curve = lightCurve(slow, 720);
    expect(Math.max(...curve)).toBeGreaterThan(0.9);
    expect(seesPulses(slow)).toBe(true);
    // A narrow beam on a slow star: a few percent of the turn.
    expect(dutyCycle(curve)).toBeGreaterThan(0.01);
    expect(dutyCycle(curve)).toBeLessThan(0.15);
  });

  test("a beam that never crosses our line of sight is a pulsar nobody sees", () => {
    const missed = { ...slow, view: 90 * DEG };
    expect(seesPulses(missed)).toBe(false);
    expect(Math.max(...lightCurve(missed, 360))).toBeLessThan(0.05);
  });

  test("a star aligned with its spin never pulses", () => {
    const aligned = { ...slow, tilt: 0, view: 60 * DEG };
    expect(seesPulses(aligned)).toBe(false);
  });

  test("an orthogonal rotator seen from the side shows a pulse and an interpulse", () => {
    const side = { ...slow, tilt: 90 * DEG, view: 90 * DEG };
    const curve = lightCurve(side, 720);
    const peaks = curve.filter((v, i) => v > 0.9 && curve[(i + 1) % curve.length] <= v && curve[(i + curve.length - 1) % curve.length] <= v);
    // Each pole's beam is a hollow cone, seen through twice as its rim passes.
    expect(peaks.length).toBeGreaterThanOrEqual(2);
    expect(curve[0]).toBeGreaterThan(0);
  });

  test("every preset is a pulsar we can see", () => {
    for (const preset of PRESETS) expect(seesPulses(preset)).toBe(true);
  });
});
