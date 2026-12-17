/** The gravastar field guide's setup: its questions, its page, and how its buttons drive the Gravastar tab. */
import { mountGravastarGuide, QUESTIONS } from "../gravastar/guide";
import { act, type Guide } from "./pill";

export const gravastarGuide: Guide = {
  pill: "#gravastar-pill",
  panel: "#gravastar-explainer",
  questions: QUESTIONS,
  mount: mountGravastarGuide,
  wire(panel, root, shut) {
    const press = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!.click();
    act(panel, "[data-preset]", (button) => press(`.presets [data-preset="${button.dataset.preset}"]`), shut);
    act(panel, "[data-try]", (button) => {
      const { gap, share, strike } = JSON.parse(button.dataset.try!) as { gap: number; share: number; strike: boolean };
      for (const [name, value] of [["gap", Math.log10(gap)], ["share", share]] as const) {
        const slider = root.querySelector<HTMLInputElement>(`form [name=${name}]`)!;
        slider.value = String(value);
        slider.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (strike) press("#gravastar-strike");
    }, shut);
  },
};
