import { mountExplainer } from "./explainer";
import { mountSim } from "./ui/sim";

const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
const sim = mountSim(document.querySelector("#sim")!);
const explainer = document.querySelector<HTMLElement>("#explainer")!;
mountExplainer(explainer);

function show(name: "sim" | "explainer") {
  for (const tab of tabs) {
    const selected = tab.id === `tab-${name}`;
    tab.setAttribute("aria-selected", String(selected));
    document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = !selected;
  }
  history.replaceState(null, "", name === "sim" ? location.pathname : "#explainer");
  void sim.then((s) => s.setActive(name === "sim"));
}

explainer.querySelector("[data-open-sim]")!.addEventListener("click", (e) => {
  e.preventDefault();
  show("sim");
});
for (const tab of tabs) tab.addEventListener("click", () => show(tab.id === "tab-sim" ? "sim" : "explainer"));
show(location.hash === "#explainer" ? "explainer" : "sim");
