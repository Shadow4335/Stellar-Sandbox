/** A gravastar cut through the middle: pick a part to read what it is. */
const PARTS = [
  { id: "core", name: "The core", text: "Empty space carrying an energy of its own, the kind that drives the universe's expansion. It pushes outwards, so nothing falls to a point." },
  { id: "shell", name: "The shell", text: "A thin, hard skin just outside where a black hole's horizon would be. Its own pressure and the core's push hold it up." },
  { id: "ring", name: "The light ring", text: "Light can circle here. It sets the size of the dark disk a distant eye sees, and it is the same for a black hole." },
  { id: "outside", name: "Outside", text: "Exactly the space round a black hole of the same mass. Orbits, disks and bending of light do not change." },
] as const;

export function mountAnatomy(root: HTMLElement) {
  root.innerHTML = `
    <svg class="plot" viewBox="0 0 400 230" role="group" aria-label="A cross-section: core, shell, light ring and the space outside">
      <g data-part="outside" tabindex="0" role="button" aria-label="Outside">
        <rect x="0" y="0" width="400" height="230" fill="transparent" />
        <text x="6" y="16" class="tag">outside</text>
      </g>
      <g data-part="ring" tabindex="0" role="button" aria-label="The light ring">
        <circle class="hit" cx="200" cy="115" r="105" /><circle class="death" cx="200" cy="115" r="105" />
        <text x="312" y="50" class="tag">light ring</text>
      </g>
      <g data-part="shell" tabindex="0" role="button" aria-label="The shell">
        <circle class="skin" cx="200" cy="115" r="76" />
        <text x="286" y="120" class="tag">shell</text>
      </g>
      <g data-part="core" tabindex="0" role="button" aria-label="The core">
        <circle class="core" cx="200" cy="115" r="70" />
        <text x="200" y="120" class="tag" text-anchor="middle">core</text>
      </g>
    </svg>
    <p class="verdict" aria-live="polite"></p>`;

  const groups = [...root.querySelectorAll<SVGGElement>("[data-part]")];
  const choose = (id: string) => {
    const part = PARTS.find((p) => p.id === id)!;
    groups.forEach((g) => g.classList.toggle("faded", g.dataset.part !== id));
    root.querySelector(".verdict")!.textContent = `${part.name}. ${part.text}`;
  };
  for (const group of groups) {
    group.addEventListener("click", () => choose(group.dataset.part!));
    group.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      choose(group.dataset.part!);
    });
  }
  choose("shell");
  groups.forEach((g) => g.classList.remove("faded"));
}
