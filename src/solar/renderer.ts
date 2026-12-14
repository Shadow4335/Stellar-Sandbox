/** Draws one frame: the ray-cast scene, then the bloom and tone mapping shared with the black hole. */
import { draw, effect, frame, sampler, storage, target } from "vgpu";
import bloomShader from "../render/bloom.wgsl";
import compositeShader from "../render/composite.wgsl";
import { generateBelts } from "./belts";
import { createBelts } from "./belts-gpu";
import { basis, viewScale, type SolarCamera } from "./camera";
import { createMaps } from "./maps";
import { COMPRESS, type Placed, type paths } from "./orbits";
import solarShader from "./solar.wgsl";

type Gpu = Parameters<typeof target>[0];
type Output = ReturnType<typeof target>;

const LEVELS = 5;

export interface SolarFrame {
  camera: SolarCamera;
  placed: Placed[];
  paths: ReturnType<typeof paths>;
  mix: number;
  /** Drives the moving parts of the surfaces: clouds and the Sun. */
  time: number;
  /** Days since J2000, which places the belts. */
  days: number;
  /** The wandering planet, while there is one. Drawn after the known bodies. */
  rogue?: Placed;
}

export function createSolarRenderer(gpu: Gpu, output: Output, rocks = generateBelts()) {
  // Depth is only for the belts: rocks hide one another.
  const scene = target(gpu, { size: [2, 2], format: "rgba16float", depth: true });
  const levels = Array.from({ length: LEVELS }, () => target(gpu, { size: [1, 1], format: "rgba16float" }));
  const solar = draw(gpu, { shader: solarShader, depth: false });
  const downs = levels.map(() => effect(gpu, bloomShader));
  const composite = effect(gpu, compositeShader);
  const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear" });
  const maps = createMaps(gpu);
  const belts = createBelts(gpu, rocks);
  let size: [number, number] = [2, 2];
  let bodies: ReturnType<typeof storage> | undefined;
  let lines: ReturnType<typeof storage> | undefined;

  function resize(width: number, height: number) {
    size = [Math.max(2, width), Math.max(2, height)];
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
    const [b1, b2, b3, b4, b5] = levels.map((l) => l.color);
    composite.set({ scene: scene.color, b1, b2, b3, b4, b5, samp: linear });
  }

  function render({ camera, placed: known, paths, mix, time, days, rogue }: SolarFrame) {
    const placed = rogue ? [...known, rogue] : known;
    const { offset, forward, right, up } = basis(camera);
    // Relative to the camera while still in double precision.
    const relative = (p: number[]) => p.map((v, k) => v - camera.target[k] - offset[k]);
    const packed = new Float32Array(placed.length * 16);
    placed.forEach((p, i) => {
      const look = [...p.body.color, p.body.surface, p.body.map ?? -1, ...(p.body.axes ?? [1, 1]), 0];
      packed.set([...relative(p.center), p.radius, ...p.pole, p.spin, ...look], i * 16);
    });
    const orbitData = new Float32Array(paths.length * 8);
    paths.forEach((p, i) => orbitData.set([...p.normal, p.a, ...p.axis, p.e], i * 8));
    // Room for the rogue, whether or not it is here yet.
    bodies ??= storage(gpu, (known.length + 1) * 64, "read");
    lines ??= storage(gpu, orbitData.byteLength, "read");
    bodies.write(packed);
    lines.write(orbitData);

    const aspect = size[0] / size[1];
    const t = viewScale(camera, aspect);
    solar.set({
      scene: {
        forward,
        mixReal: mix,
        right,
        compress: COMPRESS,
        up,
        ringed: placed.findIndex((p) => p.body.rings),
        view: [t * aspect, t],
        resolution: size,
        sun: relative([0, 0, 0]),
        count: placed.length,
        time,
        textured: maps.ready ? 1 : 0,
        // The belts' dust settles out of sight once they have been scattered.
        dust: belts.disturbed ? 0.35 : 1,
      },
      maps: maps.surfaces,
      wrap: maps.wrap,
      bodies,
      paths: lines,
    });
    const seen = {
      camera: {
        forward,
        mixReal: mix,
        right,
        compress: COMPRESS,
        up,
        days,
        sun: relative([0, 0, 0]),
        clock: time,
        view: [t * aspect, t],
        resolution: size,
        count: placed.length,
        disturbed: belts.disturbed ? 1 : 0,
      },
      small: belts.orbits,
      states: belts.buffer,
      bodies,
    };
    belts.rocks.set(seen);
    belts.points.set(seen);
    frame(gpu, (f) => {
      f.pass(scene, (pass) => {
        pass.draw(solar);
        pass.draw(belts.rocks, { vertices: 6, instances: belts.count });
        pass.draw(belts.points, { vertices: 6, instances: belts.count });
      });
      levels.forEach((level, i) => f.pass(level, downs[i]));
      f.pass(output, composite);
    });
  }

  return { resize, draw: render, maps, belts };
}
