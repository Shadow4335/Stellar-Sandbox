import { describe, expect, test } from "vitest";
import { idleState, readHands, type GestureState, type Hand } from "../src/input/gestures";

/** Palm size is 0.15. `gap` is thumb tip to index tip; `reach` is index tip height above the wrist. */
function hand(x: number, y: number, gap = 0.02, reach = 0.2): Hand {
  const points = Array.from({ length: 21 }, () => ({ x, y }));
  points[0] = { x, y: y + 0.2 };
  points[9] = { x, y: y + 0.05 };
  points[4] = { x: x - gap / 2, y: y + 0.2 - reach };
  points[8] = { x: x + gap / 2, y: y + 0.2 - reach };
  return points;
}
const open = (x: number, y: number) => hand(x, y, 0.12);

function play(frames: Hand[][]) {
  let state: GestureState = idleState;
  return frames.map((hands) => {
    const out = readHands(state, hands, 1);
    state = out.state;
    return out;
  });
}
const total = (out: ReturnType<typeof play>) =>
  out.reduce((s, o) => ({ dx: s.dx + o.dx, dy: s.dy + o.dy, zoom: s.zoom * o.zoom }), { dx: 0, dy: 0, zoom: 1 });

describe("gestures", () => {
  test("an open hand does nothing", () => {
    const out = play([[open(0.7, 0.4)], [open(0.4, 0.6)]]);
    expect(out[1].state.mode).toBe("idle");
    expect(total(out)).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("a pinch drags, mirrored like the preview", () => {
    const out = play([[hand(0.7, 0.4)], [hand(0.6, 0.5)]]);
    expect(out[1].state.mode).toBe("move");
    expect(out[1].dx).toBeGreaterThan(60);
    expect(out[1].dy).toBeGreaterThan(60);
  });

  test("tremor does not move the view", () => {
    const frames = [0, 0.004, -0.003, 0.002, -0.004, 0].map((n) => [hand(0.5 + n, 0.4 - n / 2)]);
    expect(total(play(frames))).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("letting go stops, and pinching elsewhere does not jump", () => {
    const out = play([[hand(0.7, 0.4)], [open(0.7, 0.4)], [open(0.3, 0.6)], [hand(0.3, 0.6)]]);
    expect(total(out)).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("two pinches spreading zoom in, closing zoom out", () => {
    const apart = play([[hand(0.4, 0.4), hand(0.6, 0.4)], [hand(0.3, 0.4), hand(0.7, 0.4)]]);
    expect(apart[1].state.mode).toBe("zoom");
    expect(total(apart).zoom).toBeLessThan(0.8);
    expect(total(apart).dx).toBe(0);
    const closing = play([[hand(0.3, 0.4), hand(0.7, 0.4)], [hand(0.4, 0.4), hand(0.6, 0.4)]]);
    expect(total(closing).zoom).toBeGreaterThan(1.2);
  });

  test("dropping from two pinches to one does not jump", () => {
    const out = play([[hand(0.3, 0.4), hand(0.7, 0.4)], [hand(0.3, 0.4), open(0.7, 0.4)]]);
    expect(out[1]).toMatchObject({ dx: 0, dy: 0, zoom: 1 });
  });

  test("a slightly loosened pinch holds, but would not start one", () => {
    const loose = (x: number) => hand(x, 0.4, 0.067);
    expect(play([[hand(0.7, 0.4)], [loose(0.64)]])[1].state.mode).toBe("move");
    expect(play([[loose(0.7)]])[0].state.mode).toBe("idle");
  });

  test("a closed fist is not a pinch", () => {
    expect(play([[hand(0.5, 0.4, 0.02, 0.12)]])[0].state.mode).toBe("idle");
  });

  test("a different hand appearing far away does not jump", () => {
    const out = play([[hand(0.2, 0.4)], [hand(0.8, 0.6)]]);
    expect(total(out)).toEqual({ dx: 0, dy: 0, zoom: 1 });
  });

  test("losing the hand goes idle", () => {
    expect(play([[hand(0.5, 0.4)], []])[1].state.mode).toBe("idle");
  });
});
