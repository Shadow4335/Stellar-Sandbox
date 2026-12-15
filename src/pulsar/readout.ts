/** The numbers beside the pulsar, in words a person would use. */
import {
  apparentRadius, beamHalfAngle, characteristicAge, compactness, dutyCycle, fieldStrength, lightCurve,
  lightCylinder, redshift, schwarzschildRadius, seesPulses, spinDownPower, STAR, visibleFraction, yearsToPeriod,
  type Pulsar,
} from "./physics";

const SUN_POWER = 3.828e33;
const SUPER: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻",
};
const group = (n: number) => Math.round(n).toLocaleString("en-GB");

export function period(seconds: number): string {
  if (seconds >= 1) return `${seconds.toFixed(seconds < 10 ? (seconds < 2 ? 3 : 2) : 1)} s`;
  const ms = seconds * 1000;
  return `${ms.toFixed(ms < 10 ? 2 : 1)} ms`;
}

export function scientific(x: number): string {
  const exponent = Math.floor(Math.log10(x));
  let mantissa = x / 10 ** exponent;
  let e = exponent;
  if (Number(mantissa.toFixed(1)) >= 10) {
    mantissa /= 10;
    e += 1;
  }
  return `${mantissa.toFixed(1)} × 10${[...String(e)].map((c) => SUPER[c]).join("")}`;
}

export function age(years: number): string {
  if (years >= 1e9) return `${(years / 1e9).toFixed(1)} billion years`;
  if (years >= 1e6) return `${(years / 1e6).toFixed(1)} million years`;
  // Characteristic ages are good to about this much.
  return `${group(years >= 1000 ? Math.round(years / 10) * 10 : years)} years`;
}

export function suns(power: number): string {
  const n = power / SUN_POWER;
  // Three significant figures: more would claim a precision the age and moment of inertia do not have.
  const rounded = n >= 100 ? Math.round(n / 10 ** (Math.floor(Math.log10(n)) - 2)) * 10 ** (Math.floor(Math.log10(n)) - 2) : n;
  return `${n >= 100 ? group(rounded) : n >= 1 ? n.toFixed(1) : n.toPrecision(2)} Suns`;
}

export function readout(pulsar: Pulsar) {
  const rs = schwarzschildRadius(STAR.massSun);
  const R = STAR.radiusKm;
  const curve = lightCurve(pulsar, 720);
  const seen = seesPulses(pulsar);
  const rate = 1 / pulsar.period;
  const cylinder = lightCylinder(pulsar.period);
  const rows: [string, string][] = [
    ["Spin", `${period(pulsar.period)}, ${rate.toFixed(rate < 10 ? 2 : 1)} turns a second`],
    ["Field", `${scientific(fieldStrength(pulsar))} gauss`],
    ["Age", age(characteristicAge(pulsar))],
    ["Power", `${scientific(spinDownPower(pulsar))} erg/s, ${suns(spinDownPower(pulsar))}`],
    ["Light cylinder", `${group(cylinder)} km, ${group(cylinder / R)} star radii`],
    ["Beam", `${Math.round((2 * beamHalfAngle(pulsar.period, R) * 180) / Math.PI)}° across`],
    [
      "Seen from Earth",
      seen
        ? `a pulse every ${period(pulsar.period)}, ${(dutyCycle(curve) * 100).toFixed(1)}% of each turn`
        : "nothing: the beams miss Earth",
    ],
    ["Gravity", `${STAR.massSun} Suns in ${R} km. Light is stretched ${Math.round(redshift(R, rs) * 100)}%`],
    ["Surface", `${Math.round(visibleFraction(R, rs) * 100)}% shows at once; it looks ${Math.round((apparentRadius(R, rs) / R - 1) * 100)}% wider`],
    ["In a million years", period(yearsToPeriod(pulsar, 1e6))],
  ];
  return { rows, curve, seen, compact: compactness(R, rs) };
}
