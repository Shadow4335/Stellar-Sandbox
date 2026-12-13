import { describe, expect, test } from "vitest";
import { basis, CLEARANCE, defaultCamera, solid, type SolarCamera } from "../src/solar/camera";
import { layout } from "../src/solar/orbits";

type Spot = [number, number, number];
const ball = (center: Spot, radius: number) => ({ center, radius });
const camera = (distance: number, azimuth = 0, elevation = 0, target: Spot = [0, 0, 0]): SolarCamera =>
  ({ ...defaultCamera, distance, azimuth, elevation, target });
const clearance = (c: SolarCamera, b: { center: Spot; radius: number }) =>
  Math.hypot(...basis(c).position.map((v, i) => v - b.center[i])) / b.radius;

describe("solid bodies", () => {
  test("a camera outside every body is left alone", () => {
    const c = camera(10);
    expect(solid(c, [ball([0, 0, 0], 1)])).toBe(c);
  });

  test("zooming into the body looked at stops above its surface", () => {
    expect(solid(camera(0.01, 1, 0.5), [ball([0, 0, 0], 2)]).distance).toBeCloseTo(2 * CLEARANCE, 9);
  });

  test("another body in the way pushes the camera out by the shortest route", () => {
    // Just inside the side of a ball that sits off the line of sight.
    const moon = ball([5, 1, 0], 1 / CLEARANCE + 0.02);
    const out = solid(camera(5), [moon]);
    expect(clearance(out, moon)).toBeCloseTo(CLEARANCE, 6);
    expect(Math.hypot(...basis(out).position.map((v, i) => v - basis(camera(5)).position[i]))).toBeLessThan(0.05);
    expect(out.target).toEqual([0, 0, 0]);
  });

  test.each([0, 0.5, 1])("no view ends up inside the Sun, a planet or a moon at scale mix %f", (mix) => {
    const placed = layout(9800, mix);
    for (const body of placed) {
      for (const [azimuth, elevation] of [[0, 0], [2, 1.2], [-1, -1.5]]) {
        // Looking at the body itself, and at the Sun from where the body is.
        const fromSun = Math.hypot(...body.center);
        const cameras = [
          camera(body.radius * 0.01, azimuth, elevation, body.center),
          camera(Math.max(fromSun, 1e-6), Math.atan2(body.center[1], body.center[0]), Math.asin(body.center[2] / (fromSun || 1))),
        ];
        for (const c of cameras) {
          const out = solid(c, placed);
          for (const other of placed) expect(clearance(out, other)).toBeGreaterThan(CLEARANCE * 0.999);
        }
      }
    }
  });
});
