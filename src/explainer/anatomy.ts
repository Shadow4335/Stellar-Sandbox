const PARTS = [
  { id: "disk", name: "Accretion disk", text: "Gas spiralling around the hole. Friction heats it until it glows. It is the only part of this picture that gives off light; the hole itself gives none." },
  { id: "isco", name: "Innermost stable orbit", text: "The closest you can circle without falling in or firing engines. Inside it, gas plunges, so the disk has an inner edge. Faster spin lets the edge sit closer." },
  { id: "photon", name: "Photon orbit", text: "Here light itself can circle the hole. The orbit is unstable: a nudge sends the light in or out. It paints the thin bright ring in the simulation." },
  { id: "ergo", name: "Ergosphere", text: "A region around a spinning hole where space is dragged so hard that nothing can stand still. In principle you can extract energy from it." },
  { id: "horizon", name: "Event horizon", text: "The point of no return. Not a surface you could touch: just the boundary beyond which every path leads inward." },
  { id: "singularity", name: "Singularity", text: "Where general relativity's equations break down. In a spinning hole it is a ring. What really happens there is unknown." },
];

export function mountAnatomy(root: HTMLElement) {
  // Side view, spin axis vertical. Radii are schematic, not to scale.
  root.innerHTML = `
    <svg viewBox="-200 -110 400 220" role="img" aria-label="Schematic cross-section of a spinning black hole">
      <g data-part="disk"><path d="M-190 0H-112M112 0H190" stroke="#ff8a4c" stroke-width="12" /></g>
      <g data-part="isco"><path d="M-112 -16V16M112 -16V16" stroke="#ffb072" stroke-width="4" /></g>
      <g data-part="photon"><circle r="84" fill="none" stroke="#f5f3ef" stroke-width="3" stroke-dasharray="2 7" /></g>
      <g data-part="ergo"><ellipse rx="66" ry="44" fill="#17343a" stroke="#8fd0cb" stroke-width="1.5" /></g>
      <g data-part="horizon"><circle r="44" fill="#000" stroke="#f5f3ef" stroke-width="2" /></g>
      <g data-part="singularity"><ellipse rx="16" ry="4" fill="none" stroke="#e8442c" stroke-width="3" /></g>
      <path d="M0 -104V-92M-5 -98L0 -106L5 -98" stroke="#9aa5ae" fill="none" />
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
  select("horizon");
}
