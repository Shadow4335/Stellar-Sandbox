import { compute, texture } from "vgpu";
import { horizonRadius } from "../physics/kerr";
import { cameraCovectors, cameraFrame } from "../physics/observer";
import bakeShader from "./bake.wgsl";
import { cameraBasis, viewScale, type Orbit } from "./camera";

export const DISK_OUTER = 20;
const LAYERS = 8;

type Gpu = Parameters<typeof texture>[0];

/** Ray-traces the view once: redshift constants, sky direction and passes through the disk layer. */
export function createBake(gpu: Gpu, size: readonly [number, number]) {
  const create = (s: readonly [number, number]) =>
    texture(gpu, {
      kind: "2d-array",
      size: [s[0], s[1]],
      layers: LAYERS,
      format: "rgba16float",
      usage: ["storage_binding", "texture_binding", "copy_src"],
    });
  const pass = compute(gpu, bakeShader);
  let [width, height] = size;
  let rays = create(size);

  return {
    get texture() {
      return rays;
    },
    resize(next: readonly [number, number]) {
      if (next[0] === width && next[1] === height) return;
      [width, height] = next;
      rays.destroy();
      rays = create(next);
    },
    render(orbit: Orbit, spin: number) {
      const { position, forward, right, up } = cameraBasis(orbit);
      const covectors = cameraCovectors(cameraFrame(position, { right, up, forward }, spin), spin);
      const aspect = width / height;
      const t = viewScale(orbit, aspect);
      pass.set({
        bake: {
          position,
          spin,
          ...covectors,
          view: [t * aspect, t],
          rPlus: horizonRadius(spin),
          diskOuter: DISK_OUTER,
        },
        rays,
      });
      pass.dispatch(Math.ceil(width / 8), Math.ceil(height / 8));
    },
  };
}
