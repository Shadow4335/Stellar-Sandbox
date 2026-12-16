/** The numbers of a quasar. Lengths are in centimetres unless said otherwise; r_g = GM/c² is the hole's own. */
import { pageThorneFlux } from "../physics/disk";
import { iscoRadius } from "../physics/kerr";

export const LIGHT = 2.99792458e10;
export const LIGHT_DAY = LIGHT * 86_400;
export const YEAR = 3.15576e7;
export const LIGHT_YEAR = LIGHT * YEAR;
export const PARSEC = 3.0857e18;
export const SUN_MASS = 1.98892e33;
export const SUN_POWER = 3.828e33;
const G = 6.6743e-8;
const STEFAN = 5.6704e-5;

export interface Quasar {
  /** Black hole mass, in Suns. */
  mass: number;
  /** Brightness as a share of the Eddington limit. */
  eddington: number;
  /** The hole's spin, 0 to 0.998. */
  spin: number;
  /** The jets' Lorentz factor near the hole. */
  gamma: number;
  /** How strong the jets are, 0 to 1. */
  jet: number;
}

export const gravitationalRadius = (mass: number) => (G * mass * SUN_MASS) / (LIGHT * LIGHT);

/** Above this, light pushes gas away harder than gravity pulls it in. */
export const eddingtonLuminosity = (mass: number) => 1.26e38 * mass;
export const luminosity = (q: Quasar) => q.eddington * eddingtonLuminosity(q.mass);

/** The share of infalling mass turned into light: what an orbit at the disk's inner edge has given up. */
export const efficiency = (spin: number) => 1 - Math.sqrt(1 - 2 / (3 * iscoRadius(spin)));

/** Suns swallowed a year. */
export const accretionRate = (q: Quasar) =>
  ((luminosity(q) / (efficiency(q.spin) * LIGHT * LIGHT)) * YEAR) / SUN_MASS;

/** Temperature of the disk's face at r gravitational radii: Novikov-Thorne. Zero inside the inner edge. */
export function diskTemperature(r: number, q: Quasar): number {
  const rate = (accretionRate(q) * SUN_MASS) / YEAR;
  const mass = q.mass * SUN_MASS;
  const scale = (3 * rate * LIGHT ** 6) / (8 * Math.PI * G * G * mass * mass);
  return ((scale * pageThorneFlux(r, q.spin)) / STEFAN) ** 0.25;
}

export function peakTemperature(q: Quasar) {
  const inner = iscoRadius(q.spin);
  let best = { kelvin: 0, radius: inner };
  for (let i = 1; i < 400; i++) {
    const radius = inner * 1.008 ** i;
    const kelvin = diskTemperature(radius, q);
    if (kelvin > best.kelvin) best = { kelvin, radius };
  }
  return best;
}

/** How far out the disk is drawn, in r_g. */
export const DISK_OUTER = 220;
/** Light paths here ignore spin, so their horizon is at 2 r_g and the disk is drawn no closer than this. */
export const DRAWN_EDGE = 2.2;

/** Temperature, as a share of the hottest, at radii evenly spaced in log r across the drawn disk. */
export function diskTable(q: Quasar, size: number) {
  const inner = Math.max(iscoRadius(q.spin), DRAWN_EDGE);
  const step = Math.log(DISK_OUTER / inner) / (size - 1);
  const kelvin = Array.from({ length: size }, (_, i) => diskTemperature(inner * Math.exp(step * i), q));
  const peak = Math.max(...kelvin);
  return { inner, outer: DISK_OUTER, peak, values: Float32Array.from(kelvin, (k) => k / peak) };
}

/** Where the broad-line clouds orbit, from the measured radius-luminosity relation (Bentz et al. 2013). */
export function broadLineRadius(power: number): number {
  // Luminosity at 5100 Å is about a ninth of the whole.
  return LIGHT_DAY * 10 ** (1.527 + 0.533 * Math.log10(power / 9 / 1e44));
}

/** Where dust stops evaporating and the torus begins (Nenkova et al. 2008). */
export const torusRadius = (power: number) => 0.4 * PARSEC * Math.sqrt(power / 1e45);

/** Orbital speed in km/s at a distance from the hole. */
export const orbitSpeed = (radius: number, mass: number) => Math.sqrt((G * mass * SUN_MASS) / radius) / 1e5;
/** Seconds for one circular orbit at r gravitational radii. */
export const orbitPeriod = (r: number, spin: number, mass: number) =>
  (2 * Math.PI * (r ** 1.5 + spin) * gravitationalRadius(mass)) / LIGHT;

// The jets -----------------------------------------------------------------------------------------------

export const beta = (gamma: number) => Math.sqrt(1 - 1 / (gamma * gamma));
/** How much the light's frequency is raised for a jet at angle theta to our line of sight. */
export const doppler = (gamma: number, theta: number) => 1 / (gamma * (1 - beta(gamma) * Math.cos(theta)));
/** Speed across the sky in units of light's, from the light-travel time. It can exceed 1. */
export const apparentSpeed = (gamma: number, theta: number) =>
  (beta(gamma) * Math.sin(theta)) / (1 - beta(gamma) * Math.cos(theta));
/** How much brighter a steady jet looks than at rest, for a spectrum falling as frequency^-0.7. */
export const boost = (gamma: number, theta: number) => doppler(gamma, theta) ** 2.7;

/** Half-opening of the dust torus's hole, from the jet axis. */
export const TORUS_OPENING = (55 * Math.PI) / 180;
const BLAZAR = (10 * Math.PI) / 180;

/** How much of the core shows past the dust, 1 to nearly 0. */
export function coreVisibility(theta: number): number {
  const fromAxis = Math.min(theta, Math.PI - theta);
  const soft = (8 * Math.PI) / 180;
  const t = Math.min(Math.max((fromAxis - (TORUS_OPENING - soft)) / (2 * soft), 0), 1);
  return 1 - 0.95 * t * t * (3 - 2 * t);
}

export type Appearance = "blazar" | "quasar" | "hidden";

export function seenAs(theta: number, q: Quasar): Appearance {
  // Only the jet coming towards us matters for a blazar; the two are alike, so fold the angle.
  const fromAxis = Math.min(theta, Math.PI - theta);
  if (fromAxis <= BLAZAR && q.jet > 0) return "blazar";
  return coreVisibility(theta) >= 0.5 ? "quasar" : "hidden";
}
