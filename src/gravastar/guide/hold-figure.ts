/** What the shell must be made of: its pressure against its energy density, for each size. */
import { junction } from "../physics";

const LOW = -3, HIGH = Math.log10(1.8);

export function pressureRatios(share: number): { gap: number; ratio: number }[] {
  return Array.from({ length: 81 }, (_, i) => {
    const gap = 10 ** (LOW + ((HIGH - LOW) * i) / 80);
    const { pressure, density } = junction(gap, share);
    return { gap, ratio: pressure / density };
  });
}

export function mountHold(root: HTMLElement) {
  // Each step up the chart is ten times the one below.
  const y = (ratio: number) => 150 - ((Math.log10(Math.min(Math.max(ratio, 0.1), 1e3)) + 1) / 4) * 140;
  root.innerHTML = `
    <div class="row"><label class="field">Shell mass <input type="range" name="heavy" min="0.05" max="0.9" step="0.01" value="0.75" /> <output></output></label></div>
    <svg class="plot" viewBox="0 0 400 186" role="img" aria-label="Shell pressure over energy density against shell size">
      <path class="grid" d="M0 150H400M0 10H400" />
      <path class="death" d="M0 ${y(1)}H400" />
      <path class="trace" />
      <text x="0" y="${y(1) + 13}" class="tag">the most known matter bears</text>
      <text x="0" y="164" class="tag">shell at the horizon radius</text>
      <text x="400" y="164" class="tag" text-anchor="end">far outside it</text>
      <text x="200" y="182" class="tag" text-anchor="middle">pressure over energy, each quarter of the height ×10</text>
    </svg>
    <p class="verdict" aria-live="polite"></p>`;

  const slider = root.querySelector("input")!;
  const draw = () => {
    const share = Number(slider.value);
    const list = pressureRatios(share);
    root.querySelector(".trace")!.setAttribute("d",
      list.map((p, i) => `${i ? "L" : "M"}${((i / (list.length - 1)) * 400).toFixed(1)} ${y(p.ratio).toFixed(1)}`).join(""));
    root.querySelector("output")!.textContent = `${Math.round(share * 100)}%`;
    const fits = list.find((p) => p.ratio <= 1);
    root.querySelector(".verdict")!.textContent = fits
      ? `With this much mass the shell could be ordinary stiff matter only if its radius were at least ${(1 + fits.gap).toFixed(2)} horizon radii.`
      : "With this share of the mass, the shell needs more pressure than known matter bears, at every size shown.";
  };
  slider.addEventListener("input", draw);
  draw();
}
