/** Which body is under the pointer. */
import type { Vec3 } from "../physics/kerr";
import { basis, pixelDirection, viewScale, type SolarCamera } from "./camera";

export function pick(
  camera: SolarCamera,
  uv: [number, number],
  size: { width: number; height: number },
  bodies: readonly { center: Vec3; radius: number }[],
  /** Every body is at least this many pixels in radius to the pointer. */
  minPixels: number,
): number | null {
  const aspect = size.width / size.height;
  const dir = pixelDirection(camera, uv, aspect);
  const { position } = basis(camera);
  const pixel = (2 * viewScale(camera, aspect)) / size.height;
  let direct: number | null = null, near: number | null = null;
  let depth = Infinity, miss = 1;
  bodies.forEach(({ center, radius }, i) => {
    const c = center.map((v, k) => v - position[k]) as Vec3;
    const along = c[0] * dir[0] + c[1] * dir[1] + c[2] * dir[2];
    if (along <= 0) return;
    const off = Math.hypot(c[0] - dir[0] * along, c[1] - dir[1] * along, c[2] - dir[2] * along);
    if (off <= radius && along < depth) [direct, depth] = [i, along];
    const widened = off / Math.max(radius, along * pixel * minPixels);
    if (widened <= miss) [near, miss] = [i, widened];
  });
  return direct ?? near;
}
