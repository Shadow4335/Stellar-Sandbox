import { describe, expect, test } from "vitest";
import { defaultCamera, project, type SolarCamera } from "../src/solar/camera";
import { pick } from "../src/solar/pick";

const camera: SolarCamera = { ...defaultCamera, azimuth: 0, elevation: 0, distance: 10, target: [0, 0, 0] };
const size = { width: 800, height: 600 };
const at = (x: number, y: number, z: number, radius: number) => ({ center: [x, y, z] as [number, number, number], radius });

describe("picking", () => {
  test("hits the body under the pointer and misses empty space", () => {
    expect(pick(camera, [0.5, 0.5], size, [at(0, 0, 0, 1)], 4)).toBe(0);
    expect(pick(camera, [0.05, 0.05], size, [at(0, 0, 0, 1)], 4)).toBeNull();
  });
  test("the nearer of two bodies in line wins", () => {
    expect(pick(camera, [0.5, 0.5], size, [at(-5, 0, 0, 1), at(3, 0, 0, 1)], 4)).toBe(1);
  });
  test("ignores bodies behind the camera", () => {
    expect(pick(camera, [0.5, 0.5], size, [at(30, 0, 0, 5)], 4)).toBeNull();
  });
  test("a speck can still be clicked within the widened radius", () => {
    const speck = [at(0, 1, 0, 1e-6)];
    const [u, v] = project(camera, speck[0].center, size.width / size.height)!;
    const near: [number, number] = [u + 8 / size.width, v];
    expect(pick(camera, near, size, speck, 12)).toBe(0);
    expect(pick(camera, near, size, speck, 4)).toBeNull();
  });
  test("a direct hit beats a widened one", () => {
    const [u, v] = project(camera, [0, 0, 0], size.width / size.height)!;
    expect(pick(camera, [u, v], size, [at(0, 0.05, 0, 1e-6), at(-1, 0, 0, 1)], 12)).toBe(1);
  });
});
