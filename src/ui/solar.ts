/** The Solar System tab: time, scale, camera, picking and the facts panel. */
import { surface, type init } from "vgpu";
import { BODIES } from "../solar/bodies";
import {
  defaultCamera, MAX_DISTANCE, MIN_DISTANCE, orbitBy, project, solid, ZOOM_STOP, zoomBy, type SolarCamera,
} from "../solar/camera";
import { FACTS, type Facts } from "../solar/facts";
import { daysSinceJ2000, layout, paths, type Placed } from "../solar/orbits";
import { pick } from "../solar/pick";
import { createSolarRenderer } from "../solar/renderer";
import { rollBy } from "../render/camera";
import { mountHandControl } from "./hand";
import { createPacer } from "./pacer";
import type { Sim } from "./sim";

type Gpu = Awaited<ReturnType<typeof init>>;

const FIELDS: [keyof Facts, string][] = [
  ["distance", "Distance"], ["mass", "Mass"], ["day", "Day"], ["year", "Year"],
  ["moons", "Moons"], ["temperature", "Temperature"],
];
/** Seconds taken by a scale change or a flight to another body. */
const EASE = 1;
/** Days per second: above this an Earth day would flicker past rather than turn. */
const SPIN_LIMIT = 0.12;
const ease = (t: number) => t * t * (3 - 2 * t);
const speedOf = (slider: number) => 10 ** slider;

export function mountSolar(root: HTMLElement, gpu: Gpu | null): Sim {
  const canvas = root.querySelector("canvas")!;
  const form = root.querySelector("form")!;
  const panel = root.querySelector<HTMLElement>(".facts")!;
  const message = root.querySelector<HTMLElement>(".message")!;
  const caption = root.querySelector(".caption")!;
  const idle: Sim = { setActive() {} };
  const fail = (text: string) => {
    form.hidden = true;
    message.textContent = text;
    message.hidden = false;
    return idle;
  };
  if (!gpu) {
    return fail("The solar system view needs WebGPU. Open it in a current version of Chrome or Edge. The explainer on the Simulation tab works without it.");
  }

  const labels = BODIES.map((b) => {
    const label = document.createElement("span");
    label.textContent = b.name;
    label.hidden = true;
    root.querySelector(".labels")!.append(label);
    return label;
  });

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let camera: SolarCamera = defaultCamera;
  let days = daysSinceJ2000(Date.now());
  // The Sun and planets turn by their own clock, which never runs faster than SPIN_LIMIT.
  let spinDays = days;
  let paused = still.matches;
  let mix = 0, mixTarget = 0;
  let selected: number | null = null;
  // A flight towards the selected body: where it started, and how far along it is.
  let flight = { from: camera.target, distance: camera.distance, to: camera.distance, t: 1 };
  let placed: Placed[] = layout(days, mix);
  // What is on screen: `camera`, held outside every body.
  let view = camera;
  let stale = true;

  const radiusOf = (i: number | null) => (i === null ? 0 : placed[i].radius);
  /** The nearest the body being looked at allows; the Sun is at the centre when none is chosen. */
  const closest = () => (flight.t < 1 ? MIN_DISTANCE : Math.max(radiusOf(selected ?? 0) * ZOOM_STOP, MIN_DISTANCE));

  function fly(to: number | null, distance: number) {
    selected = to;
    flight = { from: camera.target, distance: camera.distance, to: distance, t: still.matches ? 0.999 : 0 };
    stale = true;
  }

  function showFacts(i: number) {
    const b = BODIES[i];
    const facts = FACTS[b.name];
    panel.innerHTML = `<button type="button" aria-label="Close">×</button><p class="kicker">${b.kind}</p><h2>${b.name}</h2><dl>${[
      ["Radius", `${Math.round(b.radiusKm).toLocaleString("en-GB")} km`],
      ...FIELDS.map(([key, title]) => [title, facts[key]]),
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="credit">Surface maps: Solar System Scope, CC BY 4.0</p>`;
    panel.querySelector("button")!.addEventListener("click", () => (panel.hidden = true));
    panel.hidden = false;
  }

  const select = (i: number) => {
    showFacts(i);
    fly(i, Math.max(placed[i].radius * (BODIES[i].rings ? 9 : 6), 1e-5));
  };
  const reset = () => {
    panel.hidden = true;
    fly(null, defaultCamera.distance);
    camera = { ...camera, azimuth: defaultCamera.azimuth, elevation: defaultCamera.elevation, roll: 0 };
  };

  // Moving the view by hand takes over from any distance easing still under way.
  const move = (next: SolarCamera) => {
    if (next.distance !== camera.distance) flight.to = flight.distance = next.distance;
    camera = next;
    stale = true;
  };
  const drag = (dx: number, dy: number) => move(orbitBy(camera, dx, dy));
  const zoom = (factor: number) => move(zoomBy(camera, factor, closest()));

  let screen: ReturnType<typeof surface> | undefined;
  let renderer: ReturnType<typeof createSolarRenderer> | undefined;
  /** Created on first visit, so the other tabs pay nothing for it. */
  function build() {
    screen = surface(gpu!, canvas, { dpr: [1, 1.5] });
    renderer = createSolarRenderer(gpu!, screen);
    screen.onResize(({ width, height }) => {
      renderer!.resize(width, height);
      stale = true;
    });
    renderer.resize(...(screen.size as [number, number]));
    // Bodies show a plain procedural surface until the maps arrive.
    renderer.maps.load().then(() => (stale = true), (error) => console.warn(error));
  }

  const pointers = new Map<number, { x: number; y: number }>();
  let pressed: { x: number; y: number } | null = null;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pressed = pointers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  });
  canvas.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const before = pointers.size === 2 ? spread() : 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) drag(e.clientX - last.x, e.clientY - last.y);
    else if (pointers.size === 2 && before > 0) zoom(before / Math.max(spread(), 1));
  });
  canvas.addEventListener("pointerup", (e) => {
    // A press that barely moved is a click.
    if (!pressed || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 5) return;
    const box = canvas.getBoundingClientRect();
    const uv: [number, number] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
    const hit = pick(view, uv, box, placed, mix > 0.5 ? 12 : 6);
    if (hit !== null) select(hit);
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

  const speed = () => speedOf(Number(new FormData(form).get("speed")));
  const sync = () => {
    mixTarget = new FormData(form).get("scale") === "real" ? 1 : 0;
    const rate = speed();
    form.querySelector<HTMLOutputElement>("[name=speedValue]")!.value =
      `${rate < 10 ? rate.toFixed(rate < 1 ? 2 : 1) : Math.round(rate)} days/s`;
    stale = true;
  };
  form.addEventListener("input", sync);
  const pause = form.querySelector<HTMLButtonElement>("#solar-pause")!;
  const showPaused = () => (pause.textContent = paused ? "Play" : "Pause");
  pause.addEventListener("click", () => {
    paused = !paused;
    showPaused();
    stale = true;
  });
  showPaused();
  form.querySelector("#solar-reset")!.addEventListener("click", reset);
  sync();

  function updateLabels() {
    const box = canvas.getBoundingClientRect();
    const shown: [number, number][] = [];
    placed.forEach((p, i) => {
      const uv = mix > 0.5 ? project(view, p.center, box.width / box.height) : null;
      const x = uv ? uv[0] * box.width : 0, y = uv ? uv[1] * box.height : 0;
      // Bodies come parents first, so a moon sitting on its planet loses the label.
      const visible = !!uv && x > 0 && y > 0 && x < box.width && y < box.height &&
        !shown.some(([sx, sy]) => Math.abs(sx - x) < 44 && Math.abs(sy - y) < 14);
      labels[i].hidden = !visible;
      labels[i].classList.toggle("selected", i === selected);
      if (!visible) return;
      shown.push([x, y]);
      labels[i].style.transform = `translate(${x + 8}px, ${y - 8}px)`;
    });
  }

  function step(dt: number) {
    const moving = !paused || mix !== mixTarget || flight.t < 1;
    if (!moving && !stale) return;
    stale = false;
    if (!paused) {
      days += dt * speed();
      spinDays += dt * Math.min(speed(), SPIN_LIMIT);
    }
    const oldRadius = radiusOf(selected);
    if (mix !== mixTarget) {
      const next = still.matches ? mixTarget : mix + Math.sign(mixTarget - mix) * (dt / EASE);
      mix = Math.min(Math.max(next, 0), 1);
    }
    const eased = ease(mix);
    placed = layout(days, eased, spinDays);
    // Keep the selected body the same size on screen while the scale changes.
    if (selected !== null && oldRadius > 0) {
      const k = radiusOf(selected) / oldRadius;
      flight.to *= k;
      flight.distance *= k;
      camera = { ...camera, distance: camera.distance * k };
    }
    const target = selected === null ? defaultCamera.target : placed[selected].center;
    if (flight.t < 1) {
      flight.t = Math.min(flight.t + dt / EASE, 1);
      const k = ease(flight.t);
      camera = {
        ...camera,
        target: flight.from.map((v, i) => v + (target[i] - v) * k) as SolarCamera["target"],
        distance: Math.min(flight.distance ** (1 - k) * flight.to ** k, MAX_DISTANCE),
      };
    } else {
      // A change of scale can grow the Sun past where the camera was.
      camera = { ...camera, target, distance: Math.max(camera.distance, closest()) };
    }
    view = solid(camera, placed);
    // Surfaces drift in step with the spin clock, so they freeze when paused.
    renderer!.draw({ camera: view, placed, paths: paths(days), mix: eased, time: (spinDays * 8) % 1000 });
    updateLabels();
    const date = new Date(Date.UTC(2000, 0, 1, 12) + days * 86_400_000);
    const text = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    if (caption.textContent !== text) caption.textContent = text;
  }

  let running = false;
  let handle = 0;
  let last = 0;
  const pace = createPacer(60);
  const tick = (now: number) => {
    handle = requestAnimationFrame(tick);
    if (!pace(now)) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    hands.update(now);
    step(dt);
  };
  const setActive = (active: boolean) => {
    if (active === running) return;
    if (active && !renderer) {
      try {
        build();
      } catch (error) {
        console.error(error);
        fail("This graphics card could not set up the solar system. The explainer on the Simulation tab works without it.");
        return;
      }
    }
    running = active;
    if (!active) {
      hands.stop();
      return cancelAnimationFrame(handle);
    }
    last = performance.now();
    stale = true;
    handle = requestAnimationFrame(tick);
  };
  document.addEventListener("visibilitychange", () => (stale = true));
  void gpu.lost.then(() => {
    setActive(false);
    running = true; // keep tab switches from restarting a dead renderer
    fail("The graphics device was lost. Reload the page to start again.");
  });

  return { setActive };
}
