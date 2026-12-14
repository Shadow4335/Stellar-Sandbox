/** Turns hand landmarks into the drag, zoom and roll amounts the camera already understands. */

export interface Point { x: number; y: number }
/** 21 MediaPipe landmarks, 0..1 of the camera image, not mirrored. */
export type Hand = readonly Point[];
export type Mode = "idle" | "move" | "zoom";
export interface GestureState {
  mode: Mode;
  /** Where the counted pinches are, smoothed. Mirrored, in frame heights. */
  pinched: Point[];
  anchor: Point | null;
  /** The one pinch being held: its wrist, and whether it has turned out to be a drag or a twist. */
  grip: Grip | null;
  turning: boolean;
  spread: number | null;
  /** A change of mode waiting to last long enough to be believed. */
  pending: { mode: Mode; since: number } | null;
  time: number;
}

interface Grip {
  wrist: Point;
  from: Point;
  /** The palm as it was when it pinched, and how far it has turned since. Radians, clockwise. */
  palm: Point[];
  turned: number;
  /** How much of that turn the view has followed. */
  shown: number;
  lock: "drag" | "turn" | null;
}

export const idleState: GestureState = {
  mode: "idle", pinched: [], anchor: null, grip: null, turning: false, spread: null, pending: null, time: -Infinity,
};

const WRIST = 0, THUMB_TIP = 4, INDEX_BASE = 5, INDEX_TIP = 8, MIDDLE_BASE = 9, PINKY_BASE = 17;
/** The points that move as one piece: wrist, thumb root and the four knuckles. */
const PALM = [WRIST, 1, INDEX_BASE, MIDDLE_BASE, 13, PINKY_BASE];
// Thumb-to-index gap, in palm sizes: closer than PINCH starts one, wider than RELEASE ends it.
const PINCH = 0.35;
const RELEASE = 0.55;
/** A fist also brings thumb and index together, but keeps the index tip close to the wrist. */
const REACH = 1.1;
/** Palms closer than this, in palm sizes, are one hand that the detector has reported twice. */
const SAME_BODY = 0.8;
/** Two separate pinches are never counted closer than this, in frame heights. */
const MIN_GAP = 0.1;
/** How far a pinch may move in one frame and still count as the same one, in frame heights. */
const JUMP = 0.2;
const TREMOR = 0.006;
/** Drag pixels per frame height of hand travel. */
const GAIN = 900;
const MAX_ZOOM_STEP = 1.12;
/** A pinch commits to whichever shows first: travelling this far (frame heights), or turning this far. */
const DRAG_LOCK = 0.06;
const TURN_DEAD = (12 * Math.PI) / 180;
/** View roll per radian of wrist turn: a wrist only goes so far. */
const ROLL_GAIN = 2;
/** Wavering smaller than this is not passed on to the view. */
const TURN_TREMOR = 0.025;
/** Seconds over which the hand's angle is smoothed. */
const TURN_SMOOTHING = 0.1;
// Milliseconds a change must last: entering a mode, or losing the pinch that holds one.
const DELAY: Record<Mode, number> = { idle: 150, move: 90, zoom: 180 };
/** Longer after zooming, because two hands rarely let go in the same instant. */
const AFTER_ZOOM = 250;
/** After a gap this long between frames the hands could be anywhere. */
const STALE = 400;
// Smoothing: heavy while a pinch is nearly still, light while it travels.
const MIN_CUTOFF = 1.2;
const SPEED_CUTOFF = 4;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = (points: readonly Point[], to: Point) =>
  points.reduce<Point | null>((best, p) => (!best || distance(p, to) < distance(best, to) ? p : best), null);

interface Seen { at: Point | null; wrist: Point; palm: Point[]; centre: Point; size: number }
type Pinch = Seen & { at: Point };

function look(hand: Hand, held: readonly Point[], aspect: number): Seen {
  // Frame-height units, mirrored so moving right moves right, as in the preview.
  const p = (i: number): Point => ({ x: (1 - hand[i].x) * aspect, y: hand[i].y });
  // The palm's width stands in for its length when the hand tips towards the camera.
  const size = Math.max(distance(p(WRIST), p(MIDDLE_BASE)), 1.3 * distance(p(INDEX_BASE), p(PINKY_BASE)), 1e-6);
  const centre = {
    x: hand.reduce((s, _, i) => s + p(i).x, 0) / hand.length,
    y: hand.reduce((s, _, i) => s + p(i).y, 0) / hand.length,
  };
  const thumb = p(THUMB_TIP), index = p(INDEX_TIP);
  const at = { x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 };
  const limit = held.some((h) => distance(h, at) < JUMP) ? RELEASE : PINCH;
  const pinching = distance(thumb, index) / size < limit && distance(index, p(WRIST)) / size > REACH;
  return { at: pinching ? at : null, wrist: p(WRIST), palm: PALM.map(p), centre, size };
}

/** Up to two pinching hands. */
function pinches(hands: readonly Hand[], held: readonly Point[], aspect: number): Pinch[] {
  // Pinching reports first, so a duplicate that missed the pinch cannot hide it.
  const seen = hands.map((h) => look(h, held, aspect)).sort((a, b) => Number(!a.at) - Number(!b.at));
  const kept: Seen[] = [];
  for (const s of seen) {
    const twin = kept.some(
      (k) =>
        distance(k.centre, s.centre) < SAME_BODY * Math.max(k.size, s.size) ||
        (!!k.at && !!s.at && distance(k.at, s.at) < MIN_GAP),
    );
    if (!twin) kept.push(s);
  }
  return kept.filter((s): s is Pinch => !!s.at).slice(0, 2);
}

function smooth(from: Point, to: Point, seconds: number): Point {
  const cutoff = MIN_CUTOFF + (SPEED_CUTOFF * distance(from, to)) / seconds;
  const k = 1 / (1 + 1 / (2 * Math.PI * cutoff * seconds));
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

/** Drags the anchor only by the part of a movement beyond the tremor radius. */
function follow(anchor: Point, to: Point): Point {
  const d = distance(anchor, to);
  if (d <= TREMOR) return anchor;
  const k = (d - TREMOR) / d;
  return { x: anchor.x + (to.x - anchor.x) * k, y: anchor.y + (to.y - anchor.y) * k };
}

/**
 * The clockwise turn that best lays one palm over another. Every point counts by its distance from
 * the middle, so it holds up from any side, including end-on where the hand looks very short.
 */
function turnBetween(from: readonly Point[], to: readonly Point[]): number {
  const mean = (ps: readonly Point[]) => ({
    x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
    y: ps.reduce((s, p) => s + p.y, 0) / ps.length,
  });
  const a = mean(from), b = mean(to);
  let across = 0, along = 0;
  from.forEach((p, i) => {
    const ux = p.x - a.x, uy = p.y - a.y, vx = to[i].x - b.x, vy = to[i].y - b.y;
    across += ux * vy - uy * vx;
    along += ux * vx + uy * vy;
  });
  return Math.atan2(across, along);
}

/** `seen` in the order that matches `previous`, or null if either is a different pinch. */
function match(previous: Point[], seen: Point[]): Point[] | null {
  const [a, b] = previous;
  const [c, d] = seen;
  const ordered = distance(a, c) + distance(b, d) <= distance(a, d) + distance(b, c) ? [c, d] : [d, c];
  return ordered.every((p, i) => distance(previous[i], p) <= JUMP) ? ordered : null;
}

export function readHands(state: GestureState, hands: readonly Hand[], aspect: number, now: number) {
  if (now - state.time > STALE) state = idleState;
  const seconds = Math.min(Math.max((now - state.time) / 1000, 1 / 120), 0.1);
  const found = pinches(hands, state.pinched, aspect);
  const seen = found.map((s) => s.at);

  const want: Mode = seen.length === 0 ? "idle" : seen.length === 1 ? "move" : "zoom";
  let { mode, pending } = state;
  if (want === mode) pending = null;
  else {
    if (pending?.mode !== want) pending = { mode: want, since: now };
    if (now - pending.since >= (mode === "zoom" && want === "move" ? AFTER_ZOOM : DELAY[want])) {
      mode = want;
      pending = null;
    }
  }

  const next = (changes: Partial<GestureState>, out = { dx: 0, dy: 0, zoom: 1, roll: 0 }) => ({
    state: { ...state, mode, pending, time: now, ...changes },
    ...out,
  });
  // Not yet engaged: remember where the pinches are, so a loosening one is still held.
  if (mode === "idle") return next({ pinched: seen, anchor: null, grip: null, turning: false, spread: null });

  if (mode === "move") {
    const current = state.mode === "move" ? state.pinched[0] : null;
    // With a second pinch still unproven, stay with the one being dragged.
    const raw = current ? nearest(seen, current) : seen[0];
    if (!raw) return next({});
    const hand = found[seen.indexOf(raw)];
    if (!current || !state.anchor || !state.grip || distance(current, raw) > JUMP) {
      const grip: Grip = { wrist: hand.wrist, from: hand.wrist, palm: hand.palm, turned: 0, shown: 0, lock: null };
      return next({ pinched: [raw], anchor: hand.wrist, grip, turning: false, spread: null });
    }
    const at = smooth(current, raw, seconds);
    // The drag follows the wrist: turning the hand swings the fingertips but leaves the wrist be.
    const wrist = smooth(state.grip.wrist, hand.wrist, seconds);
    const anchor = follow(state.anchor, wrist);
    const off = turnBetween(state.grip.palm, hand.palm) - state.grip.turned;
    const step = Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-seconds / TURN_SMOOTHING));
    const turned = state.grip.turned + step;
    let lock = state.grip.lock;
    if (!lock && distance(state.grip.from, anchor) > DRAG_LOCK) lock = "drag";
    else if (!lock && Math.abs(turned) > TURN_DEAD) lock = "turn";
    // A new twist starts from the edge of the dead zone, so the view does not jump.
    const before = state.grip.lock ? state.grip.shown : Math.sign(turned) * TURN_DEAD;
    const past = turned - before;
    const shown = before + Math.sign(past) * Math.max(Math.abs(past) - TURN_TREMOR, 0);
    const grip: Grip = { ...state.grip, wrist, turned, shown, lock };
    return next(
      { pinched: [at], anchor, grip, turning: lock === "turn", spread: null },
      lock === "turn"
        ? { dx: 0, dy: 0, zoom: 1, roll: (shown - before) * ROLL_GAIN }
        : { dx: (anchor.x - state.anchor.x) * GAIN, dy: (anchor.y - state.anchor.y) * GAIN, zoom: 1, roll: 0 },
    );
  }

  // Zoom. One pinch short means hold still until it returns or the mode changes.
  if (seen.length < 2) return next({});
  const previous = state.mode === "zoom" ? state.pinched : null;
  const raw = previous && match(previous, seen);
  if (!previous || !raw || state.spread === null) {
    return next({ pinched: seen, anchor: null, grip: null, turning: false, spread: distance(seen[0], seen[1]) });
  }
  const at = previous.map((p, i) => smooth(p, raw[i], seconds));
  const gap = distance(at[0], at[1]);
  const moved = Math.max(Math.abs(gap - state.spread) - TREMOR, 0);
  const target = state.spread + Math.sign(gap - state.spread) * moved;
  // The same floor on both sides: an unchanged gap must always give a zoom of exactly 1.
  const from = Math.max(state.spread, MIN_GAP);
  const zoom = Math.min(Math.max(from / Math.max(target, MIN_GAP), 1 / MAX_ZOOM_STEP), MAX_ZOOM_STEP);
  return next({ pinched: at, anchor: null, spread: zoom === 1 ? target : from / zoom }, { dx: 0, dy: 0, zoom, roll: 0 });
}
