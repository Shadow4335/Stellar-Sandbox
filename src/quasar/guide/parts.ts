/** A ladder of sizes, from the horizon to the ends of the jets, for the quasar 3C 273. */
import { horizonRadius } from "../../physics/kerr";
import { zoomRange } from "../camera";
import { broadLineRadius, DISK_OUTER, gravitationalRadius, LIGHT_DAY, LIGHT_YEAR, luminosity, torusRadius } from "../physics";
import { PRESETS } from "../presets";
import { distance } from "../readout";

export interface Part {
  id: string;
  name: string;
  /** Radius, or for the jets length, in centimetres. */
  length: number;
  /** Where the zoom slider shows it, 0 to 1. The yardsticks have none. */
  zoom?: number;
  text: string;
}

export function parts(): Part[] {
  const q = PRESETS[0];
  const rg = gravitationalRadius(q.mass);
  const [near, far] = zoomRange(q);
  // The share of the slider that puts a distance, in gravitational radii, at the camera.
  const at = (radii: number) => Math.min(Math.max((Math.log10(radii) - near) / (far - near), 0), 1);
  const power = luminosity(q);
  const clouds = broadLineRadius(power);
  const torus = torusRadius(power);
  const galaxy = 60_000 * LIGHT_YEAR;
  const jets = q.jetLength * LIGHT_YEAR;
  return [
    { id: "hole", name: "Black hole", length: horizonRadius(q.spin) * rg, zoom: at(25),
      text: "The horizon of a hole with the mass of 890 million Suns. Nothing that crosses it comes back. The dark disk you see is larger than the horizon, because light passing close is captured too." },
    { id: "neptune", name: "Neptune's orbit, to compare", length: 4.16 * (LIGHT_DAY / 24),
      text: "The furthest planet of our Solar System. The black hole's horizon would fit inside its orbit." },
    { id: "disk", name: "Accretion disk", length: DISK_OUTER * rg, zoom: at(320),
      text: "Gas spiralling in. Friction heats it to tens of thousands of degrees, and this thin disk shines more brightly than all the stars of the galaxy round it. It really reaches further than is drawn here." },
    { id: "clouds", name: "Gas clouds", length: clouds, zoom: at((clouds / rg) * 3),
      text: "Clouds lit by the disk, orbiting at thousands of kilometres a second. Their motion widens the lines in the quasar's spectrum, which is why they are called the broad-line region." },
    { id: "torus", name: "Dust torus", length: torus, zoom: at((torus / rg) * 9),
      text: "A thick ring of dusty clumps, starting where it is cool enough for dust to survive. Seen from the side, it hides everything inside it." },
    { id: "galaxy", name: "Host galaxy", length: galaxy, zoom: at((galaxy / rg) * 1.4),
      text: "The whole galaxy of stars the quasar sits in. From Earth, the core is so bright that the galaxy is hard to see at all." },
    { id: "jets", name: "Jets and lobes", length: jets, zoom: 0.97,
      text: "Two beams of magnetised particles moving close to the speed of light, ending in broad lobes far outside the galaxy." },
  ];
}

export function mountParts(root: HTMLElement) {
  const list = parts();
  // A logarithmic axis from about a quarter of a light-hour to a million light-years.
  const low = Math.log10(LIGHT_DAY / 100), high = Math.log10(1e6 * LIGHT_YEAR);
  const x = (cm: number) => ((Math.log10(cm) - low) / (high - low)) * 400;
  const marks = ([[LIGHT_DAY, "1 light-day"], [LIGHT_YEAR, "1 light-year"], [1000 * LIGHT_YEAR, "1,000"], [1e5 * LIGHT_YEAR, "100,000"]] as const);
  const row = 34;
  const bottom = list.length * row;
  root.innerHTML = `
    <svg class="plot" viewBox="0 0 400 ${bottom + 20}" role="group" aria-label="Sizes of the parts of the quasar 3C 273, on a scale where each step is ten times the last">
      <path class="grid" d="${marks.map(([cm]) => `M${x(cm).toFixed(1)} 0V${bottom}`).join("")}" />
      ${marks.map(([cm, name]) => `<text x="${x(cm).toFixed(1)}" y="${bottom + 14}" class="tag" text-anchor="middle">${name}</text>`).join("")}
      ${list.map((p, i) => {
        const y = i * row, end = x(p.length);
        return `<g data-part="${p.id}" tabindex="0" role="button" aria-label="${p.name}, ${distance(p.length)}">
          <rect x="0" y="${y}" width="400" height="${row}" fill="transparent" />
          <text x="0" y="${y + 13}" class="tag">${p.name}, ${distance(p.length)}</text>
          <path class="${p.zoom === undefined ? "dash" : "trace"}" d="M0 ${y + 23}H${end.toFixed(1)}" />
          <circle class="dot" cx="${end.toFixed(1)}" cy="${y + 23}" r="3.5" />
        </g>`;
      }).join("")}
    </svg>
    <p class="verdict" aria-live="polite"></p>
    <p><button type="button" data-zoom hidden>Fly there</button></p>`;

  const groups = [...root.querySelectorAll<SVGGElement>("[data-part]")];
  const fly = root.querySelector<HTMLButtonElement>("[data-zoom]")!;
  const choose = (id: string) => {
    const part = list.find((p) => p.id === id)!;
    groups.forEach((g) => g.classList.toggle("faded", g.dataset.part !== id));
    root.querySelector(".verdict")!.textContent = part.text;
    fly.hidden = part.zoom === undefined;
    fly.dataset.zoom = String(part.zoom ?? "");
  };
  for (const group of groups) {
    group.addEventListener("click", () => choose(group.dataset.part!));
    group.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      choose(group.dataset.part!);
    });
  }
  choose("hole");
  groups.forEach((g) => g.classList.remove("faded"));
}
