/** The explorer: a drawer of cards, one for each place, in the stead of a row of tabs. */
import "./explorer.css";

export function mountExplorer(show: (view: string) => void) {
  const button = document.querySelector<HTMLButtonElement>("#explore")!;
  const drawer = document.querySelector<HTMLDialogElement>("#explorer")!;
  const cards = [...drawer.querySelectorAll<HTMLButtonElement>("[data-go]")];
  const current = () => cards.find((card) => card.getAttribute("aria-current") === "page") ?? cards[0];

  function mark(view: string) {
    for (const card of cards) {
      if (card.dataset.go === view) card.setAttribute("aria-current", "page");
      else card.removeAttribute("aria-current");
    }
    button.dataset.view = view;
    button.querySelector("[data-here]")!.textContent = current().querySelector(".card-name")!.textContent;
  }

  const leaving = () => drawer.classList.contains("leaving");

  // Not every browser goes on drawing a dialog once it is shut, so this one stays open until it has slid away.
  function shut() {
    if (!drawer.open || leaving()) return;
    drawer.classList.add("leaving");
    button.setAttribute("aria-expanded", "false");
    Promise.all(drawer.getAnimations().map((motion) => motion.finished)).then(
      () => leaving() && drawer.close(),
      () => {}, // Turned back before it was gone.
    );
  }

  button.addEventListener("click", () => {
    if (drawer.open) {
      drawer.classList.remove("leaving");
      button.setAttribute("aria-expanded", "true");
      return;
    }
    drawer.classList.remove("leaving");
    drawer.showModal();
    button.setAttribute("aria-expanded", "true");
    current().focus({ preventScroll: true });
    current().scrollIntoView({ block: "center", behavior: "instant" });
  });
  // A browser may still shut it on its own.
  drawer.addEventListener("close", () => button.setAttribute("aria-expanded", "false"));
  drawer.addEventListener("cancel", (e) => {
    e.preventDefault();
    shut();
  });
  // The panel fills the dialog's box, so a click on the dialog itself landed on the shade beside it.
  drawer.addEventListener("click", (e) => {
    // While it leaves it still covers the page, so a press meant for its button arrives here.
    const at = button.getBoundingClientRect();
    if (leaving() && e.clientX >= at.left && e.clientX <= at.right && e.clientY >= at.top && e.clientY <= at.bottom) button.click();
    else if (e.target === drawer) shut();
  });
  drawer.querySelector("[data-shut]")!.addEventListener("click", shut);
  for (const card of cards) {
    card.addEventListener("click", () => {
      shut();
      show(card.dataset.go!);
    });
  }
  drawer.addEventListener("keydown", (e) => {
    // Keys pressed in here are not for the view behind: Escape must not also shut its field guide.
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      shut();
      return;
    }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    const at = cards.indexOf(document.activeElement as HTMLButtonElement);
    if (!step || at < 0) return;
    e.preventDefault();
    const next = cards[(at + step + cards.length) % cards.length];
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: "nearest" });
  });

  return { mark };
}
