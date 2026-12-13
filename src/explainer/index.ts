import { mountAnatomy } from "./anatomy";
import { mountDilation } from "./dilation";
import { FACTS } from "./facts";
import { mountRays } from "./rays";
import { mountSpaghetti } from "./spaghetti";

const PAGE = `
<article>
  <h2>How a black hole works</h2>
  <p>Squeeze enough mass into a small enough space and gravity wins outright: not even light can get
    back out. Black holes are described by just their mass, spin and electric charge, and real ones
    carry almost no charge.</p>

  <section><h2>The parts</h2><p>Pick a part to see what it does.</p><div id="anatomy"></div></section>

  <section><h2>Bending light</h2>
    <p>You are looking down on the hole's equator. Light enters from the left. Move the aim and watch
      what gravity does to it. With spin turned up, light travelling with the spin can pass much closer
      than light travelling against it.</p>
    <div id="rays"></div></section>

  <section><h2>Why Gargantua has a halo</h2>
    <p>The disk is flat, like Saturn's rings. The loop over the top is the far side of that disk: its
      light would have gone upward, but gravity bends it over the hole and down to you. The loop underneath
      is the disk's bottom face, bent the same way.</p></section>

  <section><h2>Slow clocks</h2>
    <p>Gravity slows time. The closer you hover to the horizon, the more the rest of the universe races ahead.</p>
    <div id="dilation"></div></section>

  <section><h2>Would you be spaghettified?</h2>
    <p>Gravity pulls harder on your feet than your head. For a 1.8 m person falling into a non-spinning
      black hole, we count 10 g of stretch as fatal. Bigger holes are gentler at the edge.</p>
    <div id="spaghetti"></div></section>

  <section><h2>What the film changed</h2>
    <p>Gas in the disk moves at about half the speed of light. The side coming toward you should look
      bluer and far brighter, the side leaving redder and dimmer. The filmmakers found that lopsided image
      too confusing and left the effect out. The story also needs a very fast spin, but for the pictures
      they slowed it to 0.6, which keeps the shadow close to round.</p>
    <p><a href="#" data-open-sim>Compare the two in the simulation</a></p></section>

  <section><h2>Fun facts</h2><dl>${FACTS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl></section>

  <section><h2>What this simulation simplifies</h2>
    <ul>
      <li>The light paths follow the equations for a spinning (Kerr) black hole, solved numerically.</li>
      <li>The disk is infinitely thin, and its texture and colours are painted, not computed from gas physics.</li>
      <li>The camera is treated as standing in flat space, a small error at its distance.</li>
      <li>Starlight is bent but not colour-shifted, and there is no lens flare.</li>
      <li>Spin stops at 0.999.</li>
    </ul></section>

  <section class="sources"><h2>Sources</h2>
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
