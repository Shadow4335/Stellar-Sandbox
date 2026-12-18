/** Bakes the gas once, then draws a frame: the gas and sky, the stars' light, and the two together. */
import { compute, draw, effect, frame, sampler, storage, target, texture } from "vgpu";
import noiseBake from "../render/noise.wgsl";
import bakeShader from "./bake.wgsl";
import { basis, viewScale, type PillarsCamera } from "./camera";
import type { PillarsData } from "./data";
import finishShader from "./finish.wgsl";
import mixShader from "./mix.wgsl";
import starShader from "./stars.wgsl";
import viewShader from "./view.wgsl";

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

/** How thick the gas is. */
const DENSITY = 2.1;
/** How many slightly different pictures of a resting view are averaged into one. */
const SAMPLES = 8;
/** The stars of the young cluster above, which light the pillars. */
const LIGHT = [-0.36, -0.36, 0.86].map((v, _, a) => v / Math.hypot(...a));
const SLAB = 16;

export interface PillarsFrame {
  camera: PillarsCamera;
  /** Draws coarser and faster, for while the view is being turned. */
  moving?: boolean;
  /** How far up the picture is shifted, as a share of its height. */
  lift?: number;
}

/** Numbers from 0 to 1 that come out the same every time. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The n-th of a run of well spread numbers from 0 to 1. */
function spread(n: number, base: number) {
  let part = 1, sum = 0;
  for (let i = n; i > 0; i = Math.floor(i / base)) sum += (part /= base) * (i % base);
  return sum;
}

/** Webb's stars set at depths round the pillars and repeated to either side, then many faint ones far off. */
function scatter(seen: Float32Array): Float32Array {
  const random = seeded(7);
  const count = seen.length / 6;
  let left = Infinity, right = -Infinity;
  for (let i = 0; i < count; i++) {
    left = Math.min(left, seen[i * 6]);
    right = Math.max(right, seen[i * 6]);
  }
  const reach = (right - left) * 0.9;
  const FAINT = 26000;
  const out = new Float32Array((count * 3 + FAINT) * 8);
  let n = 0;
  for (const side of [0, -1, 1]) {
    for (let i = 0; i < count; i++) {
      const [x, z, flux, r, g, b] = seen.subarray(i * 6, i * 6 + 6);
      // Depth is not in the picture: it is made up, and each star keeps its place as seen from Webb.
      const y = -55 + random() * 130;
      const f = (y + 222.5) / 205;
      const height = side ? 18 - z : z;
      const strength = (flux * (side ? 0.5 : 1)) ** 0.42;
      const top = Math.max(r, g, b, 0.001);
      const hue = [r, g, b].map((v) => Math.min((v / top) ** 2 * 0.9 + 0.1, 1));
      const gain = (0.08 + 1.8 * strength ** 1.6) * (0.45 + 1.1 * random());
      out.set([-0.3 + (x + side * reach + 0.3) * f, y, 9 + (height - 9) * f, strength, ...hue, gain], n++ * 8);
    }
  }
  const tints = [[1, 0.72, 0.5], [1, 0.95, 0.85], [0.7, 0.82, 1]];
  for (let i = 0; i < FAINT; i++) {
    const way = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1];
    const length = Math.hypot(...way);
    const dim = random() ** 5 * 1.1 + 0.08;
    out.set([way[0] / length, way[1] / length, way[2] / length, -1, ...tints[Math.floor(random() * 3)], -dim], n++ * 8);
  }
  return out;
}

export function createPillarsRenderer(gpu: Gpu, output: Output, data: PillarsData) {
  const { dims, voxel, lo, codes } = data.shape;
  const held = (bytes: Uint8Array) => {
    // Storage is filled four bytes at a time.
    const words = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
    words.set(bytes);
    const buffer = storage(gpu, words.length, "read");
    buffer.write(words);
    return buffer;
  };
  const lattice = texture(gpu, { kind: "3d", size: [64, 64, 64], format: "rgba8unorm", usage: ["storage_binding", "texture_binding"] });
  compute(gpu, noiseBake, { set: { lattice } }).dispatch(16, 16, 16);
  const wrap = sampler(gpu, { minFilter: "linear", magFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat" });
  const smooth_ = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
  const volume = () => texture(gpu, { kind: "3d", size: dims, format: "rgba8unorm", usage: ["storage_binding", "texture_binding"] });
  const body = volume(), haze = volume();

  const bake = compute(gpu, bakeShader);
  const inputs = { shape: held(codes), webbT: held(data.webb.rgba), bankT: held(data.bank.rgba), body, haze, lattice, wrap };
  // In slabs, so that no one piece of work holds the graphics card for long.
  for (let from = 0; from < dims[2]; from += SLAB) {
    bake.set({ bake: { lo, voxel, dims, from_z: from, light: LIGHT, k: DENSITY }, ...inputs });
    bake.dispatch(Math.ceil(dims[0] / 4), Math.ceil(dims[1] / 4), Math.ceil(Math.min(SLAB, dims[2] - from) / 4));
  }

  const make = () => target(gpu, { size: [2, 2], format: "rgba16float" });
  const sample = make(), quick = make(), glints = make();
  let kept = make(), spare = make();
  const blend = effect(gpu, mixShader);
  const detailT = held(data.detail.rgba);
  /** How many samples are in the resting picture, and of what. */
  let taken = 0, of = "";
  const march = effect(gpu, viewShader);
  const points = draw(gpu, { shader: starShader, depth: false, blend: "additive" });
  const finish = effect(gpu, finishShader);
  const list = scatter(data.stars);
  const stars = storage(gpu, list.byteLength, "read");
  stars.write(list as Float32Array<ArrayBuffer>);
  const skyT = held(data.sky.rgba);
  let size: [number, number] = [2, 2];

  function resize(width: number, height: number) {
    size = [Math.max(2, width), Math.max(2, height)];
    for (const full of [sample, kept, spare, glints]) full.resize(size);
    taken = 0;
    quick.resize([Math.max(2, size[0] >> 1), Math.max(2, size[1] >> 1)]);
  }

  /** Draws a frame. True while the resting picture could still be refined by drawing again. */
  function render({ camera, moving = false, lift = 0 }: PillarsFrame) {
    const view = JSON.stringify([camera, lift]);
    if (moving || view !== of) taken = 0;
    of = moving ? "" : view;
    if (taken >= SAMPLES) return false;
    const { position, forward, right, up } = basis(camera);
    const aspect = size[0] / size[1];
    const fov = viewScale(camera, aspect);
    const gas = moving ? quick : sample;
    // Each sample of a resting view looks through a slightly different point of its pixel.
    const shift = moving || !taken ? [0, 0] : [(spread(taken, 2) - 0.5) / size[0], (spread(taken, 3) - 0.5) / size[1]];
    march.set({
      view: {
        eye: position, fov, right, aspect, up, stride: moving ? 0.34 : 0.13, forward, lift,
        lo, k: DENSITY, size: dims.map((n) => n * voxel), turn: taken, shift, sheet: [data.detail.width, data.detail.height],
      },
      body, haze, smooth_, skyT, detailT, lattice, wrap,
    });
    points.set({
      sky: { eye: position, fov, right, aspect, up, reach: camera.distance, forward, lift, resolution: size, pad: [0, 0] },
      stars, gas: gas.color, smooth_,
    });
    if (!moving) blend.set({ mixing: { weight: 1 / (taken + 1) }, newest: sample.color, before: kept.color });
    const shown = moving ? quick : spare;
    finish.set({ gas: shown.color, light: glints.color, smooth_ });
    frame(gpu, (f) => {
      f.pass(gas, march);
      if (!moving) f.pass(spare, blend);
      f.pass({ target: glints, clear: [0, 0, 0, 0] }, (pass) => pass.draw(points, { vertices: 6, instances: list.length / 8 }));
      f.pass(output, finish);
    });
    if (moving) return false;
    [kept, spare] = [spare, kept];
    return ++taken < SAMPLES;
  }

  return { resize, draw: render };
}
