import { compute, pingPongStorage } from "vgpu";
import { horizonRadius, iscoRadius } from "../physics/kerr";
import gasShader from "./gas.wgsl";

export const GRID = { radial: 192, azimuthal: 512, outer: 22 };
const MAX_STEP = 2;
const SUBSTEP = 0.025;

export interface GasControls {
  turbulence: number;
  infall: number;
}

type Gpu = Parameters<typeof compute>[0];

export const innerRadius = (spin: number) => 1.1 * horizonRadius(spin);

/** Radius of ring edge i. */
export const radiusAt = (i: number, spin: number) =>
  innerRadius(spin) * (GRID.outer / innerRadius(spin)) ** (i / GRID.radial);

export function createGas(gpu: Gpu, initialSpin: number) {
  const state = pingPongStorage(gpu, GRID.radial * GRID.azimuthal * 16);
  const passes = {
    seed: compute(gpu, gasShader, { entry: "seed" }),
    orbit: compute(gpu, gasShader, { entry: "orbit" }),
    flux: compute(gpu, gasShader, { entry: "flux" }),
    drop: compute(gpu, gasShader, { entry: "drop" }),
  };
  let spin = initialSpin;
  let time = 0;
  let controls: GasControls = { turbulence: 0, infall: 0 };

  function run(name: keyof typeof passes, dt: number, clump: [number, number] = [0, 0]) {
    const pass = passes[name];
    const params = {
      rMin: innerRadius(spin),
      rMax: GRID.outer,
      spin,
      isco: iscoRadius(spin),
      dt,
      time,
      ...controls,
      clump,
    };
    // Each entry point only binds what it reads.
    pass.set(name === "seed" ? { params, dst: state.write } : { params, src: state.read, dst: state.write });
    pass.dispatch(GRID.azimuthal / 8, GRID.radial / 8);
    state.swap();
  }

  run("seed", 0);

  return {
    get buffer() {
      return state.read;
    },
    step(dt: number, next: GasControls) {
      const span = Math.min(Math.max(dt, 0), MAX_STEP);
      if (span === 0) return;
      controls = next;
      time += span;
      run("orbit", span);
      const substeps = Math.ceil(span / SUBSTEP);
      for (let i = 0; i < substeps; i++) run("flux", span / substeps);
    },
    dropClump(r: number, phi: number) {
      run("drop", 0, [r, phi]);
    },
    setSpin(next: number) {
      spin = next;
    },
    async read() {
      return new Float32Array(await state.read.read());
    },
  };
}
