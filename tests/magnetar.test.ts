import { describe, expect, it } from "vitest";
import { characteristicAge, compactness, fieldStrength, schwarzschildRadius, spinDownPower, STAR } from "../src/pulsar/physics";
import {
  criticalRatio, fieldEnergy, flareLight, flareAt, FLARE, periodDotFor, quietFlux, resonantField, resonantRadius,
  SCREEN_TAIL,
} from "../src/magnetar/physics";
import { customMagnetar, PRESETS } from "../src/magnetar/presets";
import { readout } from "../src/magnetar/readout";
import { fieldTable, powerFor, solve, twistOf } from "../src/magnetar/twist";

const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const close = (a: number, b: number, share = 0.03) => expect(Math.abs(a / b - 1)).toBeLessThan(share);

describe("magnetar numbers", () => {
  it("gets each preset's published field from its spin", () => {
    close(fieldStrength(preset("1806")), 2.0e15);
    close(fieldStrength(preset("1900")), 7.0e14);
    close(fieldStrength(preset("2259")), 5.9e13);
  });

  it("finds 1E 2259+586 old on paper and Swift J1818 young", () => {
    close(characteristicAge(preset("2259")), 228_000);
    expect(characteristicAge(preset("j1818"))).toBeLessThan(300);
  });

  it("shines brighter in X-rays than its spin could pay for, where that is known", () => {
    for (const id of ["1806", "1900", "2259"]) expect(preset(id).xray).toBeGreaterThan(spinDownPower(preset(id)));
    // The catalogue lists no steady figure for the young one, so none is claimed.
    expect(preset("j1818").xray).toBeUndefined();
  });

  it("builds a magnetar of your own with the field asked for", () => {
    close(fieldStrength(customMagnetar(4, 3e14, 0.5, 0.4, 0.6)), 3e14, 1e-9);
    close(periodDotFor(3e14, 4), (3e14 / 3.2e19) ** 2 / 4, 1e-9);
  });

  it("puts 1 keV cyclotron resonance about ten radii out, farther for a stronger field", () => {
    close(resonantField(1), 8.64e10);
    close(resonantRadius(2e14), Math.cbrt(2e14 / (2 * 8.64e10)));
    expect(resonantRadius(2e15)).toBeGreaterThan(resonantRadius(2e14) * 2);
  });

  it("compares the field with the quantum critical field, and counts its energy", () => {
    close(criticalRatio(2e15), 2e15 / 4.414e13);
    close(fieldEnergy(2e15), ((2e15) ** 2 * (STAR.radiusKm * 1e5) ** 3) / 6);
  });
});

describe("the twisted field", () => {
  it("is the plain dipole when not twisted", () => {
    const s = solve(1);
    expect(s.c).toBeLessThan(1e-3);
    for (let i = 0; i < s.f.length; i += 8) {
      const mu = i / (s.f.length - 1);
      expect(s.f[i]).toBeCloseTo(1 - mu * mu, 3);
    }
    expect(twistOf(s)).toBeLessThan(0.01);
  });

  it("meets its boundary conditions when twisted", () => {
    const s = solve(0.6);
    expect(s.f.at(-1)).toBeCloseTo(0, 6);
    // Symmetry about the equator: F is flat there.
    expect(Math.abs(s.slope)).toBeLessThan(1e-4);
    expect(s.c).toBeGreaterThan(0);
  });

  it("twists more as the power falls, and the power can be found from the twist", () => {
    expect(twistOf(solve(0.5))).toBeGreaterThan(twistOf(solve(0.8)));
    for (const twist of [0.3, 1, 2]) expect(twistOf(solve(powerFor(twist)))).toBeCloseTo(twist, 2);
    expect(powerFor(0)).toBe(1);
  });

  it("gives the shader a field line's shape and how far round it has turned", () => {
    const table = fieldTable(1, 64);
    const at = (i: number) => ({ shape: table.values[i * 4], turn: table.values[i * 4 + 1] });
    expect(at(0).shape).toBeCloseTo(1, 4);
    expect(at(0).turn).toBe(0);
    expect(at(63).shape).toBeCloseTo(0, 4);
    for (let i = 1; i < 64; i++) expect(at(i).turn).toBeGreaterThanOrEqual(at(i - 1).turn);
    // Both halves of a line together turn through the twist, for a line from near the pole.
    close(2 * at(63).turn, 1);
    expect(table.p).toBeLessThan(1);
  });
});

describe("what a telescope sees", () => {
  const rs = schwarzschildRadius(STAR.massSun);
  const u = compactness(STAR.radiusKm, rs);

  it("never loses both hot spots, as gravity bends their light into view", () => {
    for (let phase = 0; phase < 6.3; phase += 0.1) expect(quietFlux(0.9, 1.1, phase, u)).toBeGreaterThan(0);
    expect(quietFlux(0.9, 1.1, 0, u)).not.toBeCloseTo(quietFlux(0.9, 1.1, 1.5, u), 3);
  });

  it("records a flare as a short spike and a long tail pulsing with the spin", () => {
    const P = 7.55;
    expect(flareLight(0.05, P)).toBeCloseTo(1, 1);
    expect(flareLight(5, P)).toBeLessThan(0.1);
    expect(flareLight(P * 4, P)).toBeGreaterThan(flareLight(P * 4.5, P) * 1.5);
    expect(flareLight(FLARE.tail + 1, P)).toBe(0);
    expect(flareLight(-1, P)).toBe(0);
  });

  it("plays it back with one brightening, then fades out", () => {
    const steps = Array.from({ length: 3000 }, (_, i) => flareAt(i / 100));
    const glow = steps.map((s) => s.glow);
    const peak = glow.indexOf(Math.max(...glow));
    for (let i = peak + 1; i < glow.length; i++) expect(glow[i]).toBeLessThanOrEqual(glow[i - 1] + 1e-9);
    for (let i = 1; i <= peak; i++) expect(glow[i]).toBeGreaterThanOrEqual(glow[i - 1] - 1e-9);
    expect(flareAt(-1).glow).toBe(0);
    expect(flareAt(SCREEN_TAIL + 5).done).toBe(true);
    expect(flareAt(SCREEN_TAIL + 5).fireball).toBe(0);
  });
});

describe("the readout", () => {
  it("says what powers it", () => {
    const rows = Object.fromEntries(readout(preset("1806"), 1).rows);
    expect(rows["Powered by"]).toMatch(/field/i);
    expect(rows["Field"]).toMatch(/× 10¹⁵ gauss/);
    const young = Object.fromEntries(readout(preset("j1818"), 1).rows);
    expect(young["X-rays"]).toMatch(/no steady figure/);
    expect(young["Powered by"]).toBeUndefined();
  });
});
