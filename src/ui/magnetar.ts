/** The Magnetar tab: a neutron star with a twisted field to fly round, its numbers, and a giant flare to set off. */
import { surface, type init } from "vgpu";
import { rollBy } from "../render/camera";
import { defaultCamera, EARTH_DISTANCE, fromEarth, orbitBy, zoomBy, type MagnetarCamera } from "../magnetar/camera";
import { FLARE, flareAt, SCREEN_CRACK, SCREEN_TAIL } from "../magnetar/physics";
import { customMagnetar, PRESETS, type Magnetar, type Preset } from "../magnetar/presets";
import { flareCurve, quietCurve, readout } from "../magnetar/readout";
import { createMagnetarRenderer } from "../magnetar/renderer";
import { powerFor } from "../magnetar/twist";
import { fieldStrength } from "../pulsar/physics";
import { period as inSeconds } from "../pulsar/readout";
import { project } from "../solar/camera";
import { mountHandControl } from "./hand";
import { createPacer } from "./pacer";
import type { Sim } from "./sim";

type Gpu = Awaited<ReturnType<typeof init>>;
const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;
/** A star never turns faster than this on screen, so its two hot spots flash under three times a second. */
const MAX_SCREEN_RATE = 1;
/** How far from the star the "To Earth" label stands, in stellar radii. */
const EARTH_LABEL = 7;
/** The share of its twist the field keeps after a flare, and how long it takes to get there. */
const UNTWISTED = 0.6;
const SNAP_SECONDS = 2;

export function mountMagnetar(root: HTMLElement, gpu: Gpu | null): Sim {
  const canvas = root.querySelector("canvas")!;
  const form = root.querySelector("form")!;
  const panel = root.querySelector<HTMLElement>(".facts")!;
  const message = root.querySelector<HTMLElement>(".message")!;
  const caption = root.querySelector(".caption")!;
  const earth = root.querySelector<HTMLElement>(".labels span")!;
  const idle: Sim = { setActive() {} };
  const fail = (text: string) => {
    form.hidden = true;
    panel.hidden = true;
    message.textContent = text;
    message.hidden = false;
    return idle;
  };
  if (!gpu) {
    return fail("The magnetar view needs WebGPU. Open it in a current version of Chrome or Edge. The explainer on the Simulation tab works without it.");
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const output = (name: string) => form.querySelector<HTMLOutputElement>(`[name=${name}]`)!;
  const presetButtons = [...form.querySelectorAll<HTMLButtonElement>("[data-preset]")];
  const quake = form.querySelector<HTMLButtonElement>("#magnetar-quake")!;
  const showButton = form.querySelector<HTMLButtonElement>("#magnetar-readout")!;

  let preset: Preset | null = PRESETS[0];
  let magnetar: Magnetar = PRESETS[0];
  let camera: MagnetarCamera = defaultCamera;
  let paused = still.matches;
  let stale = true;
  let phase = 0;
  let clock = 0;
  /** Seconds since the starquake, while one is under way. */
  let flare: number | null = null;
  let twistBefore = 0;

  const screenRate = () => Math.min(1 / magnetar.period, MAX_SCREEN_RATE);
  const fieldOf = (p: Preset) => Math.log10(fieldStrength(p));
  /** The slider fill is drawn from input events; this one is marked so the form does not answer it. */
  let filling = false;
  const put = (name: string, value: number) => {
    field(name).value = String(value);
    filling = true;
    field(name).dispatchEvent(new Event("input", { bubbles: true }));
    filling = false;
  };

  function chooseSliders() {
    put("period", Math.log10(magnetar.period));
    put("field", Math.log10(fieldStrength(magnetar)));
    put("twist", magnetar.twist);
    put("tilt", Math.round(magnetar.tilt / DEG));
    put("view", Math.round(magnetar.view / DEG));
    put("zoom", Math.log10(camera.distance));
  }

  /** The magnetar the sliders describe; a preset stays chosen while its spin, field and angles agree. */
  function fromSliders(): Magnetar {
    const p = 10 ** Number(field("period").value);
    const b = 10 ** Number(field("field").value);
    const tilt = Number(field("tilt").value) * DEG;
    const view = Number(field("view").value) * DEG;
    const twist = Number(field("twist").value);
    if (preset && Math.abs(Math.log10(preset.period) - Math.log10(p)) < 0.006 &&
      Math.abs(fieldOf(preset) - Math.log10(b)) < 0.012 &&
      Math.round(preset.tilt / DEG) === Math.round(tilt / DEG) && Math.round(preset.view / DEG) === Math.round(view / DEG)) {
      return { ...preset, twist };
    }
    preset = null;
    return customMagnetar(p, b, tilt, view, twist);
  }

  const chart = document.createElement("canvas");
  chart.className = "pulse-chart";
  chart.setAttribute("role", "img");
  let curve: number[] = [];

  function drawChart() {
    const ctx = chart.getContext("2d");
    if (!ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = chart.clientWidth, h = chart.clientHeight;
    if (!w || !h) return;
    if (chart.width !== Math.round(w * ratio)) {
      chart.width = Math.round(w * ratio);
      chart.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const accent = getComputedStyle(root).getPropertyValue("--accent").trim() || "#ff7eb6";
    ctx.strokeStyle = "#ffffff24";
    ctx.beginPath();
    ctx.moveTo(0, h - 0.5);
    ctx.lineTo(w, h - 0.5);
    ctx.stroke();
    if (!curve.length) return;
    const n = curve.length, top = h - 6;
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx[i ? "lineTo" : "moveTo"]((i / (n - 1)) * w, top - curve[i] * (top - 6) + 4);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = `${accent}33`;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Where in the turn, or in the flare, we are now.
    const at = flare === null ? (phase / TAU) % 1 : Math.max(flareAt(flare).real, 0) / FLARE.tail;
    ctx.strokeStyle = "#f5f3ef";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.min(at, 1) * w, 0);
    ctx.lineTo(Math.min(at, 1) * w, h);
    ctx.stroke();
  }

  function say() {
    if (flare !== null) {
      const turns = Math.round(FLARE.tail / magnetar.period);
      caption.textContent = flare < SCREEN_CRACK
        ? "The twisted field is straining the crust."
        : `${Math.round(FLARE.tail / 60)} minutes of flare are played in ${Math.round(SCREEN_TAIL - SCREEN_CRACK)} seconds. The real star turns ${turns} times while it fades.`;
      return;
    }
    caption.textContent = `Turning at its true rate, once every ${inSeconds(magnetar.period)}. X-rays are invisible, so their colours are chosen.`;
  }

  function describe() {
    const name = preset ? preset.name : "Your magnetar";
    const kicker = preset ? preset.designation : "made with the sliders";
    const { rows } = readout(magnetar, powerFor(magnetar.twist));
    const flaring = flare !== null;
    curve = flaring ? flareCurve(magnetar.period, 1200) : quietCurve(magnetar, 360);
    panel.innerHTML = `<div class="head"><h2>${name}</h2><p class="kicker">${kicker}</p></div>${
      preset ? `<p class="about">${preset.note}</p>` : ""
    }<h3>${flaring ? "Giant flare, as recorded" : "X-rays seen from Earth, one turn"}</h3><div class="chart"></div><dl>${rows
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="credit">${
      flaring ? "The brightness scale is logarithmic. The flare follows the one from SGR 1806−20 in 2004. " : ""
    }Field worked out from the spin. 1.4 Suns in 12 km; the twist and angles are chosen, not measured.</p>`;
    panel.querySelector(".chart")!.append(chart);
    chart.setAttribute("aria-label", flaring ? "A sharp spike, then a tail that pulses as it fades" : "Brightness over one turn");
    say();
    drawChart();
  }

  function labels() {
    const p = 10 ** Number(field("period").value);
    const [mantissa, exponent] = (10 ** Number(field("field").value)).toExponential(1).split("e+");
    output("periodValue").value = `${p.toFixed(2)} s`;
    output("fieldValue").innerHTML = `${mantissa}×10<sup>${exponent}</sup> G`;
    output("twistValue").value = `${Math.round(Number(field("twist").value) / DEG)}°`;
    output("tiltValue").value = `${field("tilt").value}°`;
    output("viewValue").value = `${field("view").value}°`;
    const d = 10 ** Number(field("zoom").value);
    output("zoomValue").value = `${d < 100 ? d.toFixed(d < 10 ? 1 : 0) : Math.round(d / 10) * 10} radii`;
  }

  function sync() {
    magnetar = fromSliders();
    presetButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === preset?.id)));
    labels();
    panel.scrollTop = 0;
    describe();
    stale = true;
  }

  /** Ends a flare early or late. The field keeps the smaller twist it has reached. */
  function settle() {
    flare = null;
    quake.disabled = false;
  }

  form.addEventListener("input", (e) => {
    if (filling) return;
    if ((e.target as HTMLInputElement).name === "zoom") {
      camera = { ...camera, distance: 10 ** Number(field("zoom").value) };
      labels();
      stale = true;
      return;
    }
    settle();
    sync();
  });
  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      settle();
      preset = PRESETS.find((p) => p.id === button.dataset.preset)!;
      magnetar = preset;
      chooseSliders();
      sync();
    });
  }

  const pause = form.querySelector<HTMLButtonElement>("#magnetar-pause")!;
  const showPaused = () => (pause.textContent = paused ? "Play" : "Pause");
  pause.addEventListener("click", () => {
    paused = !paused;
    showPaused();
    stale = true;
  });
  showPaused();

  quake.addEventListener("click", () => {
    flare = 0;
    twistBefore = magnetar.twist;
    quake.disabled = true;
    // Asking for a flare asks to watch it.
    paused = false;
    showPaused();
    describe();
  });

  const move = (next: MagnetarCamera) => {
    camera = next;
    put("zoom", Math.log10(camera.distance));
    labels();
    stale = true;
  };
  form.querySelector("#magnetar-reset")!.addEventListener("click", () => move({ ...defaultCamera }));
  form.querySelector("#magnetar-earth")!.addEventListener("click", () => move(fromEarth(camera, magnetar.view, EARTH_DISTANCE)));
  const readoutOpen = (open: boolean) => {
    panel.hidden = !open;
    showButton.setAttribute("aria-pressed", String(open));
  };
  showButton.addEventListener("click", () => readoutOpen(Boolean(panel.hidden)));
  // A phone has little room: the numbers wait until asked for.
  readoutOpen(window.matchMedia("(min-width: 900px)").matches);

  const drag = (dx: number, dy: number) => move(orbitBy(camera, dx, dy));
  const zoom = (factor: number) => move(zoomBy(camera, factor));

  let screen: ReturnType<typeof surface> | undefined;
  let renderer: ReturnType<typeof createMagnetarRenderer> | undefined;
  function build() {
    screen = surface(gpu!, canvas, { dpr: [1, 1.25] });
    renderer = createMagnetarRenderer(gpu!, screen);
    screen.onResize(({ width, height }) => {
      renderer!.resize(width, height);
      stale = true;
    });
    renderer.resize(...(screen.size as [number, number]));
  }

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

  /** The star sits in the middle of what the controls leave free, not of the whole screen. */
  function lift() {
    const box = canvas.getBoundingClientRect();
    const dock = form.getBoundingClientRect();
    if (!box.height || form.hidden) return 0;
    return Math.min(Math.max((box.bottom - dock.top - 54) / 2, 0) / box.height, 0.3);
  }

  function updateLabel(raise: number) {
    const box = canvas.getBoundingClientRect();
    const view = magnetar.view;
    const uv = project(camera, [Math.sin(view) * EARTH_LABEL, 0, Math.cos(view) * EARTH_LABEL], box.width / box.height);
    const x = uv ? uv[0] * box.width : -1, y = uv ? (uv[1] - raise) * box.height : -1;
    const top = document.querySelector("header")!.getBoundingClientRect().bottom - box.top;
    const visible = !!uv && x > 0 && y > top && x < box.width && y < box.height &&
      Math.hypot(x - box.width / 2, y - (0.5 - raise) * box.height) > 48;
    earth.hidden = !visible;
    if (visible) earth.style.transform = `translate(${x + 8}px, ${y - 8}px)`;
  }

  /** Moves a flare on: the field untwists just after the crack, then the flare burns out. */
  function burn(dt: number) {
    if (flare === null) return;
    const before = flare;
    flare += dt;
    const eased = Math.min(Math.max((flare - SCREEN_CRACK) / SNAP_SECONDS, 0), 1);
    if (flare > SCREEN_CRACK && before < SCREEN_CRACK + SNAP_SECONDS) {
      const twist = twistBefore * (1 - (1 - UNTWISTED) * eased * eased * (3 - 2 * eased));
      put("twist", twist);
      magnetar = { ...magnetar, twist };
      labels();
    }
    if (before < SCREEN_CRACK && flare >= SCREEN_CRACK) say();
    if (flare > SCREEN_TAIL) {
      settle();
      describe();
    }
  }

  /** The numbers stop short of the dock and scroll inside themselves. */
  function fit() {
    const room = form.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
    panel.style.maxHeight = window.innerWidth > 560 && room > 0 ? `${room}px` : "";
  }

  function step(dt: number) {
    if (paused && !stale) return;
    stale = false;
    if (!paused) {
      phase = (phase + TAU * screenRate() * dt) % (TAU * 1000);
      clock += dt;
      burn(dt);
    }
    const raise = lift();
    renderer!.draw({
      camera, magnetar, phase, time: clock % 1000, lift: raise, nebula: preset?.remnant ?? 0,
      flare: flare ?? undefined, calm: still.matches,
    });
    updateLabel(raise);
    fit();
    drawChart();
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
        chooseSliders();
        sync();
      } catch (error) {
        console.error(error);
        fail("This graphics card could not set up the magnetar. The explainer on the Simulation tab works without it.");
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
    running = true;
    fail("The graphics device was lost. Reload the page to start again.");
  });

  return { setActive };
}
