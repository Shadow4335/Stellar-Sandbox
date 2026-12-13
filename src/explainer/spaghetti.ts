import { EARTH_G, formatSuns, schwarzschildRadiusM, tearRadiusM, tidalStretch } from "../physics/calc";

const HEIGHT_M = 1.8;

const readable = (v: number) =>
  v >= 1000 || v < 0.001 ? v.toExponential(1) : Number(v.toPrecision(2)).toString();

const distance = (m: number) => {
  const km = m / 1000;
  if (km > 1.5e8) return `${readable(km / 1.496e8)} times the Earth–Sun distance`;
  return `${Math.round(km).toLocaleString("en-US")} km`;
};

export function mountSpaghetti(root: HTMLElement) {
  root.innerHTML = `
    <div class="row">
      <label class="field">Mass <input type="range" name="mass" min="0.5" max="10" step="0.01" value="1" /></label>
      <button type="button" data-mass="8">Gargantua</button>
      <button type="button" data-mass="6.6">Sagittarius A*</button>
      <button type="button" data-mass="1">Star-sized</button>
    </div>
    <p class="verdict" aria-live="polite"></p>`;

  const input = root.querySelector<HTMLInputElement>("input")!;
  const update = () => {
    const mass = 10 ** Number(input.value);
    const horizon = schwarzschildRadiusM(mass);
    const stretch = tidalStretch(mass, HEIGHT_M, horizon) / EARTH_G;
    const tear = tearRadiusM(mass, HEIGHT_M);
    root.querySelector(".verdict")!.textContent =
      `A black hole of ${formatSuns(mass)} Suns has a horizon ${distance(horizon)} in radius. ` +
      `Crossing it, your feet are pulled ${readable(stretch)} g harder than your head. ` +
      (tear > horizon
        ? `You are torn apart outside it, about ${distance(tear)} from the centre.`
        : `You cross in one piece, and are torn apart later, deep inside.`);
  };
  input.addEventListener("input", update);
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-mass]")) {
    button.addEventListener("click", () => {
      input.value = button.dataset.mass!;
      update();
    });
  }
  update();
}
