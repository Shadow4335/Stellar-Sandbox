/**
 * Where every particle of the intro is at any moment. Pure functions of time, so the sequence can be
 * paused or jumped. Units: the centre is 0,0 and the frame is about 1 across each way; y points down.
 */
export const ACTS = { bang: 2.6, galaxy: 5.2, system: 9.4, collapse: 13.4, hole: 14.4, pulsar: 18, quasar: 22, magnetar: 26.4, gravastar: 31, pillars: 35.6, title: 40.4, arrive: 44.4 };
export const HOLE = 0.3; // radius of the black hole's shadow
/** How fast the pulsar turns, in radians a second. */
export const SPIN = 2.6;
/** How far the quasar's jets lean from upright. */
export const LEAN = 0.42;
/** How the galaxy is seen: its disk tipped and leaning, the bar's half length and the pitch of the arms. */
export const MILKY_WAY = { tilt: 0.62, lean: -0.22, bar: 0.3, pitch: (12.5 * Math.PI) / 180 };
/** How far into its act the magnetar flares, in seconds. */
export const FLARE_AT = 2.4;
/** The radius of the gravastar's shell, and how far into its act it is struck. */
export const SHELL = 0.46;
export const KNOCK_AT = 2;
/** The three pillars: where each stands, where its head is and how thick it is at the foot. */
export const TOWERS: { foot: number; tip: [number, number]; wide: number }[] = [
  { foot: -0.36, tip: [-0.24, -0.82], wide: 0.2 },
  { foot: 0.1, tip: [0.2, -0.45], wide: 0.17 },
  { foot: 0.46, tip: [0.56, -0.14], wide: 0.13 },
];
/** How far into the pillars' act stars light at their tips. */
export const STAR_AT = 2;

export interface Dot { x: number; y: number; size: number; alpha: number; tint: number }
/** Colours the tints stand for. */
export const TINTS = ["#f5f3ef", "#ffb072", "#e8442c", "#8fd0cb", "#ff8a4c", "#d93a2b", "#a9b8ff", "#c9a6ff", "#ff7eb6", "#7ee7b8", "#ffd27a"];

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

/**
 * The Milky Way, lengths as shares of a 15 kpc disk: a bar, two major arms from its ends, two minor arms
 * between them, and the short Orion Spur the Sun sits in. The arms trail the rotation.
 */
const galaxy: Shape = (i, a, b, c, t, out) => {
  const { tilt, lean, bar, pitch } = MILKY_WAY;
  const age = t - ACTS.galaxy;
  // The bar and arms turn together. Halfway through the act the bar stands 27° off the line to the Sun.
  const turn = (age - 2.4) * 0.22;
  const barAngle = (117 * Math.PI) / 180 + turn;
  // From -1 to 1, mostly near 0.
  const off = (a - 0.5) * Math.abs(a - 0.5) * 4;
  const place = (x: number, y: number, size: number, alpha: number, tint: number) => {
    const flat = y * tilt;
    set(out, x * Math.cos(lean) - flat * Math.sin(lean), x * Math.sin(lean) + flat * Math.cos(lean), size, alpha, tint);
  };
  const polar = (r: number, angle: number, size: number, alpha: number, tint: number) =>
    place(r * Math.cos(angle), r * Math.sin(angle), size, alpha, tint);
  const part = i % 20;
  if (part < 5) {
    const r = b, along = r * Math.cos(a * TAU) * bar, across = r * Math.sin(a * TAU) * bar * 0.42;
    place(along * Math.cos(barAngle) - across * Math.sin(barAngle), along * Math.sin(barAngle) + across * Math.cos(barAngle),
      1.3 + c * c * 2.4, 0.6 + 0.4 * c, r < 0.45 ? 0 : 1);
    return;
  }
  if (part >= 18) {
    if (part === 18 && c < 0.45) {
      const angle = Math.PI / 2 + turn + (b - 0.5) * 1.3;
      polar(0.55 * Math.exp(-(b - 0.5) * 1.3 * Math.tan(pitch)) + off * 0.025, angle, 1.4 + c * 2, 0.85, c < 0.2 ? 0 : 6);
      return;
    }
    // Loose disk stars, which go round sooner the nearer in they are.
    const r = Math.sqrt(b) * 1.05;
    polar(r, a * TAU + (age * 0.16) / (r + 0.15), 0.7 + c, 0.15 + 0.25 * c, c < 0.6 ? 0 : 1);
    return;
  }
  const major = part < 14;
  const start = barAngle + (major ? (part < 10 ? 0 : Math.PI) : part < 16 ? Math.PI / 2 : -Math.PI / 2);
  const r = bar + Math.pow(b, 1.15) * 0.75;
  const angle = start - Math.log(r / bar) / Math.tan(pitch);
  // Young blue stars, with pink clouds where new ones are forming.
  polar(r + off * 0.05, angle, (major ? 1 : 0.8) + c * c * 2.4, (major ? 0.45 : 0.3) + 0.55 * c,
    c > 0.93 ? 8 : r < 0.42 ? 1 : c < 0.45 ? 6 : 0);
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

/** A neutron star: a small hard core, the loops of its magnetic field, and a beam from each magnetic pole. */
const pulsar: Shape = (i, a, b, c, t, out) => {
  const turn = (t - ACTS.pulsar) * SPIN;
  const part = i % 6;
  if (part === 0) {
    const r = Math.sqrt(b) * 0.085, angle = a * TAU + turn;
    set(out, r * Math.cos(angle), r * Math.sin(angle), 1.6 + c * 1.6, 0.95, c < 0.6 ? 0 : 6);
    return;
  }
  // The magnetic axis leans from the spin axis, which is upright, and is carried round it.
  const tilt = 0.85, cos = Math.cos(tilt), sin = Math.sin(tilt);
  const ct = Math.cos(turn), st = Math.sin(turn);
  /** A point given about the magnetic axis (u along it), turned into the picture. */
  const place = (u: number, v: number, w: number, size: number, alpha: number, tint: number) => {
    const x = u * sin + v * cos, up = u * cos - v * sin;
    const depth = x * st + w * ct;
    // Nearer is brighter.
    set(out, x * ct - w * st, -up - depth * 0.12, size, alpha * Math.min(1, Math.max(0.3, 0.8 + depth * 0.45)), tint);
  };
  if (part < 3) {
    const s = 0.1 + Math.pow(b, 0.8) * 1.25, side = part === 1 ? 1 : -1;
    const wide = s * 0.11 * Math.sqrt(c), angle = a * TAU;
    place(side * s, wide * Math.cos(angle), wide * Math.sin(angle), 1 + (1 - b) * 2, 0.95 - b * 0.6, b < 0.25 ? 0 : 6);
    return;
  }
  const shell = [0.34, 0.55, 0.8][part - 3];
  const theta = 0.12 + a * (Math.PI - 0.24), phi = (Math.floor(c * 6) * TAU) / 6;
  const r = shell * Math.sin(theta) ** 2;
  place(r * Math.cos(theta), r * Math.sin(theta) * Math.cos(phi), r * Math.sin(theta) * Math.sin(phi), 0.9 + b * 0.6, 0.4, part === 5 ? 7 : 6);
};

/** A quasar: a blazing centre, a disk of gas falling in, and two knotted jets ending in lobes. */
const quasar: Shape = (i, a, b, c, t, out) => {
  const age = t - ACTS.quasar;
  const cos = Math.cos(LEAN), sin = Math.sin(LEAN);
  /** `across` the jets and `along` them, turned into the picture and drawn small enough for both lobes to show. */
  const place = (across: number, along: number, size: number, alpha: number, tint: number) =>
    set(out, (across * cos + along * sin) * 0.72, (across * sin - along * cos) * 0.72, size, alpha, tint);
  const part = i % 10;
  if (part === 0) {
    const r = b * b * 0.09, angle = a * TAU + age * 3;
    place(r * Math.cos(angle), r * Math.sin(angle), 2 + c * 2.4, 1, c < 0.7 ? 0 : 7);
    return;
  }
  const side = i % 20 < 10 ? 1 : -1;
  if (part === 3) {
    // The lobes, where the jets run out.
    const r = Math.sqrt(b) * 0.15, angle = a * TAU + age * 0.4 * side;
    place(r * Math.cos(angle), side * (1.34 + r * Math.sin(angle) * 0.8), 1 + c, 0.25 + 0.35 * c, c < 0.6 ? 7 : 6);
    return;
  }
  if (part < 3) {
    const s = 0.08 + b * 1.24;
    const width = 0.012 + s * 0.055;
    const sway = Math.sin(s * 7 - age * 2.4) * width * 0.6;
    // Knots of brightness travel outwards.
    const knot = Math.pow(0.5 + 0.5 * Math.cos(s * 11 - age * 6), 4);
    place(sway + (c - 0.5) * width * 1.6, side * s, 1 + knot * 2.4, 0.3 + 0.7 * knot, knot > 0.5 ? 0 : 6);
    return;
  }
  const r = 0.11 + Math.pow(b, 1.5) * 0.66;
  const angle = a * TAU + (age * 0.45) / Math.pow(r, 1.5);
  const heat = (r - 0.11) / 0.66;
  place(r * Math.cos(angle), r * Math.sin(angle) * 0.27, 1 + c * 1.8, (0.45 + 0.55 * c) * (1 - heat * 0.45),
    heat < 0.12 ? 0 : heat < 0.34 ? 7 : heat < 0.62 ? 1 : 2);
};

/** A magnetar: loops of field wound tighter and tighter round a small star, until it cracks and lets go. */
const magnetar: Shape = (i, a, b, c, t, out) => {
  const age = t - ACTS.magnetar;
  const turn = age * 0.25;
  const part = i % 8;
  if (part < 3) {
    const rest = Math.sqrt(b) * 0.08, angle = a * TAU + turn * 3;
    if (part === 0) {
      set(out, rest * Math.cos(angle), rest * Math.sin(angle), 1.4 + c * 1.6, 0.85, c < 0.55 ? 0 : 8);
      return;
    }
    // Held in the crust until it breaks, then thrown out as a shell.
    const flown = ease(clamp((age - FLARE_AT) / 1.4));
    const r = rest + flown * (0.6 + c * 0.7 - rest);
    set(out, r * Math.cos(angle - turn * 3 * flown), r * Math.sin(angle - turn * 3 * flown),
      1.4 + c * 2, 0.85 - 0.5 * flown, c < 0.4 ? 0 : c < 0.75 ? 1 : 8);
    return;
  }
  // Fifteen loops: three sizes at five places round the magnetic axis.
  const loop = Math.floor(c * 15), meridian = Math.floor(loop / 3);
  const shell = [0.6, 0.88, 1.16][loop % 3];
  const theta = 0.22 + a * (Math.PI - 0.44);
  const r = shell * Math.sin(theta) ** 2;
  // The twist winds up, then mostly springs back.
  const twist = 0.2 + 1.3 * ease(clamp(age / FLARE_AT)) - 1 * ease(clamp((age - FLARE_AT) / 0.5));
  const phi = (meridian * TAU) / 5 + twist * Math.cos(theta) + turn;
  const x = r * Math.sin(theta) * Math.cos(phi), y = r * Math.sin(theta) * Math.sin(phi), along = r * Math.cos(theta);
  // Seen from a little above the equator, with the magnetic axis leaning.
  const up = along * 0.9 + y * 0.43, lean = -0.5;
  const bead = Math.pow(0.5 + 0.5 * Math.cos(theta * 6 - age * 5 + meridian), 3);
  set(out, x * Math.cos(lean) + up * Math.sin(lean), x * Math.sin(lean) - up * Math.cos(lean),
    2 + bead * 1.6, 0.65 + 0.35 * bead, bead > 0.55 ? 1 : 8);
};

/** A gravastar: a full shell round a calm core, a disk bent about it, and waves that echo out when it is struck. */
const gravastar: Shape = (i, a, b, c, t, out) => {
  const age = t - ACTS.gravastar;
  const part = i % 10;
  let x: number, y: number, size: number, alpha: number, tint: number;
  if (part < 4) {
    // The shell: points spread evenly over a turning sphere, crowding into a bright limb.
    const up = 2 * a - 1, round = Math.sqrt(1 - up * up), phi = b * TAU + age * 0.5;
    const near = round * Math.sin(phi);
    x = SHELL * round * Math.cos(phi);
    y = SHELL * up;
    size = 1 + c * 1.4;
    alpha = 0.35 + 0.45 * (1 - Math.abs(near));
    tint = c < 0.7 ? 9 : 0;
  } else if (part === 4) {
    const angle = a * TAU + age * 0.3;
    x = SHELL * (1 + c * 0.02) * Math.cos(angle);
    y = SHELL * (1 + c * 0.02) * Math.sin(angle);
    size = 1.3;
    alpha = 0.9;
    tint = 0;
  } else if (part < 7) {
    // The core: not a dark hole but space with an energy of its own, breathing gently outwards.
    const r = Math.sqrt(b) * SHELL * 0.85 * (1 + 0.04 * Math.sin(age * 3 + c * TAU)), angle = a * TAU - age * 0.2;
    x = r * Math.cos(angle);
    y = r * Math.sin(angle);
    size = 0.9 + c;
    alpha = 0.25 + 0.35 * c;
    tint = 3;
  } else {
    // The disk outside, bent over the top and under as round a black hole.
    const r = SHELL * 1.4 + Math.pow(b, 1.6) * 0.62, angle = a * TAU + (age * 0.55) / Math.pow(r, 1.5);
    x = r * Math.cos(angle);
    y = r * Math.sin(angle) * 0.1;
    const bend = SHELL * (1.12 + (r - SHELL * 1.4) * 0.45);
    if (Math.sin(angle) < 0 && Math.abs(x) < bend) {
      const lift = Math.sqrt(bend * bend - x * x);
      y = i % 4 === 1 ? Math.max(y, lift * 0.94) : Math.min(y, -lift);
    }
    const heat = (r - SHELL * 1.4) / 0.62;
    size = 1 + c * 1.6;
    alpha = (0.4 + 0.5 * c) * (1 - heat * 0.5);
    tint = heat < 0.18 ? 0 : heat < 0.5 ? 1 : 2;
  }
  // Struck: a wave comes out from the middle, then fainter echoes of it, pushing what they pass.
  const r = Math.hypot(x, y);
  let push = 0;
  for (let k = 0; k < 3; k++) {
    const since = age - KNOCK_AT - k * 0.75;
    if (since > 0) push += 0.09 * 0.65 ** k * clamp(since * 5) * Math.exp(-(((r - since * 0.9) / 0.11) ** 2));
  }
  const grow = r > 1e-6 ? 1 + push / r : 1;
  set(out, x * grow, y * grow, size * (1 + push * 8), Math.min(1, alpha + push * 4), tint);
};

/** The Pillars of Creation: towers of gas lit from above and boiling off, with stars lighting at their tips. */
const pillars: Shape = (i, a, b, c, t, out) => {
  const age = t - ACTS.pillars;
  const part = i % 12;
  const FLOOR = 0.6;
  if (part === 0) {
    // Gathered at a tip, dim until it catches light.
    const [x, y] = TOWERS[Math.floor(a * 3)].tip;
    const r = b * 0.09, angle = ((a * 3) % 1) * TAU;
    const lit = ease(clamp((age - STAR_AT - c * 0.5) / 0.4));
    set(out, x + r * Math.cos(angle), y + r * Math.sin(angle), 1.4 + lit * (c > 0.65 ? 3.2 : 0.6), 0.4 + 0.6 * lit, lit < 0.5 ? 4 : c > 0.65 ? 0 : 10);
    return;
  }
  if (part < 3) {
    // Gas boiling off the lit heads, fading as it rises.
    const { tip, wide } = TOWERS[Math.floor(a * 3)];
    const rise = (b + age * 0.25) % 1;
    set(out, tip[0] + (((a * 3) % 1) - 0.5) * wide * (1 + rise), tip[1] - 0.02 - rise * 0.14, 0.8 + c, 0.5 * Math.sin(rise * Math.PI), 6);
    return;
  }
  if (part < 5) {
    // The cloud they rise from.
    const x = -0.66 + a * 1.34;
    const top = FLOOR - 0.08 - 0.05 * Math.sin(x * 9) - 0.04 * Math.sin(x * 23);
    set(out, x, top + b * b * 0.16, 1.2 + c * 1.8, (0.7 - 0.45 * b) * (0.6 + 0.4 * c), b < 0.08 ? 10 : c < 0.6 ? 4 : 5);
    return;
  }
  const which = a < 0.46 ? 0 : a < 0.8 ? 1 : 2;
  const from = [0, 0.46, 0.8][which], to = [0.46, 0.8, 1][which];
  // Across the tower, -1 to 1, and up it, 0 to 1.
  const across = ((a - from) / (to - from)) * 2 - 1, up = b;
  const { foot, tip, wide } = TOWERS[which];
  const lumps = 1 + 0.2 * Math.sin(up * 19 + which * 2) + 0.12 * Math.sin(up * 41 + across);
  const head = 0.3 * Math.exp(-(((up - 0.93) / 0.06) ** 2));
  const half = wide * (1 - 0.6 * up + head + 0.7 * (1 - up) ** 4) * lumps;
  const hook = which === 0 ? 0.11 : 0;
  const x = foot + (tip[0] - foot - hook) * up + hook * up ** 6 + Math.sin(up * 7 + which) * 0.025 * (1 - up) + across * half;
  const y = FLOOR + (tip[1] - FLOOR) * up + Math.sin(across * 3 + which) * 0.012;
  // The edges facing the light, above and to the left, glow; the insides are dark dust.
  const rim = across < -0.72 || up > 0.95 ? 1 : across > 0.82 ? 0.55 : 0;
  set(out, x + 0.004 * Math.sin(t * 2 + c * TAU), y, 1.2 + c * 1.6 + rim * 0.2, rim ? 0.55 + 0.45 * rim * c : 0.3 + 0.35 * c,
    rim === 1 ? (c < 0.75 ? 10 : 0) : rim ? 6 : c < 0.45 ? 5 : c < 0.85 ? 4 : 1);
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
  [ACTS.pulsar, 1.4, pulsar],
  [ACTS.quasar, 1.6, quasar],
  [ACTS.magnetar, 1.5, magnetar],
  [ACTS.gravastar, 1.4, gravastar],
  [ACTS.pillars, 1.5, pillars],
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
