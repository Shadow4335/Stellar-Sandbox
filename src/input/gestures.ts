/** Turns hand landmarks into the drag and zoom amounts the camera already understands. */

export interface Point { x: number; y: number }
/** 21 MediaPipe landmarks, 0..1 of the camera image, not mirrored. */
export type Hand = readonly Point[];
export type Mode = "idle" | "move" | "zoom";
export interface GestureState {
  mode: Mode;
  /** Where the counted pinches are, smoothed. Mirrored, in frame heights. */
  pinched: Point[];
  anchor: Point | null;
  spread: number | null;
  /** A change of mode waiting to last long enough to be believed. */
  pending: { mode: Mode; since: number } | null;
  time: number;
}

export const idleState: GestureState = {
  mode: "idle", pinched: [], anchor: null, spread: null, pending: null, time: -Infinity,
};

const WRIST = 0, THUMB_TIP = 4, INDEX_BASE = 5, INDEX_TIP = 8, MIDDLE_BASE = 9, PINKY_BASE = 17;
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

interface Seen { at: Point | null; centre: Point; size: number }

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
  return { at: pinching ? at : null, centre, size };
}

/** Up to two pinch points, each from a different hand. */
function pinchPoints(hands: readonly Hand[], held: readonly Point[], aspect: number): Point[] {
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
  return kept.flatMap((s) => s.at ?? []).slice(0, 2);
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
  const seen = pinchPoints(hands, state.pinched, aspect);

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

  const next = (changes: Partial<GestureState>, out = { dx: 0, dy: 0, zoom: 1 }) => ({
    state: { ...state, mode, pending, time: now, ...changes },
    ...out,
  });
  // Not yet engaged: remember where the pinches are, so a loosening one is still held.
  if (mode === "idle") return next({ pinched: seen, anchor: null, spread: null });

  if (mode === "move") {
    const current = state.mode === "move" ? state.pinched[0] : null;
    // With a second pinch still unproven, stay with the one being dragged.
    const raw = current ? nearest(seen, current) : seen[0];
    if (!raw) return next({});
    if (!current || !state.anchor || distance(current, raw) > JUMP) {
      return next({ pinched: [raw], anchor: raw, spread: null });
    }
    const at = smooth(current, raw, seconds);
    const anchor = follow(state.anchor, at);
    return next(
      { pinched: [at], anchor, spread: null },
      { dx: (anchor.x - state.anchor.x) * GAIN, dy: (anchor.y - state.anchor.y) * GAIN, zoom: 1 },
    );
  }

  // Zoom. One pinch short means hold still until it returns or the mode changes.
  if (seen.length < 2) return next({});
  const previous = state.mode === "zoom" ? state.pinched : null;
  const raw = previous && match(previous, seen);
  if (!previous || !raw || state.spread === null) {
    return next({ pinched: seen, anchor: null, spread: distance(seen[0], seen[1]) });
  }
  const at = previous.map((p, i) => smooth(p, raw[i], seconds));
  const gap = distance(at[0], at[1]);
  const moved = Math.max(Math.abs(gap - state.spread) - TREMOR, 0);
  const target = state.spread + Math.sign(gap - state.spread) * moved;
  // The same floor on both sides: an unchanged gap must always give a zoom of exactly 1.
  const from = Math.max(state.spread, MIN_GAP);
  const zoom = Math.min(Math.max(from / Math.max(target, MIN_GAP), 1 / MAX_ZOOM_STEP), MAX_ZOOM_STEP);
  return next({ pinched: at, anchor: null, spread: zoom === 1 ? target : from / zoom }, { dx: 0, dy: 0, zoom });
}
