/** The surface maps, stacked in one texture with smaller copies for distant views. */
import { compute, sampler, texture } from "vgpu";
import mipShader from "./mips.wgsl";

type Gpu = Parameters<typeof texture>[0];

/** Layer order; solar.wgsl and bodies.ts rely on it. */
export const MAP_FILES = [
  "sun.jpg", "mercury.jpg", "venus_atmosphere.jpg", "earth_daymap.jpg", "mars.jpg", "jupiter.jpg",
  "saturn.jpg", "uranus.jpg", "neptune.jpg", "moon.jpg", "earth_nightmap.jpg", "earth_clouds.jpg",
  "saturn_ring_alpha.png",
] as const;

const [WIDTH, HEIGHT] = [2048, 1024];
const LEVELS = 9;

let downloads: Promise<Blob[]> | null = null;

/** The map files, downloaded once. Asking early means they are here by the time the view wants them. */
export function fetchMaps() {
  downloads ??= Promise.all(MAP_FILES.map(async (file) => {
    const response = await fetch(`/textures/${file}`);
    if (!response.ok) throw new Error(`Could not load ${file}: ${response.status}`);
    return response.blob();
  })).catch((error) => {
    downloads = null;
    throw error;
  });
  return downloads;
}

export function createMaps(gpu: Gpu) {
  const surfaces = texture(gpu, {
    kind: "2d-array",
    size: [WIDTH, HEIGHT],
    layers: MAP_FILES.length,
    format: "rgba8unorm",
    mipLevelCount: LEVELS,
    usage: ["texture_binding", "storage_binding", "copy_dst", "render_attachment"],
  });
  const wrap = sampler(gpu, {
    minFilter: "linear",
    magFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "repeat",
    addressModeV: "clamp-to-edge",
  });
  const half = compute(gpu, mipShader);
  const queue = gpu.device.gpu.queue;
  let ready = false;

  /** Fills one layer from decoded pixels or an image. */
  function put(layer: number, source: ImageBitmap | Uint8Array<ArrayBuffer>) {
    const target = { texture: surfaces.gpu, origin: [0, 0, layer] };
    if (source instanceof Uint8Array) {
      queue.writeTexture(target, source, { bytesPerRow: WIDTH * 4 }, [WIDTH, HEIGHT]);
    } else {
      queue.copyExternalImageToTexture({ source }, target, [WIDTH, HEIGHT]);
    }
  }

  /** Builds the smaller copies once every layer is in. */
  function finish() {
    for (let level = 1; level < LEVELS; level++) {
      const view = (mip: number) =>
        surfaces.gpu.createView({ dimension: "2d-array", baseMipLevel: mip, mipLevelCount: 1 });
      half.set({ src: view(level - 1), dst: view(level) });
      half.dispatch(Math.ceil((WIDTH >> level) / 8), Math.ceil((HEIGHT >> level) / 8), MAP_FILES.length);
    }
    ready = true;
  }

  async function load() {
    const blobs = await fetchMaps();
    await Promise.all(blobs.map(async (blob, layer) => {
      // Keep the file's own values: the shader does the colour conversion.
      const image = await createImageBitmap(blob, {
        resizeWidth: WIDTH,
        resizeHeight: HEIGHT,
        colorSpaceConversion: "none",
        premultiplyAlpha: "none",
      });
      put(layer, image);
      image.close();
    }));
    finish();
  }

  return {
    surfaces,
    wrap,
    put,
    finish,
    load,
    get ready() {
      return ready;
    },
  };
}
