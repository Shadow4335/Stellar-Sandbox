/** The magnetar's camera is the pulsar's, held to the range where its field is worth looking at. */
import { defaultCamera as pulsarCamera, fromEarth, orbitBy, basis, viewScale, type PulsarCamera } from "../pulsar/camera";

export { basis, fromEarth, orbitBy, viewScale };
export type MagnetarCamera = PulsarCamera;

/** Distances are in stellar radii; the Zoom slider holds their logarithm. */
export const ZOOM = { min: Math.log10(2), max: Math.log10(300) };
export const EARTH_DISTANCE = 30;
export const defaultCamera: MagnetarCamera = { ...pulsarCamera, elevation: (16 * Math.PI) / 180, distance: 28 };

export const zoomBy = (c: MagnetarCamera, factor: number): MagnetarCamera => ({
  ...c,
  distance: Math.min(Math.max(c.distance * factor, 10 ** ZOOM.min), 10 ** ZOOM.max),
});
