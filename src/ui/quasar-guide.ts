/** The quasar field guide's setup: its questions, its page, and how its buttons drive the Quasar tab. */
import { mountQuasarGuide, QUESTIONS } from "../quasar/guide";
import { act, type Guide } from "./pill";

export const quasarGuide: Guide = {
  pill: "#quasar-pill",
  panel: "#quasar-explainer",
  questions: QUESTIONS,
  mount: mountQuasarGuide,
  wire(panel, root, shut) {
    const slide = (name: string, value: string) => {
      const slider = root.querySelector<HTMLInputElement>(`form [name=${name}]`)!;
      slider.value = value;
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const preset = (id: string) => root.querySelector<HTMLButtonElement>(`.presets [data-preset="${id}"]`)!.click();
    act(panel, "[data-preset]", (button) => preset(button.dataset.preset!), shut);
    // The ladder of sizes is drawn for 3C 273.
    act(panel, "[data-zoom]", (button) => {
      preset("3c273");
      slide("zoom", button.dataset.zoom!);
    }, shut);
    act(panel, "[data-angle]:not([data-jet])", (button) => slide("angle", button.dataset.angle!), shut);
    act(panel, "[data-jet]", (button) => {
      slide("speed", button.dataset.jet!);
      slide("angle", button.dataset.angle!);
    }, shut);
  },
};
