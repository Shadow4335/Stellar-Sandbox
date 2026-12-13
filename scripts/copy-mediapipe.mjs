// Serves MediaPipe's runtime from this project instead of a CDN. The "module" variants are unused.
import { cpSync } from "node:fs";

cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/mediapipe/wasm", {
  recursive: true,
  filter: (path) => !path.includes("_module_"),
});
