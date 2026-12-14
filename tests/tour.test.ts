import { describe, expect, test } from "vitest";
import { place, type Rect } from "../src/tour/place";
import { remember, seen, type Memory } from "../src/tour/memory";

const view = { width: 1280, height: 760 };
const card = { width: 320, height: 220 };

function inside(at: { x: number; y: number }, size = card, screen = view) {
  expect(at.x).toBeGreaterThanOrEqual(0);
  expect(at.y).toBeGreaterThanOrEqual(0);
  expect(at.x + size.width).toBeLessThanOrEqual(screen.width);
  expect(at.y + size.height).toBeLessThanOrEqual(screen.height);
}
const overlaps = (at: { x: number; y: number }, r: Rect) =>
  at.x < r.x + r.width && at.x + card.width > r.x && at.y < r.y + r.height && at.y + card.height > r.y;

describe("where the tour's card goes", () => {
  test.each([
    ["a button in the dock", { x: 900, y: 660, width: 180, height: 48 }],
    ["the tabs at the top right", { x: 912, y: 20, width: 340, height: 48 }],
    ["the pill at the top left", { x: 24, y: 84, width: 300, height: 70 }],
    ["something tall at the side", { x: 20, y: 40, width: 200, height: 680 }],
  ])("beside %s, on screen and not over it", (_, target) => {
    const at = place(target, card, view);
    inside(at);
    expect(overlaps(at, target)).toBe(false);
  });

  test("in the middle when there is nothing to point at", () => {
    expect(place(null, card, view)).toEqual({ x: 480, y: 270 });
  });

  test("stays on a phone's screen even when the target leaves no room", () => {
    const phone = { width: 390, height: 640 };
    inside(place({ x: 10, y: 100, width: 370, height: 440 }, card, phone), card, phone);
  });
});

describe("remembering who has had the tour", () => {
  const box = (): Memory & { kept: Record<string, string> } => {
    const kept: Record<string, string> = {};
    return { kept, getItem: (k) => kept[k] ?? null, setItem: (k, v) => void (kept[k] = v) };
  };

  test("each view is shown once", () => {
    const memory = box();
    expect(seen(memory, "sim")).toBe(false);
    remember(memory, "sim");
    expect(seen(memory, "sim")).toBe(true);
    expect(seen(memory, "solar")).toBe(false);
  });

  test("storage that refuses does not stop the page", () => {
    const refuses: Memory = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    };
    expect(seen(refuses, "sim")).toBe(false);
    expect(() => remember(refuses, "sim")).not.toThrow();
  });
});
