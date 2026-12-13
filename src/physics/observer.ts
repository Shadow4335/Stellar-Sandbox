// The camera as a zero-angular-momentum observer in Kerr-Schild coordinates.
// Everything lives in the traced spacetime (spin -a), where the ray is emitted by the camera.
import { fields, type Vec3 } from "./kerr";

/** Contravariant components (t, x, y, z). */
export type Vec4 = [number, number, number, number];

export interface Frame {
  pos: Vec3;
  u: Vec4;
  /** Right, up, forward. */
  e: [Vec4, Vec4, Vec4];
}

export interface Basis {
  right: Vec3;
  up: Vec3;
  forward: Vec3;
}

/** g = eta + f l l with l_mu = (1, l). */
function lower(v: Vec4, pos: Vec3, s: number): Vec4 {
  const { f, l } = fields(pos, s);
  const along = v[0] + l[0] * v[1] + l[1] * v[2] + l[2] * v[3];
  return [
    -v[0] + f * along,
    v[1] + f * l[0] * along,
    v[2] + f * l[1] * along,
    v[3] + f * l[2] * along,
  ];
}

const contract = (a: Vec4, b: Vec4) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

export const metricDot = (a: Vec4, b: Vec4, pos: Vec3, spin: number) => contract(lower(a, pos, -spin), b);

const combine = (a: Vec4, b: Vec4, h: number): Vec4 => [a[0] + b[0] * h, a[1] + b[1] * h, a[2] + b[2] * h, a[3] + b[3] * h];

export function cameraFrame(pos: Vec3, basis: Basis, a: number): Frame {
  const s = -a;
  const { r, D, A, f, l } = fields(pos, s);
  const delta = r * r - 2 * r + s * s;
  const dr: Vec3 = [(pos[0] * r ** 3) / D, (pos[1] * r ** 3) / D, (pos[2] * r * A) / D];
  // u_mu is along -grad(t_BL); raise it with g^-1 = eta - f l^mu l^nu, l^mu = (-1, l).
  const w = (2 * r) / delta;
  const cov: Vec4 = [-1, w * dr[0], w * dr[1], w * dr[2]];
  const along = -cov[0] + l[0] * cov[1] + l[1] * cov[2] + l[2] * cov[3];
  let u: Vec4 = [-cov[0] + f * along, cov[1] - f * l[0] * along, cov[2] - f * l[1] * along, cov[3] - f * l[2] * along];
  const norm = Math.sqrt(-contract(lower(u, pos, s), u));
  u = [u[0] / norm, u[1] / norm, u[2] / norm, u[3] / norm];

  const e: Vec4[] = [];
  for (const axis of [basis.right, basis.up, basis.forward]) {
    let v: Vec4 = [0, axis[0], axis[1], axis[2]];
    v = combine(v, u, contract(lower(v, pos, s), u));
    for (const done of e) v = combine(v, done, -contract(lower(v, pos, s), done));
    const len = Math.sqrt(contract(lower(v, pos, s), v));
    e.push([v[0] / len, v[1] / len, v[2] / len, v[3] / len]);
  }
  return { pos: [...pos], u, e: e as Frame["e"] };
}

/** n is a unit vector in the camera's (right, up, forward) axes. */
export function frameRay(frame: Frame, n: Vec3, a: number): { x: Vec3; p: Vec3; eCam: number } {
  let momentum = frame.u;
  for (let k = 0; k < 3; k++) momentum = combine(momentum, frame.e[k], n[k]);
  const cov = lower(momentum, frame.pos, -a);
  const energy = -cov[0];
  return { x: [...frame.pos], p: [cov[1] / energy, cov[2] / energy, cov[3] / energy], eCam: 1 / energy };
}

/** The frame with indices lowered, so a shader can build photon momenta by addition alone. */
export function cameraCovectors(frame: Frame, a: number) {
  const down = (v: Vec4) => lower(v, frame.pos, -a);
  return { u: down(frame.u), right: down(frame.e[0]), up: down(frame.e[1]), forward: down(frame.e[2]) };
}
