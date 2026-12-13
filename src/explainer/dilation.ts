import { formatFactor, hoverTimeFactor, nearMaxOrbitFactor } from "../physics/calc";

export function mountDilation(root: HTMLElement) {
  // The slider runs over log10(distance above the horizon, in horizon radii).
  root.innerHTML = `
    <div class="row">
      <label class="field">Hover distance <input type="range" name="gap" min="-6" max="1.3" step="0.01" value="0" /></label>
    </div>
    <p class="verdict" aria-live="polite"></p>
    <div class="clocks">
      <p><span class="big" data-near></span> passes for you</p>
      <p><span class="big" data-far></span> passes far away</p>
    </div>
    <h3>Miller's planet</h3>
    <p>In the film, one hour on Miller's planet is seven years for everyone else, a factor of about
      ${formatFactor(nearMaxOrbitFactor(1.3e-14))}. Hovering won't do that for a planet: it has to be in orbit.
      A stable orbit that deep only exists if Gargantua spins within about 1.3 × 10⁻¹⁴ of the fastest a
      black hole can.</p>`;

  const input = root.querySelector<HTMLInputElement>("input")!;
  const update = () => {
    const gap = 10 ** Number(input.value);
    const factor = hoverTimeFactor(1 + gap);
    const above = gap >= 0.01 ? gap.toPrecision(2) : gap.toExponential(1);
    root.querySelector(".verdict")!.textContent =
      `Hovering ${above} horizon radii above a non-spinning black hole.`;
    root.querySelector("[data-near]")!.textContent = "1 hour";
    root.querySelector("[data-far]")!.textContent = `${formatFactor(factor)} hours`;
  };
  input.addEventListener("input", update);
  update();
}
