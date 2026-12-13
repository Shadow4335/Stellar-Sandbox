import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { defaultOrbit } from "../src/render/camera";
import { createRenderer, type Look } from "../src/render/renderer";

const W = 320;
const H = 180;
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

async function render(look: Look, spin = 0.6) {
  const out = target(gpu, { size: [W, H] });
  const renderer = createRenderer(gpu, out, { look, spin, quality: "high" });
  renderer.frame(5);
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  const hdr = await renderer.scene.color.readFloats({ mipLevel: 0, region: "all" });
  return { renderer, pixels, hdr };
}

/** Summed linear light in one side of the disk band. */
function side(hdr: Float32Array, x0: number, x1: number) {
  let sum = 0;
  for (let y = 60; y < 130; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      sum += hdr[i] + hdr[i + 1] + hdr[i + 2];
    }
  return sum;
}

const brightness = (p: ArrayLike<number>, x: number, y: number) => {
  const i = (y * W + x) * 4;
  return p[i] + p[i + 1] + p[i + 2];
};

describe("looks", () => {
  test("film look is left/right symmetric", async () => {
    const { hdr } = await render("film", 0);
    const ratio = side(hdr, 10, 90) / side(hdr, 230, 310);
    expect(ratio).toBeGreaterThan(0.8);
    expect(ratio).toBeLessThan(1.25);
  });

  test("physics look makes the approaching (left) side at least twice as bright", async () => {
    const { hdr } = await render("physics");
    expect(side(hdr, 10, 90) / side(hdr, 230, 310)).toBeGreaterThan(2);
  });

  test.each(["film", "physics"] as const)("%s: the shadow is dark and the disk is lit", async (look) => {
    const { pixels } = await render(look);
    expect(brightness(pixels, 160, 80)).toBeLessThan(40);
    let lit = 0;
    for (let y = 0; y < H; y++) if (brightness(pixels, 110, y) > 150) lit++;
    expect(lit).toBeGreaterThan(3);
  });
});

test("dragging renders at reduced resolution and recovers", async () => {
  const { renderer } = await render("film");
  renderer.setOrbit({ ...defaultOrbit, azimuth: 1 }, true);
  renderer.frame(5);
  expect(renderer.scene.size[0]).toBe(112);
  renderer.setOrbit({ ...defaultOrbit, azimuth: 1 }, false);
  renderer.frame(5);
  expect(renderer.scene.size[0]).toBe(320);
});

describe("thick disk", () => {
  async function edgeOn() {
    const out = target(gpu, { size: [W, H] });
    const renderer = createRenderer(gpu, out, { look: "film", spin: 0.6, quality: "high" });
    renderer.setOrbit({ ...defaultOrbit, elevation: 0 }, false);
    renderer.frame(5);
    return renderer.scene.color.readFloats({ mipLevel: 0, region: "all" });
  }

  test("seen exactly edge-on, the disk still has height", async () => {
    const hdr = await edgeOn();
    let rows = 0;
    for (let y = 60; y < 120; y++) {
      const i = (y * W + 50) * 4;
      if (hdr[i] + hdr[i + 1] + hdr[i + 2] > 0.05) rows++;
    }
    expect(rows).toBeGreaterThanOrEqual(3);
  });

  test("gas absorbs as well as glows, so long paths do not blow out", async () => {
    const hdr = await edgeOn();
    let brightest = 0;
    for (let i = 0; i < hdr.length; i += 4) brightest = Math.max(brightest, hdr[i], hdr[i + 1], hdr[i + 2]);
    expect(brightest).toBeGreaterThan(0.3);
    expect(brightest).toBeLessThan(9);
  });
});
