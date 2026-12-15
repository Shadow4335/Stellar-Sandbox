/**
 * What a pulsar is, in numbers: a neutron star of 1.4 suns and 12 km, with a dipole magnetic field tilted
 * from its spin axis, sweeping beams of radio light round like a lighthouse. Angles are in radians,
 * lengths in km, times in seconds unless a name says otherwise.
 */

export const LIGHT = 299_792.458;
/** GM of the Sun, km^3 / s^2. */
const GM_SUN = 1.32712440018e11;
/** The moment of inertia every neutron star is taken to have, g cm^2. */
const INERTIA = 1e45;
const YEAR = 31_557_600;

export const STAR = { massSun: 1.4, radiusKm: 12 } as const;

export interface Pulsar {
  /** Seconds per turn. */
  period: number;
  /** How fast the period grows, s/s. */
  periodDot: number;
  /** Angle between the spin axis and the magnetic axis. */
  tilt: number;
  /** Angle between the spin axis and the line of sight to Earth. */
  view: number;
}

// The star -----------------------------------------------------------------------------------------------

/** 2GM/c^2 in km. */
export const schwarzschildRadius = (massSun: number) => (2 * GM_SUN * massSun) / (LIGHT * LIGHT);
/** 2GM/(Rc^2): how far gravity goes towards making a black hole. */
export const compactness = (radius: number, rs: number) => rs / radius;
/** How much longer the wavelength of light from the surface is when it reaches us. */
export const redshift = (radius: number, rs: number) => 1 / Math.sqrt(1 - rs / radius) - 1;
/** The radius the star appears to have: bent light makes its edge look wider than it is. */
export const apparentRadius = (radius: number, rs: number) => radius / Math.sqrt(1 - rs / radius);

/**
 * How far round the star, from the point facing us, the ray through a pixel lands. `b` is the ray's impact
 * parameter in km. Beloborodov's fit to the exact Schwarzschild bending, good to a few parts in a thousand.
 * Null when the ray misses the star.
 */
export function surfaceAngle(b: number, radius: number, rs: number): number | null {
  const edge = apparentRadius(radius, rs);
  if (b >= edge) return null;
  const sinEmission = (b / radius) * Math.sqrt(1 - rs / radius);
  const cosEmission = Math.sqrt(Math.max(1 - sinEmission * sinEmission, 0));
  const cosPsi = 1 - (1 - cosEmission) / (1 - rs / radius);
  return Math.acos(Math.min(Math.max(cosPsi, -1), 1));
}

/** The share of the surface that bent light lets us see at once. */
export function visibleFraction(radius: number, rs: number): number {
  const cosPsi = 1 - 1 / (1 - rs / radius);
  return (1 - cosPsi) / 2;
}

// The spin -----------------------------------------------------------------------------------------------

/** Surface field in gauss, if the star slows down by radiating as a spinning magnet. */
export const fieldStrength = ({ period, periodDot }: Pick<Pulsar, "period" | "periodDot">) =>
  3.2e19 * Math.sqrt(period * periodDot);
/** Years since it was spinning infinitely fast, if the field never changed: P / 2Pdot. */
export const characteristicAge = ({ period, periodDot }: Pick<Pulsar, "period" | "periodDot">) =>
  period / (2 * periodDot) / YEAR;
/** The power the slowing spin releases, erg/s. */
export const spinDownPower = ({ period, periodDot }: Pick<Pulsar, "period" | "periodDot">) =>
  (4 * Math.PI * Math.PI * INERTIA * periodDot) / period ** 3;
/** The period after some years. Spin-down by a dipole keeps the period squared growing steadily. */
export const yearsToPeriod = ({ period, periodDot }: Pick<Pulsar, "period" | "periodDot">, years: number) =>
  Math.sqrt(period * period + 2 * period * periodDot * years * YEAR);

/** The distance in km at which something co-rotating would travel at the speed of light. */
export const lightCylinder = (period: number) => (LIGHT * period) / (2 * Math.PI);
/** The half-angle of the patch where field lines leave the star instead of returning: asin(sqrt(R / R_LC)). */
export const polarCap = (period: number, radius: number) =>
  Math.asin(Math.min(Math.sqrt(radius / lightCylinder(period)), 1));
/** How high above the surface the radio light is made, km. Lower on fast stars, whose fields end sooner. */
export const emissionHeight = (period: number) => Math.min(300, 0.2 * lightCylinder(period));
/** The half-angle of the cone the radio beam is made in: sqrt(9 pi r / 2 c P). */
export function beamHalfAngle(period: number, radius: number): number {
  const r = emissionHeight(period) + radius;
  return Math.min(Math.sqrt((9 * Math.PI * r) / (2 * LIGHT * period)), (80 * Math.PI) / 180);
}

// The lighthouse -----------------------------------------------------------------------------------------

/**
 * The angle from the magnetic axis to our line of sight, when the magnetic axis has turned `phase`
 * from the plane holding the spin axis and Earth.
 */
export function angleToAxis({ tilt, view }: Pick<Pulsar, "tilt" | "view">, phase: number): number {
  const c = Math.cos(tilt) * Math.cos(view) + Math.sin(tilt) * Math.sin(view) * Math.cos(phase);
  return Math.acos(Math.min(Math.max(c, -1), 1));
}

/** How thick the wall of the hollow cone is: a third of its opening, but never more than 7 degrees. */
export const beamThickness = (rho: number) => Math.min(0.3 * rho, 0.12);
/** Brightness across a hollow cone of half-angle rho, at an angle theta from its axis. */
export const beamShape = (theta: number, rho: number) => Math.exp(-0.5 * ((theta - rho) / beamThickness(rho)) ** 2);

/** What Earth sees over one turn: the beam from each pole in turn. Brightest is 1. */
export function lightCurve(pulsar: Pulsar, samples: number): number[] {
  const rho = beamHalfAngle(pulsar.period, STAR.radiusKm);
  const curve = Array.from({ length: samples }, (_, i) => {
    const theta = angleToAxis(pulsar, (i / samples) * 2 * Math.PI);
    return Math.max(beamShape(theta, rho), beamShape(Math.PI - theta, rho));
  });
  return curve;
}

/** Whether any beam ever crosses our line of sight. */
export const seesPulses = (pulsar: Pulsar) => Math.max(...lightCurve(pulsar, 720)) > 0.05;

/** The share of a turn during which the pulse is above a tenth of its best. */
export function dutyCycle(curve: number[], threshold = 0.1): number {
  const peak = Math.max(...curve);
  return peak <= 0 ? 0 : curve.filter((v) => v > threshold * peak).length / curve.length;
}
