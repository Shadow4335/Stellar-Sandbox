/** Draws one frame: the star and its magnetosphere, then the bloom and tone mapping shared with the other views. */
import { draw, effect, frame, sampler, target } from "vgpu";
import bloomShader from "../render/bloom.wgsl";
import compositeShader from "../render/composite.wgsl";
import { basis, viewScale, type PulsarCamera } from "./camera";
import {
  beamHalfAngle, compactness, emissionHeight, LIGHT, lightCylinder, polarCap, schwarzschildRadius, STAR,
  type Pulsar,
} from "./physics";
import pulsarShader from "./pulsar.wgsl";

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

const LEVELS = 5;
/** The magnetosphere's march is the costly part and all soft glow, so it is drawn this much smaller. */
const AIR_SCALE = 0.5;

export interface PulsarFrame {
  camera: PulsarCamera;
  pulsar: Pulsar;
  /** How far the star has turned, in radians. */
  phase: number;
  /** Drives the drift of plasma along the field. */
  time: number;
  /** How far to lift the star off the middle of the screen, as a share of its height: room for the controls. */
  lift?: number;
  /** How much of a supernova remnant fills the sky, 0 to 1. */
  nebula?: number;
}

/** Everything the shader needs that follows from the pulsar's numbers; in stellar radii. */
export function derive(pulsar: Pulsar) {
  const R = STAR.radiusKm;
  return {
    compactness: compactness(R, schwarzschildRadius(STAR.massSun)),
    // The turn of the star while light crosses one stellar radius.
    lag: ((2 * Math.PI) / pulsar.period) * (R / LIGHT),
    lightCylinder: lightCylinder(pulsar.period) / R,
    emission: 1 + emissionHeight(pulsar.period) / R,
    rho: beamHalfAngle(pulsar.period, R),
    cap: polarCap(pulsar.period, R),
  };
}

export function createPulsarRenderer(gpu: Gpu, output: Output) {
  const scene = target(gpu, { size: [2, 2], format: "rgba16float" });
  const levels = Array.from({ length: LEVELS }, () => target(gpu, { size: [1, 1], format: "rgba16float" }));
  const air = target(gpu, { size: [1, 1], format: "rgba16float" });
  const march = draw(gpu, { shader: pulsarShader, depth: false, entry: { fragment: "fs_volume" } });
  const star = draw(gpu, { shader: pulsarShader, depth: false });
  const downs = levels.map(() => effect(gpu, bloomShader));
  const composite = effect(gpu, compositeShader);
  const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
  let size: [number, number] = [2, 2];

  function resize(width: number, height: number) {
    size = [Math.max(2, width), Math.max(2, height)];
    scene.resize(size);
    air.resize([Math.ceil(size[0] * AIR_SCALE), Math.ceil(size[1] * AIR_SCALE)]);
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

  function render({ camera, pulsar, phase, time, lift = 0, nebula = 0 }: PulsarFrame) {
    const { position, forward, right, up } = basis(camera);
    const aspect = size[0] / size[1];
    const t = viewScale(camera, aspect);
    const uniforms = {
      forward,
      phase,
      right,
      tilt: pulsar.tilt,
      up,
      ...derive(pulsar),
      eye: position,
      view: [t * aspect, t],
      resolution: size,
      time,
      volume: Math.min(camera.distance * 1.3 + 12, 30_000),
      glow: 1,
      lift,
      beta: ((2 * Math.PI * STAR.radiusKm) / pulsar.period) / LIGHT,
      nebula,
    };
    march.set({ scene: { ...uniforms, resolution: air.size } });
    star.set({ scene: uniforms });
    frame(gpu, (f) => {
      f.pass(air, (pass) => pass.draw(march));
      f.pass(scene, (pass) => pass.draw(star));
      levels.forEach((level, i) => f.pass(level, downs[i]));
      f.pass(output, composite);
    });
  }

  return { resize, draw: render };
}
