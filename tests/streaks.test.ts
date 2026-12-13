import { compute, storage } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createStreakTable } from "../src/render/streak-table";
import probe from "./streak-probe.wgsl";

let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

test("the stored streak pattern matches calculating it directly", async () => {
  const { table, lattice, wrap } = createStreakTable(gpu);
  const count = 64 * 256;
  const errors = storage(gpu, count * 4);
  compute(gpu, probe, { set: { lattice, wrap, table, errors } }).dispatch(256);
  const values = Array.from(new Float32Array(await errors.read())).sort((a, b) => a - b);
  const mean = values.reduce((s, v) => s + v, 0) / count;
  const p99 = values[Math.floor(count * 0.99)];
  console.log("mean", mean.toFixed(4), "p99", p99.toFixed(4));
  expect(mean).toBeLessThan(0.01);
  expect(p99).toBeLessThan(0.04);
});
