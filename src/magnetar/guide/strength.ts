/** Magnetic fields from the Earth's to a magnetar's, on a scale where each step is ten times the last. */
import { fieldStrength } from "../../pulsar/physics";
import { scientific } from "../../pulsar/readout";
import { QUANTUM_FIELD } from "../physics";
import { PRESETS } from "../presets";

export interface Strength { id: string; name: string; gauss: number; text: string }

export function strengths(): Strength[] {
  return [
    { id: "earth", name: "The Earth", gauss: 0.5, text: "Enough to turn a compass needle." },
    { id: "fridge", name: "A fridge magnet", gauss: 100, text: "Holds a sheet of paper to a steel door." },
    { id: "mri", name: "A hospital MRI scanner", gauss: 3e4, text: "Strong enough to drag an oxygen cylinder across the room, which is why nothing steel goes near it." },
    { id: "lab", name: "The strongest made in a lab", gauss: 1.2e7, text: "Reached in 2018 for a few millionths of a second. The coil that made it was destroyed." },
    { id: "dwarf", name: "A magnetic white dwarf", gauss: 5e8, text: "The dead core of a Sun-like star, at the strong end of what they reach." },
    { id: "pulsar", name: "An ordinary pulsar", gauss: 1e12, text: "A neutron star like the ones in the Pulsar tab. Already a hundred thousand times anything made on Earth." },
    { id: "quantum", name: "The quantum limit", gauss: QUANTUM_FIELD, text: "Above this, an electron circling in the field carries more energy than its own mass. Theory says empty space itself then bends light differently depending on how it is polarised." },
    { id: "magnetar", name: "The magnetar SGR 1806−20", gauss: fieldStrength(PRESETS[0]), text: "A field this strong stretches atoms into thin needles. Even the quantum limit is far behind." },
  ];
}

export function mountStrength(root: HTMLElement) {
  const list = strengths();
  const low = -1, high = 16;
  const x = (gauss: number) => ((Math.log10(gauss) - low) / (high - low)) * 400;
  const row = 30, bottom = list.length * row;
  root.innerHTML = `
    <svg class="plot" viewBox="0 0 400 ${bottom + 20}" role="group" aria-label="Magnetic field strengths, on a scale where each step is ten times the last">
      <path class="grid" d="${[0, 4, 8, 12, 16].map((e) => `M${x(10 ** e).toFixed(1)} 0V${bottom}`).join("")}" />
      ${[[0, "1 gauss"], [4, "10⁴"], [8, "10⁸"], [12, "10¹²"], [16, "10¹⁶"]].map(([e, name]) =>
        `<text x="${x(10 ** Number(e)).toFixed(1)}" y="${bottom + 14}" class="tag" text-anchor="middle">${name}</text>`).join("")}
      ${list.map((s, i) => {
        const y = i * row, end = x(s.gauss);
        return `<g data-part="${s.id}" tabindex="0" role="button" aria-label="${s.name}">
          <rect x="0" y="${y}" width="400" height="${row}" fill="transparent" />
          <text x="0" y="${y + 12}" class="tag">${s.name}</text>
          <path class="trace" d="M0 ${y + 21}H${end.toFixed(1)}" />
          <circle class="dot" cx="${end.toFixed(1)}" cy="${y + 21}" r="3.5" />
        </g>`;
      }).join("")}
    </svg>
    <p class="verdict" aria-live="polite"></p>`;

  const groups = [...root.querySelectorAll<SVGGElement>("[data-part]")];
  const choose = (id: string) => {
    const s = list.find((p) => p.id === id)!;
    groups.forEach((g) => g.classList.toggle("faded", g.dataset.part !== id));
    root.querySelector(".verdict")!.textContent = `${scientific(s.gauss)} gauss. ${s.text}`;
  };
  for (const group of groups) {
    group.addEventListener("click", () => choose(group.dataset.part!));
    group.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      choose(group.dataset.part!);
    });
  }
  choose("magnetar");
  groups.forEach((g) => g.classList.remove("faded"));
}
