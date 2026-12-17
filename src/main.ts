import { init } from "vgpu";
import { mountMusic } from "./audio/music";
import { mountIntro } from "./intro/intro";
import { fetchMaps } from "./solar/maps";
import { mountTour } from "./tour/tour";
import { dress } from "./ui/dress";
import { mountPill } from "./ui/pill";
import { gravastarGuide } from "./ui/gravastar-guide";
import { magnetarGuide } from "./ui/magnetar-guide";
import { pulsarGuide } from "./ui/pulsar-guide";
import { quasarGuide } from "./ui/quasar-guide";
import { mountGravastar } from "./ui/gravastar";
import { mountMagnetar } from "./ui/magnetar";
import { mountSim, type Sim } from "./ui/sim";
import { mountPulsar } from "./ui/pulsar";
import { mountQuasar } from "./ui/quasar";
import { mountSolar } from "./ui/solar";

type View = "sim" | "solar" | "pulsar" | "quasar" | "magnetar" | "gravastar";

const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
// One graphics device, shared by the rendered views.
const gpu = init().catch((error) => {
  console.error(error);
  return null;
});
// A view is set up the first time it is wanted, so that a link to one does not build the other.
const views: Partial<Record<View, Sim>> = {};
const view = (name: View, device: Awaited<typeof gpu>) =>
  (views[name] ??= { sim: mountSim, solar: mountSolar, pulsar: mountPulsar, quasar: mountQuasar, magnetar: mountMagnetar, gravastar: mountGravastar }[name](document.querySelector(`#${name}`)!, device));
// The planet maps are the heaviest download here, so they start as soon as they look likely to be wanted.
const preloadMaps = () => {
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (navigator.gpu && !saving) void fetchMaps().catch(() => {});
};
for (const type of ["pointerenter", "pointerdown", "focus"]) {
  document.querySelector("#tab-solar")!.addEventListener(type, preloadMaps);
}
// The explainer needs no graphics device, so it is ready even where the simulation is not.
const pill = mountPill(document.querySelector("#sim")!);
mountPill(document.querySelector("#pulsar")!, pulsarGuide);
mountPill(document.querySelector("#quasar")!, quasarGuide);
mountPill(document.querySelector("#magnetar")!, magnetarGuide);
mountPill(document.querySelector("#gravastar")!, gravastarGuide);
// After the pills, so the explainers' sliders exist.
dress();
mountMusic(document.querySelector("#music")!);
const tour = mountTour(document.querySelector("#tour-button")!);

function show(name: View) {
  for (const tab of tabs) {
    const selected = tab.id === `tab-${name}`;
    tab.setAttribute("aria-selected", String(selected));
    document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = !selected;
  }
  history.replaceState(null, "", name === "sim" ? location.pathname : `#${name}`);
  void gpu.then((device) => {
    // Stop the other first, so the camera is released before this view can ask for it.
    for (const [key, other] of Object.entries(views)) if (key !== name) other.setActive(false);
    view(name, device).setActive(true);
    tour.offer(name);
  });
}

for (const tab of tabs) tab.addEventListener("click", () => show(tab.id.slice(4) as View));
// A link to a view goes straight to it. The bare address opens with the intro, and no view draws until a
// door is chosen. Old links to the explainer tab open its panel.
const intro = document.querySelector<HTMLElement>("#intro")!;
const wantsExplainer = location.hash === "#explainer";
if (location.hash === "") {
  mountIntro(intro, show);
  // While the intro plays, build the black hole and fetch the maps, so that either door opens at once.
  void gpu.then((device) => view("sim", device));
  window.addEventListener("load", preloadMaps);
} else {
  intro.remove();
  if (location.hash === "#solar") preloadMaps();
  const linked = (["solar", "pulsar", "quasar", "magnetar", "gravastar"] as const).find((name) => location.hash === `#${name}`);
  show(linked ?? "sim");
}
if (wantsExplainer) pill.open();
