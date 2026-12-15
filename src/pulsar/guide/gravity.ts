import { apparentRadius, redshift, schwarzschildRadius, visibleFraction } from "../physics";

export function mountGravity(root: HTMLElement) {
  root.innerHTML = `
    <div class="row">
      <label class="field">Mass <input type="range" name="mass" min="1" max="2.2" step="0.01" value="1.4" /> <output data-mass></output></label>
      <label class="field">Radius <input type="range" name="radius" min="10" max="16" step="0.1" value="12" /> <output data-radius></output></label>
    </div>
    <div class="clocks">
      <p><span class="big" data-seen></span> of the surface in view</p>
      <p><span class="big" data-shift></span> redshift</p>
    </div>
    <p class="verdict" aria-live="polite"></p>`;

  const mass = root.querySelector<HTMLInputElement>("[name=mass]")!;
  const radius = root.querySelector<HTMLInputElement>("[name=radius]")!;
  const update = () => {
    const m = Number(mass.value);
    const r = Number(radius.value);
    const rs = schwarzschildRadius(m);
    const seen = Math.min(visibleFraction(r, rs), 1);
    root.querySelector("[data-mass]")!.textContent = `${m.toFixed(2)} Suns`;
    root.querySelector("[data-radius]")!.textContent = `${r.toFixed(1)} km`;
    root.querySelector("[data-seen]")!.textContent = `${Math.round(seen * 100)}%`;
    root.querySelector("[data-shift]")!.textContent = redshift(r, rs).toFixed(2);
    root.querySelector(".verdict")!.textContent =
      `Its horizon would be ${rs.toFixed(1)} km wide, so the star is ${(rs / r).toFixed(2)} of the way to being a black hole. ` +
      `It looks ${apparentRadius(r, rs).toFixed(1)} km in radius, not ${r.toFixed(1)}. ` +
      (seen >= 1
        ? "Gravity bends so much light that you can see all of it, and the far side twice."
        : "Light from beyond the edge curves round to you, so you see well over half of it at once, including ground that faces away.");
  };
  mass.addEventListener("input", update);
  radius.addEventListener("input", update);
  update();
}
