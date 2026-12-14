/** An orbit camera around a movable target. */
import type { Vec3 } from "../physics/kerr";
import { rolled, unrolled } from "../render/camera";

export interface SolarCamera {
  azimuth: number;
  elevation: number;
  distance: number;
  fov: number;
  /** How far the picture is turned clockwise, in radians. */
  roll?: number;
  target: Vec3;
}

const DEG = Math.PI / 180;
export const MIN_DISTANCE = 1e-5;
export const MAX_DISTANCE = 200;
/** How close the camera may come to any body's centre, in its radii. */
export const CLEARANCE = 1.4;
/** How close zooming goes to the body looked at: near enough to fill the height, with its edge still in view. */
export const ZOOM_STOP = 2;
export const defaultCamera: SolarCamera = { azimuth: -90 * DEG, elevation: 32 * DEG, distance: 40, fov: 45 * DEG, target: [0, 0, 0] };

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function basis(c: SolarCamera) {
  const ce = Math.cos(c.elevation), se = Math.sin(c.elevation);
  const ca = Math.cos(c.azimuth), sa = Math.sin(c.azimuth);
  const offset: Vec3 = [c.distance * ce * ca, c.distance * ce * sa, c.distance * se];
  return {
    offset,
    position: [c.target[0] + offset[0], c.target[1] + offset[1], c.target[2] + offset[2]] as Vec3,
    forward: [-ce * ca, -ce * sa, -se] as Vec3,
    ...rolled([-sa, ca, 0], [-se * ca, -se * sa, ce], c.roll),
  };
}

/** Half-height of the image plane at unit depth. Widens on tall screens. */
export const viewScale = (c: SolarCamera, aspect: number) => Math.tan(c.fov / 2) * Math.max(1, 1.6 / aspect);

/** uv has its origin at the top left. Mirrors solar.wgsl. */
export function pixelDirection(c: SolarCamera, [u, v]: [number, number], aspect: number): Vec3 {
  const { forward, right, up } = basis(c);
  const t = viewScale(c, aspect);
  const x = (u * 2 - 1) * t * aspect, y = (1 - v * 2) * t;
  const d = [0, 1, 2].map((i) => forward[i] + right[i] * x + up[i] * y) as Vec3;
  const length = Math.hypot(...d);
  return [d[0] / length, d[1] / length, d[2] / length];
}

/** Where a point appears, as uv; null if it is behind the camera. */
export function project(c: SolarCamera, point: Vec3, aspect: number): [number, number] | null {
  const { position, forward, right, up } = basis(c);
  const rel: Vec3 = [point[0] - position[0], point[1] - position[1], point[2] - position[2]];
  const depth = dot(rel, forward);
  if (depth <= 0) return null;
  const t = viewScale(c, aspect);
  return [(dot(rel, right) / depth / (t * aspect) + 1) / 2, (1 - dot(rel, up) / depth / t) / 2];
}

export const orbitBy = (c: SolarCamera, dx: number, dy: number): SolarCamera => {
  const [x, y] = unrolled(dx, dy, c.roll);
  return { ...c, azimuth: c.azimuth - x * 0.005, elevation: clamp(c.elevation + y * 0.004, -88 * DEG, 88 * DEG) };
};

export const zoomBy = (c: SolarCamera, factor: number, min = MIN_DISTANCE): SolarCamera => ({
  ...c,
  distance: clamp(c.distance * factor, min, MAX_DISTANCE),
});

/**
 * The camera moved, if need be, to stay outside every body. It takes the shortest way out, so a moon
 * passing by is slid around rather than jumped over, and it still looks at the same target.
 */
export function solid(c: SolarCamera, bodies: readonly { center: Vec3; radius: number }[]): SolarCamera {
  // Measured from the target, which keeps specks far from the Sun exact.
  let at = basis(c).offset;
  let moved = false;
  for (const { center, radius } of bodies) {
    const from = center.map((v, i) => v - c.target[i]) as Vec3;
    const out = at.map((v, i) => v - from[i]) as Vec3;
    const length = Math.hypot(...out);
    const least = radius * CLEARANCE;
    if (length >= least * (1 - 1e-9)) continue;
    const way: Vec3 = length > 0 ? [out[0] / length, out[1] / length, out[2] / length] : [0, 0, 1];
    at = from.map((v, i) => v + way[i] * least) as Vec3;
    moved = true;
  }
  if (!moved) return c;
  const distance = Math.hypot(...at);
  return { ...c, distance, azimuth: Math.atan2(at[1], at[0]), elevation: Math.asin(at[2] / distance) };
}
