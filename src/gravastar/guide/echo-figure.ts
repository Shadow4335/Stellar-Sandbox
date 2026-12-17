/** How long after a knock the first echo comes, for any shell. */
import { duration } from "../readout";
import { echoDelay } from "../echo";
import { horizonMetres } from "../physics";

const C = 2.99792458e8;

export function echoSeconds(mass: number, gap: number, share: number): number | null {
  const delay = echoDelay(gap, share);
  return delay === null ? null : (delay * horizonMetres(mass)) / C;
}

export function mountEcho(root: HTMLElement) {
  root.innerHTML = `
    <div class="row">
      <label class="field">Shell size <input type="range" name="size" min="-6" max="-0.5" step="0.05" value="-4" /> <output></output></label>
      <label class="field">Shell mass <input type="range" name="heavy" min="0" max="0.9" step="0.01" value="0.2" /> <output></output></label>
    </div>
    <p class="verdict" aria-live="polite"></p>
    <p><button type="button" data-try="">Strike one like this in the simulation</button></p>`;

  const [size, heavy] = [...root.querySelectorAll("input")];
  const outputs = root.querySelectorAll("output");
  const draw = () => {
    const gap = 10 ** Number(size.value), share = Number(heavy.value);
    outputs[0].textContent = gap < 0.01 ? `1 + ${gap.toExponential(0)}` : (1 + gap).toFixed(2);
    outputs[1].textContent = `${Math.round(share * 100)}%`;
    root.querySelector(".verdict")!.textContent =
      `First echo after ${duration(echoSeconds(30, gap, share)!)} for 30 Suns, ${duration(echoSeconds(4.3e6, gap, share)!)} for Sagittarius A* and ${duration(echoSeconds(6.5e9, gap, share)!)} for M87*.`;
    root.querySelector<HTMLElement>("[data-try]")!.dataset.try = JSON.stringify({ gap, share, strike: true });
  };
  for (const slider of [size, heavy]) slider.addEventListener("input", draw);
  draw();
}
