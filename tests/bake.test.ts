import { init } from "vgpu/node";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { traceState, type Vec3 } from "../src/physics/kerr";
import { cameraFrame, frameRay } from "../src/physics/observer";
import { createBake } from "../src/render/bake";
import { cameraBasis, clampOrbit, defaultOrbit, orbitByDrag, viewScale, zoomBy } from "../src/render/camera";

const W = 64;
const H = 36;
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

async function bakeAt(spin: number) {
  const bake = createBake(gpu, [W, H]);
  bake.render(defaultOrbit, spin);
  const data = await bake.texture.readFloats({ mipLevel: 0, region: "all" });
  /** The four channels of one pixel in one layer. */
  const at = (layer: number, x: number, y: number) => {
    const i = ((layer * H + y) * W + x) * 4;
    return data.subarray(i, i + 4);
  };
  return { data, at };
}

describe("camera", () => {
  test("clamps elevation and distance", () => {
    const o = clampOrbit({ ...defaultOrbit, elevation: 3, distance: 1 });
    expect(o.elevation).toBeCloseTo((80 * Math.PI) / 180, 6);
    expect(o.distance).toBe(12);
    expect(clampOrbit({ ...defaultOrbit, elevation: -3, distance: 500 }).distance).toBe(80);
  });
});

describe("GPU bake", () => {
  test("matches the CPU tracer at spin 0.6", async () => {
    const { at } = await bakeAt(0.6);
    const { position, forward, right, up } = cameraBasis(defaultOrbit);
    const frame = cameraFrame(position, { right, up, forward }, 0.6);
    const t = viewScale(defaultOrbit, W / H);
    let outcomes = 0, counts = 0, compared = 0, close = 0, escapes = 0, aligned = 0;
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 8; i++) {
        const px = 4 + i * 8, py = 10 + j * 4;
        const n: Vec3 = [((px + 0.5) / W * 2 - 1) * t * (W / H), (1 - (py + 0.5) / H * 2) * t, 1];
        const len = Math.hypot(...n);
        const ray = frameRay(frame, [n[0] / len, n[1] / len, n[2] / len], 0.6);
        const cpu = traceState(ray.x, ray.p, 0.6);
        const [lambda, eCam, count, escaped] = at(0, px, py);
        expect(eCam).toBeCloseTo(ray.eCam, 2);
        expect(lambda).toBeCloseTo(-(ray.x[0] * ray.p[1] - ray.x[1] * ray.p[0]), 1);
        if (escaped > 0.5 === (cpu.outcome === "escaped")) outcomes++;
        if (count === cpu.segments.length) {
          counts++;
          cpu.segments.forEach((segment, k) => {
            const from = at(2 + 2 * k, px, py), to = at(3 + 2 * k, px, py);
            compared++;
            const gap = (g: ArrayLike<number>, c: Vec3) => Math.hypot(g[0] - c[0], g[1] - c[1], g[2] - c[2]);
            if (gap(from, segment.from) < 0.25 && gap(to, segment.to) < 0.25) close++;
          });
        }
        if (escaped > 0.5 && cpu.outcome === "escaped") {
          escapes++;
          const sky = at(1, px, py);
          const d = cpu.direction;
          if (sky[0] * d[0] + sky[1] * d[1] + sky[2] * d[2] > 0.9995) aligned++;
        }
      }
    }
    expect(outcomes).toBeGreaterThanOrEqual(38);
    expect(counts).toBeGreaterThanOrEqual(36);
    expect(compared).toBeGreaterThan(12);
    expect(close / compared).toBeGreaterThan(0.9);
    expect(aligned / escapes).toBeGreaterThan(0.9);
  });

  test.each([0, 0.999])("has no NaN or Inf at spin %f", async (spin) => {
    const { data } = await bakeAt(spin);
    expect(data.every(Number.isFinite)).toBe(true);
  });
});

describe("orbit input", () => {
  test("dragging turns the view and stops short of the poles", () => {
    expect(orbitByDrag(defaultOrbit, 100, 0).azimuth).toBeLessThan(defaultOrbit.azimuth);
    expect(orbitByDrag(defaultOrbit, 0, 100).elevation).toBeGreaterThan(defaultOrbit.elevation);
    expect(orbitByDrag(defaultOrbit, 0, 1e6).elevation).toBeCloseTo((80 * Math.PI) / 180, 6);
    expect(zoomBy(defaultOrbit, 100).distance).toBe(80);
  });
});
