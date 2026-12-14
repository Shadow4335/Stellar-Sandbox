import type { Vec3 } from "../physics/kerr";

export interface Orbit {
  azimuth: number;
  elevation: number;
  distance: number;
  /** Vertical field of view in radians, for a 16:9 or wider view. */
  fov: number;
  /** How far the picture is turned clockwise, in radians. */
  roll?: number;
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
    ...rolled([-sa, ca, 0], [-se * ca, -se * sa, ce], o.roll),
  };
}

/** The screen's right and up axes, turned so that the picture rotates clockwise. */
export function rolled(right: Vec3, up: Vec3, roll = 0): { right: Vec3; up: Vec3 } {
  const c = Math.cos(roll), s = Math.sin(roll);
  return {
    right: right.map((v, i) => v * c + up[i] * s) as Vec3,
    up: up.map((v, i) => v * c - right[i] * s) as Vec3,
  };
}

/** A movement across a rolled screen, as the same movement across a level one. */
export const unrolled = (dx: number, dy: number, roll = 0): [number, number] => [
  dx * Math.cos(roll) + dy * Math.sin(roll),
  dy * Math.cos(roll) - dx * Math.sin(roll),
];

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
export const orbitByDrag = (o: Orbit, dx: number, dy: number): Orbit => {
  const [x, y] = unrolled(dx, dy, o.roll);
  return clampOrbit({ ...o, azimuth: o.azimuth - x * 0.005, elevation: o.elevation + y * 0.004 });
};

export const rollBy = <T extends { roll?: number }>(camera: T, by: number): T =>
  ({ ...camera, roll: (camera.roll ?? 0) + by });

export const zoomBy = (o: Orbit, factor: number): Orbit => clampOrbit({ ...o, distance: o.distance * factor });
