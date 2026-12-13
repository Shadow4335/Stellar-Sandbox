/**
 * Where every particle of the intro is at any moment. Pure functions of time, so the sequence can be
 * paused or jumped. Units: the centre is 0,0 and the frame is about 1 across each way; y points down.
 */
export const ACTS = { bang: 2.6, galaxy: 5.2, system: 9.4, collapse: 13.4, hole: 14.4, title: 18, arrive: 22 };
export const HOLE = 0.3; // radius of the black hole's shadow

export interface Dot { x: number; y: number; size: number; alpha: number; tint: number }
/** Colours the tints stand for. */
export const TINTS = ["#f5f3ef", "#ffb072", "#e8442c", "#8fd0cb", "#ff8a4c", "#d93a2b"];

const TAU = Math.PI * 2;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/** Four fixed random numbers for each particle. */
export function seeds(count: number) {
  let state = 2654435761;
  return Float32Array.from({ length: count * 4 }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

type Shape = (i: number, a: number, b: number, c: number, t: number, out: Dot, title: [number, number][]) => void;
const set = (out: Dot, x: number, y: number, size: number, alpha: number, tint: number) => {
  out.x = x; out.y = y; out.size = size; out.alpha = alpha; out.tint = tint;
};

/** One trembling point. */
const point: Shape = (_i, a, b, c, t, out) => {
  const r = b * b * (0.07 - 0.05 * clamp(t / ACTS.bang)) * (1 + 0.25 * Math.sin(t * 9 + c * TAU));
  const angle = a * TAU + t * (1 + c * 3);
  set(out, r * Math.cos(angle), r * Math.sin(angle), 1.2 + c, 0.25 + 0.6 * clamp(t / 1.5), c < 0.7 ? 0 : 1);
};

/** Everything thrown outwards, slowing as it goes. */
const burst: Shape = (_i, a, b, c, t, out) => {
  const age = Math.max(0, t - ACTS.bang);
  const r = (0.15 + b * 1.35) * (1 - Math.exp(-age * 1.5)) + age * b * 0.04;
  const angle = a * TAU;
  set(out, r * Math.cos(angle), r * Math.sin(angle) * (0.7 + c * 0.3), 1 + c * 2.2, 0.45 + 0.55 * c, [0, 1, 3, 1][Math.floor(c * 4)]);
};

/** Three spiral arms, the inside turning faster than the outside. */
const galaxy: Shape = (i, a, b, c, t, out) => {
  const r = 0.03 + Math.pow(b, 1.3) * 1.05;
  const angle = ((i % 3) * TAU) / 3 + r * 4.2 + ((a - 0.5) * 0.62) / (r + 0.22) + ((t - ACTS.galaxy) * 0.28) / (r + 0.3);
  const x = r * Math.cos(angle), y = r * Math.sin(angle) * 0.46;
  const lean = -0.22;
  set(out, x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean),
    0.8 + c * c * 2.4, 0.35 + 0.65 * c, r < 0.2 ? 0 : r < 0.55 ? 1 : c < 0.8 ? 3 : 2);
};

/** A star, and four worlds gathering on their orbits. */
const system: Shape = (i, a, b, c, t, out) => {
  const age = t - ACTS.system;
  if (i % 5 < 2) {
    const r = Math.sqrt(b) * 0.17 * (1 + 0.04 * Math.sin(t * 6 + c * TAU)) + (c > 0.94 ? (c - 0.94) * 2.2 : 0);
    const angle = a * TAU + age * (0.3 + c * 0.4);
    set(out, r * Math.cos(angle), r * Math.sin(angle), 1.2 + c * 2, c > 0.94 ? 0.35 : 0.9, r < 0.09 ? 0 : r < 0.15 ? 4 : 5);
    return;
  }
  const world = i % 4;
  const orbit = [0.36, 0.55, 0.77, 1.02][world];
  const where = world * 2.2 + (age * 0.75) / Math.pow(orbit, 1.5);
  if (i % 5 === 2) {
    const size = [0.022, 0.032, 0.058, 0.044][world], r = Math.sqrt(b) * size, angle = a * TAU;
    set(out, orbit * Math.cos(where) + r * Math.cos(angle), orbit * Math.sin(where) * 0.38 + r * Math.sin(angle),
      1.3 + c, 0.95, [1, 3, 4, 3][world]);
    return;
  }
  const angle = a * TAU + age * 0.05;
  set(out, orbit * Math.cos(angle), orbit * Math.sin(angle) * 0.38, 0.8 + c * 0.6, 0.18 + 0.2 * b, 3);
};

/** Falling in: everything winds down to the middle. */
const fallen: Shape = (_i, a, b, c, t, out) => {
  const r = 0.02 + b * 0.05, angle = a * TAU + t * 9;
  set(out, r * Math.cos(angle), r * Math.sin(angle), 1 + c, 0.8, c < 0.5 ? 0 : 4);
};

/** A black hole: its disk, the far side of the disk bent over the top and under, and the photon ring. */
const hole: Shape = (i, a, b, c, t, out) => {
  const age = t - ACTS.hole;
  if (i % 8 === 0) {
    const r = HOLE * (1.03 + c * 0.05), angle = a * TAU + age * 1.8;
    set(out, r * Math.cos(angle), r * Math.sin(angle), 1.2, 0.9, 0);
    return;
  }
  const r = HOLE * 1.45 + Math.pow(b, 1.6) * 0.75;
  const angle = a * TAU + (age * 0.55) / Math.pow(r, 1.5);
  const x = r * Math.cos(angle), far = Math.sin(angle) < 0;
  let y = r * Math.sin(angle) * 0.1; // thin, so it crosses the shadow as a narrow band
  const bend = HOLE * (1.1 + (r - HOLE * 1.45) * 0.45);
  if (far && Math.abs(x) < bend) {
    // Light from behind goes over the top; some of it, more faintly, goes underneath.
    const lift = Math.sqrt(bend * bend - x * x);
    y = i % 4 === 1 ? Math.max(y, lift * 0.94) : Math.min(y, -lift);
  }
  const heat = (r - HOLE * 1.45) / 0.75;
  set(out, x, y, 1 + c * 1.8, (0.45 + 0.55 * c) * (1 - heat * 0.5), heat < 0.18 ? 0 : heat < 0.5 ? 1 : 2);
};

const letters: Shape = (i, a, b, c, t, out, title) => {
  const [x, y] = title[i % title.length];
  set(out, x + (a - 0.5) * 0.012 + Math.sin(t * 3 + b * TAU) * 0.003, y + (b - 0.5) * 0.012, 1.1 + c, 0.5 + 0.5 * c, c < 0.6 ? 0 : 1);
};

/** Scattered back out as slowly drifting stars. */
const sky: Shape = (_i, a, b, c, t, out) => {
  const x = ((((a + (t - ACTS.arrive) * 0.006 * (0.3 + c)) % 1) + 1) % 1) * 3.6 - 1.8;
  set(out, x, b * 2.8 - 1.4, 0.6 + c * c * 1.8, (0.15 + 0.55 * c) * (0.7 + 0.3 * Math.sin(t * 2 + a * 40)), c < 0.75 ? 0 : c < 0.88 ? 1 : 3);
};

/** Each shape, when it takes over, and how long the particles take to get there. */
const STORY: [number, number, Shape][] = [
  [0, 0, point],
  [ACTS.bang, 0.12, burst],
  [ACTS.galaxy, 1.9, galaxy],
  [ACTS.system, 1.7, system],
  [ACTS.collapse, 0.6, fallen],
  [ACTS.hole, 1.1, hole],
  [ACTS.title, 1.9, letters],
  [ACTS.arrive, 2.2, sky],
];
const from: Dot = { x: 0, y: 0, size: 0, alpha: 0, tint: 0 };

/** Particle `i` at `t` seconds, written into `out`. `title` holds the points that spell the name. */
export function dot(i: number, seed: Float32Array, t: number, title: [number, number][], out: Dot) {
  const a = seed[i * 4], b = seed[i * 4 + 1], c = seed[i * 4 + 2], d = seed[i * 4 + 3];
  let act = STORY.length - 1;
  while (act > 0 && t < STORY[act][0]) act--;
  const [start, length, shape] = STORY[act];
  shape(i, a, b, c, t, out, title);
  // Particles set off one after another, so a change of shape ripples through them.
  const k = length ? ease(clamp((t - start - d * length * 0.3) / (length * 0.7))) : 1;
  if (k < 1) {
    STORY[act - 1][2](i, a, b, c, t, from, title);
    out.x = from.x + (out.x - from.x) * k;
    out.y = from.y + (out.y - from.y) * k;
    out.size = from.size + (out.size - from.size) * k;
    out.alpha = from.alpha + (out.alpha - from.alpha) * k;
    if (k < 0.5) out.tint = from.tint;
  }
  return out;
}
