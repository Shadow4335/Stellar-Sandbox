/** How fast a clock held still runs at each distance, round a gravastar and round a black hole. */
import { interiorF, lapseRatio, shellRadius } from "../physics";

const FAR = 3;

export function clockRates(gap: number, share: number): { r: number; star: number; hole: number }[] {
  const R = shellRadius(gap), a = lapseRatio(gap, share);
  return Array.from({ length: 241 }, (_, i) => {
    const r = (i / 240) * FAR;
    const hole = r > 1 ? Math.sqrt(1 - 1 / r) : 0;
    return { r, hole, star: r <= R ? Math.sqrt(interiorF(r, R, share)) / a : hole };
  });
}

export function mountClocks(root: HTMLElement) {
  root.innerHTML = `
    <div class="row">
      <label class="field">Shell size <input type="range" name="size" min="-4" max="0.25" step="0.01" value="-0.52" /> <output></output></label>
      <label class="field">Shell mass <input type="range" name="heavy" min="0" max="0.9" step="0.01" value="0.2" /> <output></output></label>
    </div>
    <svg class="plot" viewBox="0 0 400 186" role="img" aria-label="Clock rate against distance from the middle">
      <path class="grid" d="M0 150H400M0 10H400M${(400 / FAR).toFixed(1)} 10V150" />
      <path class="dash of-hole" /><path class="trace of-gravastar" />
      <text x="4" y="8" class="tag">a distant clock's rate</text>
      <text x="0" y="164" class="tag">centre</text>
      <text x="${(400 / FAR).toFixed(1)}" y="164" class="tag" text-anchor="middle">horizon radius</text>
      <text x="400" y="164" class="tag" text-anchor="end">${FAR} radii out</text>
      <text x="200" y="182" class="tag" text-anchor="middle">solid: gravastar. dashed: black hole</text>
    </svg>
    <p class="verdict" aria-live="polite"></p>`;

  const [size, heavy] = [...root.querySelectorAll("input")];
  const outputs = root.querySelectorAll("output");
  const draw = () => {
    const gap = 10 ** Number(size.value), share = Number(heavy.value);
    const list = clockRates(gap, share);
    const path = (key: "star" | "hole") =>
      list.map((p, i) => `${i ? "L" : "M"}${((p.r / FAR) * 400).toFixed(1)} ${(150 - p[key] * 140).toFixed(1)}`).join("");
    root.querySelector(".of-gravastar")!.setAttribute("d", path("star"));
    root.querySelector(".of-hole")!.setAttribute("d", path("hole"));
    outputs[0].textContent = gap < 0.01 ? `1 + ${gap.toExponential(0)}` : (1 + gap).toFixed(2);
    outputs[1].textContent = `${Math.round(share * 100)}%`;
    const slowest = Math.min(...list.map((p) => p.star));
    root.querySelector(".verdict")!.textContent =
      `The slowest clock runs at ${Number((100 * slowest).toPrecision(2))}% of a distant one's rate. It never stops, so there is no horizon. A black hole's line reaches zero.`;
  };
  for (const slider of [size, heavy]) slider.addEventListener("input", draw);
  draw();
}
