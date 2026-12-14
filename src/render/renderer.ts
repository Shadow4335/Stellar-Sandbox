import { effect, frame, sampler, storage, target } from "vgpu";
import { blackbodyTable } from "../physics/blackbody";
import { createGas, GRID, innerRadius } from "../sim/gas";
import { temperatureProfile } from "../physics/disk";
import { horizonRadius, iscoRadius } from "../physics/kerr";
import { createBake, DISK_OUTER } from "./bake";
import bloomShader from "./bloom.wgsl";
import { clampOrbit, defaultOrbit, viewScale, type Orbit } from "./camera";
import compositeShader from "./composite.wgsl";
import flareShader from "./flare.wgsl";
import shadeShader from "./shade.wgsl";
import { createStreakTable } from "./streak-table";

export type Look = "film" | "physics";
/** A white hole is a black hole run backwards in time: the same bending of light, but all flows out. */
export type Hole = "black" | "white";
export type Quality = "low" | "medium" | "high";

export interface Settings {
  look: Look;
  spin: number;
  quality: Quality;
  hole?: Hole;
}

const SCALE: Record<Quality, number> = { low: 0.5, medium: 0.75, high: 1 };
const DRAG_SCALE = 0.35;
const LEVELS = 5;
/** Most samples taken along one pass through the disk. */
const SAMPLES: Record<Quality, number> = { low: 7, medium: 14, high: 26 };
const PEAK_KELVIN = 4600;
/** Simulated time (in units of GM/c^3) per second on screen; matches FLOW in shade.wgsl. */
const FLOW = 4;
/** How much faster gas leaves a white hole than it sinks into a black one; more would upset the gas model. */
const OUTRUSH = 4;

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

export function createRenderer(gpu: Gpu, output: Output, initial: Settings) {
  const settings = { ...initial };
  let orbit = defaultOrbit;
  let dragging = false;
  let [width, height] = output.size;
  let dirty = true;
  // Whether anything on screen has changed since the last draw, other than time passing.
  let stale = true;

  const bake = createBake(gpu, [2, 2]);
  const scene = target(gpu, { size: [2, 2], format: "rgba16float" });
  const levels = Array.from({ length: LEVELS }, () => target(gpu, { size: [1, 1], format: "rgba16float" }));
  const shade = effect(gpu, shadeShader);
  const downs = levels.map(() => effect(gpu, bloomShader));
  const composite = effect(gpu, compositeShader);
  // The scene with a white hole's flair in it, which is composited in its place.
  const flared = target(gpu, { size: [2, 2], format: "rgba16float" });
  const flare = effect(gpu, flareShader);
  const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });

  const { table: streakTable, lattice, wrap } = createStreakTable(gpu);
  const profile = storage(gpu, 256 * 4, "read");
  const colours = storage(gpu, 256 * 16, "read");
  colours.write(blackbodyTable(256, 800, 20000) as Float32Array<ArrayBuffer>);
  let profileSpin = -1;
  shade.set({ lattice, wrap, profile, colours, streakTable });

  const gas = createGas(gpu, settings.spin);
  const stirring = { turbulence: 1, infall: 1 };
  /** The same stirring, with the drift turned outwards, and hurried, for a white hole. */
  const flow = () => (settings.hole === "white" ? { ...stirring, infall: -OUTRUSH * stirring.infall } : stirring);
  // Let orbital shear draw the first clumps into streaks before anyone sees them.
  for (let i = 0; i < 80; i++) gas.step(2, flow());
  let lastTime: number | undefined;
  // When the view last became a white hole, and whether it has just done so.
  let burstAt = -1000;
  let bursting = false;

  function rebuild() {
    const scale = SCALE[settings.quality] * (dragging ? Math.min(1, DRAG_SCALE / SCALE[settings.quality]) : 1);
    const size = [Math.max(2, Math.round(width * scale)), Math.max(2, Math.round(height * scale))] as const;
    bake.resize(size);
    scene.resize(size);
    flared.resize(size);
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
    composite.set({ b1, b2, b3, b4, b5, samp: linear });
    flare.set({ scene: scene.color, samp: linear });
  }

  return {
    scene,
    gas,
    setOrbit(next: Orbit, isDragging: boolean) {
      orbit = clampOrbit(next);
      dragging = isDragging;
      dirty = true;
      stale = true;
    },
    update(change: Partial<Settings>) {
      if (change.spin !== undefined && change.spin !== settings.spin) dirty = true;
      if (change.quality !== undefined && change.quality !== settings.quality) dirty = true;
      if (change.hole === "white" && settings.hole !== "white") bursting = true;
      Object.assign(settings, change);
      gas.setSpin(settings.spin);
      stale = true;
    },
    stir(change: Partial<typeof stirring>) {
      Object.assign(stirring, change);
    },
    /**
     * Drops a knot of gas off to one side, clear of the controls, so it orbits into view. A white hole
     * throws it out from close in instead.
     */
    dropClump() {
      const r = settings.hole === "white" ? iscoRadius(settings.spin) * 1.25 + Math.random() : 8 + 5 * Math.random();
      gas.dropClump(r, orbit.azimuth - 1.2 + (Math.random() - 0.5) * 0.6);
      stale = true;
    },
    resize(w: number, h: number) {
      if (w === width && h === height) return;
      [width, height] = [w, h];
      dirty = true;
      stale = true;
    },
    /** Forces the next frame to draw, for when the canvas may have lost its picture. */
    invalidate() {
      stale = true;
    },
    /** Draws if anything has changed. Returns whether it did. */
    frame(time: number) {
      if (!stale && time === lastTime) return false;
      stale = false;
      if (dirty) {
        rebuild();
        dirty = false;
      }
      if (bursting) {
        burstAt = time;
        bursting = false;
      }
      const white = settings.hole === "white";
      if (white) {
        flare.set({
          flare: {
            // The hole's shadow looks about 5.2 GM/c^2 across its radius from far off.
            radius: 5.2 / orbit.distance / viewScale(orbit, scene.size[0] / scene.size[1]),
            time,
            age: time - burstAt,
          },
        });
      }
      composite.set({ scene: white ? flared.color : scene.color });
      gas.step((time - (lastTime ?? time)) * FLOW, flow());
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
          white: settings.hole === "white" ? 1 : 0,
          horizon: horizonRadius(settings.spin),
        },
      });
      frame(gpu, (f) => {
        f.pass(scene, shade);
        levels.forEach((level, i) => f.pass(level, downs[i]));
        if (white) f.pass(flared, flare);
        f.pass(output, composite);
      });
      return true;
    },
  };
}
