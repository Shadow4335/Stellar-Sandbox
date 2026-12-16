/** The giant flare as a telescope records it. */
import { FLARE } from "../physics";
import { PRESETS } from "../presets";
import { flareCurve } from "../readout";

export function mountFlare(root: HTMLElement) {
  const curve = flareCurve(PRESETS[0].period, 900);
  const x = (i: number) => (i / (curve.length - 1)) * 400;
  const y = (v: number) => 150 - v * 140;
  const at = (seconds: number) => (seconds / FLARE.tail) * 400;
  root.innerHTML = `
    <svg class="plot" viewBox="0 0 400 176" role="img" aria-label="A sharp spike, then a tail about six minutes long that pulses every 7.5 seconds as it fades">
      <path class="grid" d="M0 150H400M${at(100).toFixed(1)} 10V150M${at(200).toFixed(1)} 10V150M${at(300).toFixed(1)} 10V150" />
      <path class="trace" d="${curve.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("")}" />
      <text x="6" y="14" class="tag">spike</text>
      <text x="150" y="44" class="tag">tail, pulsing with each turn</text>
      ${[0, 100, 200, 300].map((s) => `<text x="${at(s).toFixed(1)}" y="166" class="tag">${s} s</text>`).join("")}
      <text x="400" y="10" class="tag" text-anchor="end">brightness, each third of the height ×10</text>
    </svg>
    <p><button type="button" data-quake>Set one off in the simulation</button></p>`;
}
