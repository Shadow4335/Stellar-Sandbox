# Hand Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Pan, tilt and zoom the black hole by pinching in front of the built-in camera.

**Architecture:** A pure gesture reader turns hand landmarks into the drag and zoom amounts that
`orbitByDrag` and `zoomBy` already accept. A small controller owns the camera and detector lifetime.
`src/ui/sim.ts` reads it once per animation frame and calls its existing `move()`.

**Tech Stack:** TypeScript, Vite, vitest, `@mediapipe/tasks-vision` 0.10.35 (Hand Landmarker).

**Spec:** `docs/superpowers/specs/2026-12-13-hand-control-design.md`

## Global Constraints

- Branch `hand-control`; commit after each task.
- `@mediapipe/tasks-vision` pinned to exactly `0.10.35`. Never upgrade: 1.4.0 posts logs to Google.
- No request to any host but the page's own while hand control runs.
- Off by default. Nothing MediaPipe-related is downloaded by the page until it is turned on.
- Mouse, touch and keys keep working.
- Targets stay 30 fps High, 60 fps Low with tracking on.
- Zoom stays within the existing 12–80 distance clamp.

## Review Focus

- Turned off, or Explainer opened, while the permission prompt or model load is pending: the camera
  light must go out. (Task 2)
- A resting fist reads like a pinch: the view must not move. (Task 1)
- The camera is unplugged or taken by another app mid-session: control turns off with a message. (Task 2)
- A hand leaves the frame mid-pinch, or a second person's hand appears: no jump. (Task 1)
- Tracking shares the graphics card: High must stay at 30 fps or more. (Task 3)

---

### Task 1: Gesture reader

**Files:** Create `src/input/gestures.ts`, `tests/gestures.test.ts`.

**Interfaces (produces):**
```ts
export interface Point { x: number; y: number }
/** 21 MediaPipe landmarks, 0..1 of the camera image, not mirrored. */
export type Hand = readonly Point[];
export type Mode = "idle" | "move" | "zoom";
export interface GestureState { mode: Mode; pinched: Point[]; anchor: Point | null; spread: number | null }
export const idleState: GestureState;
export function readHands(state: GestureState, hands: readonly Hand[], aspect: number):
  { state: GestureState; dx: number; dy: number; zoom: number }; // zoom 1 = no change
```

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "vitest";
import { idleState, readHands, type GestureState, type Hand } from "../src/input/gestures";

/** Palm size is 0.15. `gap` is thumb tip to index tip; `reach` is index tip height above the wrist. */
function hand(x: number, y: number, gap = 0.02, reach = 0.2): Hand {
  const points = Array.from({ length: 21 }, () => ({ x, y }));
  points[0] = { x, y: y + 0.2 };
  points[9] = { x, y: y + 0.05 };
  points[4] = { x: x - gap / 2, y: y + 0.2 - reach };
  points[8] = { x: x + gap / 2, y: y + 0.2 - reach };
  return points;
}
const open = (x: number, y: number) => hand(x, y, 0.12);

function play(frames: Hand[][]) {
  let state: GestureState = idleState;
  return frames.map((hands) => {
    const out = readHands(state, hands, 1);
    state = out.state;
    return out;
  });
}
const total = (out: ReturnType<typeof play>) =>
  out.reduce((s, o) => ({ dx: s.dx + o.dx, dy: s.dy + o.dy, zoom: s.zoom * o.zoom }), { dx: 0, dy: 0, zoom: 1 });

describe("gestures", () => {
  test("an open hand does nothing", () => {
    const out = play([[open(0.7, 0.4)], [open(0.4, 0.6)]]);
    expect(out[1].state.mode).toBe("idle");
    expect(total(out)).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("a pinch drags, mirrored like the preview", () => {
    const out = play([[hand(0.7, 0.4)], [hand(0.6, 0.5)]]);
    expect(out[1].state.mode).toBe("move");
    expect(out[1].dx).toBeGreaterThan(60);
    expect(out[1].dy).toBeGreaterThan(60);
  });

  test("tremor does not move the view", () => {
    const frames = [0, 0.004, -0.003, 0.002, -0.004, 0].map((n) => [hand(0.5 + n, 0.4 - n / 2)]);
    expect(total(play(frames))).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("letting go stops, and pinching elsewhere does not jump", () => {
    const out = play([[hand(0.7, 0.4)], [open(0.7, 0.4)], [open(0.3, 0.6)], [hand(0.3, 0.6)]]);
    expect(total(out)).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("two pinches spreading zoom in, closing zoom out", () => {
    const apart = play([[hand(0.4, 0.4), hand(0.6, 0.4)], [hand(0.3, 0.4), hand(0.7, 0.4)]]);
    expect(apart[1].state.mode).toBe("zoom");
    expect(total(apart).zoom).toBeLessThan(0.8);
    expect(total(apart).dx).toBe(0);
    const closing = play([[hand(0.3, 0.4), hand(0.7, 0.4)], [hand(0.4, 0.4), hand(0.6, 0.4)]]);
    expect(total(closing).zoom).toBeGreaterThan(1.2);
  });

  test("dropping from two pinches to one does not jump", () => {
    const out = play([[hand(0.3, 0.4), hand(0.7, 0.4)], [hand(0.3, 0.4), open(0.7, 0.4)]]);
    expect(out[1]).toMatchObject({ dx: 0, dy: 0, zoom: 1 });
  });

  test("a slightly loosened pinch holds, but would not start one", () => {
    const loose = (x: number) => hand(x, 0.4, 0.067);
    expect(play([[hand(0.7, 0.4)], [loose(0.64)]])[1].state.mode).toBe("move");
    expect(play([[loose(0.7)]])[0].state.mode).toBe("idle");
  });

  test("a closed fist is not a pinch", () => {
    expect(play([[hand(0.5, 0.4, 0.02, 0.12)]])[0].state.mode).toBe("idle");
  });

  test("a different hand appearing far away does not jump", () => {
    const out = play([[hand(0.2, 0.4)], [hand(0.8, 0.6)]]);
    expect(total(out)).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("losing the hand goes idle", () => {
    expect(play([[hand(0.5, 0.4)], []])[1].state.mode).toBe("idle");
  });
});
```

- [ ] **Step 2:** `npm test tests/gestures.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `readHands`.** Work in frame-height units with x mirrored: `X = (1 - x) * aspect`.
  Pinch ratio = |p4 − p8| / |p0 − p9|; starts below 0.35, ends above 0.55, and needs |p8 − p0| above
  1.1 palm sizes. A hand counts as already pinching if its pinch point is within 0.2 of one in
  `pinched`. Tremor filter: the anchor is dragged only by the part of a movement beyond 0.008, and
  output is the anchor's movement. Drag gain 900 per frame height. Zoom = old spread / new spread,
  with the same filter. A mode change, or a point more than 0.2 from the anchor, re-anchors with no output.
- [ ] **Step 4:** `npm test tests/gestures.test.ts`. Expected: 10 passed.
- [ ] **Step 5:** Commit "Read pinch gestures from hand landmarks".

### Task 2: Camera and detector lifetime

**Files:** Create `src/input/hand-control.ts`, `tests/hand-control.test.ts`.

**Interfaces:** consumes `Hand` from Task 1. Produces:
```ts
export interface HandDetector { detect(video: HTMLVideoElement, timestampMs: number): Hand[]; close(): void }
export interface HandDeps { openCamera(): Promise<MediaStream>; loadDetector(): Promise<HandDetector> }
export function createHandControl(deps: HandDeps, video: HTMLVideoElement, onEnded: (message: string) => void): {
  readonly active: boolean;
  start(): Promise<boolean>;            // false if stopped before it finished; rejects on failure
  stop(): void;
  read(now: number): Hand[] | null;     // null when there is no new camera frame
};
export function errorMessage(error: unknown): string;
```

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test, vi } from "vitest";
import { createHandControl, errorMessage } from "../src/input/hand-control";

function fakes() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const detector = { detect: vi.fn(() => []), close: vi.fn() };
  const video = { play: async () => {}, srcObject: null, currentTime: 0, readyState: 4 } as unknown as HTMLVideoElement;
  return { track, stream, detector, video };
}

describe("hand control", () => {
  test("stopping releases the camera and detector", async () => {
    const f = fakes();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => f.detector }, f.video, () => {});
    expect(await control.start()).toBe(true);
    control.stop();
    expect(f.track.stop).toHaveBeenCalled();
    expect(f.detector.close).toHaveBeenCalled();
    expect(f.video.srcObject).toBeNull();
    expect(control.active).toBe(false);
  });

  test.each(["camera", "detector"])("stopping while the %s is pending leaves nothing running", async (stage) => {
    const f = fakes();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const control = createHandControl({
      openCamera: async () => { if (stage === "camera") await gate; return f.stream; },
      loadDetector: async () => { if (stage === "detector") await gate; return f.detector; },
    }, f.video, () => {});
    const started = control.start();
    await Promise.resolve();
    control.stop();
    release();
    expect(await started).toBe(false);
    expect(f.track.stop).toHaveBeenCalled();
    expect(control.active).toBe(false);
  });

  test("a failed load releases the camera", async () => {
    const f = fakes();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => { throw new Error("x"); } }, f.video, () => {});
    await expect(control.start()).rejects.toThrow("x");
    expect(f.track.stop).toHaveBeenCalled();
    expect(control.active).toBe(false);
  });

  test("a camera that disappears turns control off and says so", async () => {
    const f = fakes();
    const ended = vi.fn();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => f.detector }, f.video, ended);
    await control.start();
    f.track.dispatchEvent(new Event("ended"));
    expect(control.active).toBe(false);
    expect(ended).toHaveBeenCalledWith("The camera stopped. Turn hand control on again.");
  });

  test("each camera frame is read once", async () => {
    const f = fakes();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => f.detector }, f.video, () => {});
    await control.start();
    (f.video as { currentTime: number }).currentTime = 0.1;
    expect(control.read(100)).toEqual([]);
    expect(control.read(116)).toBeNull();
  });

  test("errors are explained in plain words", () => {
    const named = (name: string) => Object.assign(new Error(), { name });
    expect(errorMessage(named("NotAllowedError"))).toBe("Camera access was blocked. Allow the camera for this page, then try again.");
    expect(errorMessage(named("NotFoundError"))).toBe("No camera was found.");
    expect(errorMessage(named("NotReadableError"))).toBe("The camera is in use by another app.");
    expect(errorMessage(new Error())).toBe("Hand tracking could not start. Reload the page and try again.");
  });
});
```

- [ ] **Step 2:** `npm test tests/hand-control.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Open the camera first, then load the detector. A generation counter,
  bumped by `stop()`, tells a pending `start()` to release what it got.
- [ ] **Step 4:** `npm test tests/hand-control.test.ts`. Expected: 7 passed.
- [ ] **Step 5:** Commit "Own the camera and hand detector lifetime".

### Task 3: MediaPipe, button, preview

**Files:** Create `src/input/mediapipe.ts`, `scripts/copy-mediapipe.mjs`, `public/mediapipe/hand_landmarker.task`.
Modify `package.json`, `.gitignore`, `index.html`, `src/style.css`, `src/ui/sim.ts`, `README.md`.

**Interfaces:** consumes Tasks 1 and 2. Produces `loadDetector(): Promise<HandDetector>` and
`openCamera(): Promise<MediaStream>` (640×480, front camera, no audio).

- [ ] **Step 1:** `npm install --save-exact @mediapipe/tasks-vision@0.10.35`.
- [ ] **Step 2:** `copy-mediapipe.mjs` copies the package's `wasm/` to `public/mediapipe/wasm/` (git-ignored);
  run it from `predev` and `prebuild`. Download the model (7,819,105 bytes) from
  `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
  and commit it.
- [ ] **Step 3: Write the failing browser check** (headless Chrome with a fake camera, script in the
  scratchpad). It fails now because `#hand` does not exist. It asserts:
  - before clicking `#hand`, no request path contains `mediapipe` or `tasks-vision`;
  - after clicking, `#hand` has `aria-pressed="true"`, `#hand-view` is visible and reads "Idle";
  - every request host is `localhost`, watched for 70 seconds (longer than the 1.4.0 log interval);
  - clicking again, and separately opening Explainer, leaves every camera track `ended`;
  - with camera permission denied, `#hand-view` shows the blocked-camera message and the canvas still draws;
  - frame rate at High and Low with tracking on;
  - the loaded detector finds 2 hands in MediaPipe's public sample `woman_hands.jpg`
    (fetched into the scratchpad, not committed).
- [ ] **Step 4: Implement.** `#hand` button beside Reset view; `#hand-view` figure (mirrored video, point
  overlay, caption "Idle" / "Pan/tilt" / "Zoom" / message) at the right, under the tabs.
  `sim.ts` calls `read()` in its frame loop, passes hands to `readHands`, applies `orbitByDrag` and
  `zoomBy` only when something changed, and stops the control in `setActive(false)`.
  Load the package with a dynamic `import()`, GPU delegate, `numHands: 2`, video mode.
- [ ] **Step 5:** Rerun the browser check. Expected: all pass, High ≥ 30 fps, Low ≥ 60 fps. If High
  falls short, detect on every second camera frame and record that ruling.
- [ ] **Step 6:** `npm test && npm run build`. Expected: all pass.
- [ ] **Step 7:** Commit "Control the view by hand through the camera".
- [ ] **Step 8:** Ask the user to try it with their own hand; a fake camera cannot judge the feel.
