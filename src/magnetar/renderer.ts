/** Draws one frame: the soft light, then star, sky and field lines, then the bloom shared with the other views. */
import { draw, effect, frame, sampler, storage, target } from "vgpu";
import bloomShader from "../render/bloom.wgsl";
import compositeShader from "../render/composite.wgsl";
import { compactness, fieldStrength, schwarzschildRadius, STAR } from "../pulsar/physics";
import { basis, viewScale, type MagnetarCamera } from "./camera";
import magnetarShader from "./magnetar.wgsl";
import { flareAt, resonantRadius } from "./physics";
import type { Magnetar } from "./presets";
import { fieldTable } from "./twist";

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

const LEVELS = 5;
/** The soft light is the costly part, so it is drawn this much smaller. */
const AIR_SCALE = 0.5;
const ENTRIES = 64;
/** Six rings of fourteen lines, each of 96 pieces; the same numbers are in the shader. */
const LINES = 6 * 14;
const VERTICES = 96 * 6;

export interface MagnetarFrame {
  camera: MagnetarCamera;
  magnetar: Magnetar;
  phase: number;
  time: number;
  /** Seconds since the starquake button, or nothing if there has been none. */
  flare?: number;
  /** Dims the flare's peak, for those who have asked for less motion. */
  calm?: boolean;
  lift?: number;
  nebula?: number;
}

export function createMagnetarRenderer(gpu: Gpu, output: Output) {
  const scene = target(gpu, { size: [2, 2], format: "rgba16float" });
  const levels = Array.from({ length: LEVELS }, () => target(gpu, { size: [1, 1], format: "rgba16float" }));
  const air = target(gpu, { size: [1, 1], format: "rgba16float" });
  const march = draw(gpu, { shader: magnetarShader, depth: false, entry: { fragment: "fs_volume" } });
  const star = draw(gpu, { shader: magnetarShader, depth: false, entry: { fragment: "fs_main" } });
  const lines = draw(gpu, {
    shader: magnetarShader, depth: false, blend: "additive", entry: { vertex: "vs_lines", fragment: "fs_lines" },
  });
  const downs = levels.map(() => effect(gpu, bloomShader));
  const composite = effect(gpu, compositeShader);
  const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
  const table = storage(gpu, ENTRIES * 16, "read");
  let size: [number, number] = [2, 2];
  let twisted = -1;
  let power = 1;

  function resize(width: number, height: number) {
    size = [Math.max(2, width), Math.max(2, height)];
    scene.resize(size);
    air.resize([Math.ceil(size[0] * AIR_SCALE), Math.ceil(size[1] * AIR_SCALE)]);
    // A resized target is a new texture, so it is bound again.
    star.set({ airMap: air.color, airSampler: linear });
    let source = scene;
    levels.forEach((level, i) => {
      level.resize([Math.max(1, size[0] >> (i + 1)), Math.max(1, size[1] >> (i + 1))]);
      downs[i].set({ bloom: { texel: source.texelSize, threshold: i === 0 ? 0.8 : 0 }, src: source.color, samp: linear });
      source = level;
    });
    const [b1, b2, b3, b4, b5] = levels.map((l) => l.color);
    composite.set({ scene: scene.color, b1, b2, b3, b4, b5, samp: linear });
  }

  function render({ camera, magnetar, phase, time, flare, calm = false, lift = 0, nebula = 0 }: MagnetarFrame) {
    // Solving the field takes a moment, so it is done only when the twist changes, in small steps.
    const twist = Math.round(magnetar.twist * 50) / 50;
    if (twist !== twisted) {
      twisted = twist;
      const solved = fieldTable(twist, ENTRIES);
      table.write(solved.values as Float32Array<ArrayBuffer>);
      power = solved.p;
    }
    const { position, forward, right, up } = basis(camera);
    const aspect = size[0] / size[1];
    const t = viewScale(camera, aspect);
    const burst = flareAt(flare ?? -1);
    const dim = calm ? 0.35 : 1;
    const uniforms = {
      forward,
      phase,
      right,
      tilt: magnetar.tilt,
      up,
      compactness: compactness(STAR.radiusKm, schwarzschildRadius(STAR.massSun)),
      eye: position,
      time,
      view: [t * aspect, t],
      resolution: size,
      lift,
      volume: Math.min(camera.distance * 1.3 + 30, 500),
      twist,
      power,
      resonant: resonantRadius(fieldStrength(magnetar), 1, power),
      crack: burst.crack,
      glow: burst.glow * dim,
      fireball: burst.fireball,
      shell: burst.shell,
      nebula,
    };
    march.set({ scene: { ...uniforms, resolution: air.size }, field: table });
    star.set({ scene: uniforms, field: table });
    lines.set({ scene: uniforms, field: table });
    frame(gpu, (f) => {
      f.pass(air, (pass) => pass.draw(march));
      f.pass(scene, (pass) => {
        pass.draw(star);
        pass.draw(lines, { vertices: VERTICES, instances: LINES });
      });
      levels.forEach((level, i) => f.pass(level, downs[i]));
      f.pass(output, composite);
    });
  }

  return { resize, draw: render };
}
