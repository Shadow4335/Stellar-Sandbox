import { effect, target } from "vgpu";
import { horizonRadius, iscoRadius } from "../physics/kerr";
import bakeShader from "./bake.wgsl";
import { cameraBasis, viewScale, type Orbit } from "./camera";

export const DISK_OUTER = 20;

type Gpu = Parameters<typeof target>[0];

/** Ray-traces the view once into a G-buffer of disk hits and sky directions. */
export function createBake(gpu: Gpu, size: readonly [number, number]) {
  const buffer = target(gpu, {
    size,
    colors: [{ format: "rgba16float" }, { format: "rgba16float" }, { format: "rgba16float" }],
  });
  const pass = effect(gpu, bakeShader);

  return {
    target: buffer,
    render(orbit: Orbit, spin: number) {
      const { position, forward, right, up } = cameraBasis(orbit);
      const aspect = buffer.size[0] / buffer.size[1];
      const t = viewScale(orbit, aspect);
      pass.set({
        bake: {
          position, forward, right, up,
          spin,
          isco: iscoRadius(spin),
          rPlus: horizonRadius(spin),
          diskOuter: DISK_OUTER,
          view: [t * aspect, t],
        },
      });
      pass.draw(buffer);
    },
  };
}
