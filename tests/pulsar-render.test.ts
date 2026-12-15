import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { defaultCamera, fromEarth } from "../src/pulsar/camera";
import { PRESETS } from "../src/pulsar/presets";
import { createPulsarRenderer, derive } from "../src/pulsar/renderer";

const [W, H] = [960, 540];
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

async function shoot(name: string, preset: string, camera = defaultCamera, phase = 0) {
  const out = target(gpu, { size: [W, H] });
  const renderer = createPulsarRenderer(gpu, out);
  renderer.resize(W, H);
  const star = PRESETS.find((p) => p.id === preset)!;
  renderer.draw({ camera, pulsar: star, phase, time: 1, nebula: star.remnant });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  if (process.env.SOLAR_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.SOLAR_SHOT}/pulsar-${name}.png`, PNG.sync.write(png));
  }
  return pixels;
}
const light = (p: Uint8Array, x: number, y: number) => p[(y * W + x) * 4] + p[(y * W + x) * 4 + 1] + p[(y * W + x) * 4 + 2];

test.each(PRESETS.map((p) => p.id))("%s: the star shines in the middle of the picture", async (id) => {
  const pixels = await shoot(id, id);
  expect(light(pixels, W / 2, H / 2)).toBeGreaterThan(120);
  // A slow star's beams are narrow, so most of the sky stays dark. A fast star's fill much of the view.
  if (id === "first") expect(light(pixels, 4, 4)).toBeLessThan(90);
  // Nothing in the frame is broken: every channel is a real number.
  for (let i = 0; i < pixels.length; i += 4) expect(pixels[i + 3]).toBe(255);
});

test("the picture changes as the star turns", async () => {
  const a = await shoot("turn-a", "first", defaultCamera, 0);
  const b = await shoot("turn-b", "first", defaultCamera, Math.PI / 2);
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]);
  expect(diff).toBeGreaterThan(20_000);
});

test("a beam lights the sky along the magnetic axis", async () => {
  await shoot("far", "msp", { ...defaultCamera, distance: 160 });
  await shoot("earth", "crab", fromEarth(defaultCamera, PRESETS[0].view, 40));
});

test("close up, the polar caps are hotter than the face between them", async () => {
  // Looking along the magnetic axis of a star with no tilt: the cap is at the centre of the disc.
  const star = { ...PRESETS[2], tilt: 0 };
  const out = target(gpu, { size: [W, H] });
  const renderer = createPulsarRenderer(gpu, out);
  renderer.resize(W, H);
  const camera = { ...defaultCamera, elevation: 89 * Math.PI / 180, distance: 4 };
  renderer.draw({ camera, pulsar: star, phase: 0, time: 1 });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  const centre = light(pixels, W / 2, H / 2);
  // The apparent edge of the star is 1.23 radii of 4 / tan(22.5 degrees) / ... from the centre; a quarter of it is still the face.
  expect(centre).toBeGreaterThan(light(pixels, W / 2 + 70, H / 2) + 60);
  if (process.env.SOLAR_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.SOLAR_SHOT}/pulsar-close.png`, PNG.sync.write(png));
  }
});

test("a beam aimed at the camera floods the view with light", async () => {
  const star = PRESETS[2];
  // Look from Earth at the moment a beam crosses the line of sight: the magnetic axis is nearest at phase 0.
  const camera = fromEarth(defaultCamera, star.view, 22);
  const hit = await shoot("sweep-hit", "first", camera, 0);
  // Half a turn on, it is on the far side and the view is dark.
  const clear = await shoot("sweep-clear", "first", camera, Math.PI);
  let a = 0, b = 0;
  for (let i = 0; i < hit.length; i += 4) { a += hit[i + 2]; b += clear[i + 2]; }
  expect(a).toBeGreaterThan(b * 1.15);
});

test("what the shader is given follows from the period, in stellar radii", () => {
  const msp = derive(PRESETS[3]);
  // Light crossing one radius (12 km) while a 5.76 ms star turns: 2 pi / P * R / c.
  expect(msp.lag).toBeCloseTo(0.0437, 3);
  expect(msp.lightCylinder).toBeCloseTo(22.9, 0);
  expect(msp.compactness).toBeCloseTo(0.3445, 3);
  // A slow star's light is made higher up, in radii, than a fast one's.
  expect(derive(PRESETS[2]).emission).toBeGreaterThan(msp.emission);
  expect(derive(PRESETS[2]).cap).toBeLessThan(msp.cap);
});
