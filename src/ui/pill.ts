/** The floating pill on the black hole view, and the explainer panel that opens out of it. */
import { mountExplainer } from "../explainer";

/** Each question opens the panel at the section that answers it. */
const QUESTIONS = [
  ["halo", "Why does it have a halo?"],
  ["spaghetti", "Would you be spaghettified?"],
  ["light", "Can light orbit it?"],
  ["clocks", "Why do clocks slow down?"],
  ["film", "What did the film change?"],
  ["parts", "What are you looking at?"],
  ["white", "What is a white hole?"],
] as const;
const EVERY = 6000;

export function mountPill(root: HTMLElement) {
  const pill = root.querySelector<HTMLButtonElement>("#pill")!;
  const panel = root.querySelector<HTMLElement>("#explainer")!;
  const close = panel.querySelector<HTMLButtonElement>("[data-close]")!;
  const question = pill.querySelector("[data-question]")!;
  mountExplainer(panel.querySelector("[data-page]")!);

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
  const show = (button: string, choice: string) =>
    panel.querySelector(button)!.addEventListener("click", () => {
      const radio = root.querySelector<HTMLInputElement>(choice)!;
      radio.checked = true;
      radio.dispatchEvent(new Event("input", { bubbles: true }));
      // On a small screen the panel covers the view, so get out of the way.
      if (window.matchMedia("(max-width: 899px)").matches) shut();
    });
  show("[data-physics]", "[name=look][value=physics]");
  show("[data-white]", "[name=hole][value=white]");

  return { open };
}
