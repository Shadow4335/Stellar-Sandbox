/** The magnetar field guide's setup: its questions, its page, and how its buttons drive the Magnetar tab. */
import { mountMagnetarGuide, QUESTIONS } from "../magnetar/guide";
import { act, type Guide } from "./pill";

export const magnetarGuide: Guide = {
  pill: "#magnetar-pill",
  panel: "#magnetar-explainer",
  questions: QUESTIONS,
  mount: mountMagnetarGuide,
  wire(panel, root, shut) {
    const press = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!.click();
    const preset = (id: string) => press(`.presets [data-preset="${id}"]`);
    act(panel, "[data-preset]", (button) => preset(button.dataset.preset!), shut);
    act(panel, "[data-twist]", (button) => {
      const slider = root.querySelector<HTMLInputElement>("form [name=twist]")!;
      slider.value = button.dataset.twist!;
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    }, shut);
    // The figure's flare is the 2004 one, so it is set off on the star that had it.
    act(panel, "[data-quake]", () => {
      preset("1806");
      press("#magnetar-quake");
    }, shut);
  },
};
