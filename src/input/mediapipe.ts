/** The real camera and MediaPipe hand detector. Everything is loaded from this project. */
import type { HandDetector } from "./hand-control";

export const openCamera = () =>
  navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });

const FILES = [
  "/mediapipe/wasm/vision_wasm_internal.js",
  "/mediapipe/wasm/vision_wasm_internal.wasm",
  "/mediapipe/hand_landmarker.task",
];
let warmed = false;

/** Puts the tracker's 19 MB in the browser cache before it is needed, such as during the camera prompt. */
export function preloadDetector() {
  if (warmed) return;
  warmed = true;
  // A failure here is left for loadDetector to report.
  void import("@mediapipe/tasks-vision").catch(() => {});
  for (const file of FILES) void fetch(file).then((response) => response.arrayBuffer()).catch(() => {});
}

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
