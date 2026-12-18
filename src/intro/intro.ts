/** The opening: from a single point through a star, a black hole, a pulsar, a quasar, a magnetar, a gravastar and the Pillars to seven doors. About 45 seconds. */
import { ACTS, dot, FLARE_AT, KNOCK_AT, seeds, STAR_AT, TINTS, type Dot } from "./scenes";
import { soundtrack } from "./sound";

const LINES: [number, string][] = [
  [0.3, "Before anywhere, there was a single point."],
  [ACTS.bang + 0.2, "Then everything, all at once."],
  [ACTS.galaxy + 0.3, "Dust found dust, and began to turn."],
  [ACTS.system + 0.3, "Some of it caught fire."],
  [ACTS.collapse, "Some of it fell into itself."],
  [ACTS.pulsar, "Some of it would not stop spinning."],
  [ACTS.quasar, "And the hungriest outshone them all."],
  [ACTS.magnetar, "A few were wound so tight, they cracked."],
  [ACTS.gravastar, "And one dark heart may be no hole at all."],
  [ACTS.pillars, "While in cold towers of dust, new stars are born."],
  [ACTS.title, "All seven are waiting for you."],
  [ACTS.arrive, ""],
];
const COUNT = 2600;
type View = "sim" | "solar" | "pulsar" | "quasar" | "magnetar" | "gravastar" | "pillars";

export function mountIntro(root: HTMLElement, enter: (view: View) => void) {
  const behind = [...document.querySelectorAll<HTMLElement>("header, main")];
  const canvas = root.querySelector("canvas")!;
  const context = canvas.getContext("2d")!;
  const caption = root.querySelector<HTMLElement>(".intro-caption")!;
  const name = [...root.querySelectorAll<HTMLElement>("h2 span")];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const seed = seeds(COUNT);
  const out: Dot = { x: 0, y: 0, size: 0, alpha: 0, tint: 0 };
  let title: [number, number][] = [[0, 0]];
  let audio: AudioContext | undefined, sounds: ReturnType<typeof soundtrack> | undefined;
  let start = 0, hidden = 0, frame = 0, leaving = false, playing = false, arrived = false, line = "";

  const unit = () => Math.min(canvas.width, canvas.height) * 0.43;

  /** Draws the name, exactly where the heading sits, and picks points inside the letters. */
  const spell = () => {
    const ratio = Math.min(2, devicePixelRatio);
    const page = document.createElement("canvas");
    page.width = canvas.width = canvas.clientWidth * ratio;
    page.height = canvas.height = canvas.clientHeight * ratio;
    const pen = page.getContext("2d", { willReadFrequently: true })!;
    for (const word of name) {
      const box = word.getBoundingClientRect(), style = getComputedStyle(word);
      pen.font = `${style.fontWeight} ${parseFloat(style.fontSize) * ratio}px ${style.fontFamily}`;
      pen.letterSpacing = `${(parseFloat(style.letterSpacing) || 0) * ratio}px`;
      pen.textBaseline = "middle";
      pen.fillStyle = "#fff";
      pen.fillText(word.textContent!.trim().toUpperCase(), box.left * ratio, (box.top + box.height / 2) * ratio);
    }
    const pixels = pen.getImageData(0, 0, page.width, page.height).data;
    const inside: [number, number][] = [];
    const step = Math.max(2, Math.round(2 * ratio));
    for (let y = 0; y < page.height; y += step)
      for (let x = 0; x < page.width; x += step)
        if (pixels[(y * page.width + x) * 4 + 3] > 128)
          inside.push([(x - page.width / 2) / unit(), (y - page.height / 2) / unit()]);
    // Spread the particles evenly through the letters.
    if (inside.length) title = Array.from({ length: COUNT }, (_, i) => inside[Math.floor(((i + 0.5) * inside.length) / COUNT)]);
  };

  const say = (text: string) => {
    if (text === line) return;
    line = text;
    caption.textContent = text;
    if (text) caption.animate([{ opacity: 0, filter: "blur(10px)", translate: "0 14px" }, { opacity: 1, filter: "blur(0px)", translate: "0 0" }], { duration: 900, easing: "ease-out", fill: "backwards" });
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const t = (now - start) / 1000;
    const w = canvas.width, h = canvas.height, scale = unit(), px = w / canvas.clientWidth;
    // Rubbing out only part of the last frame leaves a trail behind everything that moves, and keeps the
    // canvas see-through so that the poster shows behind it.
    context.globalCompositeOperation = "destination-out";
    context.globalAlpha = leaving ? 0.12 : 0.38;
    context.fillStyle = "#000";
    context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = "lighter";

    // The bang, the collapses, the quasar catching light and the magnetar cracking shake the frame and light it up.
    const jolts: [number, number][] = [[ACTS.bang, 1], [ACTS.hole, 1], [ACTS.pulsar, 0.6], [ACTS.quasar, 0.75], [ACTS.magnetar + FLARE_AT, 0.9], [ACTS.gravastar + KNOCK_AT, 0.45], [ACTS.pillars + STAR_AT, 0.4]];
    const jolt = Math.max(...jolts.map(([at, strength]) => (t < at ? 0 : strength * Math.exp(-(t - at) * 3.2))));
    const shake = arrived ? 0 : jolt * 7 * px;
    const cx = w / 2 + Math.sin(t * 71) * shake, cy = h / 2 + Math.cos(t * 53) * shake;
    if (!arrived && jolt > 0.02) {
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, scale * (0.3 + (1 - jolt) * 2.4));
      glow.addColorStop(0, `rgba(255, 176, 114, ${jolt * 0.55})`);
      glow.addColorStop(1, "rgba(232, 68, 44, 0)");
      context.globalAlpha = 1;
      context.fillStyle = glow;
      context.fillRect(0, 0, w, h);
      context.strokeStyle = "#f5f3ef";
      context.lineWidth = 2 * px;
      context.globalAlpha = jolt * 0.8;
      context.beginPath();
      context.arc(cx, cy, scale * (1 - jolt) * 1.9, 0, Math.PI * 2);
      context.stroke();
    }

    const rush = leaving ? 1.045 : 1;
    for (let i = 0; i < COUNT; i++) {
      dot(i, seed, t, title, out);
      const x = cx + out.x * scale * rush, y = cy + out.y * scale * rush, size = out.size * px;
      context.globalAlpha = out.alpha;
      context.fillStyle = TINTS[out.tint];
      context.fillRect(x - size / 2, y - size / 2, size, size);
      if (i % 37 === 0) {
        context.globalAlpha = out.alpha * 0.12;
        context.beginPath();
        context.arc(x, y, size * 4, 0, Math.PI * 2);
        context.fill();
      }
    }

    if (!arrived) {
      say(LINES.filter(([at]) => t >= at).pop()?.[1] ?? "");
      if (t >= ACTS.arrive) arrive();
    }
  };

  const run = (at: number) => {
    cancelAnimationFrame(frame);
    start = performance.now() - at * 1000;
    frame = requestAnimationFrame(draw);
  };

  const begin = (withSound: boolean) => {
    if (playing || arrived) return;
    playing = true;
    root.classList.replace("gate", "playing");
    if (withSound) {
      audio = new AudioContext();
      void audio.resume();
      sounds = soundtrack(audio);
    }
    spell();
    run(0);
  };

  const arrive = (skipped = false) => {
    if (arrived) return;
    arrived = true;
    root.classList.remove("gate", "playing");
    root.classList.add("arrived");
    say("");
    if (skipped) {
      sounds?.skip();
      spell();
      if (!still) run(ACTS.arrive);
    }
  };
  const skip = () => arrive(true);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") skip();
  };
  // Nothing plays in a tab nobody is looking at; the story picks up where it was.
  const onHide = () => {
    if (document.hidden) {
      hidden = performance.now();
      void audio?.suspend();
    } else {
      start += performance.now() - hidden;
      void audio?.resume();
    }
  };
  const onResize = () => {
    if (playing || arrived) spell();
  };

  const leave = (view: View) => {
    if (leaving) return;
    leaving = true;
    removeEventListener("keydown", onKey);
    removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onHide);
    for (const element of behind) element.inert = false;
    enter(view);
    sounds?.warp();
    root.classList.add("leaving");
    const context = audio;
    if (context) window.setTimeout(() => void context.close(), 2500);
    window.setTimeout(() => {
      cancelAnimationFrame(frame);
      root.remove();
      document.querySelector<HTMLElement>("#explore")!.focus({ preventScroll: true });
    }, still ? 0 : 1100);
  };

  const now = new Date();
  root.querySelector("[data-date]")!.textContent = now.toLocaleDateString("en-GB").replaceAll("/", ".");
  root.querySelector("[data-time]")!.textContent = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  for (const element of behind) element.inert = true;
  root.classList.add("gate");
  root.querySelector(".begin")!.addEventListener("click", () => begin(true));
  root.querySelector(".quiet")!.addEventListener("click", () => begin(false));
  root.querySelector(".skip")!.addEventListener("click", skip);
  root.querySelectorAll<HTMLButtonElement>("[data-enter]").forEach((door) => {
    door.addEventListener("click", () => leave(door.dataset.enter as View));
    door.addEventListener("pointerenter", () => sounds?.hover({ sim: 196, solar: 523, pulsar: 659, quasar: 784, magnetar: 880, gravastar: 988, pillars: 1047 }[door.dataset.enter as View]));
  });
  addEventListener("keydown", onKey);
  addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onHide);
  if (still) arrive();
}
