const PARTS = [
  { id: "star", name: "The star", text: "A neutron star: about 1.4 Suns squeezed into a ball 12 km across, the width of a city. Gravity at its surface is over 100 billion times Earth's." },
  { id: "spin", name: "Spin axis", text: "The line the star turns about. Real pulsars turn from about 700 times a second to once every several seconds." },
  { id: "magnet", name: "Magnetic axis", text: "The star's magnetic field is a dipole, like a bar magnet's, typically about a trillion times stronger than Earth's. Its axis is tilted from the spin axis, and that tilt is what makes the lighthouse." },
  { id: "caps", name: "Polar caps", text: "Where the open field lines meet the surface. Voltages of trillions of volts rip charged particles off the star here and fling them outward. The radio beam is made just above them." },
  { id: "closed", name: "Closed field lines", text: "Lines that leave one pole and return to the other. They trap hot plasma that turns with the star as if it were bolted to it." },
  { id: "open", name: "Open field lines", text: "Lines that reach past the light cylinder and never come back. Charged particles stream away along them: the pulsar wind." },
  { id: "cylinder", name: "Light cylinder", text: "The distance at which something turning with the star would have to move at the speed of light. Nothing can, so field lines that reach it stay open. Its radius is cP/2π: about 1,600 km for the Crab, 64,000 km for a pulsar turning every 1.3 seconds." },
  { id: "beam", name: "Radio beams", text: "Radio waves made a few hundred kilometres above each pole, sent out in a narrow hollow cone. When the cone sweeps over Earth, a telescope hears a pulse." },
];

const TILT = (30 * Math.PI) / 180;
const SIZE = 22;
/** A point at distance r (in star radii) and angle t from the magnetic axis, on the side `side`, in the drawing. */
function at(r: number, t: number, side: 1 | -1, pole: 1 | -1) {
  const along = r * Math.cos(t) * pole;
  const across = r * Math.sin(t) * side;
  // The magnetic axis leans TILT from vertical; screen y runs down.
  const x = along * Math.sin(TILT) + across * Math.cos(TILT);
  const y = -along * Math.cos(TILT) + across * Math.sin(TILT);
  return [x * SIZE, y * SIZE] as const;
}

/** A dipole field line r = L sin^2(t), drawn between two distances. */
function line(L: number, from: number, to: number, side: 1 | -1, pole: 1 | -1) {
  const points: string[] = [];
  const first = Math.asin(Math.sqrt(Math.min(from / L, 1)));
  const last = Math.asin(Math.sqrt(Math.min(to / L, 1)));
  for (let i = 0; i <= 40; i++) {
    const t = first + ((last - first) * i) / 40;
    const [x, y] = at(L * Math.sin(t) ** 2, t, side, pole);
    points.push(`${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join("");
}

export function mountAnatomy(root: HTMLElement) {
  // Side view, spin axis vertical. Distances are schematic: the light cylinder is far larger than this.
  const sides = [1, -1] as const;
  // Each loop leaves one pole, crosses the magnetic equator and returns by the other.
  const closed = [2.4, 3.8, 5.6].flatMap((L) =>
    sides.flatMap((side) => sides.map((pole) => `<path d="${line(L, 1, L, side, pole)}" />`)),
  );
  const open = [9, 15].flatMap((L) =>
    sides.flatMap((side) => sides.map((pole) => `<path d="${line(L, 1, 7.4, side, pole)}" />`)),
  );
  const beam = sides
    .map((pole) => {
      const [ax, ay] = at(2, 0, 1, pole);
      const [bx, by] = at(7.6, 0.34, 1, pole);
      const [cx, cy] = at(7.6, 0.34, -1, pole);
      return `<path d="M${ax} ${ay}L${bx} ${by}L${cx} ${cy}Z" />`;
    })
    .join("");
  const [mx, my] = at(8, 0, 1, 1);
  const [nx, ny] = at(8, 0, 1, -1);
  const [ex, ey] = at(1.28, 0.1, 1, 1);
  const [fx, fy] = at(1.28, 0.1, 1, -1);
  root.innerHTML = `
    <svg class="plot" viewBox="-200 -165 400 330" role="img" aria-label="Schematic side view of a pulsar: a star with a tilted magnetic axis, its field lines, two radio beams and the light cylinder">
      <g data-part="cylinder"><path d="M-170 -160V160M170 -160V160" class="dash" /><text x="164" y="-150" class="tag" text-anchor="end">light cylinder</text></g>
      <g data-part="beam" class="beam">${beam}</g>
      <g data-part="open" class="open">${open.join("")}</g>
      <g data-part="closed" class="closed">${closed.join("")}</g>
      <g data-part="spin"><path d="M0 -158V160" class="axis" /><path d="M-5 -150L0 -160L5 -150" class="axis" /></g>
      <g data-part="magnet"><path d="M${nx} ${ny}L${mx} ${my}" class="axis magnetic" /></g>
      <g data-part="star"><circle r="${SIZE}" class="star" /></g>
      <g data-part="caps"><circle cx="${ex}" cy="${ey}" r="5" class="cap" /><circle cx="${fx}" cy="${fy}" r="5" class="cap" /></g>
    </svg>
    <div class="row">${PARTS.map((p) => `<button type="button" data-select="${p.id}">${p.name}</button>`).join("")}</div>
    <p class="verdict" aria-live="polite"></p>`;

  const select = (id: string) => {
    for (const g of root.querySelectorAll<SVGGElement>("[data-part]")) g.classList.toggle("faded", g.dataset.part !== id);
    for (const b of root.querySelectorAll<HTMLButtonElement>("[data-select]"))
      b.setAttribute("aria-pressed", String(b.dataset.select === id));
    root.querySelector(".verdict")!.textContent = PARTS.find((p) => p.id === id)!.text;
  };
  root.addEventListener("click", (e) => {
    const el = (e.target as Element).closest<HTMLElement>("[data-part], [data-select]");
    if (el) select(el.dataset.part ?? el.dataset.select!);
  });
  select("star");
}
