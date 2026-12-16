/** The magnetar field guide: the page that opens from the pill on the Magnetar tab. */
import { PRESETS } from "../presets";
import { mountFlare } from "./flare-figure";
import { mountPower } from "./power";
import { mountStrength } from "./strength";
import { mountTwist } from "./twist-figure";

/** Each question opens the page at the section that answers it. */
export const QUESTIONS = [
  ["strong", "How strong is its magnet?"],
  ["power", "What powers it?"],
  ["twist", "Why twist a magnetic field?"],
  ["flare", "What is a giant flare?"],
  ["hurt", "Could one hurt us?"],
  ["pulsar", "How is it unlike a pulsar?"],
  ["real", "Which of these are real?"],
] as const;

const FACTS: [string, string][] = [
  ["The name is young", "Robert Duncan and Christopher Thompson proposed magnetars in 1992. The observation that convinced most astronomers came six years later."],
  ["They are rare", "About thirty are known, against more than three thousand pulsars."],
  ["A teaspoon is enough", "Like any neutron star, a magnetar is so dense that a teaspoon of it would weigh billions of tonnes."],
  ["Three giants so far", "Giant flares have been recorded from our galaxy and its near neighbour three times: in 1979, 1998 and 2004."],
  ["Seen off the Moon", "The 2004 flare was so bright that a satellite also caught its echo, reflected from the Moon."],
];

const real = PRESETS.map(
  (p) => `<dt>${p.name}</dt>
    <dd>${p.note} <button type="button" data-preset="${p.id}">Show me ${p.name}</button></dd>`,
).join("");

export const PAGE = `
<article>
  <h2>How a <em>magnetar</em> works</h2>
  <p>When a massive star explodes, its core can be left behind as a neutron star: more mass than the Sun in a ball the size
    of a city. A few of these are born with a magnetic field a thousand times stronger than usual. That field, not the
    spin, runs everything they do. They are magnetars.</p>

  <section data-topic="strong"><h2>How strong is its <em>magnet</em>?</h2>
    <p>Each step across this chart is ten times the one before. Pick a row.</p>
    <div id="magnetar-strength"></div></section>

  <section data-topic="power"><h2>What <em>powers</em> it?</h2>
    <p>A pulsar shines on the energy it loses as its spin slows. Most magnetars give out far more in X-rays than their
      slowing could ever supply. Something else is paying, and the only store large enough is the magnetic field itself,
      which slowly decays.</p>
    <div id="magnetar-power"></div>
    <p>How the field got so strong is still debated. The leading idea is a dynamo: in its first seconds the newborn star
      spun hundreds of times a second while it churned, and wound up its own field. Another is that it was inherited from
      an unusually magnetic parent star.</p></section>

  <section data-topic="twist"><h2>Why <em>twist</em> a magnetic field?</h2>
    <p>Inside the star the field is wound up like a spring. It drags on the solid crust, which gives way bit by bit and
      twists the field outside. A twisted field needs an electric current flowing along its lines, and that current
      heats the surface and scatters X-rays into the glow you see.</p>
    <div id="magnetar-twist"></div></section>

  <section data-topic="flare"><h2>What is a <em>giant flare</em>?</h2>
    <p>Now and then the strain becomes too much. The twisted field rearranges itself in a fraction of a second, and throws
      out more energy than the Sun gives in a hundred thousand years. Some of it stays trapped near the star as a
      glowing cloud, which turns with the star and so pulses as it cools and shrinks.</p>
    <div id="magnetar-flare"></div></section>

  <section data-topic="hurt"><h2>Could one <em>hurt</em> us?</h2>
    <p>The flare of 27 December 2004 came from about 28,000 light-years away, and still disturbed the top of Earth's
      atmosphere and overwhelmed detectors on satellites. Nobody on the ground was harmed.</p>
    <p>From within about ten light-years, a flare like it would badly damage the ozone layer. That is no real worry: the
      nearest magnetars known are thousands of light-years away.</p></section>

  <section data-topic="pulsar"><h2>How is it unlike a <em>pulsar</em>?</h2>
    <p>Both are neutron stars with strong fields. The difference is what they live on.</p>
    <dl>
      <dt>Power</dt><dd>A pulsar lives on its spin. A magnetar lives on its field.</dd>
      <dt>Field</dt><dd>About 10¹² gauss for a typical pulsar, 10¹⁴ to 10¹⁵ for a typical magnetar.</dd>
      <dt>Spin</dt><dd>Pulsars turn from hundreds of times a second to once in several seconds. Magnetars are slow, mostly once
        in 2 to 12 seconds, because their fields brake them hard.</dd>
      <dt>Light</dt><dd>Pulsars are known for radio beams. Magnetars shine mostly in X-rays and gamma rays, and only a few
        send radio pulses.</dd>
      <dt>Temper</dt><dd>Pulsars are steady as clocks. Magnetars burst and flare.</dd>
    </dl>
    <p>The line between them is not sharp. Some neutron stars have behaved as both.</p></section>

  <section data-topic="real"><h2>The four <em>real</em> magnetars</h2>
    <p>Spin and brightness come from the McGill catalogue. The angles and the twist are not well measured and are chosen
      for drawing.</p>
    <dl>${real}</dl></section>

  <section><h2>Fun <em>facts</em></h2><dl>${FACTS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl></section>

  <section><h2>What this simulation <em>simplifies</em></h2>
    <ul>
      <li>The twisted field is the idealised one that keeps its shape at every distance. A real star's twist is patchy.</li>
      <li>The X-ray glow is placed where 1 keV X-rays would resonate. How they scatter is not traced, and its streaks are painted.</li>
      <li>X-rays are invisible. Rose, gold and violet stand for them.</li>
      <li>The crust cracks, the hot rings and the trapped cloud are painted. The flare's timing follows the one from SGR 1806−20 in 2004, for every magnetar.</li>
      <li>The flare plays much faster than it happened, so you see fewer pulses than the real one had.</li>
      <li>A real flare does not untwist the field by a set amount. Here it keeps 60% of its twist.</li>
      <li>The stars behind are invented, and the supernova remnant round 1E 2259+586 is a picture of one, not a map.</li>
    </ul></section>

  <section class="sources"><h2><em>Sources</em></h2>
    <ul>
      <li><a href="https://ui.adsabs.harvard.edu/abs/1992ApJ...392L...9D">Duncan and Thompson, very strongly magnetised neutron stars (1992)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/1995MNRAS.275..255T">Thompson and Duncan, soft gamma repeaters as magnetars (1995)</a></li>
      <li><a href="https://doi.org/10.1038/30410">Kouveliotou and others, an X-ray pulsar with a superstrong field (1998)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2002ApJ...574..332T">Thompson, Lyutikov and Kulkarni, twisted magnetospheres (2002)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2002ApJ...566L..85B">Beloborodov, gravitational bending of light near compact objects (2002)</a></li>
      <li><a href="https://doi.org/10.1038/nature03519">Hurley and others, the giant flare from SGR 1806−20 (2005)</a></li>
      <li><a href="https://doi.org/10.1038/nature03525">Palmer and others, a giant gamma-ray flare from SGR 1806−20 (2005)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2014ApJS..212....6O">Olausen and Kaspi, the McGill magnetar catalogue (2014)</a></li>
      <li><a href="https://ui.adsabs.harvard.edu/abs/2017ARA%26A..55..261K">Kaspi and Beloborodov, magnetars, a review (2017)</a></li>
    </ul></section>
</article>`;

export function mountMagnetarGuide(page: HTMLElement) {
  page.innerHTML = PAGE;
  mountStrength(page.querySelector("#magnetar-strength")!);
  mountPower(page.querySelector("#magnetar-power")!);
  mountTwist(page.querySelector("#magnetar-twist")!);
  mountFlare(page.querySelector("#magnetar-flare")!);
}
