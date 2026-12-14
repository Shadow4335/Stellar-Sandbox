/** Where the tour's card sits, so that it never leaves the screen or hides what it is about. */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Size = Pick<Rect, "width" | "height">;

const GAP = 22;
const MARGIN = 12;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

export function place(target: Rect | null, card: Size, view: Size): { x: number; y: number } {
  const right = view.width - card.width - MARGIN;
  const bottom = view.height - card.height - MARGIN;
  if (!target) return { x: (view.width - card.width) / 2, y: (view.height - card.height) / 2 };
  const across = clamp(target.x + target.width / 2 - card.width / 2, MARGIN, right);
  const down = clamp(target.y + target.height / 2 - card.height / 2, MARGIN, bottom);
  const sides = [
    { x: across, y: target.y - GAP - card.height },
    { x: across, y: target.y + target.height + GAP },
    { x: target.x - GAP - card.width, y: down },
    { x: target.x + target.width + GAP, y: down },
  ];
  const fits = sides.find((s) => s.x >= MARGIN && s.x <= right && s.y >= MARGIN && s.y <= bottom);
  if (fits) return fits;
  // No side has room: take the end of the screen farther from the target.
  return { x: across, y: target.y + target.height / 2 > view.height / 2 ? MARGIN : bottom };
}
