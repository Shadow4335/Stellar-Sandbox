import { mountAnatomy } from "./anatomy";
import { mountDilation } from "./dilation";
import { FACTS } from "./facts";
import { mountRays } from "./rays";
import { mountSpaghetti } from "./spaghetti";

const PAGE = `
<article>
  <h2>How a <em>black hole</em> works</h2>
  <p>Squeeze enough mass into a small enough space and gravity wins outright: not even light can get
    back out. Black holes are described by just their mass, spin and electric charge, and real ones
    carry almost no charge.</p>

  <section data-topic="parts"><h2>The <em>parts</em></h2><p>Pick a part to see what it does.</p><div id="anatomy"></div></section>

  <section data-topic="light"><h2>Bending <em>light</em></h2>
    <p>You are looking down on the hole's equator. Light enters from the left. Move the aim and watch
      what gravity does to it. With spin turned up, light travelling with the spin can pass much closer
      than light travelling against it.</p>
    <div id="rays"></div></section>

  <section data-topic="halo"><h2>Why Gargantua has a <em>halo</em></h2>
    <p>The disk is flat, like Saturn's rings. The loop over the top is the far side of that disk: its
      light would have gone upward, but gravity bends it over the hole and down to you. The loop underneath
      is the disk's bottom face, bent the same way.</p></section>

  <section data-topic="clocks"><h2>Slow <em>clocks</em></h2>
    <p>Gravity slows time. The closer you hover to the horizon, the more the rest of the universe races ahead.</p>
    <div id="dilation"></div></section>

  <section data-topic="spaghetti"><h2>Would you be <em>spaghettified</em>?</h2>
    <p>Gravity pulls harder on your feet than your head. For a 1.8 m person falling into a non-spinning
      black hole, we count 10 g of stretch as fatal. Bigger holes are gentler at the edge.</p>
    <div id="spaghetti"></div></section>

  <section><h2>Hot gas, coloured <em>light</em></h2>
    <p>Gas in the disk rubs against itself as it spirals in, and heats up. It is hottest a little outside
      the inner edge and cooler further out, so its colour runs from near white to deep orange. A real disk
      around a black hole this size would be far hotter and shine mostly in ultraviolet; the simulation,
      like the film, turns the temperature down to about 4,600 K.</p>
    <p>The gas behind this panel is alive. Inner rings lap outer ones, which smears any clump into a
      spiral streak. Press "Drop a clump" and watch it happen.</p></section>

  <section data-topic="film"><h2>What the film <em>changed</em></h2>
    <p>Gas in the disk moves at about half the speed of light. The side coming toward you should look
      bluer and far brighter, the side leaving redder and dimmer. The filmmakers found that lopsided image
      too confusing and left the effect out. The story also needs a very fast spin, but for the pictures
      they slowed it to 0.6, which keeps the shadow close to round.</p>
    <p><button type="button" data-physics>Show me the lopsided version</button></p></section>

  <section data-topic="white"><h2>The <em>white</em> hole</h2>
    <p>Einstein's equations work the same run backwards in time. Run a black hole backwards and you get a
      white hole: a horizon that light and matter can only come out of. From outside it has the same
      gravity, so it bends the stars in exactly the same way.</p>
    <p>No one has ever seen one, and there is no known way for one to form. Matter piling up outside is
      expected to turn it back into a black hole almost at once. What it would give off is unknown, so the
      churning fire in this simulation is a picture, not a prediction. The rays, shockwaves and lens streak
      around it are added for the drama, as a film would.</p>
    <p><button type="button" data-white>Show me a white hole</button></p></section>

  <section><h2>Fun <em>facts</em></h2><dl>${FACTS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl></section>

  <section><h2>What this simulation <em>simplifies</em></h2>
    <ul>
      <li>The light paths follow the equations for a spinning (Kerr) black hole, solved numerically,
        as seen by an observer hovering with no angular momentum.</li>
      <li>The gas is a simple transport model: orbiting, drifting inward and stirred. It is not a
        magnetohydrodynamic simulation, which is what research on real disks uses.</li>
      <li>The disk's temperature is turned far down, and its fine texture is painted on.</li>
      <li>Light is followed exactly up to the disk, then treated as straight while it crosses the thin layer.</li>
      <li>"As filmed" also keeps the outer disk warm, because the film gave its disk one temperature.</li>
      <li>There is no lens flare, and the gas's light takes no time to travel.</li>
      <li>Spin stops at 0.999.</li>
    </ul></section>

  <section class="sources"><h2><em>Sources</em></h2>
    <ul>
      <li><a href="https://arxiv.org/abs/1502.03808">James, von Tunzelmann, Franklin and Thorne, on the film's black hole</a></li>
      <li><a href="https://www.nobelprize.org/prizes/physics/2017/press-release/">The 2017 Nobel Prize in Physics</a></li>
      <li><a href="https://eso.org/public/images/eso2208-eht-mwe/">ESO: M87* and Sagittarius A* compared</a></li>
      <li><a href="https://cerncourier.com/a/building-gargantua/">CERN Courier: Building Gargantua</a></li>
      <li>Kip Thorne, <cite>The Science of Interstellar</cite> (2014)</li>
    </ul></section>
</article>`;

export function mountExplainer(root: HTMLElement) {
  root.innerHTML = PAGE;
  mountAnatomy(root.querySelector("#anatomy")!);
  mountRays(root.querySelector("#rays")!);
  mountDilation(root.querySelector("#dilation")!);
  mountSpaghetti(root.querySelector("#spaghetti")!);
}
