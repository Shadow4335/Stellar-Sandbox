# Hand control: design

## Intent
Orbit and zoom the black hole with a hand in front of the built-in camera, without touching the computer.
(The "for showing it off hands-free" reading is an assumption; the user did not correct it.)

"Pan", "tilt" and "zoom" mean the view's three existing values: azimuth, elevation and distance.

## Behaviour
- A "Hand control" button, off by default. Turning it on asks for camera permission.
- One hand pinching (thumb to index) and moving pans and tilts, like grabbing the scene.
- Two hands pinching: spreading apart zooms in, bringing together zooms out.
- An open hand does nothing. Releasing a pinch stops the view.
- Hand tremor must not move the view, so the picture sharpens while a pinch is held still.
- A small mirrored camera preview shows the tracked points and "Pan/tilt", "Zoom" or "Idle".
- Turning it off, or opening the Explainer tab, stops the camera.
- Mouse, touch and keys keep working.

## Constraints and privacy
- Tracking runs in the browser. Its files are served from this project.
- No request leaves the computer while hand control runs.
- `@mediapipe/tasks-vision` is pinned to 0.10.35. Version 1.4.0 posts usage logs to
  `odml.pa.googleapis.com`; 0.10.35 contains no such URL.
- Denied permission, no camera or a failed load show a plain message; the simulation keeps running.
- Frame rate with tracking on is measured and reported. Targets stay 30 fps High, 60 fps Low.

## Approaches
- **Grab and drag (chosen by the user):** precise, nothing moves by accident; the arm has to travel.
- Joystick (hand off-centre keeps turning): less tiring, but drifts and stays blurry while turning.

Tracking library (builder's call): MediaPipe Hand Landmarker, 21 points per hand, about 8 MB model
plus about 11 MB runtime. TensorFlow.js hand pose adds weight around the same model; hand-written
motion tracking cannot find a pinch reliably.

## Non-goals
Gestures for spin, quality, pause or "Drop a clump". Sliding the view off the hole.
