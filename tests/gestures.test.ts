import { describe, expect, test } from "vitest";
import { idleState, readHands, type GestureState, type Hand } from "../src/input/gestures";

/**
 * Palm size is 0.15. `gap` is thumb tip to index tip; `reach` is index tip height above the wrist.
 * `tip` puts the pinching fingers somewhere other than straight above the palm.
 */
function hand(x: number, y: number, gap = 0.02, reach = 0.2, tip = x): Hand {
  const points = Array.from({ length: 21 }, () => ({ x, y }));
  points[0] = { x, y: y + 0.2 };
  points[9] = { x, y: y + 0.05 };
  points[4] = { x: tip - gap / 2, y: y + 0.2 - reach };
  points[8] = { x: tip + gap / 2, y: y + 0.2 - reach };
  return points;
}
const open = (x: number, y: number) => hand(x, y, 0.12);
const pair = (a: number, b: number) => [hand(a, 0.4), hand(b, 0.4)];

/** Feeds camera frames 33 ms apart, each pose held for `frames` of them. */
function camera() {
  let state: GestureState = idleState;
  let now = 0;
  return (pose: Hand[], frames = 12, gapMs = 33) =>
    Array.from({ length: frames }, () => {
      const out = readHands(state, pose, 1, (now += gapMs));
      state = out.state;
      return out;
    });
}
const play = (...poses: Hand[][]) => {
  const feed = camera();
  return poses.flatMap((pose) => feed(pose));
};
const total = (out: ReturnType<typeof play>) =>
  out.reduce((s, o) => ({ dx: s.dx + o.dx, dy: s.dy + o.dy, zoom: s.zoom * o.zoom }), { dx: 0, dy: 0, zoom: 1 });
const still = { dx: 0, dy: 0, zoom: 1 };
const mode = (out: ReturnType<typeof play>) => out.at(-1)!.state.mode;

describe("pinch and drag", () => {
  test("an open hand does nothing", () => {
    const out = play([open(0.7, 0.4)], [open(0.6, 0.5)]);
    expect(mode(out)).toBe("idle");
    expect(total(out)).toEqual(still);
  });

  test("a pinch drags, mirrored like the preview", () => {
    const out = play([hand(0.7, 0.4)], [hand(0.6, 0.5)]);
    expect(mode(out)).toBe("move");
    expect(total(out).dx).toBeGreaterThan(60);
    expect(total(out).dy).toBeGreaterThan(60);
  });

  test.each([0.004, 0.012])("shaking by %f does not keep moving the view", (shake) => {
    const feed = camera();
    const out = Array.from({ length: 40 }, (_, i) => feed([hand(0.5 + (i % 2 ? shake : -shake), 0.4)], 1)).flat();
    // Once settled, all the view's movement together is under a few pixels.
    expect(out.slice(15).reduce((s, o) => s + Math.abs(o.dx) + Math.abs(o.dy), 0)).toBeLessThan(3);
    expect(total(out).zoom).toBe(1);
  });

  test("a pinch seen for only a moment does nothing", () => {
    const feed = camera();
    const out = [...feed([hand(0.7, 0.4)], 2), ...feed([open(0.7, 0.4)])];
    expect(out.every((o) => o.state.mode === "idle")).toBe(true);
  });

  test("a couple of lost frames do not interrupt a drag", () => {
    const feed = camera();
    feed([hand(0.7, 0.4)]);
    expect(mode(feed([], 2))).toBe("move");
    expect(total(feed([hand(0.64, 0.4)])).dx).toBeGreaterThan(30);
  });

  test("letting go stops, and pinching elsewhere does not jump", () => {
    const out = play([hand(0.7, 0.4)], [open(0.7, 0.4)], [open(0.3, 0.6)], [hand(0.3, 0.6)]);
    expect(total(out)).toEqual(still);
  });

  test("after a stall, the hand being elsewhere does not jump", () => {
    const feed = camera();
    feed([hand(0.6, 0.4)]);
    expect(total(feed([hand(0.5, 0.4)], 1, 2000))).toEqual(still);
  });

  test("a different hand appearing far away does not jump", () => {
    expect(total(play([hand(0.2, 0.4)], [hand(0.8, 0.6)]))).toEqual(still);
  });

  test("a slightly loosened pinch holds, but would not start one", () => {
    const loose = (x: number) => hand(x, 0.4, 0.067);
    expect(mode(play([hand(0.7, 0.4)], [loose(0.64)]))).toBe("move");
    expect(mode(play([loose(0.7)]))).toBe("idle");
  });

  test("a closed fist is not a pinch", () => {
    expect(mode(play([hand(0.5, 0.4, 0.02, 0.12)]))).toBe("idle");
  });
});

describe("zoom", () => {
  test("one hand reported twice never zooms", () => {
    const out = play([hand(0.5, 0.4), hand(0.51, 0.4)], [hand(0.45, 0.4), hand(0.47, 0.41)]);
    expect(mode(out)).toBe("move");
    expect(total(out).zoom).toBe(1);
    expect(total(out).dx).toBeGreaterThan(20);
  });

  test("pinching fingers that nearly touch never zoom by themselves", () => {
    const out = play([hand(0.3, 0.4, 0.02, 0.2, 0.49), hand(0.7, 0.4, 0.02, 0.2, 0.51)]);
    expect(total(out).zoom).toBe(1);
  });

  test("a second pinch that flickers in does not zoom or stop the drag", () => {
    const feed = camera();
    feed([hand(0.7, 0.4)]);
    const out = [
      ...feed(pair(0.66, 0.2), 3),
      ...feed([hand(0.62, 0.4)], 3),
      ...feed(pair(0.58, 0.2), 3),
      ...feed([hand(0.54, 0.4)]),
    ];
    expect(total(out).zoom).toBe(1);
    expect(total(out).dx).toBeGreaterThan(100);
    expect(out.every((o) => o.state.mode === "move")).toBe(true);
  });

  test("two pinches spreading zoom in, closing zoom out", () => {
    const apart = play(pair(0.4, 0.6), pair(0.3, 0.7));
    expect(mode(apart)).toBe("zoom");
    expect(total(apart).zoom).toBeLessThan(0.8);
    expect(total(apart).dx).toBe(0);
    expect(total(play(pair(0.3, 0.7), pair(0.4, 0.6))).zoom).toBeGreaterThan(1.2);
  });

  test("no single frame zooms by more than 12%", () => {
    for (const o of play(pair(0.4, 0.6), pair(0.22, 0.78))) {
      expect(o.zoom).toBeGreaterThan(1 / 1.121);
      expect(o.zoom).toBeLessThan(1.121);
    }
  });

  test("the detector listing the hands in another order changes nothing", () => {
    expect(total(play(pair(0.3, 0.7), pair(0.7, 0.3)))).toEqual(still);
  });

  test("shaking pinches do not zoom", () => {
    const feed = camera();
    const out = Array.from({ length: 40 }, (_, i) => feed(pair(0.35 + (i % 2) * 0.008, 0.65), 1)).flat();
    expect(Math.abs(total(out).zoom - 1)).toBeLessThan(0.03);
  });

  test("letting go of one hand does not jump", () => {
    const feed = camera();
    feed(pair(0.3, 0.7));
    expect(total(feed([hand(0.3, 0.4), open(0.7, 0.4)], 20))).toEqual(still);
  });
});

/** The hand turned about its wrist; positive is clockwise as seen in the mirrored preview. */
function twist(pose: Hand, degrees: number): Hand {
  const a = (-degrees * Math.PI) / 180, wrist = pose[0];
  return pose.map(({ x, y }) => ({
    x: wrist.x + (x - wrist.x) * Math.cos(a) - (y - wrist.y) * Math.sin(a),
    y: wrist.y + (x - wrist.x) * Math.sin(a) + (y - wrist.y) * Math.cos(a),
  }));
}

describe("wrist twist", () => {
  const rolled = (out: ReturnType<typeof play>) => out.reduce((s, o) => s + o.roll, 0);
  const turning = (to: number) =>
    play(...[0, 0.2, 0.4, 0.6, 0.8, 1, 1].map((part) => [twist(hand(0.5, 0.4), to * part)]));

  test.each([1, -1])("turning a pinched hand rolls the view the same way (%i) without panning it", (way) => {
    const out = turning(40 * way);
    expect(rolled(out) * way).toBeGreaterThan(0.5);
    expect(rolled(out) * way).toBeLessThan(1.2);
    expect(Math.abs(total(out).dx) + Math.abs(total(out).dy)).toBeLessThan(8);
    expect(out.at(-1)!.state.turning).toBe(true);
  });

  test("the slight turn of the wrist that comes with any movement does not roll", () => {
    expect(rolled(turning(8))).toBe(0);
  });

  test("dragging without turning does not roll", () => {
    const out = play([hand(0.7, 0.4)], [hand(0.6, 0.5)]);
    expect(rolled(out)).toBe(0);
    expect(total(out).dx).toBeGreaterThan(60);
  });

  test("an arm that tilts the hand while dragging does not roll", () => {
    const out = play(...[0, 0.25, 0.5, 0.75, 1, 1].map((part) => [twist(hand(0.7 - 0.2 * part, 0.4), 35 * part)]));
    expect(total(out).dx).toBeGreaterThan(100);
    expect(rolled(out)).toBe(0);
  });

  test("a hand that is already turned when it pinches does not jump", () => {
    expect(rolled(play([twist(hand(0.5, 0.4), 40)]))).toBe(0);
  });

  test("zooming with both hands does not roll", () => {
    const out = play(pair(0.3, 0.7), [twist(hand(0.25, 0.4), 30), twist(hand(0.75, 0.4), -30)]);
    expect(rolled(out)).toBe(0);
  });
});

/**
 * A hand with the forearm pointing at the camera, turned like a dial (positive is clockwise in the preview).
 * The palm is seen nearly end-on: wrist to middle knuckle is short, the row of knuckles is wide.
 * Every landmark shakes by up to `shake`, as tracked landmarks do.
 */
function dials(shake = 0.006) {
  let seed = 7;
  const noise = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 2 * shake;
  const shape: Record<number, [number, number]> = {
    0: [0, 0], 1: [0.03, 0.005], 5: [0.05, -0.03], 9: [0.002, -0.022], 13: [-0.025, -0.024], 17: [-0.05, -0.02],
    4: [0.022, -0.16], 8: [0.034, -0.16],
  };
  return (degrees: number): Hand => {
    const a = (-degrees * Math.PI) / 180;
    // The forearm's own axis runs towards the little finger's side of the palm.
    const [ax, ay] = [-0.02, -0.01];
    return Array.from({ length: 21 }, (_, i) => {
      const [x, y] = shape[i] ?? [0, -0.02];
      return {
        x: 0.5 + ax + (x - ax) * Math.cos(a) - (y - ay) * Math.sin(a) + noise(),
        y: 0.6 + ay + (x - ax) * Math.sin(a) + (y - ay) * Math.cos(a) + noise(),
      };
    });
  };
}

describe("turning a dial with the forearm towards the camera", () => {
  const run = (to: number) => {
    const dial = dials(), feed = camera();
    const poses = Array.from({ length: 75 }, (_, i) => dial(to * Math.min(Math.max((i - 15) / 30, 0), 1)));
    return poses.flatMap((pose) => feed([pose], 1));
  };

  test("holding still does not roll", () => {
    const out = run(0);
    expect(out.at(-1)!.state.mode).toBe("move");
    expect(out.every((o) => o.roll === 0)).toBe(true);
  });

  test.each([1, -1])("a turn (%i) rolls steadily, never backwards", (way) => {
    const out = run(45 * way);
    const steps = out.map((o) => o.roll * way);
    const total = steps.reduce((s, v) => s + v, 0);
    expect(total).toBeGreaterThan(0.8);
    expect(total).toBeLessThan(1.4);
    expect(Math.min(...steps)).toBeGreaterThan(-0.02);
  });
});
