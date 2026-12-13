/** The real camera and MediaPipe hand detector. Everything is loaded from this project. */
import type { HandDetector } from "./hand-control";

export const openCamera = () =>
  navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });

export async function loadDetector(): Promise<HandDetector> {
  // Pinned to 0.10.35: later releases send usage logs to Google.
  const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const landmarker = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/mediapipe/hand_landmarker.task", delegate: "GPU" },
    runningMode: "VIDEO",
    numHands: 2,
    // Above the 0.5 default, to report fewer hands that are not there.
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.6,
  });
  return {
    detect: (video, timestampMs) => landmarker.detectForVideo(video, timestampMs).landmarks,
    close: () => landmarker.close(),
  };
}
