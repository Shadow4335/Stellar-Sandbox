/** Why a jet pointed nearly at us seems to move faster than light: the light's own travel time. */
import { apparentSpeed, beta } from "../physics";

const DEG = Math.PI / 180;
/** Years between the two flashes, where they are made. */
const YEARS = 10;

/** A knot flashes, travels for ten years, and flashes again. Distances in light-years, times in years. */
export function flashes(gamma: number, theta: number) {
  const travelled = beta(gamma) * YEARS;
  const towards = travelled * Math.cos(theta);
  return { travelled, towards, sideways: travelled * Math.sin(theta), gap: YEARS - towards };
}

export function mountFaster(root: HTMLElement) {
  const fastest = (gamma: number) => Math.max(...Array.from({ length: 90 }, (_, i) => apparentSpeed(gamma, (i + 1) * DEG)));
  root.innerHTML = `
    <div class="row">
      <label class="field">Angle <input type="range" name="from" min="1" max="90" step="1" value="12" /> <output data-from></output></label>
      <label class="field">Jet <input type="range" name="gamma" min="1.2" max="30" step="0.2" value="14" /> <output data-gamma></output></label>
    </div>
    <svg class="plot" viewBox="0 0 400 150" role="img" aria-label="Apparent speed against viewing angle">
      <path class="grid" d="M0 120H400M133.3 120V10M266.7 120V10" />
      <path class="dash light" />
      <path class="trace" />
      <circle class="here" r="6" />
      <text x="0" y="138" class="tag">0°</text>
      <text x="133.3" y="138" class="tag" text-anchor="middle">30°</text>
      <text x="266.7" y="138" class="tag" text-anchor="middle">60°</text>
      <text x="400" y="138" class="tag" text-anchor="end">90° from the jet</text>
      <text class="tag limit" x="400" text-anchor="end">speed of light</text>
    </svg>
    <p class="verdict" aria-live="polite"></p>
    <p><button type="button" data-jet>Use this jet in the simulation</button></p>`;

  const from = root.querySelector<HTMLInputElement>("[name=from]")!;
  const jet = root.querySelector<HTMLInputElement>("[name=gamma]")!;
  const update = () => {
    const gamma = Number(jet.value), theta = Number(from.value) * DEG;
    const top = Math.max(fastest(gamma), 1.2);
    const y = (speed: number) => 120 - (speed / top) * 108;
    const x = (degrees: number) => (degrees / 90) * 400;
    root.querySelector("[data-from]")!.textContent = `${from.value}°`;
    root.querySelector("[data-gamma]")!.textContent = `Γ ${gamma.toFixed(1)}`;
    root.querySelector(".trace")!.setAttribute(
      "d",
      Array.from({ length: 181 }, (_, i) => `${i ? "L" : "M"}${x(i / 2).toFixed(1)} ${y(apparentSpeed(gamma, (i / 2) * DEG)).toFixed(1)}`).join(""),
    );
    root.querySelector(".light")!.setAttribute("d", `M0 ${y(1).toFixed(1)}H400`);
    root.querySelector(".limit")!.setAttribute("y", (y(1) - 4).toFixed(1));
    const speed = apparentSpeed(gamma, theta);
    const here = root.querySelector(".here")!;
    here.setAttribute("cx", x(Number(from.value)).toFixed(1));
    here.setAttribute("cy", y(speed).toFixed(1));
    const f = flashes(gamma, theta);
    const n = (v: number) => v.toFixed(2);
    root.querySelector(".verdict")!.textContent =
      `In ${YEARS} years the knot travels ${n(f.travelled)} light-years, ${n(f.towards)} of them towards you. ` +
      `The second flash has that much less far to come, so it arrives ${n(f.gap)} years after the first. ` +
      `In that time the knot seems to move ${n(f.sideways)} light-years across the sky: ${speed.toFixed(1)} times the speed of light. ` +
      `Its real speed is ${(beta(gamma) * 100).toFixed(1)}% of it.`;
    const button = root.querySelector<HTMLElement>("[data-jet]")!;
    button.dataset.angle = from.value;
    button.dataset.jet = jet.value;
  };
  from.addEventListener("input", update);
  jet.addEventListener("input", update);
  update();
}
