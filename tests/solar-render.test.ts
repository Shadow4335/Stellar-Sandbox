import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { defaultCamera } from "../src/solar/camera";
import { MAP_FILES } from "../src/solar/maps";
import { layout, paths } from "../src/solar/orbits";
import { createSolarRenderer } from "../src/solar/renderer";

const [W, H] = [960, 540];
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

test.each([0, 1])("draws the Sun in the middle of a dark sky at scale mix %f", async (mix) => {
  const out = target(gpu, { size: [W, H] });
  const renderer = createSolarRenderer(gpu, out);
  renderer.resize(W, H);
  renderer.draw({ camera: defaultCamera, placed: layout(9800, mix), paths: paths(9800), mix, time: 0, days: 9800 });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  const light = (x: number, y: number) => pixels[(y * W + x) * 4] + pixels[(y * W + x) * 4 + 1] + pixels[(y * W + x) * 4 + 2];
  expect(light(W / 2, H / 2)).toBeGreaterThan(300);
  expect(light(5, 5)).toBeLessThan(120);
  if (process.env.SOLAR_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.SOLAR_SHOT}/solar-${mix}.png`, PNG.sync.write(png));
  }
});

test("a surface map is what shows on the body", async () => {
  const out = target(gpu, { size: [W, H] });
  const renderer = createSolarRenderer(gpu, out);
  renderer.resize(W, H);
  const blue = new Uint8Array(2048 * 1024 * 4);
  for (let i = 0; i < blue.length; i += 4) blue.set([0, 0, 255, 255], i);
  for (let layer = 0; layer < MAP_FILES.length; layer++) renderer.maps.put(layer, blue);
  renderer.maps.finish();
  const camera = { ...defaultCamera, distance: 6 };
  renderer.draw({ camera, placed: layout(9800, 0), paths: paths(9800), mix: 0, time: 0, days: 9800 });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  const centre = ((H / 2) * W + W / 2) * 4;
  expect(pixels[centre + 2]).toBeGreaterThan(pixels[centre] + 60);
});
