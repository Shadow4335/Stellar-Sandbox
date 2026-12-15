/** The pulsar field guide: the page that opens from the pill on the Pulsar tab. */
import { PRESETS } from "../presets";
import { period } from "../readout";
import { mountAnatomy } from "./anatomy";
import { mountGravity } from "./gravity";
import { mountLighthouse } from "./lighthouse";
import { mountSlowing } from "./slowing";

/** Each question opens the page at the section that answers it. */
export const QUESTIONS = [
  ["lighthouse", "Why does it blink?"],
  ["tilt", "Does every pulsar point at us?"],
  ["parts", "What are you looking at?"],
  ["bending", "How can you see its far side?"],
  ["slowing", "Why do pulsars slow down?"],
  ["cylinder", "What is the light cylinder?"],
  ["sound", "What does it sound like?"],
  ["real", "Which of these are real?"],
] as const;

const FACTS: [string, string][] = [
  ["The first one was mistaken for aliens", "In 1967 Jocelyn Bell Burnell, then a student, spotted a signal that repeated every 1.3373 seconds. It was so regular that the team half-jokingly labelled it LGM-1, for little green men. It was PSR B1919+21: the pulsar you open this tab on."],
  ["A teaspoon would weigh billions of tonnes", "Neutron star matter is about as dense as an atomic nucleus. A teaspoon of it would weigh several billion tonnes."],
  ["The fastest known spins 716 times a second", "PSR J1748−2446ad. Its equator moves at roughly a fifth to a quarter of the speed of light."],
  ["The Crab is a thousand years old", "Chinese astronomers recorded the supernova in 1054. The star it left behind still spins 30 times a second and lights up the nebula around it."],
  ["Some pulsars keep better time than clocks", "Millisecond pulsars are so steady that they rival atomic clocks. In 2023, teams timing dozens of them found the first evidence of a background of gravitational waves, from the whole universe."],
  ["The first confirmed exoplanets circle a pulsar", "In 1992, tiny changes in the timing of PSR B1257+12 revealed planets around it, the first confirmed worlds outside our solar system."],
  ["Pulsars are on a plaque in space", "The plaques on the Pioneer 10 and 11 probes use the spin periods of 14 pulsars to mark where the Sun is."],
  ["Vela jumps", "Every few years Vela's spin suddenly speeds up a little, in a glitch. It is thought that the superfluid inside the star lets go of the crust and hands over its spin."],
];

const real = PRESETS.map(
  (p) => `<dt>${p.name} <span class="dim">${p.designation} · ${period(p.period)}</span></dt>
    <dd>${p.note} <button type="button" data-preset="${p.id}">Show me ${p.name === "The first" ? "the first" : p.name}</button></dd>`,
).join("");

export const PAGE = `
<article>
  <h2>How a <em>pulsar</em> works</h2>
  <p>When a massive star runs out of fuel, its core collapses into a ball of neutrons about the width of a city, spinning
    and magnetised. If its magnetic axis is tilted from the spin axis, a beam of radio waves sweeps round the sky like a
    lighthouse's. Each time it passes over Earth, a radio telescope hears a pulse.</p>

  <section data-topic="lighthouse"><h2>Why does it <em>blink</em>?</h2>
    <p>The star does not blink. It shines steadily from two spots, one at each magnetic pole, and as it turns, the beams
      swing round with it. Earth gets a flash only when a beam points straight at it, for a few percent of each turn.</p>
    <p>That is why the simulation spins it slowly. At its true speed, the Crab would flash 30 times a second.
      Press <b>Listen</b> to hear it at the real rate.</p>
    <p><button type="button" data-listen>Play or stop the pulses</button> <button type="button" data-earth>Look from Earth</button></p></section>

  <section data-topic="parts"><h2>The <em>parts</em></h2><p>Pick a part to see what it does.</p><div id="pulsar-anatomy"></div></section>

  <section data-topic="tilt"><h2>Does every pulsar point <em>at us</em>?</h2>
    <p>No. A beam draws out a cone as the star turns, and Earth sees a pulse only if it lies on that cone. Tilt is how far
      the magnetic axis leans from the spin axis. View is where Earth sits, measured from the spin axis. The curve below is
      what a telescope would record over one turn of a pulsar that spins once a second.</p>
    <div id="pulsar-lighthouse"></div>
    <p>With no tilt, the beams never move and nothing blinks. If tilt and view are far apart, the cone misses Earth.
      Most pulsars are thought to point somewhere else, which means there are many more than we have found.</p></section>

  <section data-topic="bending"><h2>How can you see its <em>far side</em>?</h2>
    <p>A neutron star is so dense that its gravity bends light by a large angle. Rays leaving the far side of the star curve
      round it and reach you, so from one place you see about three quarters of its surface, not half. The star also looks
      bigger than it is, and its light is redshifted, as if time ran slower at its surface. Set the star's mass and radius to see
      the effect change.</p>
    <div id="pulsar-gravity"></div></section>

  <section data-topic="slowing"><h2>Why do pulsars <em>slow down</em>?</h2>
    <p>A spinning magnet radiates. The star pays for that, and for the wind of particles it throws off, out of its spin, and
      slows down a little every year. From how fast it slows, you can work out its magnetic field, and its age, assuming the
      field never changes. The diagram plots each pulsar by how fast it spins and how fast it slows, with lines of equal
      field and equal age. The four pulsars of this tab are marked.</p>
    <div id="pulsar-slowing"></div>
    <p>Young pulsars start near the top left and drift right and down as they age. When they cross the dashed line, they
      are thought to stop making radio waves. A few old ones are spun up again by gas from a companion star and
      appear at the lower left as millisecond pulsars.</p></section>

  <section data-topic="cylinder"><h2>The <em>light cylinder</em></h2>
    <p>Imagine a wire turning with the star. Far enough out, the wire's end would have to move faster than light. That
      distance, the light cylinder, has a radius of cP/2π. Field lines that stay inside it close up again.
      The ones that would reach past it stay open, and they carry the wind of charged particles away. The simulation draws it as
      the faint dashed ring in the star's equator.</p>
    <p>For the Crab it is about 1,600 km across the radius. For a pulsar turning every 1.3 seconds it is about 64,000 km.
      Either way, it is thousands of times bigger than the star itself.</p></section>

  <section data-topic="sound"><h2>What does it <em>sound like</em>?</h2>
    <p>Pulsar signals were first heard as a tick on a loudspeaker. The <b>Listen</b> button plays one tick per turn at the star's real rate.
      Slow ones tick like a clock, the Crab buzzes at 30 times a second, and millisecond pulsars hum at a pitch.
      The sound is made up: noise shaped to follow the light curve you see, since the real signal is a radio wave.</p>
    <p><button type="button" data-listen>Play or stop the pulses</button></p></section>

  <section data-topic="real"><h2>The four <em>real</em> pulsars</h2>
    <p>Each preset uses measured numbers: its period, how fast it slows, and the best published fits for its tilt and view.</p>
    <dl>${real}</dl></section>

  <section><h2>Fun <em>facts</em></h2><dl>${FACTS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl></section>

  <section><h2>What this simulation <em>simplifies</em></h2>
    <ul>
      <li>The star is 1.4 Suns and 12 km wide in every preset. Real masses and radii vary, and the radius is not known precisely.</li>
      <li>The field is a perfect dipole. Real neutron stars have more complex fields near the surface.</li>
      <li>Light bending near the star uses a close approximation of general relativity, good to a fraction of a percent.
        The stars behind it are bent by a simpler formula.</li>
      <li>The radio beams are hollow cones from one height above the poles. How and where pulsars really make radio waves is still debated.</li>
      <li>Field lines are drawn as a sample of the real ones, and the plasma along them is a picture, not a computation. Beyond the
        light cylinder, real fields sweep back into a spiral, which is not drawn.</li>
      <li>The surface is painted: hot polar caps on a cooler face. There is no atmosphere model.</li>
      <li>Field and age come from the standard spin-down formula for a magnet in a vacuum. Real values differ by a factor of a few,
        and real pulsars glitch and drift in ways this does not.</li>
      <li>The spin on screen is slowed to at most 0.6 turns a second so it never flickers. The sound uses the true rate.</li>
      <li>The nebulae around the Crab and Vela are painted for atmosphere, not mapped.</li>
    </ul></section>

  <section class="sources"><h2><em>Sources</em></h2>
    <ul>
      <li><a href="https://www.atnf.csiro.au/research/pulsar/psrcat/">The ATNF Pulsar Catalogue, source of the periods and slowing rates</a></li>
      <li><a href="https://www.nobelprize.org/prizes/physics/1974/press-release/">The 1974 Nobel Prize in Physics, for the discovery of pulsars</a></li>
      <li><a href="https://arxiv.org/abs/astro-ph/0201117">Beloborodov, Gravitational bending of light near compact objects (2002)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/1969ApJ...157..869G">Goldreich and Julian, Pulsar electrodynamics (1969)</a></li>
      <li>Lorimer and Kramer, <cite>Handbook of Pulsar Astronomy</cite> (2005)</li>
    </ul></section>
</article>`;

export function mountPulsarGuide(page: HTMLElement) {
  page.innerHTML = PAGE;
  mountAnatomy(page.querySelector("#pulsar-anatomy")!);
  mountLighthouse(page.querySelector("#pulsar-lighthouse")!);
  mountGravity(page.querySelector("#pulsar-gravity")!);
  mountSlowing(page.querySelector("#pulsar-slowing")!);
}
