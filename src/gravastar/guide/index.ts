/** The gravastar field guide: the page that opens from the pill on the Gravastar tab. */
import { PRESETS } from "../presets";
import { mountAnatomy } from "./anatomy";
import { mountClocks } from "./clocks-figure";
import { mountEcho } from "./echo-figure";
import { mountHold } from "./hold-figure";

/** Each question opens the page at the section that answers it. */
export const QUESTIONS = [
  ["what", "What is a gravastar?"],
  ["why", "Why would anyone propose one?"],
  ["hold", "What stops it collapsing?"],
  ["look", "Why does it pass for a black hole?"],
  ["echo", "What would give it away?"],
  ["seen", "Has anyone looked for one?"],
  ["real", "Is it real?"],
] as const;

const FACTS: [string, string][] = [
  ["The name", "Short for gravitational vacuum condensate star. Pawel Mazur and Emil Mottola proposed it in 2001."],
  ["No bottom", "A black hole's centre is a singularity, where the theory breaks down. A gravastar's centre is calm, empty space."],
  ["A limit it gets round", "Ordinary stars cannot be smaller than 9/8 of the horizon radius without collapsing. Buchdahl proved it in 1959. A gravastar breaks his assumptions, so it can."],
  ["Still a puzzle", "Nobody knows how one would form. That is the largest gap in the idea."],
];

const shown = PRESETS.map(
  (p) => `<dt>${p.name}</dt>
    <dd>${p.note} <button type="button" data-preset="${p.id}">Show it as a gravastar</button></dd>`,
).join("");

export const PAGE = `
<article>
  <h2>How a <em>gravastar</em> would work</h2>
  <p>A black hole is what general relativity says is left when a heavy star's core collapses without limit. A gravastar
    is a proposed alternative: the collapse stops just short, and what remains looks almost the same from outside. It is a
    hypothesis. None has ever been observed.</p>

  <section data-topic="what"><h2>What <em>is</em> it?</h2>
    <p>Pick a part.</p>
    <div id="gravastar-anatomy"></div></section>

  <section data-topic="why"><h2>Why would anyone <em>propose</em> one?</h2>
    <p>A black hole brings two troubles. At its centre the equations give infinite density. And its horizon swallows
      information in a way that quantum theory does not allow. Mazur and Mottola asked whether, near where a horizon would
      form, spacetime might change state, as water freezes, leaving a core of vacuum energy inside a shell. Then there is
      no singularity and no horizon.</p>
    <p>Clocks show the difference.</p>
    <div id="gravastar-clocks"></div></section>

  <section data-topic="hold"><h2>What stops it <em>collapsing</em>?</h2>
    <p>The core's vacuum energy pushes outwards. The shell is squeezed between that push and gravity. General relativity
      fixes what the shell's density and pressure must then be.</p>
    <div id="gravastar-hold"></div>
    <p>The closer the shell sits to the horizon radius, the more extreme it must be. Balance is also not enough: a shell
      has to settle back when knocked. In the simulation's readout, very tight shells fail that test for every speed of
      sound below light's.</p></section>

  <section data-topic="look"><h2>Why does it pass for a <em>black hole</em>?</h2>
    <p>Outside the shell, space is the same, so a disk of gas orbits and glows the same way. Light that would have
      fallen into a black hole now ends on the shell, which is so deep in gravity that almost none of its own light gets
      out. From far away both show a dark disk of the same size, unless the shell is larger than the light ring.</p></section>

  <section data-topic="echo"><h2>What would give it <em>away</em>?</h2>
    <p>Gravitational waves. A struck black hole rings and falls silent, because what goes in never returns. A gravastar
      lets the wave cross its centre and come back out, again and again, as fainter echoes. The wait depends on how close
      the shell sits to the horizon radius, and on how much mass it holds.</p>
    <div id="gravastar-echo"></div></section>

  <section data-topic="seen"><h2>Has anyone <em>looked</em> for one?</h2>
    <p>Yes, in two ways. Searches of the gravitational waves from merging pairs have found no convincing echoes. A claim
      of echoes made in 2016 did not hold up when others repeated the analysis.</p>
    <p>And the centres of our galaxy and of M87 are fed with gas. A solid surface there should glow as the gas lands, and
      telescopes see no such glow. A shell could escape this only by swallowing the gas completely.</p></section>

  <section data-topic="real"><h2>Is it <em>real</em>?</h2>
    <p>Probably not, as far as anyone can tell, though it has not been ruled out. Black holes explain every observation
      so far with fewer assumptions. Gravastars are studied because they test what those observations really prove.</p>
    <dl>${shown}</dl></section>

  <section><h2>Fun <em>facts</em></h2><dl>${FACTS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl></section>

  <section><h2>What this simulation <em>simplifies</em></h2>
    <ul>
      <li>It uses Visser and Wiltshire's version with a shell of no thickness. Mazur and Mottola's has layers.</li>
      <li>Nothing spins. No exact solution for the inside of a spinning gravastar is known.</li>
      <li>The waves are the simpler of the two kinds (axial), from a plain pulse, not from a real collision.</li>
      <li>The ripple across the picture is the computed wave, enormously exaggerated.</li>
      <li>The shell's mottling is painted, and its brightness is compressed so that it can be seen.</li>
      <li>The disk is thin and stops at three horizon radii. Real gas near these objects is thick and hot.</li>
    </ul></section>

  <section class="sources"><h2><em>Sources</em></h2>
    <ul>
      <li><a href="https://doi.org/10.1073/pnas.0402717101">Mazur and Mottola, gravitational vacuum condensate stars (2004)</a></li>
      <li><a href="https://arxiv.org/abs/gr-qc/0310107">Visser and Wiltshire, stable gravastars (2004)</a></li>
      <li><a href="https://doi.org/10.1103/PhysRev.116.1027">Buchdahl, general relativistic fluid spheres (1959)</a></li>
      <li><a href="https://arxiv.org/abs/0706.1513">Chirenti and Rezzolla, how to tell a gravastar from a black hole (2007)</a></li>
      <li><a href="https://arxiv.org/abs/0909.0287">Pani and others, waves from a thin-shell gravastar (2009)</a></li>
      <li><a href="https://arxiv.org/abs/1602.07309">Cardoso, Franzin and Pani, is the ringdown a probe of the horizon? (2016)</a></li>
      <li><a href="https://arxiv.org/abs/1712.09966">Westerweck and others, low significance of evidence for echoes (2018)</a></li>
      <li><a href="https://arxiv.org/abs/astro-ph/0512211">Broderick and Narayan, the compact mass at the galactic centre (2006)</a></li>
      <li><a href="https://arxiv.org/abs/1503.03873">Broderick and others, the event horizon of M87 (2015)</a></li>
    </ul></section>
</article>`;

export function mountGravastarGuide(page: HTMLElement) {
  page.innerHTML = PAGE;
  mountAnatomy(page.querySelector("#gravastar-anatomy")!);
  mountClocks(page.querySelector("#gravastar-clocks")!);
  mountHold(page.querySelector("#gravastar-hold")!);
  mountEcho(page.querySelector("#gravastar-echo")!);
}
