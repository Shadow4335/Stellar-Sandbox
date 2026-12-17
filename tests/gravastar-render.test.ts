import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { defaultCamera, type GravastarCamera } from "../src/gravastar/camera";
import { silhouette } from "../src/gravastar/physics";
import { createGravastarRenderer, type GravastarFrame } from "../src/gravastar/renderer";

const [W, H] = [960, 540];
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

const base: GravastarFrame = { camera: defaultCamera, gap: 0.3, seeThrough: 0, kelvin: 6000, disk: false, hole: false, time: 2 };

async function shoot(name: string, extra: Partial<GravastarFrame> = {}, camera: Partial<GravastarCamera> = {}) {
  const out = target(gpu, { size: [W, H] });
  const renderer = createGravastarRenderer(gpu, out);
  renderer.resize(W, H);
  renderer.draw({ ...base, ...extra, camera: { ...defaultCamera, ...camera } });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  if (process.env.SOLAR_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.SOLAR_SHOT}/gravastar-${name}.png`, PNG.sync.write(png));
  }
  return pixels;
}
const at = (p: Uint8Array, x: number, y: number) => p[(y * W + x) * 4] + p[(y * W + x) * 4 + 1] + p[(y * W + x) * 4 + 2];
const difference = (a: Uint8Array, b: Uint8Array) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 2] - b[i + 2]);
  return sum;
};
/** How far from the middle the picture stays black, along the middle row, in pixels. */
function shadow(p: Uint8Array) {
  let x = 0;
  while (x < W / 2 && at(p, W / 2 + x, H / 2) < 12) x++;
  return x;
}

test("has no broken pixels", async () => {
  const p = await shoot("quiet", { disk: true, seeThrough: 0.6 });
  for (let i = 3; i < p.length; i += 4) if (p[i] !== 255) throw new Error("broken pixel");
});

test("a tight dark shell looks just like a black hole", async () => {
  const star = await shoot("tight", { gap: 1e-6, disk: true });
  const hole = await shoot("hole", { gap: 1e-6, disk: true, hole: true });
  expect(difference(star, hole)).toBeLessThan(W * H * 0.02);
});

test("a swollen shell shows a bigger shadow, by the predicted amount", async () => {
  const tight = shadow(await shoot("shadow-tight", { gap: 1e-6, kelvin: 1000 }));
  const wide = shadow(await shoot("shadow-wide", { gap: 1.8, kelvin: 1000 }));
  expect(tight).toBeGreaterThan(20);
  expect(Math.abs(wide / tight / (silhouette(2.8) / silhouette(1)) - 1)).toBeLessThan(0.08);
});

test("a see-through shell shows what is behind it", async () => {
  const solid = await shoot("solid", { disk: true });
  const clear = await shoot("clear", { disk: true, seeThrough: 1 });
  expect(difference(solid, clear)).toBeGreaterThan(300_000);
});

test("the shell glows when it is far enough out to be seen", async () => {
  const cold = await shoot("cold", { gap: 1, kelvin: 1000 });
  const hot = await shoot("hot", { gap: 1, kelvin: 20000 });
  expect(at(hot, W / 2, H / 2)).toBeGreaterThan(at(cold, W / 2, H / 2) + 100);
});

test("a ripple moves the sky", async () => {
  const still = await shoot("still");
  const rippled = await shoot("ripple", { ripple: Float32Array.from({ length: 256 }, (_, i) => Math.sin(i / 6)) });
  expect(difference(still, rippled)).toBeGreaterThan(100_000);
});
