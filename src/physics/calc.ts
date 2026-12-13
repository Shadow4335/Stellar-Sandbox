const G = 6.6743e-11;
const C = 2.99792458e8;
const SUN_KG = 1.98847e30;
export const EARTH_G = 9.80665;

/** Far-away seconds per second for someone hovering at r = x horizon radii (non-spinning hole). */
export const hoverTimeFactor = (x: number) => 1 / Math.sqrt(1 - 1 / x);

/**
 * Same ratio for the closest stable orbit around a nearly maximal spinner,
 * with spin = 1 - deficit (leading order in the deficit).
 */
export const nearMaxOrbitFactor = (deficit: number) => 2 ** (4 / 3) / (Math.sqrt(3) * Math.cbrt(deficit));

export const schwarzschildRadiusM = (solarMasses: number) => (2 * G * solarMasses * SUN_KG) / C ** 2;

/** Difference in pull between head and feet, in m/s². */
export const tidalStretch = (solarMasses: number, heightM: number, radiusM: number) =>
  (2 * G * solarMasses * SUN_KG * heightM) / radiusM ** 3;

/** Distance at which the stretch reaches 10 g. */
export const tearRadiusM = (solarMasses: number, heightM: number) =>
  Math.cbrt((2 * G * solarMasses * SUN_KG * heightM) / (10 * EARTH_G));

export function formatFactor(f: number): string {
  if (f >= 100) return Math.round(f).toLocaleString("en-US");
  if (f < 1.01) return f.toFixed(5);
  return f.toFixed(2);
}

export function formatSuns(mass: number): string {
  const short = (v: number) => String(Number(v.toPrecision(2)));
  if (mass >= 1e9) return `${short(mass / 1e9)} billion`;
  if (mass >= 1e6) return `${short(mass / 1e6)} million`;
  return Math.round(mass).toLocaleString("en-US");
}
