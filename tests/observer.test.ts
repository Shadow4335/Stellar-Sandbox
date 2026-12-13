import { describe, expect, test } from "vitest";
import { hamiltonian, horizonRadius, traceState, type Vec3 } from "../src/physics/kerr";
import { cameraFrame, frameRay, metricDot, type Vec4 } from "../src/physics/observer";

const basisAlongX = { right: [0, 1, 0] as Vec3, up: [0, 0, 1] as Vec3, forward: [-1, 0, 0] as Vec3 };
const angled = (t: number): Vec3 => [Math.sin(t), 0, Math.cos(t)];

describe("camera frame", () => {
  test("observer and axes are orthonormal in the curved metric", () => {
    const pos: Vec3 = [9, 4, 3];
    const { u, e } = cameraFrame(pos, basisAlongX, 0.9);
    const legs: Vec4[] = [u, ...e];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const want = i !== j ? 0 : i === 0 ? -1 : 1;
        expect(Math.abs(metricDot(legs[i], legs[j], pos, 0.9) - want)).toBeLessThan(1e-10);
      }
  });

  test("photons leaving the camera are null", () => {
    const frame = cameraFrame([14, -3, 2], basisAlongX, 0.999);
    const { x, p } = frameRay(frame, [0.3, -0.2, Math.sqrt(1 - 0.13)], 0.999);
    expect(Math.abs(hamiltonian(x, p, 0.999))).toBeLessThan(1e-10);
  });

  test("nearby static observer sees the exact shadow size and blueshift", () => {
    const frame = cameraFrame([10, 0, 0], basisAlongX, 0);
    let inside = 0.05, outside = 1.2;
    for (let i = 0; i < 30; i++) {
      const mid = (inside + outside) / 2;
      const ray = frameRay(frame, angled(mid), 0);
      if (traceState(ray.x, ray.p, 0).outcome === "captured") inside = mid;
      else outside = mid;
    }
    const exact = Math.asin((Math.sqrt(27) * Math.sqrt(0.8)) / 10);
    expect(Math.abs(inside / exact - 1)).toBeLessThan(0.002);
    expect(frameRay(frame, [0, 0, 1], 0).eCam).toBeCloseTo(1 / Math.sqrt(0.8), 10);
  });
});

describe("disk layer segments", () => {
  test("an edge-on ray through the disk records one stretch inside the layer", () => {
    const frame = cameraFrame([40, 0, 2], basisAlongX, 0.6);
    const ray = frameRay(frame, [0.3, -0.06, Math.sqrt(1 - 0.09 - 0.0036)], 0.6);
    const out = traceState(ray.x, ray.p, 0.6);
    expect(out.segments.length).toBeGreaterThanOrEqual(1);
    for (const { from, to } of out.segments) {
      for (const point of [from, to]) {
        const r = Math.hypot(point[0], point[1]);
        expect(Math.abs(point[2])).toBeLessThanOrEqual(0.04 * r * 1.05 + 1e-6);
        expect(r).toBeGreaterThan(1.1 * horizonRadius(0.6) - 0.2);
        expect(r).toBeLessThan(20.5);
      }
    }
  });
  test("a ray passing far above records none", () => {
    const frame = cameraFrame([40, 0, 2], basisAlongX, 0.6);
    const ray = frameRay(frame, [0, 0.45, Math.sqrt(1 - 0.2025)], 0.6);
    expect(traceState(ray.x, ray.p, 0.6).segments).toHaveLength(0);
  });
});
