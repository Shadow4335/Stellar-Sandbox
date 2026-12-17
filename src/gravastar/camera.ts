/** An orbit camera round the gravastar, in horizon radii. */
import { basis, orbitBy, viewScale, type SolarCamera } from "../solar/camera";

export { basis, orbitBy, viewScale };
export type GravastarCamera = SolarCamera;

const DEG = Math.PI / 180;
/** Outside the largest shell, and far enough out to take in the disk. */
export const MIN_DISTANCE = 4;
export const MAX_DISTANCE = 60;
export const defaultCamera: GravastarCamera = {
  azimuth: -90 * DEG, elevation: 7 * DEG, distance: 17, fov: 50 * DEG, target: [0, 0, 0],
};

export const zoomBy = (c: GravastarCamera, factor: number): GravastarCamera => ({
  ...c,
  distance: Math.min(Math.max(c.distance * factor, MIN_DISTANCE), MAX_DISTANCE),
});
