import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createRenderer, type Hole, type Look } from "../src/render/renderer";
import { GRID, radiusAt } from "../src/sim/gas";

const [W, H] = [320, 180];
let gpu: Awaited<ReturnType<typeof init>>;
beforeAll(async () => { gpu = await init(); });
afterAll(() => gpu.dispose());

function open(hole: Hole, look: Look = "film") {
  const out = target(gpu, { size: [W, H] });
  const renderer = createRenderer(gpu, out, { hole, look, spin: 0.6, quality: "high" });
  const shoot = async (time: number, name?: string) => {
    renderer.frame(time);
    const pixels = await out.color.read({ mipLevel: 0, region: "all" });
    const hdr = await renderer.scene.color.readFloats({ mipLevel: 0, region: "all" });
    if (name && process.env.HOLE_SHOT) {
      const png = new PNG({ width: W, height: H });
      png.data.set(pixels);
      writeFileSync(`${process.env.HOLE_SHOT}/${name}.png`, PNG.sync.write(png));
    }
    return { pixels, hdr };
  };
  return { renderer, shoot };
}

/** Summed light in a box of pixels. */
function box(data: ArrayLike<number>, x0: number, y0: number, x1: number, y1: number) {
  let sum = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      sum += data[i] + data[i + 1] + data[i + 2];
    }
  return sum;
}
const middle = (data: ArrayLike<number>) => box(data, 150, 74, 170, 86) / 240;

describe("a white hole", () => {
  test.each(["film", "physics"] as const)("%s: shines where the black hole is dark", async (look) => {
    const black = await open("black", look).shoot(5, `black-${look}`);
    const white = await open("white", look).shoot(5, `white-${look}`);
    expect(middle(black.pixels)).toBeLessThan(40);
    expect(middle(white.pixels)).toBeGreaterThan(200);
  });

  test("bends the far sky exactly as the black hole does", async () => {
    const black = await open("black").shoot(5);
    const white = await open("white").shoot(5);
    for (const [x, y] of [[0, 0], [W - 40, 0], [0, H - 20], [W - 40, H - 20]]) {
      expect(box(white.hdr, x, y, x + 40, y + 20)).toBeCloseTo(box(black.hdr, x, y, x + 40, y + 20), 3);
    }
  });

  test("with physics, the side turning towards us shines brighter", async () => {
    const { hdr } = await open("white", "physics").shoot(5);
    expect(box(hdr, 142, 72, 156, 84) / box(hdr, 164, 72, 178, 84)).toBeGreaterThan(1.3);
  });

  test("boils: the light coming out of it keeps changing", async () => {
    const hole = open("white");
    const before = (await hole.shoot(5)).pixels;
    const after = (await hole.shoot(6.5)).pixels;
    let changed = 0;
    for (let y = 70; y < 90; y++)
      for (let x = 145; x < 175; x++) changed += Math.abs(before[(y * W + x) * 4] - after[(y * W + x) * 4]);
    expect(changed / 600).toBeGreaterThan(3);
  });

  /** Mean radius of the freshly thrown gas, weighted by its heat. */
  async function clumpRadius(renderer: ReturnType<typeof createRenderer>) {
    const data = await renderer.gas.read();
    let sum = 0, weight = 0;
    for (let k = 0; k < data.length / 4; k++) {
      const heat = data[k * 4 + 1];
      sum += heat * radiusAt(Math.floor(k / GRID.azimuthal) + 0.5, 0.6);
      weight += heat;
    }
    return sum / weight;
  }

  // Gas sinks into a black hole slowly and is flung out of a white one fast.
  test.each([["white", 1, 0.6], ["black", -1, 0.15]] as const)("%s: thrown gas moves the right way", async (hole, sign, least) => {
    const { renderer } = open(hole);
    renderer.frame(5);
    renderer.dropClump();
    renderer.frame(5.01);
    const start = await clumpRadius(renderer);
    for (let t = 5.5; t <= 11; t += 0.5) renderer.frame(t);
    expect(((await clumpRadius(renderer)) - start) * sign).toBeGreaterThan(least);
  });

  test("switching back gives a dark centre again", async () => {
    const hole = open("white");
    await hole.shoot(5);
    hole.renderer.update({ hole: "black" });
    expect(middle((await hole.shoot(5.1)).pixels)).toBeLessThan(40);
  });
});

describe("its cinematic flair", () => {
  const all = (p: ArrayLike<number>) => box(p, 0, 0, W, H) / (W * H);

  test("a blue lens streak runs past the ends of the disk", async () => {
    const black = (await open("black").shoot(5)).pixels;
    const white = (await open("white").shoot(5, "streak")).pixels;
    const blue = (p: ArrayLike<number>) => {
      let sum = 0;
      for (let y = 89; y < 92; y++) for (let x = 0; x < 8; x++) sum += p[(y * W + x) * 4 + 2];
      return sum / 24;
    };
    expect(blue(white) - blue(black)).toBeGreaterThan(20);
  });

  test("a shockwave sweeps outwards every few seconds", async () => {
    const hole = open("white");
    // Just after a pulse starts it passes high above the hole; late in the cycle that sky is quiet.
    const passing = (await hole.shoot(7 * 2 + 0.95, "pulse")).pixels;
    const quiet = (await hole.shoot(7 * 2 + 5)).pixels;
    expect((box(passing, 150, 6, 170, 14) - box(quiet, 150, 6, 170, 14)) / 160).toBeGreaterThan(20);
  });

  test("bursts into life when switched to, then settles", async () => {
    const steady = all((await open("white").shoot(5.3)).pixels);
    const hole = open("black");
    await hole.shoot(5);
    hole.renderer.update({ hole: "white" });
    await hole.shoot(5.05);
    const flash = all((await hole.shoot(5.3, "flash")).pixels);
    expect(flash - steady).toBeGreaterThan(30);
  });
});
