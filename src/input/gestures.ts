/** Turns hand landmarks into the drag and zoom amounts the camera already understands. */

export interface Point { x: number; y: number }
/** 21 MediaPipe landmarks, 0..1 of the camera image, not mirrored. */
export type Hand = readonly Point[];
export type Mode = "idle" | "move" | "zoom";
export interface GestureState { mode: Mode; pinched: Point[]; anchor: Point | null; spread: number | null }

export const idleState: GestureState = { mode: "idle", pinched: [], anchor: null, spread: null };

const WRIST = 0, THUMB_TIP = 4, INDEX_TIP = 8, MIDDLE_BASE = 9;
// Thumb-to-index gap, in palm sizes: closer than PINCH starts one, wider than RELEASE ends it.
const PINCH = 0.35;
const RELEASE = 0.55;
/** A fist also brings thumb and index together, but keeps the index tip close to the wrist. */
const REACH = 1.1;
/** How far a pinch may move and still count as the same hand, in frame heights. */
const SAME_HAND = 0.2;
const TREMOR = 0.008;
/** Drag pixels per frame height of hand travel. */
const GAIN = 900;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Where a pinching hand is holding, or null if it is not pinching. */
function pinchPoint(hand: Hand, held: Point[], aspect: number): Point | null {
  // Frame-height units, mirrored so moving right moves right, as in the preview.
  const p = (i: number): Point => ({ x: (1 - hand[i].x) * aspect, y: hand[i].y });
  const palm = Math.max(distance(p(WRIST), p(MIDDLE_BASE)), 1e-6);
  const thumb = p(THUMB_TIP), index = p(INDEX_TIP);
  const at = { x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 };
  const limit = held.some((h) => distance(h, at) < SAME_HAND) ? RELEASE : PINCH;
  const pinching = distance(thumb, index) / palm < limit && distance(index, p(WRIST)) / palm > REACH;
  return pinching ? at : null;
}

/** Drags the anchor only by the part of a movement beyond the tremor radius. */
function follow(anchor: Point, to: Point): Point {
  const d = distance(anchor, to);
  if (d <= TREMOR) return anchor;
  const k = (d - TREMOR) / d;
  return { x: anchor.x + (to.x - anchor.x) * k, y: anchor.y + (to.y - anchor.y) * k };
}

export function readHands(state: GestureState, hands: readonly Hand[], aspect: number) {
  const pinched = hands.flatMap((h) => pinchPoint(h, state.pinched, aspect) ?? []).slice(0, 2);
  const still = { dx: 0, dy: 0, zoom: 1 };

  if (pinched.length === 0) return { state: idleState, ...still };

  if (pinched.length === 1) {
    const at = pinched[0];
    const from = state.mode === "move" ? state.anchor : null;
    if (!from || distance(from, at) > SAME_HAND) {
      return { state: { mode: "move" as Mode, pinched, anchor: at, spread: null }, ...still };
    }
    const anchor = follow(from, at);
    return {
      state: { mode: "move" as Mode, pinched, anchor, spread: null },
      dx: (anchor.x - from.x) * GAIN,
      dy: (anchor.y - from.y) * GAIN,
      zoom: 1,
    };
  }

  const gap = distance(pinched[0], pinched[1]);
  const from = state.mode === "zoom" ? state.spread : null;
  if (from === null || Math.abs(gap - from) > SAME_HAND) {
    return { state: { mode: "zoom" as Mode, pinched, anchor: null, spread: gap }, ...still };
  }
  const moved = Math.abs(gap - from) - TREMOR;
  const spread = moved > 0 ? from + Math.sign(gap - from) * moved : from;
  return {
    state: { mode: "zoom" as Mode, pinched, anchor: null, spread },
    ...still,
    zoom: from / Math.max(spread, 0.05),
  };
}
