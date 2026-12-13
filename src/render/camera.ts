import type { Vec3 } from "../physics/kerr";

export interface Orbit {
  azimuth: number;
  elevation: number;
  distance: number;
  /** Vertical field of view in radians, for a 16:9 or wider view. */
  fov: number;
}

const DEG = Math.PI / 180;

export const defaultOrbit: Orbit = { azimuth: 0, elevation: 3.4 * DEG, distance: 40, fov: 40 * DEG };

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export const clampOrbit = (o: Orbit): Orbit => ({
  ...o,
  elevation: clamp(o.elevation, -80 * DEG, 80 * DEG),
  distance: clamp(o.distance, 12, 80),
});

export function cameraBasis(o: Orbit): { position: Vec3; forward: Vec3; right: Vec3; up: Vec3 } {
  const ce = Math.cos(o.elevation), se = Math.sin(o.elevation);
  const ca = Math.cos(o.azimuth), sa = Math.sin(o.azimuth);
  const forward: Vec3 = [-ce * ca, -ce * sa, -se];
  return {
    position: [o.distance * ce * ca, o.distance * ce * sa, o.distance * se],
    forward,
    right: [-sa, ca, 0],
    up: [-se * ca, -se * sa, ce],
  };
}

/** Half-height of the image plane at unit depth. Widens on tall screens so the disk stays in view. */
export const viewScale = (o: Orbit, aspect: number) => Math.tan(o.fov / 2) * Math.max(1, 1.6 / aspect);

/** uv has its origin at the top left. */
export function pixelDirection(o: Orbit, [u, v]: [number, number], aspect: number): Vec3 {
  const { forward, right, up } = cameraBasis(o);
  const t = viewScale(o, aspect);
  const x = (u * 2 - 1) * t * aspect;
  const y = (1 - v * 2) * t;
  const d = [0, 1, 2].map((i) => forward[i] + right[i] * x + up[i] * y) as Vec3;
  const len = Math.hypot(...d);
  return [d[0] / len, d[1] / len, d[2] / len];
}

/** Drag distance in CSS pixels. The scene follows the pointer. */
export const orbitByDrag = (o: Orbit, dx: number, dy: number): Orbit =>
  clampOrbit({ ...o, azimuth: o.azimuth - dx * 0.005, elevation: o.elevation + dy * 0.004 });

export const zoomBy = (o: Orbit, factor: number): Orbit => clampOrbit({ ...o, distance: o.distance * factor });
