import { compute, effect, frame, sampler, storage, target, texture } from "vgpu";
import { blackbodyTable } from "../physics/blackbody";
import { createGas, GRID, innerRadius } from "../sim/gas";
import { temperatureProfile } from "../physics/disk";
import { iscoRadius } from "../physics/kerr";
import { createBake, DISK_OUTER } from "./bake";
import bloomShader from "./bloom.wgsl";
import { clampOrbit, defaultOrbit, type Orbit } from "./camera";
import compositeShader from "./composite.wgsl";
import noiseShader from "./noise.wgsl";
import shadeShader from "./shade.wgsl";

export type Look = "film" | "physics";
export type Quality = "low" | "medium" | "high";

export interface Settings {
  look: Look;
  spin: number;
  quality: Quality;
}

const SCALE: Record<Quality, number> = { low: 0.5, medium: 0.75, high: 1 };
const DRAG_SCALE = 0.35;
const LEVELS = 5;
/** Most samples taken along one pass through the disk. */
const SAMPLES: Record<Quality, number> = { low: 7, medium: 14, high: 26 };
const PEAK_KELVIN = 4600;
/** Simulated time (in units of GM/c^3) per second on screen; matches FLOW in shade.wgsl. */
const FLOW = 4;

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

export function createRenderer(gpu: Gpu, output: Output, initial: Settings) {
  const settings = { ...initial };
  let orbit = defaultOrbit;
  let dragging = false;
  let [width, height] = output.size;
  let dirty = true;

  const bake = createBake(gpu, [2, 2]);
  const scene = target(gpu, { size: [2, 2], format: "rgba16float" });
  const levels = Array.from({ length: LEVELS }, () => target(gpu, { size: [1, 1], format: "rgba16float" }));
  const shade = effect(gpu, shadeShader);
  const downs = levels.map(() => effect(gpu, bloomShader));
  const composite = effect(gpu, compositeShader);
  const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });

  const lattice = texture(gpu, {
    kind: "3d",
    size: [64, 64, 64],
    format: "rgba8unorm",
    usage: ["storage_binding", "texture_binding"],
  });
  compute(gpu, noiseShader, { set: { lattice } }).dispatch(16, 16, 16);
  const wrap = sampler(gpu, {
    minFilter: "linear",
    magFilter: "linear",
    addressModeU: "repeat",
    addressModeV: "repeat",
    addressModeW: "repeat",
  });
  const profile = storage(gpu, 256 * 4, "read");
  const colours = storage(gpu, 256 * 16, "read");
  colours.write(blackbodyTable(256, 800, 20000) as Float32Array<ArrayBuffer>);
  let profileSpin = -1;
  shade.set({ lattice, wrap, profile, colours });

  const gas = createGas(gpu, settings.spin);
  const stirring = { turbulence: 1, infall: 1 };
  // Let orbital shear draw the first clumps into streaks before anyone sees them.
  for (let i = 0; i < 80; i++) gas.step(2, stirring);
  let lastTime: number | undefined;

  function rebuild() {
    const scale = SCALE[settings.quality] * (dragging ? Math.min(1, DRAG_SCALE / SCALE[settings.quality]) : 1);
    const size = [Math.max(2, Math.round(width * scale)), Math.max(2, Math.round(height * scale))] as const;
    bake.resize(size);
    scene.resize(size);
    let source = scene;
    levels.forEach((level, i) => {
      level.resize([Math.max(1, size[0] >> (i + 1)), Math.max(1, size[1] >> (i + 1))]);
      downs[i].set({
        bloom: { texel: source.texelSize, threshold: i === 0 ? 0.8 : 0 },
        src: source.color,
        samp: linear,
      });
      source = level;
    });

    bake.render(orbit, settings.spin);
    shade.set({ rays: bake.texture });
    if (profileSpin !== settings.spin) {
      profile.write(temperatureProfile(settings.spin, 256) as Float32Array<ArrayBuffer>);
      profileSpin = settings.spin;
    }
    const [b1, b2, b3, b4, b5] = levels.map((l) => l.color);
    composite.set({ scene: scene.color, b1, b2, b3, b4, b5, samp: linear });
  }

  return {
    scene,
    setOrbit(next: Orbit, isDragging: boolean) {
      orbit = clampOrbit(next);
      dragging = isDragging;
      dirty = true;
    },
    update(change: Partial<Settings>) {
      if (change.spin !== undefined && change.spin !== settings.spin) dirty = true;
      if (change.quality !== undefined && change.quality !== settings.quality) dirty = true;
      Object.assign(settings, change);
      gas.setSpin(settings.spin);
    },
    stir(change: Partial<typeof stirring>) {
      Object.assign(stirring, change);
    },
    /** Drops a knot of gas off to one side, clear of the controls, so it orbits into view. */
    dropClump() {
      gas.dropClump(8 + 5 * Math.random(), orbit.azimuth - 1.2 + (Math.random() - 0.5) * 0.6);
    },
    resize(w: number, h: number) {
      if (w === width && h === height) return;
      [width, height] = [w, h];
      dirty = true;
    },
    frame(time: number) {
      if (dirty) {
        rebuild();
        dirty = false;
      }
      gas.step((time - (lastTime ?? time)) * FLOW, stirring);
      lastTime = time;
      shade.set({
        gas: gas.buffer,
        shade: {
          gasMin: innerRadius(settings.spin),
          gasMax: GRID.outer,
          time,
          spin: settings.spin,
          isco: iscoRadius(settings.spin),
          diskOuter: DISK_OUTER,
          physics: settings.look === "physics" ? 1 : 0,
          samples: SAMPLES[settings.quality],
          peakKelvin: PEAK_KELVIN,
        },
      });
      frame(gpu, (f) => {
        f.pass(scene, shade);
        levels.forEach((level, i) => f.pass(level, downs[i]));
        f.pass(output, composite);
      });
    },
  };
}
