/** Draws one frame of the quasar, then the bloom and tone mapping shared with the other views. */
import { draw, effect, frame, sampler, storage, target } from "vgpu";
import bloomShader from "../render/bloom.wgsl";
import compositeShader from "../render/composite.wgsl";
import { blackbodyRGB } from "../physics/blackbody";
import { viewScale } from "../solar/camera";
import { frameOf, viewingAngle, type QuasarCamera } from "./camera";
import cloudShader from "./clouds.wgsl";
import {
  beta, broadLineRadius, coreVisibility, diskTable, gravitationalRadius, LIGHT_YEAR, luminosity, torusRadius,
  type Quasar,
} from "./physics";
import quasarShader from "./quasar.wgsl";

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

const LEVELS = 5;
const PROFILE = 128;
const COLOURS = 64;
const CLOUDS = 9000;
const STARS = 7000;
/** The dust is worked out at this share of the full size. */
const DUST_SCALE = 0.5;
/** The host galaxy's reach, in light-years. */
const GALAXY = 60_000;

export interface QuasarFrame {
  camera: QuasarCamera;
  quasar: Quasar & { jetLength?: number };
  /** Seconds of animation, for the disk, clouds and dust. */
  time: number;
  /** How far the knots have travelled on the approaching side of each jet: top, then bottom. */
  knots: [number, number];
  lift?: number;
}

/** How fast knots are seen to move along a jet at angle theta, from the light-travel time, in drawn units a second. */
export function knotRate(gamma: number, theta: number): number {
  const b = beta(gamma);
  return Math.min((0.22 * b) / (1 - b * Math.cos(theta)), 1.8);
}

/** Everything the shader needs that follows from the quasar's numbers, in gravitational radii. */
export function derive(q: Quasar & { jetLength?: number }) {
  const rg = gravitationalRadius(q.mass);
  const power = luminosity(q);
  return {
    blr: broadLineRadius(power) / rg,
    torus: torusRadius(power) / rg,
    jetLength: ((q.jetLength ?? 100_000) * LIGHT_YEAR) / rg,
    galaxy: (GALAXY * LIGHT_YEAR) / rg,
  };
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

export function createQuasarRenderer(gpu: Gpu, output: Output) {
  const scene = target(gpu, { size: [2, 2], format: "rgba16float" });
  const levels = Array.from({ length: LEVELS }, () => target(gpu, { size: [1, 1], format: "rgba16float" }));
  const main = draw(gpu, { shader: quasarShader, depth: false });
  const clouds = draw(gpu, { shader: cloudShader, depth: false, blend: "additive" });
  const stars = draw(gpu, { shader: cloudShader, depth: false, blend: "additive", entry: { vertex: "vs_stars" } });
  const march = draw(gpu, { shader: quasarShader, depth: false, entry: { fragment: "fs_dust" } });
  const dust = target(gpu, { size: [1, 1], format: "rgba16float" });
  const downs = levels.map(() => effect(gpu, bloomShader));
  const composite = effect(gpu, compositeShader);
  const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
  const profile = storage(gpu, PROFILE * 4, "read");
  const blackbody = storage(gpu, COLOURS * 16, "read");
  blackbody.write(colours() as Float32Array<ArrayBuffer>);
  let size: [number, number] = [2, 2];
  let known = "";
  let disk = { inner: 6, outer: 200, peak: 1e5 };

  function resize(width: number, height: number) {
    size = [Math.max(2, width), Math.max(2, height)];
    scene.resize(size);
    dust.resize([Math.max(1, Math.round(size[0] * DUST_SCALE)), Math.max(1, Math.round(size[1] * DUST_SCALE))]);
    // A resized target is a new texture, so it is bound again.
    main.set({ dustMap: dust.color, dustSampler: linear });
    let source = scene;
    levels.forEach((level, i) => {
      level.resize([Math.max(1, size[0] >> (i + 1)), Math.max(1, size[1] >> (i + 1))]);
      downs[i].set({ bloom: { texel: source.texelSize, threshold: i === 0 ? 0.8 : 0 }, src: source.color, samp: linear });
      source = level;
    });
    const [b1, b2, b3, b4, b5] = levels.map((l) => l.color);
    composite.set({ scene: scene.color, b1, b2, b3, b4, b5, samp: linear });
  }

  function render({ camera, quasar, time, knots, lift = 0 }: QuasarFrame) {
    // The disk's temperatures only change with the hole itself.
    const key = `${quasar.mass}:${quasar.eddington}:${quasar.spin}`;
    if (key !== known) {
      known = key;
      const table = diskTable(quasar, PROFILE);
      profile.write(table.values as Float32Array<ArrayBuffer>);
      disk = table;
    }
    const { eye, forward, right, up } = frameOf(camera);
    const aspect = size[0] / size[1];
    const t = viewScale({ azimuth: 0, elevation: 0, distance: 1, fov: camera.fov, target: [0, 0, 0] }, aspect);
    const lengths = derive(quasar);
    const dist = 10 ** camera.zoom;
    const theta = viewingAngle(camera);
    const show = coreVisibility(theta);
    const uniforms = {
      forward,
      dist,
      right,
      zoom: camera.zoom,
      up,
      spin: quasar.spin,
      eye,
      time,
      view: [t * aspect, t],
      resolution: size,
      diskInner: disk.inner,
      diskOuter: disk.outer,
      peakKelvin: disk.peak,
      lift,
      torus: lengths.torus,
      jetLength: lengths.jetLength,
      galaxy: lengths.galaxy,
      gamma: quasar.gamma,
      jet: quasar.jet,
      // Inside the dust's own hole there is nothing between the camera and the core.
      coreShow: dist < lengths.torus * 0.9 ? 1 : show,
      knots,
      dustSize: dust.size,
    };
    main.set({ scene: uniforms, profile, blackbody });
    // The torus only shows from about its own size out to a few hundred times that.
    const beyond = camera.zoom - Math.log10(lengths.torus);
    const dusty = beyond > -0.25 && beyond < 3;
    if (dusty) march.set({ scene: uniforms, blackbody });
    const reach = camera.zoom - Math.log10(lengths.blr);
    const smooth = (a: number, b: number, x: number) => {
      const s = Math.min(Math.max((x - a) / (b - a), 0), 1);
      return s * s * (3 - 2 * s);
    };
    const weight = smooth(-0.7, -0.1, reach) * (1 - smooth(1.4, 2.1, reach));
    clouds.set({
      clouds: {
        forward,
        dist: dist / lengths.blr,
        right,
        weight: weight * (dist < lengths.torus * 0.9 ? 1 : show),
        up,
        time,
        eye,
        lift,
        view: [t * aspect, t],
        resolution: size,
      },
    });
    const spread = dist / lengths.galaxy;
    const starry = smooth(0.03, 0.3, spread) * (1 - smooth(8, 30, spread));
    stars.set({
      clouds: { forward, dist: spread, right, weight: starry, up, time, eye, lift, view: [t * aspect, t], resolution: size },
    });
    frame(gpu, (f) => {
      if (dusty) f.pass(dust, (pass) => pass.draw(march));
      f.pass(scene, (pass) => {
        pass.draw(main);
        if (starry > 0) pass.draw(stars, { vertices: 6, instances: STARS });
        if (weight > 0) pass.draw(clouds, { vertices: 6, instances: CLOUDS });
      });
      levels.forEach((level, i) => f.pass(level, downs[i]));
      f.pass(output, composite);
    });
  }

  return { resize, draw: render };
}
