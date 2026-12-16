/** The same object from different sides: what decides between a blazar, a quasar and a hidden core. */
import { coreVisibility, TORUS_OPENING } from "../physics";

const DEG = Math.PI / 180;

export function verdict(theta: number): string {
  if (theta <= 10 * DEG) {
    return "You look almost down a jet, so this is a blazar. The jet's own light is boosted so much that it can outshine everything else, and it can flicker within hours.";
  }
  if (coreVisibility(theta) >= 0.5) {
    return "You see past the dust into the middle, so this is a quasar: a brilliant point with broad lines in its spectrum, from the fast clouds near the hole.";
  }
  return "The dust is in the way, so the core is hidden. Astronomers call this a type 2 quasar, or if its jets are strong, a radio galaxy. It is the same object.";
}

export function mountAngle(root: HTMLElement) {
  // A cut through the torus: the core at the middle, the jets up and down, the dust on both sides.
  const cx = 150, cy = 130, reach = 115;
  const wedge = (side: number) => {
    const inner = 34, outer = 84, rise = Math.PI / 2 - TORUS_OPENING;
    const point = (r: number, a: number) => `${(cx + side * r * Math.cos(a)).toFixed(1)} ${(cy - r * Math.sin(a)).toFixed(1)}`;
    return `M${point(inner, rise)}L${point(outer, rise)}Q${cx + side * 108} ${cy} ${point(outer, -rise)}L${point(inner, -rise)}Q${cx + side * 24} ${cy} ${point(inner, rise)}Z`;
  };
  root.innerHTML = `
    <div class="row"><label class="field">Angle from the jet <input type="range" name="from" min="1" max="90" step="1" value="35" /> <output></output></label></div>
    <svg class="plot" viewBox="0 0 320 260" role="img" aria-label="A cut through the quasar: the dust torus, the jets, and the direction you look from">
      <path class="dust" d="${wedge(1)}${wedge(-1)}" />
      <path class="trace" d="M${cx} ${cy - 10}V20M${cx} ${cy + 10}V240" />
      <path class="frame" d="M${cx - 30} ${cy}H${cx + 30}" />
      <circle class="dot" cx="${cx}" cy="${cy}" r="5" />
      <path class="dash sight" />
      <circle class="here" r="7" />
      <text x="${cx + 8}" y="24" class="tag">jet</text>
      <text x="${cx + 92}" y="${cy + 46}" class="tag">dust</text>
      <text class="tag you" text-anchor="middle">you</text>
    </svg>
    <p class="verdict" aria-live="polite"></p>
    <p><button type="button" data-angle>Look from this angle</button></p>`;

  const slider = root.querySelector<HTMLInputElement>("[name=from]")!;
  const update = () => {
    const theta = Number(slider.value) * DEG;
    const x = cx + reach * Math.sin(theta), y = cy - reach * Math.cos(theta);
    root.querySelector("output")!.textContent = `${slider.value}°`;
    root.querySelector(".sight")!.setAttribute("d", `M${cx} ${cy}L${x.toFixed(1)} ${y.toFixed(1)}`);
    const eye = root.querySelector(".here")!;
    eye.setAttribute("cx", x.toFixed(1));
    eye.setAttribute("cy", y.toFixed(1));
    const you = root.querySelector(".you")!;
    you.setAttribute("x", (cx + (reach + 20) * Math.sin(theta)).toFixed(1));
    you.setAttribute("y", (cy - (reach + 20) * Math.cos(theta) + 4).toFixed(1));
    root.querySelector(".verdict")!.textContent = verdict(theta);
    root.querySelector<HTMLElement>("[data-angle]")!.dataset.angle = slider.value;
  };
  slider.addEventListener("input", update);
  update();
}
