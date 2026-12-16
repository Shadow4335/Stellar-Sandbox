import { horizonRadius } from "../physics/kerr";
import {
  accretionRate, apparentSpeed, boost, broadLineRadius, efficiency, gravitationalRadius, LIGHT_DAY, LIGHT_YEAR,
  luminosity, orbitSpeed, peakTemperature, seenAs, SUN_POWER, torusRadius, type Quasar,
} from "./physics";

const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const group = (n: number) => Math.round(n).toLocaleString("en-GB");
const tidy = (n: number) => (n >= 100 ? group(Number(n.toPrecision(3))) : String(Number(n.toPrecision(2))));

export function large(n: number): string {
  if (n >= 1e12) return `${tidy(n / 1e12)} trillion`;
  if (n >= 1e9) return `${tidy(n / 1e9)} billion`;
  if (n >= 1e6) return `${tidy(n / 1e6)} million`;
  return tidy(n);
}

/** A length in the unit of light-travel time that suits it. */
export function distance(cm: number): string {
  const days = cm / LIGHT_DAY;
  const [value, unit] = days < 1 ? [days * 24, "hour"] : cm < LIGHT_YEAR ? [days, "day"] : [cm / LIGHT_YEAR, "year"];
  const text = tidy(value);
  return `${text} light-${unit}${text === "1" ? "" : "s"}`;
}

const scientific = (x: number) => {
  const e = Math.floor(Math.log10(x));
  return `${(x / 10 ** e).toFixed(1)} × 10${[...String(e)].map((d) => SUPER[Number(d)]).join("")}`;
};

/** Rows of name and value for the card, for a quasar seen at angle theta from its jet. */
export function readout(q: Quasar, theta: number): [string, string][] {
  const power = luminosity(q);
  const rg = gravitationalRadius(q.mass);
  const clouds = broadLineRadius(power);
  const towards = Math.min(theta, Math.PI - theta);
  const speed = apparentSpeed(q.gamma, towards);
  const brighter = boost(q.gamma, towards);
  const appearance = {
    blazar: "Blazar: down the jet",
    quasar: "Quasar: the core in view",
    hidden: "Hidden core: dust in the way",
  }[seenAs(theta, q)];
  return [
    ["Seen as", appearance],
    ["Viewing angle", `${Math.round(towards * (180 / Math.PI))}° from the jet`],
    ["Black hole", `${large(q.mass)} Suns`],
    ["Brightness", `${large(power / SUN_POWER)} Suns, ${scientific(power)} erg/s`],
    ["Feeding", `${tidy(accretionRate(q))} Suns a year`],
    ["Efficiency", `${(efficiency(q.spin) * 100).toFixed(1)}% of mass to light`],
    ["Disk, hottest", `${group(Math.round(peakTemperature(q).kelvin / 100) * 100)} K`],
    ["Horizon", `${distance(horizonRadius(q.spin) * rg)} in radius`],
    ["Gas clouds", `${distance(clouds)} out, ${group(orbitSpeed(clouds, q.mass))} km/s`],
    ["Dust torus", `from ${distance(torusRadius(power))} out`],
    ...(q.jet > 0
      ? ([
          ["Jet speed", `${tidy(speed)}× light, as it appears`],
          ["Jet brightening", brighter >= 1 ? `${tidy(brighter)}× brighter` : `${tidy(1 / brighter)}× dimmer`],
        ] as [string, string][])
      : []),
  ];
}
