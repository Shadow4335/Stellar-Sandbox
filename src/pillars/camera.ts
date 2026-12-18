/** An orbit camera round the pillars, in the units of NASA's model. At rest it looks from where Webb does. */
import { basis, orbitBy as turn, type SolarCamera } from "../solar/camera";

export { basis };
export type PillarsCamera = SolarCamera;

const DEG = Math.PI / 180;
export const MIN_DISTANCE = 90;
export const MAX_DISTANCE = 320;
const MAX_TILT = 50 * DEG;
export const defaultCamera: PillarsCamera = { azimuth: -90 * DEG, elevation: 0, distance: 205, fov: 22 * DEG, target: [-0.3, -17.5, 9] };

export const orbitBy = (c: PillarsCamera, dx: number, dy: number): PillarsCamera => {
  const next = turn(c, dx, dy);
  return { ...next, elevation: Math.min(Math.max(next.elevation, -MAX_TILT), MAX_TILT) };
};

export const zoomBy = (c: PillarsCamera, factor: number): PillarsCamera => ({
  ...c,
  distance: Math.min(Math.max(c.distance * factor, MIN_DISTANCE), MAX_DISTANCE),
});

/** Half-height of the image plane at unit depth: the pillars' height on a wide screen, their width on a tall one. */
export const viewScale = (_: PillarsCamera, aspect: number) => Math.max(46, 24 / aspect) / 205;
