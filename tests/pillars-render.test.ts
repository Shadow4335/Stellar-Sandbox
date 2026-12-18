import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { defaultCamera, type PillarsCamera } from "../src/pillars/camera";
import { parseShape, type PillarsData } from "../src/pillars/data";
import { createPillarsRenderer } from "../src/pillars/renderer";

const [W, H] = [960, 540];
const image = (name: string) => {
  const { width, height, data } = PNG.sync.read(readFileSync(`public/pillars/${name}.png`));
  return { width, height, rgba: new Uint8Array(data.buffer, data.byteOffset, data.length) };
};
const leftHalf = ({ width, height, rgba }: { width: number; height: number; rgba: Uint8Array }) => {
  const half = new Uint8Array((width / 2) * height * 4);
  for (let y = 0; y < height; y++) half.set(rgba.subarray(y * width * 4, y * width * 4 + width * 2), y * width * 2);
  return { width: width / 2, height, rgba: half };
};
let loaded: PillarsData;
let gpu: Awaited<ReturnType<typeof init>>;
let renderer: ReturnType<typeof createPillarsRenderer>;
let out: ReturnType<typeof target>;
beforeAll(async () => {
  gpu = await init();
  const stars = readFileSync("public/pillars/stars.bin");
  const data: PillarsData = {
    shape: parseShape(new Uint8Array(gunzipSync(readFileSync("public/pillars/shape.bin")))),
    webb: image("webb"),
    // The site uses a far sharper copy, which only a browser can decode.
    detail: leftHalf(image("webb")),
    bank: image("bank"),
    sky: image("sky"),
    stars: new Float32Array(stars.buffer.slice(stars.byteOffset, stars.byteOffset + stars.length)),
  };
  out = target(gpu, { size: [W, H] });
  loaded = data;
  renderer = createPillarsRenderer(gpu, out, data);
  renderer.resize(W, H);
});
afterAll(() => gpu.dispose());

async function shoot(name: string, camera: Partial<PillarsCamera> = {}, moving = false) {
  renderer.draw({ camera: { ...defaultCamera, ...camera }, moving });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  if (process.env.SOLAR_SHOT) {
    const png = new PNG({ width: W, height: H });
    png.data.set(pixels);
    writeFileSync(`${process.env.SOLAR_SHOT}/pillars-${name}.png`, PNG.sync.write(png));
  }
  return pixels;
}
/** Red less blue, averaged over a box: warm for dust, cold for sky. */
function warmth(p: Uint8Array, x0: number, y0: number, size: number) {
  let sum = 0;
  for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) sum += p[(y * W + x) * 4] - p[(y * W + x) * 4 + 2];
  return sum / size / size;
}
const difference = (a: Uint8Array, b: Uint8Array) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 2] - b[i + 2]);
  return sum / (a.length / 4);
};

test("shows warm pillars against a cold sky", async () => {
  const p = await shoot("front");
  for (let i = 3; i < p.length; i += 4) if (p[i] !== 255) throw new Error("broken pixel");
  // The broad middle of the left pillar, against the open sky at the side.
  expect(warmth(p, 440, 250, 30)).toBeGreaterThan(30);
  expect(warmth(p, 60, 200, 60)).toBeLessThan(0);
});

test("changes when turned, and is still there from behind", async () => {
  const front = await shoot("front");
  const side = await shoot("side", { azimuth: -35 * (Math.PI / 180) });
  const back = await shoot("back", { azimuth: 90 * (Math.PI / 180) });
  expect(difference(front, side)).toBeGreaterThan(8);
  expect(difference(front, back)).toBeGreaterThan(8);
});

test("the quick picture used while dragging matches the still one closely", async () => {
  const still = await shoot("front");
  expect(difference(still, await shoot("moving", {}, true))).toBeLessThan(20);
});

test("a view left alone is refined, and then left alone", async () => {
  const camera = { ...defaultCamera, azimuth: -1.3 };
  const more = [];
  for (let i = 0; i < 9; i++) more.push(renderer.draw({ camera }));
  expect(more).toEqual([true, true, true, true, true, true, true, false, false]);
  // Turning starts it again, and a picture drawn while turning is never refined.
  expect(renderer.draw({ camera: defaultCamera })).toBe(true);
  expect(renderer.draw({ camera: defaultCamera, moving: true })).toBe(false);
});

test("the faces Webb saw are coloured from the sharp copy of its picture", async () => {
  const before = await shoot("own-colour");
  const green = new Uint8Array(loaded.detail.rgba.length);
  for (let i = 0; i < green.length; i += 4) green.set([0, 255, 0, 255], i);
  const other = createPillarsRenderer(gpu, out, { ...loaded, detail: { ...loaded.detail, rgba: green } });
  other.resize(W, H);
  other.draw({ camera: defaultCamera });
  const after = await out.color.read({ mipLevel: 0, region: "all" });
  const greenness = (p: Uint8Array, x: number, y: number) => p[(y * W + x) * 4 + 1] - p[(y * W + x) * 4];
  expect(greenness(after, 455, 265) - greenness(before, 455, 265)).toBeGreaterThan(60);
  // The open sky is untouched.
  expect(Math.abs(greenness(after, 60, 200) - greenness(before, 60, 200))).toBeLessThan(10);
});
