/**
 * What sets a magnetar apart from a pulsar, in numbers. The star itself, its spin-down and the bending of its
 * light are the pulsar's. Times are in seconds, fields in gauss, radii in stellar radii (12 km).
 */
import { angleToAxis, STAR } from "../pulsar/physics";

/** The field above which an electron's orbit energy passes its rest energy: m²c³ / eħ. */
export const QUANTUM_FIELD = 4.414e13;
/** Electron cyclotron energy in a field of 10^12 gauss, keV. */
const CYCLOTRON_KEV = 11.577;

/** How fast the period must grow for a star to have this field, from B = 3.2e19 sqrt(P Pdot). */
export const periodDotFor = (field: number, period: number) => (field / 3.2e19) ** 2 / period;
export const criticalRatio = (field: number) => field / QUANTUM_FIELD;
/** Energy held in a dipole's field outside the star, erg: B² R³ / 6, with B the polar field. */
export const fieldEnergy = (field: number) => (field * field * (STAR.radiusKm * 1e5) ** 3) / 6;
/** The field in which electrons circle at the frequency of an X-ray of this energy. */
export const resonantField = (keV: number) => (keV / CYCLOTRON_KEV) * 1e12;
/**
 * Where, above the equator, the field has fallen to the resonance: electrons there scatter X-rays strongly.
 * `p` is the radial power of a twisted field, which falls as r^-(2+p); 1 is the dipole.
 */
export const resonantRadius = (field: number, keV = 1, p = 1) => (field / (2 * resonantField(keV))) ** (1 / (2 + p));

/**
 * The quiet X-ray brightness at a moment of the turn: a hot spot at each magnetic pole, each seen with
 * Beloborodov's bending formula, cos(emission) = u + (1 - u) cos(psi). `u` is the star's compactness.
 */
export function quietFlux(tilt: number, view: number, phase: number, u: number): number {
  const c = Math.cos(angleToAxis({ tilt, view }, phase));
  return Math.max(u + (1 - u) * c, 0) + Math.max(u - (1 - u) * c, 0);
}

/** The giant flare of SGR 1806-20 on 27 December 2004: its spike, and the tail as a trapped fireball evaporated. */
export const FLARE = { spike: 0.2, tail: 382, index: 0.606, tailLevel: 0.03, spikeErg: 2e46 } as const;

/** What an X-ray telescope records `t` seconds into a giant flare, as a share of the spike's peak. */
export function flareLight(t: number, period: number): number {
  if (t < 0 || t >= FLARE.tail) return 0;
  const spike = t < FLARE.spike ? 1 : Math.exp(-(t - FLARE.spike) / 0.12);
  const fade = (1 - t / FLARE.tail) ** (FLARE.index / (1 - FLARE.index));
  const pulse = (0.5 + 0.5 * Math.cos((2 * Math.PI * t) / period)) ** 3;
  const tail = t < FLARE.spike ? 0 : FLARE.tailLevel * fade * (0.3 + 0.7 * pulse) * Math.min((t - FLARE.spike) / 0.5, 1);
  return Math.min(spike + tail, 1);
}

/** On screen: the crust strains, then cracks, and the tail is played in this many seconds in all. */
export const SCREEN_CRACK = 1.2;
export const SCREEN_TAIL = 24;

const ramp = (a: number, b: number, x: number) => {
  const s = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return s * s * (3 - 2 * s);
};

/**
 * The flare as it is drawn, `s` seconds after the button. Light rises once and only falls afterwards, so
 * nothing flashes. `real` is how far the true flare has got.
 */
export function flareAt(s: number) {
  const burst = s - SCREEN_CRACK;
  if (s < 0) return { real: -1, crack: 0, glow: 0, fireball: 0, shell: 0, done: false };
  const after = Math.max(burst, 0);
  const left = Math.max(1 - after / (SCREEN_TAIL - SCREEN_CRACK), 0);
  const fade = left ** (FLARE.index / (1 - FLARE.index));
  const rise = ramp(0, 0.18, burst);
  const spike = rise * Math.exp(-Math.max(burst - 0.18, 0) / 0.5);
  return {
    real: burst < 0 ? -1 : (after / (SCREEN_TAIL - SCREEN_CRACK)) * FLARE.tail,
    crack: ramp(0, SCREEN_CRACK, s) * fade,
    // One rise and one fall: the spike settling into the fading tail.
    glow: burst < 0.18 ? rise : Math.max(Math.exp(-(burst - 0.18) / 0.5), 0.22 * fade),
    fireball: rise * fade,
    // The shell of light thrown off, as how far it has travelled on screen: 0 before, 1 when gone.
    shell: burst < 0 || spike < 0.001 ? (burst > 1 ? 1 : 0) : Math.min(burst / 2.5, 1),
    done: s > SCREEN_TAIL,
  };
}
