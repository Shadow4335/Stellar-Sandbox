/** The pulsar's camera: it orbits the star, and distances are in stellar radii (12 km each). */
import { basis, orbitBy, viewScale, type SolarCamera } from "../solar/camera";

export { basis, orbitBy, viewScale };
export type PulsarCamera = SolarCamera;

const DEG = Math.PI / 180;
/** Closest the camera may come to the centre: just off the surface. */
export const MIN_DISTANCE = 1.6;
/** Far enough out to see the whole light cylinder of every fast pulsar. */
export const MAX_DISTANCE = 9000;
export const defaultCamera: PulsarCamera = {
  azimuth: -70 * DEG, elevation: 24 * DEG, distance: 20, fov: 45 * DEG, target: [0, 0, 0],
};

export const zoomBy = (c: PulsarCamera, factor: number): PulsarCamera => ({
  ...c,
  distance: Math.min(Math.max(c.distance * factor, MIN_DISTANCE), MAX_DISTANCE),
});

/** The camera moved to look from Earth: over the star in the direction the pulses are measured. */
export const fromEarth = (c: PulsarCamera, view: number, distance = 22): PulsarCamera => ({
  ...c, azimuth: 0, elevation: Math.PI / 2 - view, distance, roll: 0,
});
