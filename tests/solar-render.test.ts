import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { defaultCamera } from "../src/solar/camera";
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
  renderer.draw({ camera: defaultCamera, placed: layout(9800, mix), paths: paths(9800), mix });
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
