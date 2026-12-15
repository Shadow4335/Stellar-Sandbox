/** The floating pill on a view, and the explainer panel that opens out of it. */
import { mountExplainer } from "../explainer";

/** What a view's field guide is made of. Each question opens the panel at the section that answers it. */
export interface Guide {
  pill: string;
  panel: string;
  questions: readonly (readonly [topic: string, text: string])[];
  /** Fills the panel's page. */
  mount(page: HTMLElement): void;
  /** Connects the panel's buttons to the view. `shut` closes the panel. */
  wire?(panel: HTMLElement, root: HTMLElement, shut: () => void): void;
}

/** A button in the panel that drives the view, then clears the way on a small screen, where the panel covers it. */
export function act(panel: HTMLElement, selector: string, run: (button: HTMLElement) => void, shut: () => void) {
  for (const button of panel.querySelectorAll<HTMLElement>(selector)) {
    button.addEventListener("click", () => {
      run(button);
      if (window.matchMedia("(max-width: 899px)").matches) shut();
    });
  }
}

const BLACK_HOLE: Guide = {
  pill: "#pill",
  panel: "#explainer",
  questions: [
    ["halo", "Why does it have a halo?"],
    ["spaghetti", "Would you be spaghettified?"],
    ["light", "Can light orbit it?"],
    ["clocks", "Why do clocks slow down?"],
    ["film", "What did the film change?"],
    ["parts", "What are you looking at?"],
    ["white", "What is a white hole?"],
  ],
  mount: mountExplainer,
  wire(panel, root, shut) {
    const choose = (button: string, choice: string) =>
      act(panel, button, () => {
        const radio = root.querySelector<HTMLInputElement>(choice)!;
        radio.checked = true;
        radio.dispatchEvent(new Event("input", { bubbles: true }));
      }, shut);
    choose("[data-physics]", "[name=look][value=physics]");
    choose("[data-white]", "[name=hole][value=white]");
  },
};

const EVERY = 6000;

export function mountPill(root: HTMLElement, guide: Guide = BLACK_HOLE) {
  const QUESTIONS = guide.questions;
  const pill = root.querySelector<HTMLButtonElement>(guide.pill)!;
  const panel = root.querySelector<HTMLElement>(guide.panel)!;
  const close = panel.querySelector<HTMLButtonElement>("[data-close]")!;
  const question = pill.querySelector("[data-question]")!;
  guide.mount(panel.querySelector("[data-page]")!);
  const total = pill.querySelector("[data-total]");
  if (total) total.textContent = String(QUESTIONS.length).padStart(2, "0");

  let index = 0;
  const ask = () => {
    // A fresh element replays the little entrance animation.
    const next = question.cloneNode() as Element;
    next.textContent = QUESTIONS[index][1];
    pill.querySelector("[data-question]")!.replaceWith(next);
    pill.querySelector("[data-count]")!.textContent = String(index + 1).padStart(2, "0");
  };
  ask();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  setInterval(() => {
    // Never change the question under someone who is about to press it.
    if (still.matches || pill.hidden || pill.matches(":hover, :focus-visible")) return;
    index = (index + 1) % QUESTIONS.length;
    ask();
  }, EVERY);

  function set(open: boolean) {
    panel.hidden = !open;
    pill.hidden = open;
    pill.setAttribute("aria-expanded", String(open));
    root.classList.toggle("reading", open);
  }

  function open(topic?: string) {
    set(true);
    const section = topic && panel.querySelector(`[data-topic="${topic}"]`);
    if (section) section.scrollIntoView({ block: "start" });
    else panel.scrollTop = 0;
    close.focus({ preventScroll: true });
  }

  const shut = () => {
    set(false);
    pill.focus();
  };

  pill.addEventListener("click", () => open(QUESTIONS[index][0]));
  close.addEventListener("click", shut);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden && !root.hidden) shut();
  });
  guide.wire?.(panel, root, shut);

  return { open };
}
