import { dutyCycle, lightCurve, type Pulsar } from "../physics";

const DEG = Math.PI / 180;
const SAMPLES = 360;

/**
 * The pulses over one turn. The two walls of a hollow cone make a pair of peaks close together, which count as one
 * pulse, as do the two poles' pulses a half turn apart when they are far enough apart to be two.
 */
export function pulses(curve: number[], threshold = 0.1): { count: number; double: boolean } {
  const n = curve.length;
  const level = threshold * Math.max(...curve);
  const above = curve.map((v) => v > level && v > 0.05);
  if (!above.some(Boolean)) return { count: 0, double: false };
  if (above.every(Boolean)) return { count: 1, double: false };

  // Runs of samples above the level, as [start, end], found from a sample that is below it.
  const gap = Math.floor(0.15 * n);
  const from = above.indexOf(false);
  const runs: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const i = (from + k) % n;
    if (!above[i]) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === from + k - 1) last[1] = from + k;
    else runs.push([from + k, from + k]);
  }
  // Runs that start closer than `gap` to the one before are the same pulse.
  const groups: number[] = [];
  runs.forEach(([start], i) => {
    if (i > 0 && start - runs[i - 1][1] < gap) groups[groups.length - 1]++;
    else groups.push(1);
  });
  // The first and last may be the two halves of one pulse that straddles the turn's end.
  if (groups.length > 1 && runs[0][0] + n - runs[runs.length - 1][1] < gap) {
    groups[0] += groups.pop()!;
  }
  return { count: groups.length, double: groups.some((g) => g > 1) };
}

export function describe(curve: number[]): string {
  const { count, double } = pulses(curve);
  const share = Math.round(dutyCycle(curve) * 100);
  if (count === 0)
    return "The beams never sweep over Earth. This pulsar is shining, but we would never know: it is dark to us. Most pulsars are probably like this.";
  if (count === 1)
    return double
      ? `One pulse each turn, with two peaks. The beam is a hollow cone, and Earth's line of sight cuts through both walls of it. Many real pulsars have this double peak.`
      : `One pulse each turn, lasting about ${share}% of it. A steady blink, like a lighthouse seen from the shore.`;
  return `Two pulses each turn, one from each magnetic pole. Together they last about ${share}% of the turn. Astronomers call the fainter one an interpulse.`;
}

export function mountLighthouse(root: HTMLElement) {
  root.innerHTML = `
    <div class="row">
      <label class="field">Tilt <input type="range" name="tilt" min="0" max="90" step="1" value="45" /> <output data-tilt></output></label>
      <label class="field">View <input type="range" name="view" min="0" max="90" step="1" value="47" /> <output data-view></output></label>
    </div>
    <svg class="plot" viewBox="0 0 400 120" role="img" aria-label="Brightness seen from Earth over one turn of the star">
      <path class="grid" d="M0 100H400M100 100V10M200 100V10M300 100V10" />
      <path class="trace" d="" />
      <text x="200" y="116" class="tag" text-anchor="middle">one turn of the star</text>
    </svg>
    <p class="verdict" aria-live="polite"></p>
    <p><button type="button" data-use>Use these angles in the simulation</button></p>`;

  const tilt = root.querySelector<HTMLInputElement>("[name=tilt]")!;
  const view = root.querySelector<HTMLInputElement>("[name=view]")!;
  const update = () => {
    // A one second pulsar: the width of its beam is the realistic one for a typical pulsar.
    const pulsar: Pulsar = { period: 1, periodDot: 1e-15, tilt: Number(tilt.value) * DEG, view: Number(view.value) * DEG };
    const curve = lightCurve(pulsar, SAMPLES);
    root.querySelector("[data-tilt]")!.textContent = `${tilt.value}°`;
    root.querySelector("[data-view]")!.textContent = `${view.value}°`;
    // Drawn from half a turn on, so that a pulse at the turn's start is not split across the two edges.
    root.querySelector(".trace")!.setAttribute(
      "d",
      curve
        .map((_, i) => curve[(i + SAMPLES / 2) % SAMPLES])
        .map((v, i) => `${i ? "L" : "M"}${((i / SAMPLES) * 400).toFixed(1)} ${(100 - v * 88).toFixed(1)}`)
        .join(""),
    );
    root.querySelector(".verdict")!.textContent = describe(curve);
  };
  tilt.addEventListener("input", update);
  view.addEventListener("input", update);
  update();
}
