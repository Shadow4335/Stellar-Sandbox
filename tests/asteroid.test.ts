import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { KINDS, type Kind } from "../src/solar/belts";
import { defaultCamera, viewScale, type SolarCamera } from "../src/solar/camera";
import { COMPRESS, layout, paths } from "../src/solar/orbits";
import { createSolarRenderer } from "../src/solar/renderer";

const [W, H] = [480, 360];
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

/** A rock that stays `au` out along the x axis. */
const still = (au: number, size: number, kind: Kind = "main") => [au, 0, 0, 0, 0, 0, 0, size, KINDS.indexOf(kind), 0, 0, 0];
const at = (au: number): [number, number, number] => [COMPRESS * Math.sqrt(au), 0, 0];
/** Looking across the sunlight, so that half the rock is in day. */
const beside: SolarCamera = { ...defaultCamera, target: at(2.7), distance: 0.12, azimuth: Math.PI / 2, elevation: 0 };

async function shoot(rocks: number[][], camera: SolarCamera, time = 0, name?: string) {
  const out = target(gpu, { size: [W, H] });
  const renderer = createSolarRenderer(gpu, out, new Float32Array(rocks.flat()));
  renderer.resize(W, H);
  renderer.draw({ camera, placed: layout(0, 0), paths: paths(0), mix: 0, time, days: 0 });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  if (name && process.env.ROCK_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.ROCK_SHOT}/${name}.png`, PNG.sync.write(png));
  }
  return pixels;
}
const lum = (p: Uint8Array, x: number, y: number) => p[(y * W + x) * 4] + p[(y * W + x) * 4 + 1] + p[(y * W + x) * 4 + 2];
/** An empty sky with the rock out of sight, to tell the rock's pixels by. */
const nowhere = [still(40, 1)];

/** Where the rock covers the sky, and how it is lit there. */
async function rock(time: number, name?: string) {
  const [sky, seen] = [await shoot(nowhere, beside), await shoot([still(2.7, 2)], beside, time, name)];
  const covered = (x: number, y: number) => Math.abs(lum(seen, x, y) - lum(sky, x, y)) > 6;
  let area = 0, left = 0, right = 0, rough = 0, inner = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!covered(x, y)) continue;
      area++;
      if (x < W / 2) left += lum(seen, x, y);
      else right += lum(seen, x, y);
      if (lum(seen, x, y) < 60 || ![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([i, j]) => covered(x + i, y + j))) continue;
      rough += Math.abs(4 * lum(seen, x, y) - lum(seen, x - 1, y) - lum(seen, x + 1, y) - lum(seen, x, y - 1) - lum(seen, x, y + 1));
      inner++;
    }
  }
  return { area, left, right, detail: rough / inner };
}

describe("an asteroid up close", () => {
  test("is lit from the Sun's side, with a dark side", async () => {
    const seen = await rock(0, "rock");
    expect(seen.area).toBeGreaterThan(1500);
    // Looking along -y, screen right points along -x, towards the Sun at the origin.
    expect(seen.right).toBeGreaterThan(2.5 * seen.left);
  });

  test("has a broken surface", async () => {
    expect((await rock(0)).detail).toBeGreaterThan(9);
  });

  test("is a solid that tumbles: its outline changes shape, not just angle", async () => {
    const areas = [];
    for (const time of [0, 3, 6, 9]) areas.push((await rock(time)).area);
    expect(Math.max(...areas) / Math.min(...areas)).toBeGreaterThan(1.08);
  });
});

test("a nearer rock hides a farther one, whichever is listed first", async () => {
  // Both on one line of sight, with the Sun behind the camera so neither glows against it.
  const camera: SolarCamera = { ...defaultCamera, target: at(2.68), distance: 0.1, azimuth: Math.PI, elevation: 0 };
  const near = still(2.68, 1.5), far = still(2.7, 2.5, "trojan");
  const alone = await shoot([near], camera);
  const both = await shoot([near, far], camera);
  let apart = 0;
  for (let y = H / 2 - 6; y < H / 2 + 6; y++) {
    for (let x = W / 2 - 6; x < W / 2 + 6; x++) apart += Math.abs(lum(both, x, y) - lum(alone, x, y));
  }
  expect(apart / 144).toBeLessThan(2);
});

test("the asteroid belt carries a faint band of dust", async () => {
  const camera: SolarCamera = { ...defaultCamera, azimuth: -Math.PI / 2, elevation: (88 * Math.PI) / 180 };
  const seen = await shoot(nowhere, camera, 0, "dust");
  const scale = H / 2 / (viewScale(camera, W / H) * camera.distance);
  /** The middling brightness round a circle, which passes over stars and planets. */
  const ring = (au: number) => {
    const values = Array.from({ length: 360 }, (_, i) => {
      const r = COMPRESS * Math.sqrt(au) * scale;
      return lum(seen, Math.round(W / 2 + r * Math.cos(i / 57.3)), Math.round(H / 2 + r * Math.sin(i / 57.3)));
    }).sort((a, b) => a - b);
    return values[180];
  };
  expect(ring(2.7)).toBeGreaterThan(ring(4.2) + 4);
  expect(ring(2.7)).toBeLessThan(150);
});
