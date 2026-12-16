/** The solved twisted field, drawn flat: from the side, and from above the magnetic pole. */
import { fieldTable } from "../twist";

type Point = [number, number];
const SIZE = 64;
/** Lines that reach this far out over the equator, in star radii. */
const SHELLS = [3, 4.5, 6];

export function lines(twist: number): { side: Point[]; above: Point[] }[] {
  const { values } = fieldTable(twist, SIZE);
  const at = (mu: number, part: 0 | 1) => {
    const k = Math.min(Math.abs(mu), 1) * (SIZE - 1);
    const i = Math.min(Math.floor(k), SIZE - 2);
    return values[i * 4 + part] + (values[(i + 1) * 4 + part] - values[i * 4 + part]) * (k - i);
  };
  return SHELLS.map((shell) => {
    // Where the line meets the surface.
    let low = 0, high = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (low + high) / 2;
      if (shell * at(mid, 0) > 1) low = mid;
      else high = mid;
    }
    const foot = Math.acos(low);
    const side: Point[] = [], above: Point[] = [];
    for (let i = 0; i <= 80; i++) {
      const theta = foot + ((Math.PI - 2 * foot) * i) / 80;
      const mu = Math.cos(theta), r = shell * at(mu, 0), phi = -Math.sign(mu) * at(mu, 1);
      side.push([r * Math.sin(theta), r * mu]);
      above.push([r * Math.sin(theta) * Math.cos(phi), r * Math.sin(theta) * Math.sin(phi)]);
    }
    return { side, above };
  });
}

export function mountTwist(root: HTMLElement) {
  root.innerHTML = `
    <div class="row"><label class="field">Twist <input type="range" name="wind" min="0" max="2" step="0.02" value="1" /> <output></output></label></div>
    <svg class="plot" viewBox="0 0 400 210" role="img" aria-label="Twisted field lines from the side and from above">
      <circle class="star" cx="100" cy="100" r="14" /><g class="side"></g>
      <circle class="star" cx="300" cy="100" r="14" /><g class="above"></g>
      <text x="100" y="206" class="tag" text-anchor="middle">from the side</text>
      <text x="300" y="206" class="tag" text-anchor="middle">from above a pole</text>
    </svg>
    <p class="verdict" aria-live="polite"></p>
    <p><button type="button" data-twist>Twist the simulation this far</button></p>`;

  const slider = root.querySelector<HTMLInputElement>("[name=wind]")!;
  const draw = () => {
    const twist = Number(slider.value);
    const path = (points: Point[], cx: number) =>
      points.map(([x, y], i) => `${i ? "L" : "M"}${(cx + x * 14).toFixed(1)} ${(100 - y * 14).toFixed(1)}`).join("");
    const drawn = lines(twist);
    root.querySelector(".side")!.innerHTML = drawn
      .flatMap((l) => [1, -1].map((half) => `<path class="trace" d="${path(l.side.map(([x, y]): Point => [half * x, y]), 100)}" />`))
      .join("");
    // The same lines, turned to stand at three places round the pole.
    root.querySelector(".above")!.innerHTML = drawn.map((l, i) => {
      const turn = (i * 2 * Math.PI) / 3, c = Math.cos(turn), s = Math.sin(turn);
      return `<path class="trace" d="${path(l.above.map(([x, y]): Point => [c * x - s * y, s * x + c * y]), 300)}" />`;
    }).join("");
    root.querySelector("output")!.textContent = `${Math.round((twist * 180) / Math.PI)}°`;
    root.querySelector(".verdict")!.textContent = twist < 0.02
      ? "No twist: a plain dipole. No current flows along the lines, and the star would be quiet."
      : twist < 1
        ? "A mild twist. Current now flows along the lines, heating where they land and lighting up the space round the star."
        : "A strong twist. The lines swell outwards and store energy that can be let go all at once.";
    root.querySelector<HTMLElement>("[data-twist]")!.dataset.twist = slider.value;
  };
  slider.addEventListener("input", draw);
  draw();
}
