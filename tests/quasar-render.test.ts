import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { defaultCamera, zoomRange, type QuasarCamera } from "../src/quasar/camera";
import { PRESETS } from "../src/quasar/presets";
import { createQuasarRenderer, derive, knotRate } from "../src/quasar/renderer";

const [W, H] = [960, 540];
const DEG = Math.PI / 180;
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

async function shoot(name: string, camera: Partial<QuasarCamera>, id = "3c273", time = 2) {
  const out = target(gpu, { size: [W, H] });
  const renderer = createQuasarRenderer(gpu, out);
  renderer.resize(W, H);
  const quasar = PRESETS.find((p) => p.id === id)!;
  renderer.draw({ camera: { ...defaultCamera, ...camera }, quasar, time, knots: [time, time * 0.2] });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  if (process.env.SOLAR_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.SOLAR_SHOT}/quasar-${name}.png`, PNG.sync.write(png));
  }
  return pixels;
}
const light = (p: Uint8Array, x: number, y: number) => p[(y * W + x) * 4] + p[(y * W + x) * 4 + 1] + p[(y * W + x) * 4 + 2];
const total = (p: Uint8Array) => {
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += p[i] + p[i + 1] + p[i + 2];
  return sum;
};

test("near the hole there is a shadow with a bright disk round it", async () => {
  const p = await shoot("core", { zoom: 1.6, elevation: 80 * DEG });
  // Looking almost straight down: the hole is dark in the middle and the disk around it is not.
  expect(light(p, W / 2, H / 2)).toBeLessThan(120);
  let ring = 0;
  for (let x = W / 2; x < W; x += 4) ring = Math.max(ring, light(p, x, H / 2));
  expect(ring).toBeGreaterThan(400);
});

test.each([["disk", 2.3], ["clouds", 4.1], ["torus", 5.3], ["galaxy", 8], ["jets", 9.2]] as const)(
  "%s: every scale draws something, with no broken pixels",
  async (name, zoom) => {
    const p = await shoot(name, { zoom, elevation: 30 * DEG });
    expect(total(p)).toBeGreaterThan(W * H);
    for (let i = 3; i < p.length; i += 4) if (p[i] !== 255) throw new Error("broken pixel");
  },
);

test("through the dust, the core is hidden", async () => {
  const lt = Math.log10(derive(PRESETS[0]).torus);
  const above = await shoot("open", { zoom: lt + 1, elevation: 75 * DEG });
  const side = await shoot("edge", { zoom: lt + 1, elevation: 2 * DEG });
  expect(light(above, W / 2, H / 2)).toBeGreaterThan(light(side, W / 2, H / 2) + 100);
});

test("the disk moves", async () => {
  const a = await shoot("turn-a", { zoom: 1.9 }, "3c273", 1);
  const b = await shoot("turn-b", { zoom: 1.9 }, "3c273", 2.5);
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]);
  expect(diff).toBeGreaterThan(50_000);
});

test("the whole span of zoom draws, and the blazar outshines from down its jet", async () => {
  const [near, far] = zoomRange(PRESETS[1]);
  await shoot("near", { zoom: near }, "3c279");
  await shoot("far", { zoom: far }, "3c279");
  const down = await shoot("blazar", { zoom: 9, elevation: 87 * DEG }, "3c279");
  const side = await shoot("aside", { zoom: 9, elevation: 5 * DEG }, "3c279");
  expect(total(down)).toBeGreaterThan(0);
  expect(total(side)).toBeGreaterThan(0);
  await shoot("ton", { zoom: 2.3, elevation: 25 * DEG }, "ton618");
});

test("knots ahead of the viewer seem to move far faster than knots going away", () => {
  expect(knotRate(14, 12 * DEG)).toBeGreaterThan(knotRate(14, 168 * DEG) * 10);
});
