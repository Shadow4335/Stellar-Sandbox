import { init } from "vgpu";
import { mountExplainer } from "./explainer";
import { mountSim } from "./ui/sim";
import { mountSolar } from "./ui/solar";

type View = "sim" | "explainer" | "solar";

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
const explainer = document.querySelector<HTMLElement>("#explainer")!;
mountExplainer(explainer);

function show(name: View) {
  for (const tab of tabs) {
    const selected = tab.id === `tab-${name}`;
    tab.setAttribute("aria-selected", String(selected));
    document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = !selected;
  }
  history.replaceState(null, "", name === "sim" ? location.pathname : `#${name}`);
  void views.then(({ sim, solar }) => {
    const all = { sim, solar };
    // Stop the others first, so the camera is released before another view can ask for it.
    for (const [key, view] of Object.entries(all)) if (key !== name) view.setActive(false);
    if (name !== "explainer") all[name].setActive(true);
  });
}

explainer.querySelector("[data-open-sim]")!.addEventListener("click", (e) => {
  e.preventDefault();
  show("sim");
});
for (const tab of tabs) tab.addEventListener("click", () => show(tab.id.slice(4) as View));
show(location.hash === "#explainer" ? "explainer" : location.hash === "#solar" ? "solar" : "sim");
