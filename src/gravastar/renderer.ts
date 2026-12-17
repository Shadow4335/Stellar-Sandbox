/** Draws one frame of the gravastar, then the bloom and tone mapping shared with the other views. */
import { draw, effect, frame, sampler, storage, target } from "vgpu";
import bloomShader from "../render/bloom.wgsl";
import compositeShader from "../render/composite.wgsl";
import { blackbodyRGB } from "../physics/blackbody";
import { temperatureProfile } from "../physics/disk";
import { basis, viewScale, type GravastarCamera } from "./camera";
import gravastarShader from "./gravastar.wgsl";
import { lapseRatio, shellRadius } from "./physics";

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

const LEVELS = 5;
const PROFILE = 128;
const COLOURS = 64;
export const RIPPLE_SAMPLES = 256;

export interface GravastarFrame {
  camera: GravastarCamera;
  /** How far the shell sits outside the horizon radius, as a share of it. */
  gap: number;
  /** How much of the mass the shell holds. */
  share?: number;
  /** 0 opaque to 1 clear. */
  seeThrough: number;
  kelvin: number;
  disk: boolean;
  /** Draws a black hole of the same mass instead. */
  hole: boolean;
  time: number;
  /** The wave to ripple the view with, newest first; nothing when all is quiet. */
  ripple?: Float32Array;
  lift?: number;
}

/** Colour of a blackbody at unit luminance, evenly spaced in log temperature from 1000 K to 100,000 K. */
function colours(): Float32Array {
  const table = new Float32Array(COLOURS * 4);
  for (let i = 0; i < COLOURS; i++) {
    const [r, g, b] = blackbodyRGB(1000 * 100 ** (i / (COLOURS - 1)));
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    table.set([r / y, g / y, b / y, 1], i * 4);
  }
  return table;
}

export function createGravastarRenderer(gpu: Gpu, output: Output) {
  const scene = target(gpu, { size: [2, 2], format: "rgba16float" });
  const levels = Array.from({ length: LEVELS }, () => target(gpu, { size: [1, 1], format: "rgba16float" }));
  const main = draw(gpu, { shader: gravastarShader, depth: false });
  const downs = levels.map(() => effect(gpu, bloomShader));
  const composite = effect(gpu, compositeShader);
  const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
  const profile = storage(gpu, PROFILE * 4, "read");
  const blackbody = storage(gpu, COLOURS * 16, "read");
  const wave = storage(gpu, RIPPLE_SAMPLES * 4, "read");
  // The disk of a mass that does not spin, from its innermost stable orbit out.
  profile.write(temperatureProfile(0, PROFILE) as Float32Array<ArrayBuffer>);
  blackbody.write(colours() as Float32Array<ArrayBuffer>);
  let size: [number, number] = [2, 2];

  function resize(width: number, height: number) {
    size = [Math.max(2, width), Math.max(2, height)];
    scene.resize(size);
    let source = scene;
    levels.forEach((level, i) => {
      level.resize([Math.max(1, size[0] >> (i + 1)), Math.max(1, size[1] >> (i + 1))]);
      downs[i].set({ bloom: { texel: source.texelSize, threshold: i === 0 ? 0.8 : 0 }, src: source.color, samp: linear });
      source = level;
    });
    const [b1, b2, b3, b4, b5] = levels.map((l) => l.color);
    composite.set({ scene: scene.color, b1, b2, b3, b4, b5, samp: linear });
  }

  function render({ camera, gap, share = 0, seeThrough, kelvin, disk, hole, time, ripple, lift = 0 }: GravastarFrame) {
    const { position, forward, right, up } = basis(camera);
    const aspect = size[0] / size[1];
    const t = viewScale(camera, aspect);
    if (ripple) wave.write(ripple as Float32Array<ArrayBuffer>);
    main.set({
      scene: {
        forward,
        shell: shellRadius(gap),
        right,
        seeThrough,
        up,
        kelvin,
        eye: position,
        time,
        view: [t * aspect, t],
        resolution: size,
        lift,
        disk: disk ? 1 : 0,
        hole: hole ? 1 : 0,
        ripple: ripple ? 1 : 0,
        lapse: lapseRatio(gap, share),
      },
      profile,
      blackbody,
      wave,
    });
    frame(gpu, (f) => {
      f.pass(scene, (pass) => pass.draw(main));
      levels.forEach((level, i) => f.pass(level, downs[i]));
      f.pass(output, composite);
    });
  }

  return { resize, draw: render };
}
