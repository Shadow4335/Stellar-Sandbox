import { compute, sampler, texture } from "vgpu";
import noiseShader from "./noise.wgsl";
import tableShader from "./streak-table.wgsl";

type Gpu = Parameters<typeof texture>[0];

/** Angle, radius and height layers: about 35 MB. */
const SIZE = [1024, 768, 11] as const;

/** The random lattice, and the streak pattern worked out from it once. */
export function createStreakTable(gpu: Gpu) {
  const usage: ["storage_binding", "texture_binding"] = ["storage_binding", "texture_binding"];
  const lattice = texture(gpu, { kind: "3d", size: [64, 64, 64], format: "rgba8unorm", usage });
  compute(gpu, noiseShader, { set: { lattice } }).dispatch(16, 16, 16);
  const wrap = sampler(gpu, {
    minFilter: "linear",
    magFilter: "linear",
    addressModeU: "repeat",
    addressModeV: "repeat",
    addressModeW: "repeat",
  });
  const table = texture(gpu, { kind: "3d", size: [...SIZE], format: "rgba8unorm", usage });
  compute(gpu, tableShader, { set: { lattice, wrap, table } }).dispatch(SIZE[0] / 8, SIZE[1] / 8, SIZE[2]);
  return { table, lattice, wrap };
}
