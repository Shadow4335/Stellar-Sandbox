/** The Gravastar tab: a shell to look at and through, its numbers, and a knock that makes it echo. */
import { surface, type init } from "vgpu";
import { rollBy } from "../render/camera";
import { defaultCamera, orbitBy, zoomBy, type GravastarCamera } from "../gravastar/camera";
import { ringing, type Ringing } from "../gravastar/echo";
import { horizonMetres } from "../gravastar/physics";
import { PRESETS, type Preset } from "../gravastar/presets";
import { duration, massName, readout } from "../gravastar/readout";
import { createGravastarRenderer, RIPPLE_SAMPLES } from "../gravastar/renderer";
import { mountHandControl } from "./hand";
import { createPacer } from "./pacer";
import type { Sim } from "./sim";

type Gpu = Awaited<ReturnType<typeof init>>;
/** How long the recording of a knock takes to play. */
const PLAY_PACE = 8;
/** How much of the recording is spread across the picture at once, in light-crossing times. */
const RIPPLE_SPAN = 30;
const C = 2.99792458e8;

export function mountGravastar(root: HTMLElement, gpu: Gpu | null): Sim {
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
    return fail("The gravastar view needs WebGPU. Open it in a current version of Chrome or Edge. The explainer on the Simulation tab works without it.");
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const output = (name: string) => form.querySelector<HTMLOutputElement>(`[name=${name}]`)!;
  const presetButtons = [...form.querySelectorAll<HTMLButtonElement>("[data-preset]")];
  const holeButton = form.querySelector<HTMLButtonElement>("#gravastar-hole")!;
  const diskButton = form.querySelector<HTMLButtonElement>("#gravastar-disk")!;
  const strikeButton = form.querySelector<HTMLButtonElement>("#gravastar-strike")!;
  const showButton = form.querySelector<HTMLButtonElement>("#gravastar-readout")!;

  let preset: Preset | null = PRESETS[1];
  let camera: GravastarCamera = defaultCamera;
  let hole = false;
  let disk = true;
  let paused = still.matches;
  let stale = true;
  let clock = 0;
  /** How far through a knock's recording the playback is, in light-crossing times. */
  let struck: number | null = null;
  let record: Ringing | null = null;
  const ripple = new Float32Array(RIPPLE_SAMPLES);

  const mass = () => 10 ** Number(field("mass").value);
  const gap = () => 10 ** Number(field("gap").value);
  const share = () => Number(field("share").value);
  const put = (name: string, value: number) => {
    field(name).value = String(value);
    field(name).dispatchEvent(new Event("input", { bubbles: true }));
  };

  const chart = document.createElement("canvas");
  chart.className = "pulse-chart";
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", "The waves a distant detector records after a knock: the gravastar's and a black hole's");

  /** The gravitational waves for the shell as it is now; worked out again only when it changes. */
  let solvedFor = "";
  function solve() {
    const key = `${gap()} ${share()}`;
    if (key !== solvedFor) {
      solvedFor = key;
      record = ringing(gap(), share());
    }
    return record!;
  }
  let waiting = 0;
  /** Solving takes a moment, so a dragged slider is left to settle first. */
  const solveSoon = () => {
    clearTimeout(waiting);
    waiting = window.setTimeout(() => {
      solve();
      drawChart();
    }, 160);
  };

  const heard = () => struck ?? Infinity;
  /** Light-crossing times played a second: unhurried while there is something to see, quick through silence. */
  function pace_of(at: number) {
    const { t, star, hole: black } = record!;
    const v = hole ? black : star;
    const step = t[1] - t[0];
    const peak = black.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9);
    for (let i = Math.max(0, Math.floor((at - RIPPLE_SPAN) / step)); i < Math.min(v.length, (at + 20) / step); i++) {
      if (Math.abs(v[i]) > peak * 0.02) return PLAY_PACE;
    }
    // However long the waits, hurrying through all of them takes about ten seconds.
    return Math.max(PLAY_PACE * 10, t[t.length - 1] / 10);
  }

  function drawChart() {
    const ctx = chart.getContext("2d");
    if (!ctx || !record) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = chart.clientWidth, h = chart.clientHeight;
    if (!w || !h) return;
    if (chart.width !== Math.round(w * ratio)) {
      chart.width = Math.round(w * ratio);
      chart.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const accent = getComputedStyle(root).getPropertyValue("--accent").trim() || "#7ee7b8";
    const { t, star, hole: black } = record;
    const end = t[t.length - 1], until = heard();
    const peak = black.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
    ctx.strokeStyle = "#ffffff24";
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    const line = (v: Float64Array, colour: string, width: number) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      // Each half pixel draws the highest and lowest of its stretch, so that no swing is skipped.
      const step = Math.max(1, Math.floor(v.length / (w * 2)));
      for (let i = 0; i < v.length && t[i] <= until; i += step) {
        let low = v[i], high = v[i];
        for (let k = i + 1; k < Math.min(i + step, v.length); k++) {
          low = Math.min(low, v[k]);
          high = Math.max(high, v[k]);
        }
        for (const value of [low, high]) {
          // Faint waves are magnified, or the echoes would be lost in the line.
          const height = Math.sign(value) * Math.abs(value / peak) ** 0.5;
          ctx[i || value !== low ? "lineTo" : "moveTo"]((t[i] / end) * w, h / 2 - height * (h / 2 - 4));
        }
      }
      ctx.stroke();
    };
    line(black, "#f5f3efb0", 1);
    if (!hole) line(star, accent, 1.2);
  }

  function say() {
    const rs = horizonMetres(mass());
    if (struck !== null) {
      const merged = !hole && gap() > 0.05 ? " Shrink the shell to pull the echoes apart." : "";
      caption.textContent = `The ripple is drawn from the computed wave, enormously exaggerated. It records ${duration((record!.t[record!.t.length - 1] * rs) / C)} of real time, with the silences hurried past.${merged}`;
    } else if (hole) {
      caption.textContent = "A black hole of the same mass, to compare.";
    } else if (gap() < 0.05 && Number(field("clear").value) === 0) {
      caption.textContent = "By eye, nothing here tells it from a black hole. Let light through, widen the gap, or strike it.";
    } else {
      caption.textContent = "A gravastar is a proposal. None has ever been observed.";
    }
  }

  function describe() {
    const name = preset ? preset.name : massName(mass());
    const kicker = hole ? "shown as a black hole" : preset ? preset.designation : "a gravastar of your own";
    const { rows } = readout({ mass: mass(), gap: gap(), share: share(), accretion: preset?.accretion, hole });
    panel.innerHTML = `<div class="head"><h2>${name}</h2><p class="kicker">${kicker}</p></div>${
      preset ? `<p class="about">${preset.note}</p>` : ""
    }<h3>Waves after a knock</h3><div class="chart"></div><p class="key">${
      hole ? "" : "<span>Gravastar</span>"
    }<span>Black hole</span></p><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="credit">${
      hole || share() ? "" : "The shell has pressure but no mass of its own. "
    }Faint waves are magnified on the chart. Distances in the picture are in horizon radii, so every mass looks alike. Neither object here spins.</p>`;
    panel.querySelector(".chart")!.append(chart);
    say();
    drawChart();
  }

  function labels() {
    output("massValue").value = massName(mass()).replace(" Suns", " M☉");
    const g = gap();
    output("gapValue").value = g < 0.01 ? `1 + ${g.toExponential(0)}` : (1 + g).toFixed(2);
    output("shareValue").value = `${Math.round(share() * 100)}%`;
    output("clearValue").value = `${Math.round(Number(field("clear").value) * 100)}%`;
    output("heatValue").value = `${(Math.round(10 ** Number(field("heat").value) / 100) * 100).toLocaleString("en-GB")} K`;
  }

  /** A knock's recording belongs to one shell, so changing it ends the playback. */
  function quiet() {
    struck = null;
    strikeButton.disabled = false;
  }

  function sync() {
    if (preset && Math.abs(Math.log10(preset.mass) - Number(field("mass").value)) > 0.01) preset = null;
    presetButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === preset?.id)));
    labels();
    describe();
    stale = true;
  }

  form.addEventListener("input", (e) => {
    const name = (e.target as HTMLInputElement).name;
    if (name === "gap" || name === "share") {
      quiet();
      solveSoon();
    }
    sync();
  });
  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      preset = PRESETS.find((p) => p.id === button.dataset.preset)!;
      put("mass", Math.log10(preset.mass));
    });
  }
  const toggle = (button: HTMLButtonElement, on: boolean) => button.setAttribute("aria-pressed", String(on));
  holeButton.addEventListener("click", () => {
    hole = !hole;
    toggle(holeButton, hole);
    panel.scrollTop = 0;
    sync();
  });
  diskButton.addEventListener("click", () => {
    disk = !disk;
    toggle(diskButton, disk);
    stale = true;
  });

  const pause = form.querySelector<HTMLButtonElement>("#gravastar-pause")!;
  const showPaused = () => (pause.textContent = paused ? "Play" : "Pause");
  pause.addEventListener("click", () => {
    paused = !paused;
    showPaused();
    stale = true;
  });
  showPaused();

  strikeButton.addEventListener("click", () => {
    solve();
    struck = 0;
    strikeButton.disabled = true;
    // Asking for a knock asks to watch it.
    paused = false;
    showPaused();
    say();
  });

  const move = (next: GravastarCamera) => {
    camera = next;
    stale = true;
  };
  form.querySelector("#gravastar-reset")!.addEventListener("click", () => move({ ...defaultCamera }));
  const readoutOpen = (open: boolean) => {
    panel.hidden = !open;
    showButton.setAttribute("aria-pressed", String(open));
    stale = true;
  };
  showButton.addEventListener("click", () => readoutOpen(Boolean(panel.hidden)));
  // A phone has little room: the numbers wait until asked for.
  readoutOpen(window.matchMedia("(min-width: 900px)").matches);

  const drag = (dx: number, dy: number) => move(orbitBy(camera, dx, dy));
  const zoom = (factor: number) => move(zoomBy(camera, factor));

  let screen: ReturnType<typeof surface> | undefined;
  let renderer: ReturnType<typeof createGravastarRenderer> | undefined;
  function build() {
    screen = surface(gpu!, canvas, { dpr: [1, 1.25] });
    renderer = createGravastarRenderer(gpu!, screen);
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

  /** The shell sits in the middle of what the controls leave free, not of the whole screen. */
  function lift() {
    const box = canvas.getBoundingClientRect();
    const dock = form.getBoundingClientRect();
    if (!box.height || form.hidden) return 0;
    return Math.min(Math.max((box.bottom - dock.top - 54) / 2, 0) / box.height, 0.3);
  }

  /** The wave passing outwards over the picture: the newest at the middle. */
  function wave(): Float32Array | undefined {
    if (struck === null) return undefined;
    const { t, star, hole: black } = record!;
    const v = hole ? black : star;
    const step = t[1] - t[0];
    const peak = black.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9);
    const loud = (still.matches ? 0.35 : 1) / peak;
    const now = heard();
    for (let i = 0; i < RIPPLE_SAMPLES; i++) {
      const at = Math.round((now - (i / (RIPPLE_SAMPLES - 1)) * RIPPLE_SPAN) / step);
      ripple[i] = at >= 0 && at < v.length ? v[at] * loud : 0;
    }
    return ripple;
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
      clock += dt;
      if (struck !== null) {
        struck += dt * pace_of(struck);
        if (struck > record!.t[record!.t.length - 1]) {
          quiet();
          say();
        }
      }
    }
    renderer!.draw({
      camera, gap: gap(), share: share(), seeThrough: Number(field("clear").value), kelvin: 10 ** Number(field("heat").value),
      disk, hole, time: clock % 900, ripple: wave(), lift: lift(),
    });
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
        // The sliders' fills are drawn from input events.
        for (const name of ["mass", "gap", "share", "clear", "heat"]) put(name, Number(field(name).value));
        solve();
        sync();
      } catch (error) {
        console.error(error);
        fail("This graphics card could not set up the gravastar. The explainer on the Simulation tab works without it.");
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
