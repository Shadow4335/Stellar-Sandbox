import { init } from "vgpu";
import { mountMusic } from "./audio/music";
import { mountIntro } from "./intro/intro";
import { dress } from "./ui/dress";
import { mountPill } from "./ui/pill";
import { mountSim } from "./ui/sim";
import { mountSolar } from "./ui/solar";

type View = "sim" | "solar";

const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
// One graphics device, shared by both rendered views.
const gpu = init().catch((error) => {
  console.error(error);
  return null;
});
const views = gpu.then((device) => ({
  sim: mountSim(document.querySelector("#sim")!, device),
  solar: mountSolar(document.querySelector("#solar")!, device),
}));
// The explainer needs no graphics device, so it is ready even where the simulation is not.
const pill = mountPill(document.querySelector("#sim")!);
// After the pill, so the explainer's sliders exist.
dress();
mountMusic(document.querySelector("#music")!);

function show(name: View) {
  for (const tab of tabs) {
    const selected = tab.id === `tab-${name}`;
    tab.setAttribute("aria-selected", String(selected));
    document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = !selected;
  }
  history.replaceState(null, "", name === "sim" ? location.pathname : `#${name}`);
  void views.then(({ sim, solar }) => {
    const all = { sim, solar };
    // Stop the other first, so the camera is released before this view can ask for it.
    for (const [key, view] of Object.entries(all)) if (key !== name) view.setActive(false);
    all[name].setActive(true);
  });
}

for (const tab of tabs) tab.addEventListener("click", () => show(tab.id.slice(4) as View));
// A link to a view goes straight to it. The bare address opens with the intro, and no view draws until a
// door is chosen. Old links to the explainer tab open its panel.
const intro = document.querySelector<HTMLElement>("#intro")!;
const wantsExplainer = location.hash === "#explainer";
if (location.hash === "") mountIntro(intro, show);
else {
  intro.remove();
  show(location.hash === "#solar" ? "solar" : "sim");
}
if (wantsExplainer) pill.open();
