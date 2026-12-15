/** The pulsar field guide's setup: its questions, its page, and how its buttons drive the Pulsar tab. */
import { mountPulsarGuide, QUESTIONS } from "../pulsar/guide";
import { act, type Guide } from "./pill";

export const pulsarGuide: Guide = {
  pill: "#pulsar-pill",
  panel: "#pulsar-explainer",
  questions: QUESTIONS,
  mount: mountPulsarGuide,
  wire(panel, root, shut) {
    const press = (selector: string, target: string) =>
      act(panel, selector, () => root.querySelector<HTMLButtonElement>(target)!.click(), shut);
    press("[data-listen]", "#pulsar-listen");
    press("[data-earth]", "#pulsar-earth");
    act(panel, "[data-preset]", (button) => root.querySelector<HTMLButtonElement>(`.presets [data-preset="${button.dataset.preset}"]`)!.click(), shut);
    // The angles from the lighthouse figure, set on the simulation's own sliders.
    act(panel, "[data-use]", () => {
      for (const name of ["tilt", "view"]) {
        const mine = panel.querySelector<HTMLInputElement>(`[name=${name}]`)!;
        const theirs = root.querySelector<HTMLInputElement>(`form [name=${name}]`)!;
        theirs.value = mine.value;
        theirs.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }, shut);
  },
};
