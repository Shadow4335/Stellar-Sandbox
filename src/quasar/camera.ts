/** An orbit camera for something spanning nine powers of ten: distance is held as its logarithm. */
import { basis, type SolarCamera } from "../solar/camera";
import { unrolled } from "../render/camera";
import { gravitationalRadius, LIGHT_YEAR, type Quasar } from "./physics";

const DEG = Math.PI / 180;

export interface QuasarCamera {
  azimuth: number;
  /** Above the disk's plane. The jets leave it at right angles, so this also sets the viewing angle. */
  elevation: number;
  /** log10 of the distance from the hole in gravitational radii. */
  zoom: number;
  fov: number;
  roll?: number;
}

export const defaultCamera: QuasarCamera = { azimuth: -70 * DEG, elevation: 42 * DEG, zoom: 2.1, fov: 45 * DEG };

/** Nearest and farthest zoom: just outside the inner disk, out to where both jets fit. */
export function zoomRange(q: Quasar & { jetLength?: number }): [number, number] {
  const length = ((q.jetLength ?? 100_000) * LIGHT_YEAR) / gravitationalRadius(q.mass);
  return [1.3, Math.log10(length * 3)];
}

export const zoomBy = (c: QuasarCamera, factor: number, [near, far]: [number, number]): QuasarCamera => ({
  ...c,
  zoom: Math.min(Math.max(c.zoom + Math.log10(factor), near), far),
});

/** Glides towards the zoom asked for, the same however long the frames are. */
export const easeZoom = (now: number, wanted: number, dt: number) => now + (wanted - now) * (1 - Math.exp(-7 * dt));

export const orbitBy = (c: QuasarCamera, dx: number, dy: number): QuasarCamera => {
  const [x, y] = unrolled(dx, dy, c.roll);
  const elevation = Math.min(Math.max(c.elevation + y * 0.004, -89 * DEG), 89 * DEG);
  return { ...c, azimuth: c.azimuth - x * 0.005, elevation };
};

/** Angle between the line to the viewer and the jet that leaves the disk's top face. */
export const viewingAngle = (c: QuasarCamera) => Math.PI / 2 - c.elevation;
/** Which jet is coming towards the viewer. */
export const jetSide = (c: QuasarCamera) => (c.elevation >= 0 ? 1 : -1);

/** Directions of the camera. The eye is at distance 1: the shader scales by the zoom. */
export function frameOf(c: QuasarCamera) {
  const flat: SolarCamera = { azimuth: c.azimuth, elevation: c.elevation, distance: 1, fov: c.fov, roll: c.roll, target: [0, 0, 0] };
  const { offset, forward, right, up } = basis(flat);
  return { eye: offset, forward, right, up };
}

