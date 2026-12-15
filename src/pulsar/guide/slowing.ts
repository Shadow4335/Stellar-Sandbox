import { PRESETS } from "../presets";
import { characteristicAge, fieldStrength, lightCylinder, spinDownPower } from "../physics";
import { age, period, scientific, suns } from "../readout";

// The plot: log10 period from -3 to 1 (seconds), log10 period-dot from -21 to -9.
const X0 = 34, X1 = 386, Y0 = 12, Y1 = 262;
const P_MIN = -3, P_MAX = 1, D_MIN = -21, D_MAX = -9;
const X = (logP: number) => X0 + ((logP - P_MIN) / (P_MAX - P_MIN)) * (X1 - X0);
const Y = (logD: number) => Y1 - ((logD - D_MIN) / (D_MAX - D_MIN)) * (Y1 - Y0);
const YEAR = 3.15576e7;

/** Draws log Pdot = f(log P) over the plot, leaving out what falls outside it. */
function trace(f: (logP: number) => number): string {
  let d = "";
  let pen = false;
  for (let i = 0; i <= 80; i++) {
    const logP = P_MIN + ((P_MAX - P_MIN) * i) / 80;
    const logD = f(logP);
    if (logD < D_MIN || logD > D_MAX) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${X(logP).toFixed(1)} ${Y(logD).toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Lines of the same field and of the same age, and the approximate line below which radio stops. */
const fields = [8, 10, 12, 14].map((e) => ({ label: `10${["⁸", "¹⁰", "¹²", "¹⁴"][[8, 10, 12, 14].indexOf(e)]} G`, e }));
const ages = [3, 5, 7, 9].map((e) => ({ label: `10${["³", "⁵", "⁷", "⁹"][[3, 5, 7, 9].indexOf(e)]} yr`, e }));
const DEATH = 0.17e12;

export function mountSlowing(root: HTMLElement) {
  const fieldLines = fields
    .map(({ e }) => `<path class="grid" d="${trace((lp) => 2 * Math.log10(10 ** e / 3.2e19) - lp)}" />`)
    .join("");
  const ageLines = ages
    .map(({ e }) => `<path class="grid age" d="${trace((lp) => lp - Math.log10(2 * 10 ** e * YEAR))}" />`)
    .join("");
  // Each line is named where it enters the plot: fields on the left, ages on the right.
  const named = (f: (logP: number) => number, fromLeft: boolean, label: string) => {
    const inside = Array.from({ length: 81 }, (_, i) => P_MIN + ((P_MAX - P_MIN) * i) / 80).filter((lp) => f(lp) >= D_MIN && f(lp) <= D_MAX);
    if (!inside.length) return "";
    const lp = fromLeft ? inside[0] : inside[inside.length - 1];
    return `<text class="tag" x="${X(lp) + (fromLeft ? 4 : -4)}" y="${Y(f(lp)) - 4}" text-anchor="${fromLeft ? "start" : "end"}">${label}</text>`;
  };
  const labels =
    fields.map(({ e, label }) => named((lp) => 2 * Math.log10(10 ** e / 3.2e19) - lp, true, label)).join("") +
    ages.map(({ e, label }) => named((lp) => lp - Math.log10(2 * 10 ** e * YEAR), false, label)).join("");
  const dots = PRESETS.map(
    (p) =>
      `<circle class="dot" cx="${X(Math.log10(p.period)).toFixed(1)}" cy="${Y(Math.log10(p.periodDot)).toFixed(1)}" r="4" />` +
      `<text class="tag" x="${(X(Math.log10(p.period)) + 7).toFixed(1)}" y="${(Y(Math.log10(p.periodDot)) - 8).toFixed(1)}">${p.name}</text>`,
  ).join("");

  root.innerHTML = `
    <svg class="plot" viewBox="0 0 400 296" role="img" aria-label="Period against its rate of change for pulsars, with lines of equal magnetic field and equal age">
      <rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" class="frame" />
      ${fieldLines}${ageLines}
      <path class="death" d="${trace((lp) => 2 * Math.log10(DEATH / 3.2e19) + 3 * lp)}" />
      ${labels}${dots}
      <circle class="here" r="7" /><text x="${(X0 + X1) / 2}" y="290" class="tag" text-anchor="middle">spin period, 1 millisecond to 10 seconds</text>
      <text class="tag" transform="translate(10 ${(Y0 + Y1) / 2}) rotate(-90)" text-anchor="middle">how fast it slows</text>
    </svg>
    <div class="row">
      <label class="field">Period <input type="range" name="p" min="${P_MIN}" max="${P_MAX}" step="0.01" value="0.126" /> <output data-p></output></label>
      <label class="field">Slowing <input type="range" name="d" min="${D_MIN}" max="${D_MAX}" step="0.01" value="-14.87" /> <output data-d></output></label>
    </div>
    <p class="verdict" aria-live="polite"></p>`;

  const p = root.querySelector<HTMLInputElement>("[name=p]")!;
  const d = root.querySelector<HTMLInputElement>("[name=d]")!;
  const here = root.querySelector<SVGCircleElement>(".here")!;
  const update = () => {
    const pulsar = { period: 10 ** Number(p.value), periodDot: 10 ** Number(d.value) };
    here.setAttribute("cx", String(X(Number(p.value))));
    here.setAttribute("cy", String(Y(Number(d.value))));
    root.querySelector("[data-p]")!.textContent = period(pulsar.period);
    root.querySelector("[data-d]")!.textContent = `${scientific(pulsar.periodDot)} s/s`;
    const field = fieldStrength(pulsar);
    const dead = field / pulsar.period ** 2 < DEATH;
    root.querySelector(".verdict")!.textContent =
      `Field ${scientific(field)} gauss. Age ${age(characteristicAge(pulsar))}. ` +
      `It spends ${suns(spinDownPower(pulsar))} of power slowing down, and its light cylinder is ${Math.round(lightCylinder(pulsar.period)).toLocaleString("en-GB")} km out. ` +
      (dead
        ? "It sits below the dashed line, where theory says the radio beam switches off. Pulsars here are rarely found."
        : field > 4.4e13
          ? "A field this strong is magnetar territory: stranger than the pulsars here, and mostly seen in X-rays."
          : field < 1e10
            ? "A field this weak and a spin this fast usually mean an old star spun up again by a companion: a millisecond pulsar."
            : "A typical young or middle-aged pulsar.");
  };
  p.addEventListener("input", update);
  d.addEventListener("input", update);
  update();
}
