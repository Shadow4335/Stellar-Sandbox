/**
 * The thin-shell gravastar of Visser and Wiltshire (2004): a de Sitter core, a shell of no thickness, and
 * Schwarzschild outside. Lengths are in horizon radii (2GM/c^2) unless a name says otherwise.
 *
 * `share` is how much of the whole mass the core does not supply, so the shell holds it (its own gravity
 * included). The Israel junction conditions then give the shell its surface density and pressure. With no
 * share the shell has pressure but no density.
 */

/** The impact parameter below which a black hole swallows light: 3√3/2 horizon radii. */
export const CRITICAL_IMPACT = (3 * Math.sqrt(3)) / 2;
/** The radius of the light ring, where light can circle. */
export const LIGHT_RING = 1.5;

const C = 2.99792458e8;
const G = 6.6743e-11;
const SUN_KG = 1.98892e30;

/** The radius of the shell that sits a share `gap` outside the horizon radius. */
export const shellRadius = (gap: number) => 1 + gap;
/** The horizon radius of a mass in Suns, in metres. */
export const horizonMetres = (massSun: number) => (2 * G * massSun * SUN_KG) / C ** 2;

export const exteriorF = (r: number) => 1 - 1 / r;
/** The de Sitter core, in its own time: f = 1 - r²/L², with L² = R³ / (1 - share). */
export const interiorF = (r: number, shell: number, share = 0) => 1 - ((1 - share) * r ** 2) / shell ** 3;

/** How many times slower the core's clocks run, seen from outside, than its own time: √(f_core / f_outside) at the shell. */
export const lapseRatio = (gap: number, share: number) => Math.sqrt(1 + share / gap);

/** The shell's surface density and pressure, with G = c = 1 and lengths in horizon radii. */
export function junction(gap: number, share: number) {
  const R = shellRadius(gap);
  const outside = Math.sqrt(gap / R), inside = Math.sqrt(interiorF(R, R, share));
  return {
    density: (inside - outside) / (4 * Math.PI * R),
    pressure: ((1 - 1 / (2 * R)) / outside - (1 - (2 * (1 - share)) / R) / inside) / (8 * Math.PI * R),
  };
}

/**
 * The shell pushed to radius r moves as (dr/dτ)² = -V(r), its pressure answering its density with
 * dp/dσ = `soundSquared`. The core's vacuum energy and the mass seen outside stay as they were.
 */
export function dynamicPotential(r: number, gap: number, share: number, soundSquared: number): number {
  const R = shellRadius(gap);
  const { density, pressure } = junction(gap, share);
  // Energy conservation on the shell, dσ/dr = -2(σ + p)/r, solved for this straight-line pressure.
  const w = 1 + soundSquared;
  const rest = (pressure - soundSquared * density) / w;
  const sigma = (density + rest) * (R / r) ** (2 * w) - rest;
  const mass = 4 * Math.PI * r ** 2 * sigma;
  const k = (1 - share) / R ** 3;
  const inside = 1 - k * r ** 2;
  const root = ((inside - (1 - 1 / r)) * r / mass + mass / r) / 2;
  return inside - root ** 2;
}

/**
 * The sound speeds, squared and in units of light's, for which a knocked shell settles back: nothing if there
 * are none below light's. A shell with no mass cannot be tested this way.
 */
export function stability(gap: number, share: number): { from: number; to: number } | null {
  if (share <= 0) return null;
  const R = shellRadius(gap), h = Math.min(gap, 1) * 1e-3;
  // The curvature of the potential is a straight line in the sound speed squared.
  const curve = (eta: number) => {
    const V = (r: number) => dynamicPotential(r, gap, share, eta);
    return V(R + h) - 2 * V(R) + V(R - h);
  };
  const at0 = curve(0), at1 = curve(1);
  if (at0 <= 0 && at1 <= 0) return null;
  const zero = at0 / (at0 - at1);
  return { from: at0 > 0 ? 0 : zero, to: at1 > 0 ? 1 : zero };
}

/** Frequency seen far away over frequency sent from the shell. */
export const redshiftFactor = (shell: number) => Math.sqrt(1 - 1 / shell);

/** The radius of the dark disk an opaque one shows to a distant eye. */
export const silhouette = (shell: number) =>
  shell <= LIGHT_RING ? CRITICAL_IMPACT : shell / redshiftFactor(shell);

/** The pressure within the shell, in newtons a metre. */
export const shellPressure = (massSun: number, gap: number, share = 0) =>
  ((C ** 4 / G) * junction(gap, share).pressure) / horizonMetres(massSun);

const YEAR = 3.156e7;
const STEFAN = 5.670374e-8;

/**
 * The temperature, as seen from far away, of a shell that radiated all that falling gas gives up on stopping
 * at it (Broderick and Narayan's test). The gas arrives from the inner edge of the disk, with √(8/9) of its
 * rest energy left, and ends with √f of it.
 */
export function surfaceGlow(massSun: number, gap: number, sunsPerYear: number): number {
  const R = shellRadius(gap);
  const power = ((sunsPerYear * SUN_KG) / YEAR) * C ** 2 * Math.max(Math.sqrt(8 / 9) - redshiftFactor(R), 0);
  const area = 4 * Math.PI * (silhouette(R) * horizonMetres(massSun)) ** 2;
  return (power / (STEFAN * area)) ** 0.25;
}

/**
 * Follows light in from far away with impact parameter b. `swept` is the angle it turns about the centre
 * before it is far away again, π for no bending at all; `hit` says it stopped at the shell. This is the
 * reference the shader is checked against.
 */
export function trace(b: number, shell: number, seeThrough: boolean, share = 0): { swept: number; hit: boolean } {
  // u = 1/r obeys u'' = -u + 1.5 u² outside.
  const accel = (u: number) => -u + 1.5 * u * u;
  let u = 0, du = 1 / b, phi = 0;
  const h = 2e-4;
  for (let i = 0; i < 400_000; i++) {
    const k1 = du, l1 = accel(u);
    const k2 = du + (h / 2) * l1, l2 = accel(u + (h / 2) * k1);
    const k3 = du + (h / 2) * l2, l3 = accel(u + (h / 2) * k2);
    const k4 = du + h * l3, l4 = accel(u + h * k3);
    const next = u + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    const dnext = du + (h / 6) * (l1 + 2 * l2 + 2 * l3 + l4);
    if (next >= 1 / shell) {
      const at = phi + (h * (1 / shell - u)) / (next - u);
      if (!seeThrough) return { swept: at, hit: true };
      // A still observer on either face sees the ray at the same angle ψ to the radius. Inside de Sitter
      // space it is then a straight chord in (r, φ), leaving the radius at χ with tan χ = tan ψ / √f.
      const sin = Math.min((b * redshiftFactor(shell)) / shell, 1);
      const chi = Math.atan2(sin, Math.sqrt(1 - sin ** 2) * Math.sqrt(interiorF(shell, shell, share)));
      return { swept: 2 * at + Math.PI - 2 * chi, hit: false };
    }
    if (next <= 0 && dnext < 0) return { swept: phi + (h * u) / (u - next), hit: false };
    u = next;
    du = dnext;
    phi += h;
  }
  return { swept: phi, hit: true };
}
