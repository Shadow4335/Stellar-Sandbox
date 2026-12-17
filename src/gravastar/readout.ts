/** The numbers beside the gravastar, in words a person would use. */
import { scientific } from "../pulsar/readout";
import { echoDelay } from "./echo";
import {
  CRITICAL_IMPACT, horizonMetres, junction, lapseRatio, redshiftFactor, shellPressure, shellRadius, silhouette,
  stability, surfaceGlow,
} from "./physics";

/** Two figures, without the ".0" or the exponent. */
const short = (x: number) => (x >= 100 ? Math.round(x).toLocaleString("en-GB") : String(Number(x.toPrecision(2))));

export function distance(metres: number): string {
  if (metres < 1e-2) return `${short(metres * 1e3)} mm`;
  if (metres < 1) return `${short(metres * 100)} cm`;
  if (metres < 1000) return `${short(metres)} m`;
  if (metres < 1e9) return `${short(metres / 1000)} km`;
  return `${short(metres / 1e9)} million km`;
}

export function duration(seconds: number): string {
  if (seconds < 1) return `${short(seconds * 1000)} ms`;
  if (seconds < 120) return `${short(seconds)} s`;
  if (seconds < 7200) return `${short(seconds / 60)} minutes`;
  if (seconds < 172_800) return `${short(seconds / 3600)} hours`;
  return `${short(seconds / 86_400)} days`;
}

export const massName = (suns: number) =>
  suns < 1e6 ? `${short(suns)} Suns` : suns < 1e9 ? `${short(suns / 1e6)} million Suns` : `${short(suns / 1e9)} billion Suns`;

const C = 2.99792458e8;
/** Too light to be pictured: its shadow is far too small for any telescope. */
const PICTURABLE = 1e6;
/** A shadow this much wider than a black hole's would have shown in the Event Horizon Telescope's pictures. */
const NOTICEABLE = 1.1;

function verdict(mass: number, gap: number): string {
  const wider = silhouette(shellRadius(gap)) / CRITICAL_IMPACT;
  if (mass < PICTURABLE) return "Only by its gravitational waves. No telescope can picture something this small.";
  if (wider > NOTICEABLE) return "Yes: the Event Horizon Telescope's pictures would have shown a shadow this much wider.";
  return "Not from its picture. The difference is smaller than today's telescopes can measure.";
}

/** Whether the shell could be made of anything known, whose pressure does not exceed its energy density. */
function matter(gap: number, share: number): string {
  const { density, pressure } = junction(gap, share);
  if (density < 1e-12) return "No: it has pressure but no energy of its own.";
  if (pressure <= density) return "Possible: its pressure stays within its energy density.";
  return `No: its pressure is ${short(pressure / density)} times its energy density. Nothing known bears that.`;
}

function steady(gap: number, share: number): string {
  if (share <= 0) return "Cannot be worked out for a shell with no mass.";
  const range = stability(gap, share);
  if (!range) return "No: knocked, it would collapse or fly apart.";
  return `Yes, if sound crosses it at ${Math.round(100 * Math.sqrt(range.from))}% to ${Math.round(100 * Math.sqrt(range.to))}% of light's speed.`;
}

export interface Looked {
  mass: number;
  gap: number;
  /** How much of the mass the shell holds. */
  share: number;
  /** Gas falling in, in Suns a year, if it is known. */
  accretion?: number;
  /** Set when a black hole is being shown instead. */
  hole: boolean;
}

export function readout({ mass, gap, share, accretion, hole }: Looked) {
  const rs = horizonMetres(mass);
  const rows: [string, string][] = [
    ["Mass", massName(mass)],
    ["Horizon radius", distance(rs)],
  ];
  if (hole) {
    rows.push(
      ["Dark disk seen", `${CRITICAL_IMPACT.toFixed(2)} horizon radii, ${distance(CRITICAL_IMPACT * rs)}`],
      ["At the horizon", "nothing that crosses comes back"],
    );
    return { rows };
  }
  const R = shellRadius(gap);
  const seen = silhouette(R);
  const wider = Math.round((seen / CRITICAL_IMPACT - 1) * 100);
  const delay = echoDelay(gap, share);
  const slow = lapseRatio(gap, share);
  const g = redshiftFactor(R);
  rows.push(
    ["Shell radius", `${R < 1.001 ? "1 + " + gap.toExponential(0) : R.toFixed(R < 1.1 ? 3 : 2)} horizon radii`],
    ["Shell above the horizon radius", distance(gap * rs)],
    ["Dark disk seen", `${seen.toFixed(2)} horizon radii, ${wider < 1 ? "the same as a black hole's" : `${wider}% wider than a black hole's`}`],
    ["Light leaving the shell", `arrives with ${(100 * g).toPrecision(2)}% of its energy`],
    ["Shell pressure", `${scientific(shellPressure(mass, gap, share))} N/m`],
    ["Ordinary matter?", matter(gap, share)],
    ["Would it hold still?", steady(gap, share)],
    ["Clocks at the centre", `run at ${short(100 / slow)}% of a distant clock's rate`],
    ["First echo after", delay === null ? "no echoes: the shell is outside the light ring" : duration((delay * rs) / C)],
    ["Could we tell?", verdict(mass, gap)],
  );
  if (accretion) {
    const kelvin = Number(surfaceGlow(mass, gap, accretion).toPrecision(2));
    rows.push(["If gas piled onto it", `the shell would glow at ${kelvin.toLocaleString("en-GB")} K. No such glow is seen, so it would have to swallow the gas.`]);
  }
  return { rows };
}
