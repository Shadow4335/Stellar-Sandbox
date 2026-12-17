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

  button.addEventListener("click", () => {
    drawer.showModal();
    button.setAttribute("aria-expanded", "true");
    current().focus({ preventScroll: true });
    current().scrollIntoView({ block: "center", behavior: "instant" });
  });
  drawer.addEventListener("close", () => button.setAttribute("aria-expanded", "false"));
  // The panel fills the dialog's box, so a click on the dialog itself landed on the shade beside it.
  drawer.addEventListener("click", (e) => {
    if (e.target === drawer) drawer.close();
  });
  drawer.querySelector("[data-shut]")!.addEventListener("click", () => drawer.close());
  for (const card of cards) {
    card.addEventListener("click", () => {
      drawer.close();
      show(card.dataset.go!);
    });
  }
  drawer.addEventListener("keydown", (e) => {
    // Keys pressed in here are not for the view behind: Escape must not also shut its field guide.
    e.stopPropagation();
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
