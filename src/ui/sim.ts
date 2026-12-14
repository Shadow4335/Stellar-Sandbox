import { surface, type init } from "vgpu";
import { clampOrbit, defaultOrbit, orbitByDrag, rollBy, zoomBy, type Orbit } from "../render/camera";
import { createRenderer, type Hole, type Look, type Quality } from "../render/renderer";
import { mountHandControl } from "./hand";
import { createPacer } from "./pacer";

const CAPTIONS: Record<Hole, Record<Look, string>> = {
  black: {
    film: "As filmed: the disk looks the same on both sides, because the film left out what its motion does to light.",
    physics: "With physics: gas rushing toward you looks brighter and bluer, gas moving away looks dim and red.",
  },
  white: {
    film: "A white hole is a black hole run backwards: light and gas pour out and nothing gets in. None has ever been seen.",
    physics: "With physics: the side turning toward you shines brighter and bluer. The fire inside is a guess.",
  },
};
/** What the controls that move gas are called. */
const WORDS: Record<Hole, { drop: string; infall: string; view: string }> = {
  black: { drop: "Drop a clump", infall: "Infall", view: "Black hole" },
  white: { drop: "Throw a clump", infall: "Outflow", view: "White hole" },
};

export interface Sim {
  setActive(active: boolean): void;
}

function showMessage(text: string) {
  const message = document.querySelector<HTMLElement>("#message")!;
  message.textContent = text;
  message.hidden = false;
}

type Gpu = Awaited<ReturnType<typeof init>>;

export function mountSim(root: HTMLElement, gpu: Gpu | null): Sim {
  const canvas = root.querySelector("canvas")!;
  const form = root.querySelector("form")!;
  const caption = root.querySelector("#caption")!;
  const idle: Sim = { setActive() {} };

  if (!gpu) {
    form.hidden = true;
    showMessage(
      "This simulation needs WebGPU. Open it in a current version of Chrome or Edge. The explainer still works without it.",
    );
    return idle;
  }

  let screen: ReturnType<typeof surface>;
  let renderer: ReturnType<typeof createRenderer>;
  try {
    screen = surface(gpu, canvas, { dpr: [1, 1.5] });
    renderer = createRenderer(gpu, screen, { look: "film", spin: 0.6, quality: "high" });
  } catch (error) {
    console.error(error);
    form.hidden = true;
    showMessage("This graphics card could not set up the simulation. The explainer still works without it.");
    return idle;
  }
  screen.onResize(({ width, height }) => renderer.resize(width, height));

  let orbit: Orbit = clampOrbit(defaultOrbit);
  let settle = 0;
  const move = (next: Orbit) => {
    orbit = next;
    renderer.setOrbit(orbit, true);
    window.clearTimeout(settle);
    // Rebake at full resolution once the view stops moving.
    settle = window.setTimeout(() => renderer.setOrbit(orbit, false), 180);
  };

  const pointers = new Map<number, { x: number; y: number }>();
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const before = pointers.size === 2 ? spread() : 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) move(orbitByDrag(orbit, e.clientX - last.x, e.clientY - last.y));
    else if (pointers.size === 2 && before > 0) move(zoomBy(orbit, before / Math.max(spread(), 1)));
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    canvas.addEventListener(type, (e) => pointers.delete(e.pointerId));
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      move(zoomBy(orbit, Math.exp(e.deltaY * 0.001)));
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    const keys: Record<string, () => Orbit> = {
      ArrowLeft: () => orbitByDrag(orbit, -20, 0),
      ArrowRight: () => orbitByDrag(orbit, 20, 0),
      ArrowUp: () => orbitByDrag(orbit, 0, -20),
      ArrowDown: () => orbitByDrag(orbit, 0, 20),
      "+": () => zoomBy(orbit, 0.92),
      "=": () => zoomBy(orbit, 0.92),
      "-": () => zoomBy(orbit, 1.08),
    };
    if (!keys[e.key]) return;
    e.preventDefault();
    move(keys[e.key]());
  });

  const hands = mountHandControl(root, {
    drag: (dx, dy) => move(orbitByDrag(orbit, dx, dy)),
    zoom: (factor) => move(zoomBy(orbit, factor)),
    roll: (radians) => move(rollBy(orbit, radians)),
  });

  const sync = () => {
    const data = new FormData(form);
    const look = data.get("look") as Look;
    const hole = data.get("hole") as Hole;
    const spin = Number(data.get("spin"));
    renderer.update({ hole, look, spin, quality: data.get("quality") as Quality });
    renderer.stir({ turbulence: Number(data.get("turbulence")), infall: Number(data.get("infall")) });
    form.querySelector<HTMLOutputElement>("[name=spinValue]")!.value = spin.toFixed(3);
    caption.textContent = CAPTIONS[hole][look];
    form.querySelector("#drop")!.textContent = WORDS[hole].drop;
    form.querySelector("[data-infall]")!.textContent = WORDS[hole].infall;
    canvas.setAttribute(
      "aria-label",
      `${WORDS[hole].view} view. Drag or use arrow keys to orbit, scroll or plus and minus to zoom.`,
    );
  };
  form.addEventListener("input", sync);
  // The quality menu belongs to the form but sits in the header, so its events never reach the form.
  (form.elements.namedItem("quality") as HTMLSelectElement).addEventListener("input", sync);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pause = form.querySelector<HTMLButtonElement>("#pause")!;
  let paused = still.matches;
  const showPaused = () => {
    pause.textContent = paused ? "Play" : "Pause";
  };
  pause.addEventListener("click", () => {
    paused = !paused;
    showPaused();
  });
  showPaused();
  form.querySelector("#drop")!.addEventListener("click", () => renderer.dropClump());
  form.querySelector("#reset")!.addEventListener("click", () => move(clampOrbit(defaultOrbit)));
  sync();

  let running = false;
  let handle = 0;
  let time = 5;
  let last = 0;
  const pace = createPacer(60);
  const tick = (now: number) => {
    handle = requestAnimationFrame(tick);
    if (!pace(now)) return;
    if (!paused) time += Math.min((now - last) / 1000, 0.1);
    last = now;
    hands.update(now);
    renderer.frame(time);
  };
  const setActive = (active: boolean) => {
    if (active === running) return;
    running = active;
    if (!active) {
      hands.stop();
      return cancelAnimationFrame(handle);
    }
    last = performance.now();
    renderer.invalidate();
    handle = requestAnimationFrame(tick);
  };

  // Coming back to the tab is a good moment to repaint, even if the view is paused.
  document.addEventListener("visibilitychange", () => renderer.invalidate());

  void gpu.lost.then(() => {
    setActive(false);
    form.querySelector<HTMLButtonElement>("#hand")!.disabled = true;
    running = true; // keep tab switches from restarting a dead renderer
    showMessage("The graphics device was lost. Reload the page to start again.");
  });

  return { setActive };
}
