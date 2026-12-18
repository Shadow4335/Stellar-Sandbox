/** What the pillars are built from: files made from NASA's model and Webb's picture. */

export interface Shape {
  dims: [number, number, number];
  voxel: number;
  lo: [number, number, number];
  /** Distance to the model's surface, one byte a point: 0 to 255 is -6 to 10 units. */
  codes: Uint8Array;
}
export interface Picture {
  width: number;
  height: number;
  rgba: Uint8Array;
}
export interface PillarsData {
  shape: Shape;
  /** Webb's colours bent onto the model, with how dusty each point is beside them. */
  webb: Picture;
  /** The same colours much sharper, for the view: x -30 to 30 and z 50 down to -34. */
  detail: Picture;
  /** How thick the cloud at the base is. */
  bank: Picture;
  sky: Picture;
  /** Six numbers a star: x, z, share of the brightest one's light, colour. */
  stars: Float32Array;
}

/** Eight floats (size, spacing, corner) and then the bytes. */
export function parseShape(bytes: Uint8Array): Shape {
  const head = new Float32Array(bytes.slice(0, 32).buffer);
  return {
    dims: [head[0], head[1], head[2]],
    voxel: head[3],
    lo: [head[4], head[5], head[6]],
    codes: bytes.subarray(32),
  };
}

async function fetched(name: string): Promise<Response> {
  const response = await fetch(`/pillars/${name}`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response;
}

async function picture(name: string): Promise<Picture> {
  // As stored: no colour conversion on the way.
  const bitmap = await createImageBitmap(await (await fetched(name)).blob(), { colorSpaceConversion: "none" });
  const { width, height } = bitmap;
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0);
  return { width, height, rgba: new Uint8Array(context.getImageData(0, 0, width, height).data.buffer) };
}

export async function loadPillars(): Promise<PillarsData> {
  const unpacked = async () => {
    // Zipped by hand, under a plain name, so that no server unzips it on the way.
    const zipped = (await fetched("shape.bin")).body!.pipeThrough(new DecompressionStream("gzip"));
    return parseShape(new Uint8Array(await new Response(zipped).arrayBuffer()));
  };
  const [shape, webb, detail, bank, sky, stars] = await Promise.all([
    unpacked(), picture("webb.png"), picture("detail.webp"), picture("bank.png"), picture("sky.png"),
    fetched("stars.bin").then(async (r) => new Float32Array(await r.arrayBuffer())),
  ]);
  return { shape, webb, detail, bank, sky, stars };
}
