import { describe, expect, test } from "vitest";
import { defaultCamera, easeZoom, jetSide, viewingAngle, zoomBy, zoomRange } from "../src/quasar/camera";
import {
  accretionRate, apparentSpeed, boost, broadLineRadius, coreVisibility, diskTable, diskTemperature, doppler,
  eddingtonLuminosity, efficiency, gravitationalRadius, LIGHT_DAY, LIGHT_YEAR, luminosity, peakTemperature,
  seenAs, torusRadius, type Quasar,
} from "../src/quasar/physics";
import { PRESETS } from "../src/quasar/presets";
import { distance, readout } from "../src/quasar/readout";

const DEG = Math.PI / 180;
const q: Quasar = { mass: 8.9e8, eddington: 0.36, spin: 0.7, gamma: 14, jet: 1 };

describe("the engine", () => {
  test("a Sun's gravitational radius is 1.48 km, and a billion Suns reach their Eddington limit at 1.26e47 erg/s", () => {
    expect(gravitationalRadius(1)).toBeCloseTo(147_660, -2);
    expect(eddingtonLuminosity(1e9)).toBeCloseTo(1.26e47, -44);
  });

  test("spin raises the share of infalling mass turned into light, from 5.7% to 32%", () => {
    expect(efficiency(0)).toBeCloseTo(0.0572, 3);
    expect(efficiency(0.998)).toBeCloseTo(0.32, 1);
  });

  test("feeding follows from brightness and efficiency", () => {
    const slow = { ...q, mass: 1e9, eddington: 1e46 / 1.26e47, spin: 0 };
    expect(luminosity(slow)).toBeCloseTo(1e46, -43);
    expect(accretionRate(slow)).toBeCloseTo(3.09, 1);
  });

  test("the disk glows in the ultraviolet, hotter for a smaller hole, and cools as r^-3/4 far out", () => {
    const peak = peakTemperature(q).kelvin;
    expect(peak).toBeGreaterThan(20_000);
    expect(peak).toBeLessThan(150_000);
    const small = peakTemperature({ ...q, mass: 1e8 }).kelvin;
    const large = peakTemperature({ ...q, mass: 1e9 }).kelvin;
    expect(small / large).toBeCloseTo(10 ** 0.25, 2);
    expect(diskTemperature(1600, q) / diskTemperature(400, q)).toBeCloseTo(4 ** -0.75, 1);
    expect(diskTemperature(2, q)).toBe(0);
  });

  test("the drawn temperature table peaks at 1 and never draws inside the bent-light limit", () => {
    const table = diskTable({ ...q, spin: 0.998 }, 128);
    expect(Math.max(...table.values)).toBeCloseTo(1, 5);
    expect(table.inner).toBeGreaterThanOrEqual(2.2);
  });
});

describe("the surroundings", () => {
  test("gas clouds sit where reverberation mapping puts them", () => {
    expect(broadLineRadius(9e44) / LIGHT_DAY).toBeCloseTo(33.65, 1);
  });

  test("dust starts 0.4 parsecs out at 1e45 erg/s, and four times brighter pushes it twice as far", () => {
    expect(torusRadius(1e45) / LIGHT_YEAR).toBeCloseTo(1.305, 2);
    expect(torusRadius(4e45) / torusRadius(1e45)).toBeCloseTo(2, 5);
  });
});

describe("the jets", () => {
  test("a jet pointed nearly at us seems to move faster than light", () => {
    expect(apparentSpeed(14, 12 * DEG)).toBeCloseTo(8.5, 1);
    const beta = Math.sqrt(1 - 1 / 196);
    expect(apparentSpeed(14, Math.acos(beta))).toBeCloseTo(beta * 14, 3);
  });

  test("the approaching jet is boosted and the receding one all but vanishes", () => {
    expect(doppler(14, 0)).toBeCloseTo(27.96, 1);
    expect(boost(14, 12 * DEG)).toBeGreaterThan(10);
    expect(boost(14, Math.PI - 12 * DEG)).toBeLessThan(1e-3);
  });

  test("the same object is a blazar, a quasar or hidden, by the angle it is seen from", () => {
    expect(seenAs(3 * DEG, q)).toBe("blazar");
    expect(seenAs(30 * DEG, q)).toBe("quasar");
    expect(seenAs(80 * DEG, q)).toBe("hidden");
    expect(seenAs(150 * DEG, q)).toBe("quasar");
    expect(seenAs(3 * DEG, { ...q, jet: 0 })).toBe("quasar");
  });

  test("the dust hides the core gradually, not at a knife edge", () => {
    expect(coreVisibility(20 * DEG)).toBe(1);
    expect(coreVisibility(90 * DEG)).toBeLessThan(0.1);
    expect(coreVisibility(55 * DEG)).toBeGreaterThan(0.2);
    expect(coreVisibility(55 * DEG)).toBeLessThan(0.8);
  });
});

describe("zoom and viewpoint", () => {
  test("easing the zoom does not depend on the frame rate", () => {
    const once = easeZoom(2, 8, 0.1);
    const twice = easeZoom(easeZoom(2, 8, 0.05), 8, 0.05);
    expect(once).toBeCloseTo(twice, 10);
    expect(once).toBeGreaterThan(2);
    expect(once).toBeLessThan(8);
  });

  test("zoom stays between the horizon and the ends of the jets", () => {
    const [near, far] = zoomRange(PRESETS[0]);
    expect(far - near).toBeGreaterThan(7.5);
    expect(zoomBy(defaultCamera, 1e-30, [near, far]).zoom).toBe(near);
    expect(zoomBy(defaultCamera, 1e30, [near, far]).zoom).toBe(far);
  });

  test("the viewing angle is measured from the jet", () => {
    expect(viewingAngle({ ...defaultCamera, elevation: 78 * DEG })).toBeCloseTo(12 * DEG, 10);
    expect(jetSide({ ...defaultCamera, elevation: -30 * DEG })).toBe(-1);
  });
});

describe("the presets and readout", () => {
  test("three measured quasars, each named and dated", () => {
    expect(PRESETS.map((p) => p.id)).toEqual(["3c273", "3c279", "ton618"]);
    for (const p of PRESETS) {
      expect(p.redshift).toBeGreaterThan(0);
      expect(seenAs(p.view, p)).toBe(p.id === "3c279" ? "blazar" : "quasar");
    }
  });

  test("distances are spoken in the unit that suits them", () => {
    expect(distance(LIGHT_DAY / 24 * 2.5)).toBe("2.5 light-hours");
    expect(distance(LIGHT_DAY * 250)).toBe("250 light-days");
    expect(distance(LIGHT_YEAR * 3.2)).toBe("3.2 light-years");
    expect(distance(LIGHT_YEAR * 200_000)).toBe("200,000 light-years");
    expect(distance(LIGHT_DAY)).toBe("1 light-day");
  });

  test("the horizon shrinks as the hole spins faster", () => {
    const horizon = (spin: number) => new Map(readout({ ...q, spin }, 30 * DEG)).get("Horizon")!;
    expect(horizon(0)).toBe("2.4 light-hours in radius");
    expect(horizon(0.998)).toBe("1.3 light-hours in radius");
  });

  test("the view opens on the core, not through the dust", () => {
    expect(seenAs(viewingAngle(defaultCamera), PRESETS[0])).toBe("quasar");
  });

  test("the readout says what the quasar looks like from here", () => {
    const rows = new Map(readout(PRESETS[0], 30 * DEG));
    expect(rows.get("Seen as")).toContain("Quasar");
    expect(rows.get("Black hole")).toContain("Suns");
    expect(new Map(readout(PRESETS[0], 85 * DEG)).get("Seen as")).toContain("Hidden");
  });
});
