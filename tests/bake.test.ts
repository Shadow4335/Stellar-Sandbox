import { init } from "vgpu/node";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { traceRay } from "../src/physics/kerr";
import { createBake } from "../src/render/bake";
import { cameraBasis, clampOrbit, defaultOrbit, orbitByDrag, pixelDirection, zoomBy } from "../src/render/camera";

const W = 64;
const H = 36;
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

async function bakeAt(spin: number) {
  const bake = createBake(gpu, [W, H]);
  bake.render(defaultOrbit, spin);
  const [hit1, hit2, sky] = await Promise.all(
    bake.target.colors.map((c) => c.readFloats({ mipLevel: 0, region: "all" })),
  );
  return { hit1, hit2, sky };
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
  test("matches the CPU integrator at spin 0.6", async () => {
    const { hit1, sky } = await bakeAt(0.6);
    const { position } = cameraBasis(defaultOrbit);
    let same = 0, total = 0, hits = 0, escapes = 0, aligned = 0;
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 8; i++) {
        const px = 4 + i * 8, py = 10 + j * 4, at = (py * W + px) * 4;
        const uv: [number, number] = [(px + 0.5) / W, (py + 0.5) / H];
        const cpu = traceRay(position, pixelDirection(defaultOrbit, uv, W / H), 0.6);
        const escaped = sky[at + 3] > 0.5;
        total++;
        if (escaped === (cpu.outcome === "escaped") && (hit1[at + 3] > 0.5) === cpu.hits.length > 0) same++;
        if (hit1[at + 3] > 0.5 && cpu.hits.length > 0) {
          hits++;
          expect(Math.abs(hit1[at] - cpu.hits[0].r)).toBeLessThan(0.2);
          expect(Math.abs(hit1[at + 2] - cpu.hits[0].g)).toBeLessThan(0.02);
        }
        if (escaped && cpu.outcome === "escaped") {
          escapes++;
          const d = cpu.direction;
          if (sky[at] * d[0] + sky[at + 1] * d[1] + sky[at + 2] * d[2] > 0.9995) aligned++;
        }
      }
    }
    expect(total).toBe(40);
    expect(same).toBeGreaterThanOrEqual(38);
    expect(hits).toBeGreaterThan(8);
    expect(aligned / escapes).toBeGreaterThan(0.9);
  });

  test.each([0, 0.999])("has no NaN or Inf at spin %f", async (spin) => {
    const { hit1, hit2, sky } = await bakeAt(spin);
    for (const data of [hit1, hit2, sky]) expect(data.every(Number.isFinite)).toBe(true);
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
