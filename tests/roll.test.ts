import { expect, test } from "vitest";
import { defaultOrbit, orbitByDrag, pixelDirection } from "../src/render/camera";
import { defaultCamera, orbitBy, project } from "../src/solar/camera";

const quarter = Math.PI / 2;
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test("rolling turns the black hole picture clockwise", () => {
  const flat = pixelDirection(defaultOrbit, [1, 0.5], 1.6);
  const rolled = pixelDirection({ ...defaultOrbit, roll: quarter }, [0.5, 1], 1.6);
  const centre = pixelDirection(defaultOrbit, [0.5, 0.5], 1.6);
  // What sat at the right edge now sits towards the bottom.
  expect(dot(rolled, flat)).toBeGreaterThan(dot(centre, flat));
});

test("rolling turns the solar system picture clockwise", () => {
  const camera = { ...defaultCamera, elevation: 0, azimuth: -quarter };
  const above: [number, number, number] = [0, 0, 5];
  const [u, v] = project({ ...camera, roll: quarter }, above, 1.6)!;
  expect(u).toBeGreaterThan(0.55);
  expect(v).toBeCloseTo(0.5);
});

test("dragging still follows the screen after a roll", () => {
  const orbit = orbitByDrag({ ...defaultOrbit, roll: quarter }, 0, 10);
  const same = orbitByDrag(defaultOrbit, 10, 0);
  expect(orbit.azimuth).toBeCloseTo(same.azimuth);
  expect(orbit.elevation).toBeCloseTo(same.elevation);
  const solar = orbitBy({ ...defaultCamera, roll: quarter }, 0, 10);
  expect(solar.azimuth).toBeCloseTo(orbitBy(defaultCamera, 10, 0).azimuth);
  expect(solar.elevation).toBeCloseTo(defaultCamera.elevation);
});
