/** The Pulsar tab: a neutron star to fly round, its numbers, and the pulse an astronomer would record. */
import { surface, type init } from "vgpu";
import { rollBy } from "../render/camera";
import { defaultCamera, fromEarth, orbitBy, zoomBy, type PulsarCamera } from "../pulsar/camera";
import { customPulsar, PRESETS, type Preset } from "../pulsar/presets";
import { readout } from "../pulsar/readout";
import { createPulsarRenderer } from "../pulsar/renderer";
import { createPulseSound } from "../pulsar/sound";
import { project } from "../solar/camera";
import { mountHandControl } from "./hand";
import { createPacer } from "./pacer";
import type { Sim } from "./sim";

type Gpu = Awaited<ReturnType<typeof init>>;
const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;
/** A star never turns faster than this on screen, so even a pair of beams, each seen twice, flash under three times a second. */
const MAX_SCREEN_RATE = 0.6;
/** How far from the star the "To Earth" label stands, in stellar radii. */
const EARTH_LABEL = 7;

export function mountPulsar(root: HTMLElement, gpu: Gpu | null): Sim {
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
    return fail("The pulsar view needs WebGPU. Open it in a current version of Chrome or Edge. The field guide here and the explainer on the Simulation tab work without it.");
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const presetButtons = [...form.querySelectorAll<HTMLButtonElement>("[data-preset]")];

  const first = PRESETS.find((p) => p.id === "first")!;
  let preset: Preset | null = first;
  let pulsar: Preset | ReturnType<typeof customPulsar> = first;
  let camera: PulsarCamera = defaultCamera;
  let paused = still.matches;
  let stale = true;
  let phase = 0;
  let clock = 0;
  const sound = createPulseSound();
  const listen = form.querySelector<HTMLButtonElement>("#pulsar-listen")!;
  const showButton = form.querySelector<HTMLButtonElement>("#pulsar-readout")!;

  const screenRate = () => Math.min(10 ** Number(field("speed").value), MAX_SCREEN_RATE, 1 / pulsar.period);

  function chooseSliders() {
    field("period").value = String(Math.log10(pulsar.period));
    field("tilt").value = String(Math.round(pulsar.tilt / DEG));
    field("view").value = String(Math.round(pulsar.view / DEG));
    // The slider fill is drawn from input events.
    for (const name of ["period", "tilt", "view"]) field(name).dispatchEvent(new Event("input", { bubbles: true }));
  }

  /** The pulsar the sliders describe, unless a preset is chosen and they still agree with it. */
  function fromSliders() {
    const p = 10 ** Number(field("period").value);
    const tilt = Number(field("tilt").value) * DEG;
    const view = Number(field("view").value) * DEG;
    if (preset && Math.abs(Math.log10(preset.period) - Math.log10(p)) < 0.006 &&
      Math.round(preset.tilt / DEG) === Math.round(tilt / DEG) && Math.round(preset.view / DEG) === Math.round(view / DEG)) {
      return preset;
    }
    preset = null;
    return customPulsar(p, tilt, view);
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
    const accent = getComputedStyle(root).getPropertyValue("--accent").trim() || "#a9b8ff";
    ctx.strokeStyle = "#ffffff24";
    ctx.beginPath();
    ctx.moveTo(0, h - 0.5);
    ctx.lineTo(w, h - 0.5);
    ctx.stroke();
    if (curve.length) {
      // Half a turn on, so a pulse at the start of the turn sits in the middle instead of being cut by the edge.
      const top = h - 6;
      ctx.beginPath();
      const n = curve.length;
      for (let i = 0; i < n; i++) {
        const v = curve[(i + n / 2) % n];
        ctx[i ? "lineTo" : "moveTo"]((i / (n - 1)) * w, top - v * (top - 6) + 4);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fillStyle = `${accent}33`;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const x = ((phase / TAU + 0.5) % 1) * w;
    ctx.strokeStyle = "#f5f3ef";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  function describe() {
    const r = readout(pulsar);
    curve = r.curve;
    const name = preset ? preset.name : "Your pulsar";
    const kicker = preset ? preset.designation : "made with the sliders";
    panel.innerHTML = `<div class="head"><h2>${name}</h2><p class="kicker">${kicker}</p></div>${
      preset ? `<p class="about">${preset.note}</p>` : ""
    }<h3>Pulse seen from Earth</h3><div class="chart"></div><dl>${r.rows
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="credit">Measured values, with the model's own: 1.4 Suns in 12 km, a dipole field, 10<sup>45</sup> g cm² moment of inertia. Hot spots are drawn no smaller than 4°.</p>`;
    panel.querySelector(".chart")!.append(chart);
    chart.setAttribute("aria-label", r.seen ? "One pulse each turn, as Earth sees it" : "No pulse: the beams miss Earth");
    panel.scrollTop = 0;
    const rate = screenRate();
    const real = 1 / pulsar.period;
    const slow = real / rate;
    caption.textContent = slow < 1.05
      ? `Shown at its true speed: ${real.toFixed(2)} turns a second.`
      : `Slowed ${slow < 10 ? slow.toFixed(1) : Math.round(slow).toLocaleString("en-GB")} times. The real star turns ${real < 10 ? real.toFixed(2) : real.toFixed(1)} times a second.`;
    drawChart();
  }

  function sync() {
    const p = 10 ** Number(field("period").value);
    form.querySelector<HTMLOutputElement>("[name=periodValue]")!.value = p < 1 ? `${(p * 1000).toFixed(p < 0.01 ? 1 : 0)} ms` : `${p.toFixed(2)} s`;
    form.querySelector<HTMLOutputElement>("[name=tiltValue]")!.value = `${field("tilt").value}°`;
    form.querySelector<HTMLOutputElement>("[name=viewValue]")!.value = `${field("view").value}°`;
    pulsar = fromSliders();
    presetButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === preset?.id)));
    const rate = screenRate();
    form.querySelector<HTMLOutputElement>("[name=speedValue]")!.value = `${rate.toFixed(rate < 0.1 ? 2 : 1)} rev/s`;
    describe();
    if (sound.playing) sound.play(pulsar);
    stale = true;
  }
  form.addEventListener("input", sync);
  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      preset = PRESETS.find((p) => p.id === button.dataset.preset)!;
      pulsar = preset;
      chooseSliders();
      sync();
    });
  }

  const pause = form.querySelector<HTMLButtonElement>("#pulsar-pause")!;
  const showPaused = () => (pause.textContent = paused ? "Play" : "Pause");
  pause.addEventListener("click", () => {
    paused = !paused;
    showPaused();
    stale = true;
  });
  showPaused();

  const reset = () => {
    camera = { ...defaultCamera };
    stale = true;
  };
  form.querySelector("#pulsar-reset")!.addEventListener("click", reset);
  form.querySelector("#pulsar-earth")!.addEventListener("click", () => {
    camera = fromEarth(camera, pulsar.view, 22);
    stale = true;
  });
  listen.addEventListener("click", () => {
    if (sound.playing) sound.stop();
    else sound.play(pulsar);
    listen.setAttribute("aria-pressed", String(sound.playing));
  });
  const readoutOpen = (open: boolean) => {
    panel.hidden = !open;
    showButton.setAttribute("aria-pressed", String(open));
  };
  showButton.addEventListener("click", () => readoutOpen(Boolean(panel.hidden)));
  // A phone has little room: the numbers wait until asked for.
  readoutOpen(window.matchMedia("(min-width: 900px)").matches);

  const move = (next: PulsarCamera) => {
    camera = next;
    stale = true;
  };
  const drag = (dx: number, dy: number) => move(orbitBy(camera, dx, dy));
  const zoom = (factor: number) => move(zoomBy(camera, factor));

  let screen: ReturnType<typeof surface> | undefined;
  let renderer: ReturnType<typeof createPulsarRenderer> | undefined;
  function build() {
    screen = surface(gpu!, canvas, { dpr: [1, 1.25] });
    renderer = createPulsarRenderer(gpu!, screen);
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
    const view = pulsar.view;
    const uv = project(camera, [Math.sin(view) * EARTH_LABEL, 0, Math.cos(view) * EARTH_LABEL], box.width / box.height);
    const x = uv ? uv[0] * box.width : -1, y = uv ? (uv[1] - raise) * box.height : -1;
    // Seen from Earth the label would stand on the star itself.
    const top = document.querySelector("header")!.getBoundingClientRect().bottom - box.top;
    const visible = !!uv && x > 0 && y > top && x < box.width && y < box.height &&
      Math.hypot(x - box.width / 2, y - (0.5 - raise) * box.height) > 48;
    earth.hidden = !visible;
    if (visible) earth.style.transform = `translate(${x + 8}px, ${y - 8}px)`;
  }

  function step(dt: number) {
    if (paused && !stale) return;
    stale = false;
    if (!paused) {
      phase = (phase + TAU * screenRate() * dt) % (TAU * 1000);
      clock += dt;
    }
    const raise = lift();
    renderer!.draw({ camera, pulsar, phase, time: clock % 1000, lift: raise, nebula: preset?.remnant ?? 0 });
    updateLabel(raise);
    if (!paused || stale) drawChart();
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
        fail("This graphics card could not set up the pulsar. The field guide here and the explainer on the Simulation tab work without it.");
        return;
      }
    }
    running = active;
    if (!active) {
      hands.stop();
      // Leaving the tab silences it, as the sound belongs to what is on screen.
      if (sound.playing) {
        sound.stop();
        listen.setAttribute("aria-pressed", "false");
      }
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
