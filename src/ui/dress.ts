/** Presentation only: what CSS cannot do by itself. */
export function dress() {
  // How far along each slider is, for the filled part of its track.
  const fill = (input: HTMLInputElement) => {
    const min = Number(input.min || 0), max = Number(input.max || 100);
    input.style.setProperty("--fill", `${((Number(input.value) - min) / (max - min)) * 100}%`);
  };
  const fillAll = () => document.querySelectorAll<HTMLInputElement>("input[type=range]").forEach(fill);
  document.addEventListener("input", (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === "range") fill(e.target);
  });
  // The ray diagram's buttons move its slider without an input event.
  document.addEventListener("click", () => requestAnimationFrame(fillAll));
  fillAll();

  // Either dock folds down to a single tab, to leave the whole view to the sky.
  for (const fold of document.querySelectorAll<HTMLButtonElement>(".fold")) {
    fold.addEventListener("click", () => {
      const open = !fold.form!.classList.toggle("folded");
      fold.setAttribute("aria-expanded", String(open));
      fold.textContent = open ? "Hide controls" : "Show controls";
    });
  }

  // On a phone the dock shows only its main buttons until asked for more.
  const more = document.querySelector<HTMLButtonElement>("#controls .more")!;
  more.addEventListener("click", () => {
    const open = more.getAttribute("aria-expanded") !== "true";
    more.setAttribute("aria-expanded", String(open));
    more.textContent = open ? "Less" : "More";
  });

  // The caption rises in when its words change.
  const caption = document.querySelector<HTMLElement>("#caption")!;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let said = "";
  new MutationObserver(() => {
    if (caption.textContent === said) return;
    said = caption.textContent!;
    if (!still.matches) caption.animate([{ opacity: 0, translate: "0 10px" }, {}], { duration: 500, easing: "ease-out" });
  }).observe(caption, { childList: true });
}
