/** The quasar field guide: the page that opens from the pill on the Quasar tab. */
import { PRESETS } from "../presets";
import { mountAngle } from "./angle";
import { mountFaster } from "./faster";
import { mountParts } from "./parts";

/** Each question opens the page at the section that answers it. */
export const QUESTIONS = [
  ["shine", "Why is it so bright?"],
  ["parts", "What are you looking at?"],
  ["angle", "Why do quasars look different?"],
  ["faster", "Can a jet outrun light?"],
  ["weigh", "How do you weigh a black hole?"],
  ["past", "Why are they all so far away?"],
  ["real", "Which of these are real?"],
] as const;

const FACTS: [string, string][] = [
  ["The name means almost a star", "Quasar is short for quasi-stellar radio source. The first ones looked like faint blue stars but had spectra no star could make."],
  ["One would light our sky like a second Sun", "If 3C 273 were 33 light-years away, it would shine about as brightly as the Sun does, though the Sun is two million times closer."],
  ["Faster than light was predicted first", "Martin Rees showed in 1966 that a source moving close to light speed could seem to beat it. It was seen a few years later, in 3C 279 and 3C 273."],
  ["The most distant ones are very old news", "Light from the furthest known quasars left them when the universe was less than 700 million years old. How their black holes grew so big so soon is an open question."],
  ["Our own galaxy is quiet now", "The black hole at the centre of the Milky Way, four million Suns, is barely being fed. A quasar is what such a hole looks like during a feast."],
];

const real = PRESETS.map(
  (p) => `<dt>${p.name} <span class="dim">redshift ${p.redshift}</span></dt>
    <dd>${p.note} <button type="button" data-preset="${p.id}">Show me ${p.name}</button></dd>`,
).join("");

export const PAGE = `
<article>
  <h2>How a <em>quasar</em> works</h2>
  <p>Nearly every large galaxy has a giant black hole at its centre. When gas pours into one fast enough, the gas heats up
    and shines so fiercely that the small region round the hole outshines the whole galaxy, by hundreds of times in the
    brightest cases. That is a quasar.</p>

  <section data-topic="shine"><h2>Why is it so <em>bright</em>?</h2>
    <p>The light is made just outside the hole, not in it. Gas cannot fall straight in: it orbits, rubs against itself,
      and loses energy as heat while it drifts inward. By the time it crosses the inner edge it has given up between 6% and
      about 32% of its mass as energy, more for a faster spinning hole. Nuclear fusion, which powers stars, gives 0.7%.</p>
    <p>There is a limit. Light pushes on gas, and above the Eddington luminosity it would blow the fuel away faster than
      gravity can pull it in. The Feeding slider sets how close to that limit the quasar runs.</p></section>

  <section data-topic="parts"><h2>From the hole to the <em>lobes</em></h2>
    <p>A quasar covers a huge range of sizes. Each step across this chart is ten times the one before. Pick a part, then fly to it.</p>
    <div id="quasar-parts"></div></section>

  <section data-topic="angle"><h2>One object, many <em>faces</em></h2>
    <p>The torus and the jets give a quasar a shape, so what you see depends on where you stand. Objects once thought to be
      different kinds are now taken to be much the same thing seen from different sides. Move yourself round it.</p>
    <div id="quasar-angle"></div></section>

  <section data-topic="faster"><h2>Faster than <em>light</em>?</h2>
    <p>Bright knots in some jets seem to cross the sky several times faster than light. Nothing does. A knot coming almost
      straight at you nearly keeps up with its own light, so flashes made years apart arrive weeks or months apart, and
      the movement between them looks hurried.</p>
    <div id="quasar-faster"></div>
    <p>The same motion also beams the light forward. The jet coming towards you looks far brighter, and the one going away
      can all but vanish, which is why many quasars seem to have only one jet.</p></section>

  <section data-topic="weigh"><h2>How do you weigh a <em>black hole</em>?</h2>
    <p>The core flickers. A while later the clouds round it flicker too, once the light has reached them. The delay gives the
      size of the cloud orbits, and the width of their spectral lines gives their speed. Size and speed give the mass that
      holds them. This is called reverberation mapping.</p>
    <p>It takes years of watching, and depends on how the clouds are arranged, so masses can be out by a factor of a few.
      For 3C 273, one such study gave about 890 million Suns, and in 2018 the GRAVITY instrument, watching the clouds rotate
      directly, gave about 300 million. This tab uses the first.</p></section>

  <section data-topic="past"><h2>Why are they all so <em>far away</em>?</h2>
    <p>Looking far is looking back. Quasars were most common about ten billion years ago, when galaxies were young, colliding
      often and full of gas to feed their black holes. Since then most of that gas has been used up or driven off. The
      nearby holes are still there, but the feast is mostly over.</p></section>

  <section data-topic="real"><h2>The three <em>real</em> quasars</h2>
    <p>Each preset uses published estimates. The redshift says how far the light has been stretched on its way, and so how
      long ago it set out.</p>
    <dl>${real}</dl></section>

  <section><h2>Fun <em>facts</em></h2><dl>${FACTS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl></section>

  <section><h2>What this simulation <em>simplifies</em></h2>
    <ul>
      <li>Light is bent as round a hole that does not spin. Spin still sets the inner edge of the disk and how much it shines.</li>
      <li>The disk is thin and steady, its temperature from the standard Novikov and Thorne model. Its turbulence is painted, not computed.</li>
      <li>Brightness is squeezed into a range a screen can show. A real quasar's core would drown out everything else in the picture.</li>
      <li>The clouds, the dust and the jets are pictures built to the right sizes and speeds, not simulations of gas or magnetic fields.</li>
      <li>The torus has one shape, with its opening 55 degrees from the axis. Real ones differ, and some may be more wind than ring.</li>
      <li>Only about one quasar in ten has strong radio jets. The jets of TON 618 are drawn faint and are largely a guess.</li>
      <li>Spins, especially of 3C 273, 3C 279 and TON 618, are not well measured.</li>
      <li>Each view runs at its own speed-up, given under the controls. Real changes out in the jets take thousands of years.</li>
      <li>The stars and distant galaxies behind are invented, and the host galaxy is a plain ball of stars.</li>
    </ul></section>

  <section class="sources"><h2><em>Sources</em></h2>
    <ul>
      <li><a href="https://doi.org/10.1038/1971040a0">Schmidt, 3C 273: a star-like object with large red-shift (1963)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2004ApJ...613..682P">Peterson and others, black hole masses from reverberation mapping (2004)</a></li>
      <li><a href="https://doi.org/10.1038/s41586-018-0731-9">GRAVITY Collaboration, spatially resolved rotation of the clouds in 3C 273 (2018)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2017ApJ...846...98J">Jorstad and others, speeds of blazar jets (2017)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2004ApJ...614..547S">Shemmer and others, masses of distant quasars including TON 618 (2004)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2013ApJ...767..149B">Bentz and others, how far out the clouds orbit (2013)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2008ApJ...685..160N">Nenkova and others, clumpy dust tori (2008)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/1995PASP..107..803U">Urry and Padovani, one object seen from different sides (1995)</a></li>
      <li><a href="https://doi.org/10.1038/211468a0">Rees, appearance of relativistically expanding radio sources (1966)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/1974ApJ...191..499P">Page and Thorne, disk accretion on to a black hole (1974)</a></li>
    </ul></section>
</article>`;

export function mountQuasarGuide(page: HTMLElement) {
  page.innerHTML = PAGE;
  mountParts(page.querySelector("#quasar-parts")!);
  mountAngle(page.querySelector("#quasar-angle")!);
  mountFaster(page.querySelector("#quasar-faster")!);
}
