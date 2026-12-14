import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { generateBelts, smallPosition, unpack } from "../src/solar/belts";
import { createBelts } from "../src/solar/belts-gpu";
import { defaultCamera } from "../src/solar/camera";
import { layout, mapDistance, paths } from "../src/solar/orbits";
import { createSolarRenderer } from "../src/solar/renderer";
import { advanceRogue, launchRogue } from "../src/solar/rogue";

let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

const data = generateBelts();
const all = unpack(data);
const sample = all.map((_, i) => i).filter((i) => all[i].kind !== "trojan" && i % 50 === 0);
const apart = (states: Float32Array, i: number, p: number[]) =>
  Math.hypot(states[i * 8] - p[0], states[i * 8 + 1] - p[1], states[i * 8 + 2] - p[2]);

test("under the Sun alone, the integrator keeps to the orbits", async () => {
  const belts = createBelts(gpu, data);
  belts.disturb(9800);
  for (let i = 0; i < 100; i++) belts.integrate(2, null);
  const states = await belts.states();
  for (const i of sample) {
    const expected = smallPosition(all[i], 10_000);
    // Within half a percent of its distance, after 200 days.
    expect(apart(states, i, expected)).toBeLessThan(0.005 * Math.hypot(...expected));
  }
});

test("a passing rogue planet throws objects off their orbits", async () => {
  const belts = createBelts(gpu, data);
  belts.disturb(9800);
  let rogue = launchRogue();
  for (let i = 0; i < 2000; i++) {
    belts.integrate(3, rogue);
    rogue = advanceRogue(rogue, 3);
  }
  const states = await belts.states();
  const moved = sample.filter((i) => apart(states, i, smallPosition(all[i], 15_800)) > 1);
  expect(moved.length).toBeGreaterThan(sample.length * 0.3);
  expect(states.every(Number.isFinite)).toBe(true);
});

test("a rock is drawn where its orbit puts it", async () => {
  const [W, H] = [640, 360];
  const out = target(gpu, { size: [W, H] });
  const renderer = createSolarRenderer(gpu, out);
  renderer.resize(W, H);
  const rock = all[sample[3]];
  const at = smallPosition(rock, 9800);
  const k = mapDistance(Math.hypot(...at), 0) / Math.hypot(...at);
  const camera = { ...defaultCamera, target: at.map((v) => v * k) as [number, number, number], distance: 0.15 };
  renderer.draw({ camera, placed: layout(9800, 0), paths: paths(9800), mix: 0, time: 0, days: 9800 });
  const pixels = await out.color.read({ mipLevel: 0, region: "all" });
  let brightest = 0;
  for (let y = H / 2 - 4; y < H / 2 + 4; y++) {
    for (let x = W / 2 - 4; x < W / 2 + 4; x++) {
      const i = (y * W + x) * 4;
      brightest = Math.max(brightest, pixels[i] + pixels[i + 1] + pixels[i + 2]);
    }
  }
  expect(brightest).toBeGreaterThan(90);
});
