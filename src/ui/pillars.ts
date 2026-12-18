/** The Pillars of Creation: NASA's model of them as gas, coloured from Webb's picture, to fly round. */
import { surface, type init } from "vgpu";
import { rollBy } from "../render/camera";
import { defaultCamera, orbitBy, zoomBy, type PillarsCamera } from "../pillars/camera";
import { loadPillars } from "../pillars/data";
import { createPillarsRenderer } from "../pillars/renderer";
import { mountHandControl } from "./hand";
import type { Sim } from "./sim";

type Gpu = Awaited<ReturnType<typeof init>>;
/** How long the view must be left alone before it is drawn finely, in milliseconds. */
const SETTLE = 180;

const ABOUT = `<div class="head"><h2>Pillars of Creation</h2><p class="kicker">in the Eagle Nebula, M16</p></div>
<p class="about">Towers of cold gas and dust where new stars are forming, slowly worn away by the light of hot young stars above them.</p>
<dl><div><dt>Distance</dt><dd>about 6,500 light-years</dd></div><div><dt>Tallest pillar</dt><dd>about 4 light-years</dd></div><div><dt>Pictured by</dt><dd>Webb's NIRCam, 2022</dd></div></dl>
<p class="credit">Shape: NASA's model (NASA, STScI, R. Crawford, L. Hustak), sculpted from observations, not measured. Colour and stars: Webb (NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan), fitted by eye. Invented: unseen faces, star depths, sky cloud, depth of the base cloud.</p>`;

export function mountPillars(root: HTMLElement, gpu: Gpu | null): Sim {
  const canvas = root.querySelector("canvas")!;
  const form = root.querySelector("form")!;
  const panel = root.querySelector<HTMLElement>(".facts")!;
  const message = root.querySelector<HTMLElement>(".message")!;
  const caption = root.querySelector(".caption")!;
  const idle: Sim = { setActive() {} };
  const fail = (text: string) => {
    form.hidden = true;
    panel.hidden = true;
    message.textContent = text;
    message.hidden = false;
    return idle;
  };
  if (!gpu) {
    return fail("The Pillars view needs WebGPU. Open it in a current version of Chrome or Edge. The explainer in Gargantua works without it.");
  }

  let camera: PillarsCamera = defaultCamera;
  let stale = true;
  let movedAt = -Infinity;
  const move = (next: PillarsCamera) => {
    camera = next;
    stale = true;
    movedAt = performance.now();
  };
  const drag = (dx: number, dy: number) => move(orbitBy(camera, dx, dy));
  const zoom = (factor: number) => move(zoomBy(camera, factor));

  panel.innerHTML = ABOUT;
  caption.textContent = "Straight ahead is how Webb sees them. Drag to fly round.";
  const aboutButton = form.querySelector<HTMLButtonElement>("#pillars-readout")!;
  const aboutOpen = (open: boolean) => {
    panel.hidden = !open;
    aboutButton.setAttribute("aria-pressed", String(open));
  };
  aboutButton.addEventListener("click", () => aboutOpen(Boolean(panel.hidden)));
  // A phone has little room: the words wait until asked for.
  aboutOpen(window.matchMedia("(min-width: 900px)").matches);
  form.querySelector("#pillars-reset")!.addEventListener("click", () => {
    camera = { ...defaultCamera };
    stale = true;
  });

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
    if (pointers.size === 1) drag(e.clientX - last.x, e.clientY - last.y);
    else if (pointers.size === 2 && before > 0) zoom(before / Math.max(spread(), 1));
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    canvas.addEventListener(type, (e) => pointers.delete(e.pointerId));
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.001));
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    const keys: Record<string, () => void> = {
      ArrowLeft: () => drag(-20, 0),
      ArrowRight: () => drag(20, 0),
      ArrowUp: () => drag(0, -20),
      ArrowDown: () => drag(0, 20),
      "+": () => zoom(0.92),
      "=": () => zoom(0.92),
      "-": () => zoom(1.08),
    };
    if (!keys[e.key]) return;
    e.preventDefault();
    keys[e.key]();
  });

  const hands = mountHandControl(root, { drag, zoom, roll: (radians) => move(rollBy(camera, radians)) });

  /** The pillars sit in the middle of what the controls leave free, not of the whole screen. */
  function lift() {
    const box = canvas.getBoundingClientRect();
    const dock = form.getBoundingClientRect();
    if (!box.height || form.hidden) return 0;
    return Math.min(Math.max((box.bottom - dock.top - 54) / 2, 0) / box.height, 0.3);
  }

  let renderer: ReturnType<typeof createPillarsRenderer> | undefined;
  let loading = false;
  async function build() {
    loading = true;
    message.textContent = "Loading the pillars…";
    message.hidden = false;
    try {
      const data = await loadPillars();
      const screen = surface(gpu!, canvas, { dpr: [1, 2] });
      const made = createPillarsRenderer(gpu!, screen, data);
      screen.onResize(({ width, height }) => {
        made.resize(width, height);
        stale = true;
      });
      made.resize(...(screen.size as [number, number]));
      renderer = made;
      message.hidden = true;
      stale = true;
    } catch (error) {
      console.error(error);
      fail("The pillars could not be set up. Reload the page to try again.");
    }
  }

  let running = false;
  let handle = 0;
  let coarse = false;
  /** Whether the resting picture still has samples to take. */
  let refining = false;
  const tick = (now: number) => {
    handle = requestAnimationFrame(tick);
    hands.update(now);
    if (!renderer) return;
    const moving = now - movedAt < SETTLE;
    // Nothing here moves by itself: frames are due when the view changes, has just come to rest, or is being refined.
    if (!stale && !refining && !(coarse && !moving)) return;
    stale = false;
    coarse = moving;
    refining = renderer.draw({ camera, moving, lift: lift() });
  };
  const setActive = (active: boolean) => {
    if (active === running) return;
    running = active;
    if (!active) {
      hands.stop();
      return cancelAnimationFrame(handle);
    }
    if (!loading) void build();
    stale = true;
    handle = requestAnimationFrame(tick);
  };
  form.addEventListener("click", () => (stale = true));
  document.addEventListener("visibilitychange", () => (stale = true));
  void gpu.lost.then(() => {
    setActive(false);
    running = true;
    fail("The graphics device was lost. Reload the page to start again.");
  });

  return { setActive };
}
