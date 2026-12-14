/** The belts on the graphics card: their orbits, their state once disturbed, and how they are drawn. */
import { compute, draw, storage } from "vgpu";
import { STRIDE } from "./belts";
import simShader from "./belts-sim.wgsl";
import beltShader from "./belts.wgsl";
import { ROGUE_MASS, type Rogue } from "./rogue";

type Gpu = Parameters<typeof storage>[0];

/** The longest single step of the integration, in days. */
const MAX_STEP = 2;

export function createBelts(gpu: Gpu, data: Float32Array<ArrayBuffer>) {
  const count = data.length / STRIDE;
  const orbits = storage(gpu, data.byteLength, "read");
  orbits.write(data);
  const states = storage(gpu, count * 32);
  const seed = compute(gpu, simShader, { entry: "seed" });
  const advance = compute(gpu, simShader, { entry: "advance" });
  const bodiesAs = (vertex: string, fragment: string, write: boolean) => draw(gpu, {
    shader: beltShader,
    entry: { vertex, fragment },
    blend: "alpha",
    writeMask: ["r", "g", "b"],
    depth: { write, compare: "less-equal" },
  });
  // The solid ones leave their depth behind; points are then hidden wherever a rock stands before them.
  const rocks = bodiesAs("vs_rock", "fs_rock", true);
  const points = bodiesAs("vs_point", "fs_point", false);
  let disturbed = false;

  return {
    count,
    rocks,
    points,
    orbits,
    buffer: states,
    get disturbed() {
      return disturbed;
    },
    /** Leaves the set orbits, starting from where everything is at `days`. */
    disturb(days: number) {
      if (disturbed) return;
      seed.set({ step: { rogue: [0, 0, 0], mass: 0, drift: [0, 0, 0], days, h: 0, substeps: 0, count }, bodies: orbits, states });
      seed.dispatch(Math.ceil(count / 64));
      disturbed = true;
    },
    calm() {
      disturbed = false;
    },
    integrate(days: number, rogue: Rogue | null) {
      if (!disturbed || days <= 0) return;
      const substeps = Math.min(Math.ceil(days / MAX_STEP), 8);
      advance.set({
        step: {
          rogue: rogue?.position ?? [0, 0, 0],
          mass: rogue ? ROGUE_MASS : 0,
          drift: rogue?.velocity ?? [0, 0, 0],
          days: 0,
          h: days / substeps,
          substeps,
          count,
        },
        states,
      });
      advance.dispatch(Math.ceil(count / 64));
    },
    /** Eight floats a body: position, padding, velocity, padding. For tests. */
    states: async () => new Float32Array(await states.read()),
  };
}
