/** Where everything is. Scene units are AU in real scale; distances are in the J2000 ecliptic frame. */
import type { Vec3 } from "../physics/kerr";
import { BODIES, body, type Body } from "./bodies";

export const AU_KM = 149_597_870.7;
/** "Visible" scale draws distance d as COMPRESS * sqrt(d), which leaves Neptune where it really is. */
export const COMPRESS = Math.sqrt(30.07);
const DEG = Math.PI / 180;

export const daysSinceJ2000 = (ms: number) => (ms - Date.UTC(2000, 0, 1, 12)) / 86_400_000;

export function solveKepler(meanAnomaly: number, e: number) {
  const M = meanAnomaly - 2 * Math.PI * Math.round(meanAnomaly / (2 * Math.PI));
  let E = e < 0.8 ? M : Math.PI * Math.sign(M);
  for (let i = 0; i < 30; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E + (meanAnomaly - M);
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sum = (a: Vec3, s: number, b: Vec3, t: number): Vec3 => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];

function elementsAt(planet: Body, days: number) {
  const [start, rate] = planet.elements!;
  const [a, e, i, L, peri, node] = start.map((v, k) => v + rate[k] * (days / 36525));
  return { a, e, i: i * DEG, L: L * DEG, peri: peri * DEG, node: node * DEG };
}

/** The orbit's shape, the direction of perihelion (axis), the direction 90 degrees on, and the plane's normal. */
export function orbitFrame(planet: Body, days: number) {
  const { a, e, i, peri, node } = elementsAt(planet, days);
  const w = peri - node;
  const [cw, sw, cn, sn, ci, si] = [Math.cos(w), Math.sin(w), Math.cos(node), Math.sin(node), Math.cos(i), Math.sin(i)];
  const axis: Vec3 = [cw * cn - sw * sn * ci, cw * sn + sw * cn * ci, sw * si];
  const side: Vec3 = [-sw * cn - cw * sn * ci, -sw * sn + cw * cn * ci, cw * si];
  return { a, e, axis, side, normal: cross(axis, side) };
}

/** The orbit lines: eight planets, then the dwarf planets. */
export const paths = (days: number) => BODIES.filter((b) => b.elements).map((b) => orbitFrame(b, days));

/** Heliocentric position in AU. */
export function planetPosition(planet: Body, days: number): Vec3 {
  const { L, peri } = elementsAt(planet, days);
  const { a, e, axis, side } = orbitFrame(planet, days);
  const E = solveKepler(L - peri, e);
  return sum(axis, a * (Math.cos(E) - e), side, a * Math.sqrt(1 - e * e) * Math.sin(E));
}

export function poleOf(b: Body): Vec3 {
  const lon = (b.poleLon ?? 90) * DEG, tilt = b.tilt * DEG;
  return [Math.sin(tilt) * Math.cos(lon), Math.sin(tilt) * Math.sin(lon), Math.cos(tilt)];
}

/** A moon's position relative to its parent, as a multiple of its semi-major axis. */
function moonDirection(moon: Body, days: number): Vec3 {
  const { e, periodDays, incline, phase } = moon.orbit!;
  const E = solveKepler((2 * Math.PI * days) / periodDays + phase, e);
  const x = Math.cos(E) - e, y = Math.sqrt(1 - e * e) * Math.sin(E);
  const tip = incline * DEG;
  // The reference plane: the parent's equator, except for our Moon.
  const pole: Vec3 = moon.parent === "Earth" ? [0, 0, 1] : poleOf(body(moon.parent!));
  const u = cross([0, 1, 0], pole);
  const length = Math.hypot(...u);
  const e1: Vec3 = [u[0] / length, u[1] / length, u[2] / length];
  const e2 = cross(pole, e1);
  return sum(sum(e1, x, e2, y * Math.cos(tip)), 1, pole, y * Math.sin(tip));
}

export const mapDistance = (au: number, mix: number) => (1 - mix) * COMPRESS * Math.sqrt(au) + mix * au;

/** Blend sizes by ratio, not difference: they span factors of thousands. */
const between = (visible: number, real: number, mix: number) => visible ** (1 - mix) * real ** mix;

function visibleRadius(b: Body) {
  if (b.kind === "star") return 1.2;
  return (b.kind === "moon" ? 0.11 : 0.25) * Math.sqrt(b.radiusKm / 6371);
}

/** A stretched body's longest radius, against the radius of a ball of the same volume. */
const longest = (b: Body) => (b.axes ? 1 / Math.cbrt(b.axes[0] * b.axes[1]) : 1);

export const mapRadius = (b: Body, mix: number) => longest(b) * between(visibleRadius(b), b.radiusKm / AU_KM, mix);

function mapMoonOrbit(moon: Body, mix: number) {
  const parent = body(moon.parent!);
  const visible = visibleRadius(parent) * (1.3 + 0.26 * Math.sqrt(moon.orbit!.aKm / parent.radiusKm));
  return between(visible, moon.orbit!.aKm / AU_KM, mix);
}

export interface Placed {
  body: Body;
  center: Vec3;
  radius: number;
  pole: Vec3;
  /** Rotation angle about the pole, radians. */
  spin: number;
}

/** The rotation that turns a body's map longitude 0 towards `direction`. */
function turnTowards(pole: Vec3, direction: Vec3) {
  const u = cross([0, 1, 0], pole);
  const length = Math.hypot(...u);
  const e1: Vec3 = [u[0] / length, u[1] / length, u[2] / length];
  const e2 = cross(pole, e1);
  const along = (e: Vec3) => e[0] * direction[0] + e[1] * direction[1] + e[2] * direction[2];
  return Math.atan2(along(e2), along(e1));
}

/**
 * Every body in BODIES order. `mix` runs from 0 (visible scale) to 1 (real scale). `spinDays` is the
 * clock the Sun and planets turn by, which the view slows when time runs fast.
 */
export function layout(days: number, mix: number, spinDays = days): Placed[] {
  const centres = new Map<string, Vec3>([["Sun", [0, 0, 0]]]);
  for (const b of BODIES) {
    if (b.elements) {
      const p = planetPosition(b, days);
      const k = mapDistance(Math.hypot(...p), mix) / Math.hypot(...p);
      centres.set(b.name, [p[0] * k, p[1] * k, p[2] * k]);
    } else if (b.orbit) {
      const offset = moonDirection(b, days);
      const length = mapMoonOrbit(b, mix);
      const middle = centres.get(b.parent!)!;
      centres.set(b.name, sum(middle, 1, offset, length * (1 - (b.recoil ?? 0))));
      if (b.recoil) centres.set(b.parent!, sum(middle, 1, offset, -length * b.recoil));
    }
  }
  return BODIES.map((b) => {
    const center = centres.get(b.name)!;
    const pole = poleOf(b);
    const turns = (spinDays * 24) / b.rotationHours;
    // Moons are tidally locked: the same face always looks at the planet.
    const facing = b.parent ?? b.lockedTo;
    const spin = facing
      ? turnTowards(pole, sum(centres.get(facing)!, 1, center, -1))
      : (turns - Math.floor(turns)) * 2 * Math.PI;
    return { body: b, center, radius: mapRadius(b, mix), pole, spin };
  });
}
