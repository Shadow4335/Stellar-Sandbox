/** Owns the camera and hand detector, so both are always released together. */
import type { Hand } from "./gestures";

export interface HandDetector {
  detect(video: HTMLVideoElement, timestampMs: number): Hand[];
  close(): void;
}

export interface HandDeps {
  openCamera(): Promise<MediaStream>;
  loadDetector(): Promise<HandDetector>;
}

export function createHandControl(deps: HandDeps, video: HTMLVideoElement, onEnded: (message: string) => void) {
  let stream: MediaStream | null = null;
  let detector: HandDetector | null = null;
  let generation = 0;
  let seen = -1;

  const release = (camera: MediaStream | null) => camera?.getTracks().forEach((t) => t.stop());

  function stop() {
    generation++;
    release(stream);
    detector?.close();
    stream = null;
    detector = null;
    video.srcObject = null;
  }

  async function start() {
    stop();
    const mine = generation;
    const stale = () => mine !== generation;
    try {
      const camera = await deps.openCamera();
      if (stale()) {
        release(camera);
        return false;
      }
      stream = camera;
      for (const track of camera.getTracks()) {
        track.addEventListener("ended", () => {
          if (stale()) return;
          stop();
          onEnded("The camera stopped. Turn hand control on again.");
        });
      }
      video.srcObject = camera;
      await video.play();
      const loaded = await deps.loadDetector();
      if (stale()) {
        loaded.close();
        return false;
      }
      detector = loaded;
      seen = -1;
      return true;
    } catch (error) {
      // A failure after stop() is the expected fallout of stopping, not something to report.
      if (stale()) return false;
      stop();
      throw error;
    }
  }

  return {
    get active() {
      return detector !== null;
    },
    start,
    stop,
    /** Hands in the newest camera frame, or null if there is no new frame. */
    read(now: number): Hand[] | null {
      if (!detector || video.readyState < 2 || video.currentTime === seen) return null;
      seen = video.currentTime;
      return detector.detect(video, now);
    },
  };
}

export function errorMessage(error: unknown) {
  switch ((error as Error | undefined)?.name) {
    case "NotAllowedError":
      return "Camera access was blocked. Allow the camera for this page, then try again.";
    case "NotFoundError":
      return "No camera was found.";
    case "NotReadableError":
      return "The camera is in use by another app.";
    default:
      return "Hand tracking could not start. Reload the page and try again.";
  }
}
