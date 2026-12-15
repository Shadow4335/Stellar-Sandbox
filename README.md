# Stellar Sandbox

A live black hole and Solar System to fly around, built on [vgpu](https://vgpu.sh). The black hole is
Gargantua from *Interstellar*, with an interactive explainer that opens from the floating pill on the
simulation. An independent project, not affiliated with the film.

## Run it

```sh
npm install
npm run dev
```

Open the printed address in a browser with WebGPU (a current Chrome or Edge). The explainer works
without WebGPU.

On a first visit each view offers a short guided flight round its controls. The **?** button in the
header replays it.

## Controls

- Drag or arrow keys: orbit. Scroll, pinch or `+` / `-`: zoom.
- **Black hole** / **White hole** switches to a white hole, a black hole run backwards in time: the
  same bending of light, a churning glow where the shadow was, and gas flung outwards. White holes have
  never been observed, and what one would give off is unknown, so the glow is a picture. Its rays,
  shockwaves, lens streak and the flash on switching are there for drama.
- **As filmed** leaves out the colour and brightness shifts, as the film did. **With physics** adds them.
- **Spin** runs from 0 to 0.999 and opens at 0.6, the value used for the film's pictures.
- **Pause**, **Turbulence**, **Infall** and **Drop a clump** steer the gas.
- **Hand control** uses the camera: pinch thumb to index and move to pan and tilt; pinch and turn
  your wrist to rotate the picture; pinch with both hands and spread them to zoom. **Reset** levels it. Rings on the preview mark the pinches being acted on. The camera
  turns off when the page is hidden. Tracking runs in the browser and sends nothing out. Keep
  `@mediapipe/tasks-vision` at 0.10.35: 1.4.0 posts usage logs to Google.
- Drawing is capped at 60 fps, and stops while the gas is paused and the view is still.
- **Quality** sets the render resolution. Dragging always renders at reduced resolution.

## Solar System tab

The Sun, eight planets and seven large moons on their Keplerian orbits (JPL J2000 elements), starting
from today. **Visible** scale squeezes distances (square root of AU) and enlarges bodies; **Real** shows
true distances and sizes, with a dot and label for anything too small to see. The camera cannot enter any body. Click a body
for facts from NASA's fact sheets. Speed, pause, reset and hand control sit underneath. Moon
orbits are approximate, and the Sun casts no eclipses. The Sun and planets turn no faster than 0.12
days per second, so their surfaces do not flicker.

Surface maps in `public/textures/` are by [Solar System Scope](https://www.solarsystemscope.com/textures/),
CC BY 4.0, fetched from Wikimedia Commons. The moons other than our own are procedural.

- Five dwarf planets (orbits from the JPL Small-Body Database) and Charon, which circles a point
  outside Pluto along with it.
- About 24,000 bodies in the asteroid and Kuiper belts, each on its own orbit, with Jupiter's gaps,
  Trojans and Hildas and Neptune's Plutinos. Sizes are far larger than the truth so they can be seen.
- **Into the belt** rides beside a rock in the asteroid belt.
- **Outer system** pulls back to the Kuiper Belt.
- **Rogue star** sends a brown dwarf through. The belts then move under the gravity of the Sun and
  the dwarf; the planets stay on their orbits. **Reset view** restores the belts.

## Pulsar tab

A neutron star of 1.4 Suns and 12 km, spinning with a tilted dipole magnetic field and a radio beam from each
pole. Four real pulsars (the Crab, Vela, PSR B1919+21 and the millisecond pulsar J0437-4715) or your own, from
the **Spin**, **Tilt** and **View** sliders. The surface is placed by the light-bending of a compact star
(Beloborodov's fit to Schwarzschild), so you see 76% of it at once. Field lines are the dipole's own shells
and meridians. The beams are hollow cones that curl into spirals, because the light left at different times.
**From Earth** looks along the line of sight, the readout charts the pulse an astronomer would record, and
**Listen** plays it at its true rate. Field, age and power come from the period and how fast it is slowing.

Fast stars show a Doppler boost on the side turning towards you, the Crab and Vela sit in painted remnants of
their supernovae, and a dashed ring marks the light cylinder. The **field guide** pill (as on the Simulation
tab) opens eight short sections with figures to play with: a labelled anatomy, a tilt and view figure that
draws the light curve and can set the simulation's own angles, gravity's light bending, a period against
slowing diagram with lines of equal field and age, and buttons that drive the star behind it.

The picture is slowed so nothing flashes more than a few times a second, and the caption says by how much.
The plasma is not simulated: streams along open field lines are drawn, hot spots are no smaller than 4°,
beam colour is artistic, the radio is drawn as light scattered by dust, and the remnants are painted, not mapped.


## How it works

`src/physics/` holds the tested CPU versions: Kerr light rays in Cartesian Kerr-Schild coordinates, the
camera frame, the Page-Thorne disk temperature and blackbody colour. `src/render/trace.wgsl` mirrors the
ray integrator on the GPU. Each view is traced once into a buffer that records where each ray passes
through the disk layer; every frame the gas is marched along those passes. `src/sim/` is the gas.

## Simplifications

The gas is a transport model, not magnetohydrodynamics; the disk temperature is turned far down; fine
texture is painted; rays are straight while crossing the thin disk layer; no lens flare or light-travel delay.

## Check it

```sh
npm test          # physics, GPU-against-CPU and rendering tests
npm run build
npx vite-node scripts/snapshot.ts .   # writes film.png and physics.png
```
