import { init } from "vgpu/node";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createGas, GRID, radiusAt } from "../src/sim/gas";

let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

const calm = { turbulence: 0, infall: 0 };
const stirred = { turbulence: 1, infall: 1 };

/** Total mass: density times the area of each cell. */
function mass(cells: Float32Array, spin: number) {
  let total = 0;
  for (let i = 0; i < GRID.radial; i++) {
    const area = radiusAt(i + 1, spin) ** 2 - radiusAt(i, spin) ** 2;
    for (let j = 0; j < GRID.azimuthal; j++) total += cells[(i * GRID.azimuthal + j) * 4] * area;
  }
  return total;
}

function ringOf(r: number, spin: number) {
  let i = 0;
  while (radiusAt(i + 1, spin) < r) i++;
  return i;
}

describe("gas simulation", () => {
  test("stays finite, non-negative and steady over a long stirred run", async () => {
    const gas = createGas(gpu, 0.6);
    const before = mass(await gas.read(), 0.6);
    for (let i = 0; i < 400; i++) gas.step(2, stirred);
    const cells = await gas.read();
    expect(cells.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < cells.length; i += 4) expect(cells[i]).toBeGreaterThanOrEqual(0);
    expect(Math.abs(mass(cells, 0.6) / before - 1)).toBeLessThan(0.2);
  });

  test("a clump orbits at the Kerr rate", async () => {
    const gas = createGas(gpu, 0.6);
    gas.dropClump(10, 1);
    for (let i = 0; i < 25; i++) gas.step(2, calm);
    const cells = await gas.read();
    const i = ringOf(10, 0.6);
    let best = 0, peak = -1;
    for (let j = 0; j < GRID.azimuthal; j++) {
      const density = cells[(i * GRID.azimuthal + j) * 4];
      if (density > peak) [best, peak] = [j, density];
    }
    const found = ((best + 0.5) / GRID.azimuthal) * 2 * Math.PI;
    const r = Math.sqrt(radiusAt(i, 0.6) * radiusAt(i + 1, 0.6));
    const expected = 1 + 50 / (r ** 1.5 + 0.6);
    expect(Math.abs(found - expected)).toBeLessThan((2 * Math.PI) / GRID.azimuthal * 2);
  });

  test("dropping a clump adds gas, and repeated drops stay bounded", async () => {
    const gas = createGas(gpu, 0.6);
    const before = mass(await gas.read(), 0.6);
    gas.dropClump(10, 0);
    expect(mass(await gas.read(), 0.6)).toBeGreaterThan(before + 1);
    for (let i = 0; i < 40; i++) gas.dropClump(10, 0);
    const cells = await gas.read();
    let densest = 0;
    for (let i = 0; i < cells.length; i += 4) densest = Math.max(densest, cells[i]);
    expect(densest).toBeLessThanOrEqual(6);
  });

  test("a long pause advances by no more than one bounded step", async () => {
    const a = createGas(gpu, 0.6), b = createGas(gpu, 0.6);
    a.step(1000, stirred);
    b.step(2, stirred);
    expect(await a.read()).toEqual(await b.read());
  });

  test("changing spin keeps the gas finite", async () => {
    const gas = createGas(gpu, 0);
    gas.setSpin(0.999);
    for (let i = 0; i < 20; i++) gas.step(2, stirred);
    expect((await gas.read()).every(Number.isFinite)).toBe(true);
  });
});
