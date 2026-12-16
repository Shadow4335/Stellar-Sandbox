/** The Quasar tab: one object to zoom through, from the black hole's disk out to the ends of its jets. */
import { surface, type init } from "vgpu";
import {
  defaultCamera, easeZoom, orbitBy, viewingAngle, zoomRange, type QuasarCamera,
} from "../quasar/camera";
import { diskTable, gravitationalRadius, LIGHT, LIGHT_YEAR, orbitPeriod, YEAR } from "../quasar/physics";
import { customQuasar, PRESETS, type Preset } from "../quasar/presets";
import { distance, large, readout } from "../quasar/readout";
import { createQuasarRenderer, derive, knotRate } from "../quasar/renderer";
import { rollBy } from "../render/camera";
import { viewScale } from "../solar/camera";
import { mountHandControl } from "./hand";
import { createPacer } from "./pacer";
import type { Sim } from "./sim";

type Gpu = Awaited<ReturnType<typeof init>>;
const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;
/** Real seconds per turn drawn on screen, or radians a second, for each moving part. Mirrors the shaders. */
const DISK_TURN = 7;
const CLOUD_RATE = 0.22;
const DUST_RATE = 0.09;
/** The longest the scale bar is drawn, in CSS pixels. */
const BAR = 160;

export function mountQuasar(root: HTMLElement, gpu: Gpu | null): Sim {
  const canvas = root.querySelector("canvas")!;
  const form = root.querySelector("form")!;
  const panel = root.querySelector<HTMLElement>(".facts")!;
  const message = root.querySelector<HTMLElement>(".message")!;
  const caption = root.querySelector(".caption")!;
  const bar = root.querySelector<HTMLElement>(".scale")!;
  const idle: Sim = { setActive() {} };
  const fail = (text: string) => {
    form.hidden = true;
    panel.hidden = true;
    bar.hidden = true;
    message.textContent = text;
    message.hidden = false;
    return idle;
  };
  if (!gpu) return fail("The quasar view needs WebGPU. Open it in a current version of Chrome or Edge.");

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const out = (name: string, text: string) => (form.querySelector<HTMLOutputElement>(`[name=${name}]`)!.value = text);
  const presetButtons = [...form.querySelectorAll<HTMLButtonElement>("[data-preset]")];

  let preset: Preset | null = PRESETS[0];
  let quasar: Preset = PRESETS[0];
  let camera: QuasarCamera = defaultCamera;
  let wanted = camera.zoom;
  let paused = still.matches;
  let stale = true;
  let time = 0;
  const knots: [number, number] = [0, 0];
  /** What the card and caption were last written for, so they are only rewritten when something changes. */
  let described = "";

  const range = () => zoomRange(quasar);
  const clampZoom = (z: number) => Math.min(Math.max(z, range()[0]), range()[1]);
  const setSlider = (name: string, value: number) => {
    field(name).value = String(value);
    // The slider's fill is drawn from input events; this one is our own, so it is not read back.
    field(name).dispatchEvent(new CustomEvent("input"));
  };

  function showSliders() {
    setSlider("mass", Math.log10(quasar.mass));
    setSlider("feed", Math.log10(quasar.eddington));
    setSlider("spin", quasar.spin);
    setSlider("speed", quasar.gamma);
  }

  function labels() {
    const [near, far] = range();
    const share = (wanted - near) / (far - near);
    if (Math.abs(Number(field("zoom").value) - share) > 0.001) setSlider("zoom", share);
    const theta = viewingAngle(camera);
    const degrees = Math.round(theta / DEG);
    if (Number(field("angle").value) !== degrees) setSlider("angle", degrees);
    out("angleValue", `${degrees}°`);
    out("massValue", `${large(quasar.mass)} Suns`);
    out("feedValue", `${Math.round(quasar.eddington * 100)}%`);
    out("spinValue", quasar.spin.toFixed(2));
    out("speedValue", `Γ ${quasar.gamma.toFixed(quasar.gamma < 10 ? 1 : 0)}`);
    out("zoomValue", distance(10 ** wanted * gravitationalRadius(quasar.mass)));
  }

  /** What fills the view at this zoom, and how much faster than life it moves. */
  function tell() {
    const rg = gravitationalRadius(quasar.mass);
    const { blr, torus, galaxy } = derive(quasar);
    const faster = (seconds: number, shown: number) => `shown ${large(seconds / shown)} times faster than life`;
    const z = camera.zoom;
    if (z < 3.2) {
      const inner = diskTable(quasar, 2).inner;
      return `The black hole and its disk. The inner edge is ${faster(orbitPeriod(inner, quasar.spin, quasar.mass), DISK_TURN)}.`;
    }
    if (z < Math.log10(blr) + 0.9) {
      return `The broad-line gas clouds, ${faster(orbitPeriod(blr, 0, quasar.mass), TAU / CLOUD_RATE)}. Blue ones approach, red ones recede.`;
    }
    if (z < Math.log10(torus) + 1.6) {
      return `The torus of dust, ${faster(orbitPeriod(torus, 0, quasar.mass), TAU / DUST_RATE)}.`;
    }
    // A knot drawn moving at its rate in the logarithm of height, against the speed it is really seen to have.
    const theta = viewingAngle(camera);
    const reach = 10 ** z * rg;
    const seen = Math.max((Math.sqrt(1 - 1 / quasar.gamma ** 2) * Math.sin(theta)) / (1 - Math.sqrt(1 - 1 / quasar.gamma ** 2) * Math.cos(theta)), 0.3);
    const factor = (reach * knotRate(quasar.gamma, theta)) / (seen * LIGHT);
    const place = z < Math.log10(galaxy) + 0.6 ? "The jets, inside the host galaxy" : "The jets and the lobes they blow";
    return `${place}. About ${large(factor / YEAR)} years pass each second.`;
  }

  function describe() {
    const theta = viewingAngle(camera);
    const rows = readout(quasar, theta);
    const name = preset ? preset.name : "Your quasar";
    const kicker = preset ? `Redshift ${preset.redshift}` : "made with the sliders";
    const about = preset
      ? `<p class="about">${preset.note} Its light left ${large(preset.lookback)} years ago.</p>`
      : "";
    const scroll = panel.scrollTop;
    panel.innerHTML = `<div class="head"><h2>${name}</h2><p class="kicker">${kicker}</p></div>${about}<dl>${rows
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl><p class="credit">Published estimates, several good only to a factor of a few. The jets reach ${distance(quasar.jetLength * LIGHT_YEAR)} each way.</p>`;
    panel.scrollTop = scroll;
  }

  /** Rewrites the card and caption when what they say would change. */
  function refresh() {
    const line = tell();
    const key = `${preset?.id}|${quasar.mass}|${quasar.eddington}|${quasar.spin}|${quasar.gamma}|${Math.round(viewingAngle(camera) / DEG)}`;
    if (key !== described) {
      described = key;
      describe();
    }
    if (caption.textContent !== line) caption.textContent = line;
    labels();
  }

  /** A length of 1, 2 or 5 times a power of ten that fits in the bar. */
  function scaleBar() {
    const height = canvas.clientHeight, width = canvas.clientWidth;
    if (!height) return;
    const flat = { azimuth: 0, elevation: 0, distance: 1, fov: camera.fov, target: [0, 0, 0] as [number, number, number] };
    const perPixel = (2 * viewScale(flat, width / height) * 10 ** camera.zoom * gravitationalRadius(quasar.mass)) / height;
    // Measured in the unit it will be named in, so the number on it is round.
    const most = perPixel * BAR;
    const unit = most < LIGHT * 86_400 ? LIGHT * 3600 : most < LIGHT_YEAR ? LIGHT * 86_400 : LIGHT_YEAR;
    const power = 10 ** Math.floor(Math.log10(most / unit));
    const step = [5, 2, 1].find((s) => s * power * unit <= most) ?? 1;
    const length = step * power * unit;
    bar.style.width = `${(length / perPixel).toFixed(1)}px`;
    const text = distance(length);
    if (bar.textContent !== text) bar.textContent = text;
  }

  function choose(next: Preset, chosen: Preset | null) {
    preset = chosen;
    quasar = next;
    wanted = clampZoom(wanted);
    presetButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === preset?.id)));
    stale = true;
  }
  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      const next = PRESETS.find((p) => p.id === button.dataset.preset)!;
      choose(next, next);
      showSliders();
    });
  }

  form.addEventListener("input", (e) => {
    // Sliders set by the program announce themselves with a CustomEvent.
    if (e instanceof CustomEvent) return;
    const name = (e.target as HTMLInputElement).name;
    if (name === "zoom") {
      const [near, far] = range();
      wanted = near + Number(field("zoom").value) * (far - near);
    } else if (name === "angle") {
      camera = { ...camera, elevation: Math.min(Math.max((90 - Number(field("angle").value)) * DEG, -89 * DEG), 89 * DEG) };
    } else {
      const own = customQuasar(10 ** Number(field("mass").value), 10 ** Number(field("feed").value), Number(field("spin").value), Number(field("speed").value));
      choose({ ...quasar, ...own, id: "own", name: "Your quasar" }, null);
    }
    stale = true;
  });

  const pause = form.querySelector<HTMLButtonElement>("#quasar-pause")!;
  const showPaused = () => (pause.textContent = paused ? "Play" : "Pause");
  pause.addEventListener("click", () => {
    paused = !paused;
    showPaused();
    stale = true;
  });
  showPaused();

  form.querySelector("#quasar-reset")!.addEventListener("click", () => {
    camera = { ...defaultCamera, zoom: camera.zoom };
    wanted = clampZoom(defaultCamera.zoom);
    stale = true;
  });
  form.querySelector("#quasar-earth")!.addEventListener("click", () => {
    camera = { ...camera, azimuth: defaultCamera.azimuth, elevation: Math.PI / 2 - quasar.view, roll: 0 };
    stale = true;
  });
  const showButton = form.querySelector<HTMLButtonElement>("#quasar-readout")!;
  const readoutOpen = (open: boolean) => {
    panel.hidden = !open;
    showButton.setAttribute("aria-pressed", String(open));
  };
  showButton.addEventListener("click", () => readoutOpen(Boolean(panel.hidden)));
  readoutOpen(window.matchMedia("(min-width: 900px)").matches);

  const move = (next: QuasarCamera) => {
    camera = next;
    stale = true;
  };
  const drag = (dx: number, dy: number) => move(orbitBy(camera, dx, dy));
  const zoom = (factor: number) => {
    // Each notch covers several times the distance: there are nine powers of ten to cross.
    wanted = clampZoom(wanted + Math.log10(factor) * 3);
    stale = true;
  };

  let screen: ReturnType<typeof surface> | undefined;
  let renderer: ReturnType<typeof createQuasarRenderer> | undefined;
  function build() {
    screen = surface(gpu!, canvas, { dpr: [1, 1.25] });
    renderer = createQuasarRenderer(gpu!, screen);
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
      "+": () => zoom(0.85),
      "=": () => zoom(0.85),
      "-": () => zoom(1.18),
    };
    if (!keys[e.key]) return;
    e.preventDefault();
    keys[e.key]();
  });

  const hands = mountHandControl(root, { drag, zoom, roll: (radians) => move(rollBy(camera, radians)) });

  /** The hole sits in the middle of what the controls leave free, not of the whole screen. */
  function lift() {
    const box = canvas.getBoundingClientRect();
    const dock = form.getBoundingClientRect();
    if (!box.height || form.hidden) return 0;
    return Math.min(Math.max((box.bottom - dock.top - 54) / 2, 0) / box.height, 0.3);
  }

  /** The card stops above the controls, however tall they have wrapped. Phones place it by their own rule. */
  function fit() {
    const top = panel.getBoundingClientRect().top;
    const room = form.getBoundingClientRect().top - top - 12;
    panel.style.maxHeight = window.innerWidth > 560 && room > 0 ? `${room}px` : "";
  }

  function step(dt: number) {
    const gliding = Math.abs(wanted - camera.zoom) > 1e-4;
    if (paused && !stale && !gliding) return;
    stale = false;
    camera = { ...camera, zoom: gliding ? easeZoom(camera.zoom, wanted, dt) : wanted };
    if (!paused) {
      time = (time + dt) % 36_000;
      const theta = viewingAngle(camera);
      knots[0] = (knots[0] + knotRate(quasar.gamma, theta) * dt) % (TAU * 1000);
      knots[1] = (knots[1] + knotRate(quasar.gamma, Math.PI - theta) * dt) % (TAU * 1000);
    }
    renderer!.draw({ camera, quasar, time, knots, lift: lift() });
    refresh();
    scaleBar();
    fit();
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
        showSliders();
        choose(quasar, preset);
      } catch (error) {
        console.error(error);
        fail("This graphics card could not set up the quasar.");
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
