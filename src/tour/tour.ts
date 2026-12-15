/**
 * The first flight round a view: a lens of light travels from one control to the next, a moon riding
 * its rim, with a card saying what each is for.
 */
import "./tour.css";
import { remember, seen, type Tour } from "./memory";
import { place, type Rect } from "./place";
import { STOPS, type Stop } from "./stops";

const PADDING = 8;

/** An element's box. A group that takes no box of its own, as on a phone, is the box round its children. */
function boxOf(element: Element | null): DOMRect | null {
  if (!element) return null;
  const box = element.getBoundingClientRect();
  if (box.width > 0 && box.height > 0) return box;
  if (getComputedStyle(element).display !== "contents") return null;
  const parts = [...element.children].map(boxOf).filter((b): b is DOMRect => b !== null);
  if (!parts.length) return null;
  const left = Math.min(...parts.map((b) => b.left)), top = Math.min(...parts.map((b) => b.top));
  return new DOMRect(left, top, Math.max(...parts.map((b) => b.right)) - left, Math.max(...parts.map((b) => b.bottom)) - top);
}

/** The part of the screen a stop is about, or null if none of it is there to see. */
function spot(stop: Stop): Rect | null {
  for (const selector of stop.at ?? []) {
    if (selector === "view") {
      const side = Math.min(innerWidth, innerHeight) * 0.44;
      return { x: (innerWidth - side) / 2, y: (innerHeight - side) / 2, width: side, height: side };
    }
    const box = boxOf(document.querySelector(selector));
    if (box) {
      return { x: box.x - PADDING, y: box.y - PADDING, width: box.width + 2 * PADDING, height: box.height + 2 * PADDING };
    }
  }
  return null;
}

export function mountTour(replay: HTMLButtonElement) {
  let current: Tour = "sim";
  let close: (() => void) | null = null;
  let waiting = 0;

  function run(tour: Tour) {
    close?.();
    const stops = STOPS[tour];
    const behind = [...document.querySelectorAll<HTMLElement>("header, main")];
    const form = document.querySelector<HTMLFormElement>(tour === "sim" ? "#controls" : `#${tour} form`)!;
    // A folded console has nothing to show.
    if (form.classList.contains("folded")) form.querySelector<HTMLButtonElement>(".fold")!.click();

    const root = document.createElement("div");
    root.className = `tour ${tour}`;
    root.innerHTML = `<svg class="tour-path" aria-hidden="true"><path pathLength="1"/></svg>
      <div class="tour-lens" aria-hidden="true"><i></i></div>
      <section class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" tabindex="-1">
        <p class="tour-count"></p>
        <h2 id="tour-title"></h2>
        <p class="tour-text"></p>
        <ol class="tour-trail" aria-hidden="true">${"<li></li>".repeat(stops.length)}</ol>
        <div class="tour-buttons">
          <button type="button" data-skip>Skip</button>
          <button type="button" data-back>Back</button>
          <button type="button" data-next></button>
        </div>
      </section>`;
    document.body.append(root);
    for (const element of behind) element.inert = true;

    const lens = root.querySelector<HTMLElement>(".tour-lens")!;
    const card = root.querySelector<HTMLElement>(".tour-card")!;
    const path = root.querySelector("path")!;
    const title = card.querySelector("h2")!;
    const next = card.querySelector<HTMLButtonElement>("[data-next]")!;
    const back = card.querySelector<HTMLButtonElement>("[data-back]")!;
    let index = 0;

    function arrange() {
      const target = spot(stops[index]);
      const size = { width: card.offsetWidth, height: card.offsetHeight };
      const at = place(target, size, { width: innerWidth, height: innerHeight });
      card.style.translate = `${at.x}px ${at.y}px`;
      // With nothing to light, the lens closes to a point behind the card.
      const light = target ?? { x: innerWidth / 2, y: innerHeight / 2, width: 0, height: 0 };
      Object.assign(lens.style, {
        left: `${light.x}px`,
        top: `${light.y}px`,
        width: `${light.width}px`,
        height: `${light.height}px`,
        borderRadius: stops[index].at?.[0] === "view" ? "50%" : `${Math.min(light.height / 2, 30)}px`,
      });
      lens.classList.toggle("dark", !target);
      // The flight path: an arc from the card to what it speaks of.
      const from = { x: at.x + size.width / 2, y: at.y + size.height / 2 };
      const to = { x: light.x + light.width / 2, y: light.y + light.height / 2 };
      const bend = { x: (from.x + to.x) / 2 + (to.y - from.y) * 0.25, y: (from.y + to.y) / 2 - (to.x - from.x) * 0.25 };
      path.setAttribute("d", target ? `M${from.x} ${from.y}Q${bend.x} ${bend.y} ${to.x} ${to.y}` : "");
    }

    function show(to: number) {
      index = to;
      const stop = stops[index];
      card.querySelector(".tour-count")!.textContent = `${index + 1} of ${stops.length}`;
      title.textContent = stop.title;
      card.querySelector(".tour-text")!.textContent = stop.text;
      card.querySelectorAll("li").forEach((dot, i) => dot.classList.toggle("on", i <= index));
      back.disabled = index === 0;
      next.textContent = index === stops.length - 1 ? "Take the controls" : index === 0 ? "Begin" : "Next";
      // Replays the card's words arriving and the path being drawn.
      for (const element of [card, path]) {
        element.classList.remove("fresh");
        void element.getBoundingClientRect();
        element.classList.add("fresh");
      }
      arrange();
      next.focus({ preventScroll: true });
    }

    const step = (by: number) => {
      if (index + by >= stops.length) return finish();
      show(Math.max(0, index + by));
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
      else if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    const end = () => {
      removeEventListener("keydown", onKey, true);
      removeEventListener("resize", arrange);
      for (const element of behind) element.inert = false;
      root.remove();
      close = null;
    };
    function finish() {
      remember(localStorage, tour);
      end();
      replay.focus({ preventScroll: true });
    }
    close = end;

    card.querySelector("[data-skip]")!.addEventListener("click", finish);
    back.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    addEventListener("keydown", onKey, true);
    addEventListener("resize", arrange);
    show(0);
  }

  replay.addEventListener("click", () => run(current));

  return {
    /** A view has come up. Shows its tour if this browser has not had it, once the intro is gone. */
    offer(tour: Tour) {
      current = tour;
      window.clearInterval(waiting);
      close?.();
      if (seen(localStorage, tour)) return;
      waiting = window.setInterval(() => {
        const panel = document.getElementById(tour)!;
        if (document.querySelector("#intro") || panel.hidden) return;
        window.clearInterval(waiting);
        run(tour);
      }, 400);
    },
  };
}
