/** The "Hand control" button, the camera preview, and what the gestures do to the view. */
import { idleState, readHands, type Hand, type Mode } from "../input/gestures";
import { createHandControl, errorMessage } from "../input/hand-control";
import { loadDetector, openCamera } from "../input/mediapipe";

const LABELS: Record<Mode, string> = { idle: "Idle", move: "Pan/tilt", zoom: "Zoom" };

export interface HandActions {
  drag(dx: number, dy: number): void;
  zoom(factor: number): void;
}

export function mountHandControl(root: HTMLElement, actions: HandActions) {
  const button = root.querySelector<HTMLButtonElement>("#hand")!;
  const view = root.querySelector<HTMLElement>("#hand-view")!;
  const video = view.querySelector("video")!;
  const overlay = view.querySelector("canvas")!;
  const context = overlay.getContext("2d")!;
  const status = view.querySelector("figcaption")!;
  const control = createHandControl({ openCamera, loadDetector }, video, fail);
  let state = idleState;
  let on = false;

  const say = (text: string) => {
    // The caption is announced to screen readers, so only touch it when it changes.
    if (status.textContent !== text) status.textContent = text;
  };

  function set(next: boolean) {
    on = next;
    state = idleState;
    button.setAttribute("aria-pressed", String(next));
    view.classList.remove("failed");
    view.hidden = !next;
    context.clearRect(0, 0, overlay.width, overlay.height);
  }

  function off() {
    control.stop();
    set(false);
  }

  /** Turns off but leaves the reason on screen. */
  function fail(message: string) {
    off();
    view.hidden = false;
    view.classList.add("failed");
    say(message);
  }

  button.addEventListener("click", async () => {
    if (on) return off();
    set(true);
    say("Starting camera…");
    try {
      if (await control.start()) say(LABELS.idle);
    } catch (error) {
      console.warn(error);
      fail(errorMessage(error));
    }
  });

  function draw(hands: Hand[]) {
    if (overlay.width !== video.videoWidth) [overlay.width, overlay.height] = [video.videoWidth, video.videoHeight];
    context.clearRect(0, 0, overlay.width, overlay.height);
    context.fillStyle = state.mode === "idle" ? "#f3e9da" : "#ffcf8a";
    for (const hand of hands) {
      hand.forEach((point, i) => {
        context.beginPath();
        // Thumb and index tips are larger: they are the two that pinch.
        context.arc(point.x * overlay.width, point.y * overlay.height, i === 4 || i === 8 ? 12 : 6, 0, 2 * Math.PI);
        context.fill();
      });
    }
  }

  return {
    stop: off,
    /** Call once per animation frame. */
    update(now: number) {
      if (!on) return;
      try {
        const hands = control.read(now);
        if (!hands) return;
        const out = readHands(state, hands, video.videoWidth / video.videoHeight);
        state = out.state;
        if (out.dx || out.dy) actions.drag(out.dx, out.dy);
        if (out.zoom !== 1) actions.zoom(out.zoom);
        say(LABELS[state.mode]);
        draw(hands);
      } catch (error) {
        // A tracking failure must not take the render loop down with it.
        console.warn(error);
        fail(errorMessage(error));
      }
    },
  };
}
