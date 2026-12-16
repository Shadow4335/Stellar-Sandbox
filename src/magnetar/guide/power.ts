/** What each real magnetar gets from its slowing spin, against what it gives out in X-rays. */
import { spinDownPower } from "../../pulsar/physics";
import { scientific } from "../../pulsar/readout";
import { PRESETS } from "../presets";

export const powers = () =>
  PRESETS.map((p) => ({ id: p.id, name: p.name, spin: spinDownPower(p), xray: p.xray }));

export function mountPower(root: HTMLElement) {
  const list = powers();
  const low = 31, high = 37;
  const x = (erg: number) => ((Math.log10(erg) - low) / (high - low)) * 400;
  const row = 62, bottom = list.length * row;
  root.innerHTML = `
    <svg class="plot" viewBox="0 0 400 ${bottom + 20}" role="img" aria-label="${list
      .map((p) => `${p.name}: spin ${scientific(p.spin)} erg a second${p.xray ? `, X-rays ${scientific(p.xray)}` : ""}`).join(". ")}">
      <path class="grid" d="${[31, 33, 35, 37].map((e) => `M${x(10 ** e).toFixed(1)} 0V${bottom}`).join("")}" />
      ${[[31, "10³¹"], [33, "10³³"], [35, "10³⁵"], [37, "10³⁷ erg/s"]].map(([e, name]) =>
        `<text x="${x(10 ** Number(e)).toFixed(1)}" y="${bottom + 14}" class="tag" text-anchor="${e === 37 ? "end" : "middle"}">${name}</text>`).join("")}
      ${list.map((p, i) => {
        const y = i * row;
        return `<text x="0" y="${y + 14}" class="tag">${p.name}</text>
          <path class="dash" d="M0 ${y + 26}H${x(p.spin).toFixed(1)}" />
          <text x="${Math.min(x(p.spin) + 6, 366).toFixed(1)}" y="${y + 30}" class="tag">spin</text>
          ${p.xray ? `<path class="trace" d="M0 ${y + 42}H${x(p.xray).toFixed(1)}" />
          <text x="${(x(p.xray) + 6).toFixed(1)}" y="${y + 46}" class="tag">X-rays</text>`
            : `<text x="0" y="${y + 46}" class="tag">no steady X-ray figure listed</text>`}`;
      }).join("")}
    </svg>`;
}
