import { horizonRadius, traceRay, type TraceResult } from "../physics/kerr";

const START_X = -30;
const HALF_HEIGHT = 16;

/** A forward-moving photon in spin `spin`: the integrator traces backwards, so flip the sign. */
const launch = (offset: number, spin: number) =>
  traceRay([START_X, offset, 0], [1, 0, 0], -spin, { recordPath: true });

/** Total angle swept around the hole, in turns. */
function turns(path: TraceResult["path"]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    let d = Math.atan2(path[i][1], path[i][0]) - Math.atan2(path[i - 1][1], path[i - 1][0]);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    total += d;
  }
  return Math.abs(total) / (2 * Math.PI);
}

/** Offset at which light on one side (+1 above, -1 below) only just escapes. */
function grazingOffset(side: 1 | -1, spin: number): number {
  let inside = 0;
  let outside = 14;
  for (let i = 0; i < 22; i++) {
    const mid = (inside + outside) / 2;
    if (launch(side * mid, spin).outcome === "captured") inside = mid;
    else outside = mid;
  }
  return side * outside;
}

export function mountRays(root: HTMLElement) {
  root.innerHTML = `
    <canvas class="rays" role="img" aria-label="Light ray paths around the black hole, seen from above"></canvas>
    <div class="row">
      <label class="field">Aim <input type="range" name="offset" min="-12" max="12" step="0.01" value="7" /></label>
      <label class="field">Spin <input type="range" name="spin" min="0" max="0.999" step="0.001" value="0.6" />
        <output name="spinValue"></output></label>
      <button type="button" data-graze="1">Graze the top</button>
      <button type="button" data-graze="-1">Graze the bottom</button>
    </div>
    <p class="verdict" aria-live="polite"></p>`;

  const canvas = root.querySelector("canvas")!;
  const offset = root.querySelector<HTMLInputElement>("[name=offset]")!;
  const spin = root.querySelector<HTMLInputElement>("[name=spin]")!;
  const verdict = root.querySelector(".verdict")!;
  let exact = Number(offset.value);
  let fanSpin = -1;
  let fan: TraceResult[] = [];

  function draw() {
    const a = Number(spin.value);
    root.querySelector<HTMLOutputElement>("[name=spinValue]")!.value = a.toFixed(3);
    const ray = launch(exact, a);
    const orbits = turns(ray.path);
    verdict.textContent =
      ray.outcome === "captured"
        ? "Captured: this light never gets out."
        : orbits > 1
          ? `Orbits first: it circles the hole ${orbits.toFixed(1)} times, then escapes.`
          : "Escaped, on a bent path.";

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width) return; // hidden tab: the ResizeObserver redraws when it shows
    const dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext("2d")!;
    const scale = height / (2 * HALF_HEIGHT);
    ctx.scale(dpr, dpr);
    ctx.translate(width / 2, height / 2);

    const stroke = (r: TraceResult, color: string, lineWidth: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      r.path.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x * scale, -y * scale));
      ctx.stroke();
    };
    if (a !== fanSpin) {
      fanSpin = a;
      fan = Array.from({ length: 17 }, (_, i) => launch((i - 8) * 1.5 + 0.01, a));
    }
    for (const r of fan) stroke(r, "rgba(162,168,184,0.28)", 1);
    stroke(ray, ray.outcome === "captured" ? "#e8442c" : "#ff8a4c", 2.5);

    const horizon = Math.hypot(horizonRadius(a), a) * scale;
    ctx.fillStyle = "#000";
    ctx.strokeStyle = "#f5f3ef";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, horizon, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    if (a > 0) {
      // Spin direction: an anticlockwise arc with a head.
      const r = horizon * 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0.3, -1.6, true);
      ctx.stroke();
      const [x, y] = [r * Math.cos(-1.6), r * Math.sin(-1.6)];
      ctx.beginPath();
      ctx.moveTo(x + 6, y - 4);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 5, y + 6);
      ctx.stroke();
    }
  }

  offset.addEventListener("input", () => {
    exact = Number(offset.value);
    draw();
  });
  spin.addEventListener("input", draw);
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-graze]")) {
    button.addEventListener("click", () => {
      exact = grazingOffset(button.dataset.graze === "1" ? 1 : -1, Number(spin.value));
      offset.value = String(exact);
      draw();
    });
  }
  new ResizeObserver(draw).observe(canvas);
}
