import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createRenderer } from "../src/render/renderer";
import { defaultCamera, project, type SolarCamera } from "../src/solar/camera";
import { layout, paths } from "../src/solar/orbits";
import { createSolarRenderer } from "../src/solar/renderer";

const [DISK_LIMIT, RING_LIMIT] = [0.004, 3.5];
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

/** Linear light of the black hole view before bloom, as brightness compressed into 0 to 1. */
async function hole(width: number, height: number) {
  const out = target(gpu, { size: [width, height] });
  const renderer = createRenderer(gpu, out, { look: "film", spin: 0.6, quality: "high" });
  renderer.frame(5);
  const hdr = await renderer.scene.color.readFloats({ mipLevel: 0, region: "all" });
  return Float32Array.from({ length: width * height }, (_, i) => {
    const light = (hdr[i * 4] + hdr[i * 4 + 1] + hdr[i * 4 + 2]) / 3;
    return light / (1 + light);
  });
}

/** Mean difference, inside a box, between a picture and one drawn several times finer and averaged down. */
function roughness(
  plain: ArrayLike<number>, fine: ArrayLike<number>, width: number, times: number, channels: number,
  [x0, y0, x1, y1]: number[],
) {
  let total = 0, count = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++)
      for (let c = 0; c < channels; c++) {
        let sum = 0;
        for (let j = 0; j < times; j++)
          for (let i = 0; i < times; i++) sum += fine[((y * times + j) * width * times + x * times + i) * channels + c];
        total += Math.abs(plain[(y * width + x) * channels + c] - sum / (times * times));
        count++;
      }
  return total / count;
}

test("stars stay points where the hole bends their light", async () => {
  const [w, h] = [960, 540];
  const light = await hole(w, h);
  // The sky above the halo: every bright patch there is a star.
  const seen = new Uint8Array(w * h);
  let longest = 0, stars = 0;
  for (let y = 0; y < 90; y++)
    for (let x = 0; x < w; x++) {
      if (seen[y * w + x] || light[y * w + x] < 0.2) continue;
      stars++;
      const queue = [[x, y]];
      seen[y * w + x] = 1;
      let [left, right, top, bottom] = [x, x, y, y];
      while (queue.length) {
        const [a, b] = queue.pop()!;
        [left, right, top, bottom] = [Math.min(left, a), Math.max(right, a), Math.min(top, b), Math.max(bottom, b)];
        for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
          if (c < 0 || c >= w || d < 0 || d >= h || seen[d * w + c] || light[d * w + c] < 0.2) continue;
          seen[d * w + c] = 1;
          queue.push([c, d]);
        }
      }
      longest = Math.max(longest, right - left + 1, bottom - top + 1);
    }
  expect(stars).toBeGreaterThan(10);
  expect(longest).toBeLessThanOrEqual(5);
});

test("the front of the disk has no weave from stepping over its detail", async () => {
  const [w, h] = [640, 360];
  const value = roughness(await hole(w, h), await hole(w * 3, h * 3), w, 3, 1, [250, 188, 390, 208]);
  console.log("disk roughness", value);
  expect(value).toBeLessThan(DISK_LIMIT);
});

test("Saturn's rings have smooth edges", async () => {
  const [w, h] = [640, 360];
  const placed = layout(9800, 0);
  const saturn = placed.find((p) => p.body.name === "Saturn")!;
  const camera: SolarCamera = { ...defaultCamera, target: saturn.center, distance: saturn.radius * 7 };
  const draw = async (times: number) => {
    const out = target(gpu, { size: [w * times, h * times] });
    const renderer = createSolarRenderer(gpu, out);
    renderer.resize(w * times, h * times);
    renderer.draw({ camera, placed, paths: paths(9800), mix: 0, time: 0, days: 9800 });
    return out.color.read({ mipLevel: 0, region: "all" });
  };
  // A box round the leftmost tip of the outer ring.
  const n = saturn.pole;
  const a = [n[1], -n[0], 0].map((v) => v / Math.hypot(n[0], n[1]));
  const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
  let tip = [w, h];
  for (let i = 0; i < 360; i++) {
    const t = (i / 180) * Math.PI;
    const point = saturn.center.map((v, k) => v + 2.25 * saturn.radius * (a[k] * Math.cos(t) + b[k] * Math.sin(t)));
    const uv = project(camera, point as [number, number, number], w / h)!;
    if (uv[0] * w < tip[0]) tip = [uv[0] * w, uv[1] * h];
  }
  const [x, y] = tip.map(Math.round);
  const value = roughness(await draw(1), await draw(3), w, 3, 4, [x - 4, y - 14, x + 56, y + 14]);
  console.log("ring roughness", value);
  expect(value).toBeLessThan(RING_LIMIT);
});
