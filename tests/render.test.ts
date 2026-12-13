import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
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

test("a dropped clump changes what the disk looks like", async () => {
  const make = () => {
    const out = target(gpu, { size: [W, H] });
    return createRenderer(gpu, out, { look: "film", spin: 0.6, quality: "high" });
  };
  const plain = make(), dropped = make();
  plain.frame(5);
  dropped.frame(5);
  dropped.dropClump();
  plain.frame(5.2);
  dropped.frame(5.2);
  const read = (r: ReturnType<typeof make>) => r.scene.color.readFloats({ mipLevel: 0, region: "all" });
  const [a, b] = [await read(plain), await read(dropped)];
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 0.03) changed++;
  expect(changed).toBeGreaterThan(40);
});

/** Scene brightness per pixel, before bloom and tone mapping. */
async function sceneLight(renderer: ReturnType<typeof createRenderer>) {
  const hdr = await renderer.scene.color.readFloats({ mipLevel: 0, region: "all" });
  return Float32Array.from({ length: hdr.length / 4 }, (_, i) => hdr[i * 4] + hdr[i * 4 + 1] + hdr[i * 4 + 2]);
}

test("film look keeps the outer disk lit at extreme spin", async () => {
  const outer = async (spin: number) => {
    const renderer = createRenderer(gpu, target(gpu, { size: [W, H] }), { look: "film", spin, quality: "high" });
    renderer.frame(5);
    const light = await sceneLight(renderer);
    let sum = 0;
    for (let y = 70; y < 110; y++) for (let x = 45; x < 75; x++) sum += light[y * W + x];
    return sum;
  };
  const ratio = (await outer(0.999)) / (await outer(0.6));
  console.log("outer ratio", ratio.toFixed(2));
  expect(ratio).toBeGreaterThan(0.4);
});

test("a dropped clump stands out as a bright knot", async () => {
  const make = () => {
    const renderer = createRenderer(gpu, target(gpu, { size: [W, H] }), { look: "film", spin: 0.6, quality: "high" });
    renderer.setOrbit({ ...defaultOrbit, elevation: 0.45 }, false);
    renderer.frame(5);
    return renderer;
  };
  const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
  const plain = make(), dropped = make();
  dropped.dropClump();
  random.mockRestore();
  plain.frame(5.2);
  dropped.frame(5.2);
  const a = await sceneLight(plain), b = await sceneLight(dropped);
  let brighter = 0;
  for (let i = 0; i < a.length; i++) if (b[i] - a[i] > 0.6) brighter++;
  console.log("brighter pixels", brighter);
  expect(brighter).toBeGreaterThan(150);
});

test("a paused, still view is not redrawn, and any change redraws it", () => {
  const renderer = createRenderer(gpu, target(gpu, { size: [W, H] }), { look: "film", spin: 0.6, quality: "high" });
  expect(renderer.frame(5)).toBe(true);
  expect(renderer.frame(5)).toBe(false);
  expect(renderer.frame(5.1)).toBe(true);
  expect(renderer.frame(5.1)).toBe(false);
  const changes = [
    () => renderer.setOrbit({ ...defaultOrbit, azimuth: 0.2 }, false),
    () => renderer.update({ look: "physics" }),
    () => renderer.update({ spin: 0.3 }),
    () => renderer.update({ quality: "low" }),
    () => renderer.resize(W / 2, H / 2),
    () => renderer.dropClump(),
    () => renderer.invalidate(),
  ];
  for (const change of changes) {
    change();
    expect(renderer.frame(5.1)).toBe(true);
    expect(renderer.frame(5.1)).toBe(false);
  }
});
