import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { defaultCamera, type MagnetarCamera } from "../src/magnetar/camera";
import { PRESETS } from "../src/magnetar/presets";
import { createMagnetarRenderer, type MagnetarFrame } from "../src/magnetar/renderer";

const [W, H] = [960, 540];
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

async function shoot(name: string, camera: Partial<MagnetarCamera> = {}, extra: Partial<MagnetarFrame> = {}) {
  const out = target(gpu, { size: [W, H] });
  const renderer = createMagnetarRenderer(gpu, out);
  renderer.resize(W, H);
  renderer.draw({
    camera: { ...defaultCamera, ...camera }, magnetar: PRESETS[0], phase: 0.4, time: 2, ...extra,
  });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  if (process.env.SOLAR_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.SOLAR_SHOT}/magnetar-${name}.png`, PNG.sync.write(png));
  }
  return pixels;
}
const total = (p: Uint8Array) => {
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += p[i] + p[i + 1] + p[i + 2];
  return sum;
};
const difference = (a: Uint8Array, b: Uint8Array) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 2] - b[i + 2]);
  return sum;
};

test("draws the star and its field, with no broken pixels", async () => {
  const p = await shoot("quiet");
  expect(total(p)).toBeGreaterThan(W * H * 5);
  for (let i = 3; i < p.length; i += 4) if (p[i] !== 255) throw new Error("broken pixel");
});

test("twisting the field changes the picture", async () => {
  const straight = await shoot("straight", {}, { magnetar: { ...PRESETS[0], twist: 0 } });
  const twisted = await shoot("twisted", {}, { magnetar: { ...PRESETS[0], twist: 1.8 } });
  expect(difference(straight, twisted)).toBeGreaterThan(200_000);
});

test("a flare brightens sharply, leaves a tail, and ends", async () => {
  const quiet = total(await shoot("before"));
  const spike = total(await shoot("spike", {}, { flare: 1.4 }));
  const tail = total(await shoot("tail", {}, { flare: 6 }));
  const after = total(await shoot("after", {}, { flare: 30 }));
  expect(spike).toBeGreaterThan(tail);
  expect(tail).toBeGreaterThan(quiet * 1.05);
  expect(Math.abs(after / quiet - 1)).toBeLessThan(0.02);
  expect(total(await shoot("spike-calm", {}, { flare: 1.4, calm: true }))).toBeLessThan(spike);
});

test("the crust cracks in a flare", async () => {
  const quiet = await shoot("crust", { distance: 4 });
  const cracked = await shoot("cracked", { distance: 4 }, { flare: 4 });
  expect(difference(quiet, cracked)).toBeGreaterThan(1_000_000);
});

test("draws near, far and from over the pole", async () => {
  for (const [name, camera] of [["near", { distance: 4 }], ["far", { distance: 140 }], ["pole", { elevation: 1.3 }]] as const) {
    expect(total(await shoot(name, camera))).toBeGreaterThan(W * H);
  }
});
