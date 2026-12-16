# Quasar tab: design

## Intent

Add a fourth view, **Quasar**, that shows one quasar from its black hole out to the ends of its jets in a
single continuous zoom. The model follows real physics, and it moves smoothly.

**Goals**

- One zoom control spanning about nine powers of ten, with no cuts, pops or jitter between layers.
- Sizes, brightness, colour and speeds worked out from the black hole's mass, spin, feeding rate, jet speed
  and the viewing angle.
- Fluid motion: swirling gas, orbiting clouds, knots streaming down the jets.
- 60 fps at full window size, checked by measuring.

**Non-goals:** a magnetohydrodynamic simulation, cosmology beyond a few stated distances, sound, and any
change to what the other three views draw.

**This has failed if** layers visibly swap during a zoom, motion stutters or flashes, or a drawn effect is
presented as computed physics.

## Approaches considered

| Approach | Gain | Cost | Decision |
|---|---|---|---|
| A. New tab, continuous zoom | Shows the sense of scale | Most shader work | **Chosen** |
| B. New tab, four fixed scenes | Simpler to tune | Loses the sense of scale | Rejected |
| C. Switch in the Simulation tab | Reuses the Gargantua renderer | Jets and dust do not fit, and it changes an existing view | Rejected |

## The layers

| Layer | Typical size | Physics | Motion |
|---|---|---|---|
| Black hole and accretion disk | light-hours to light-days | Light paths integrated around a non-spinning hole; Novikov-Thorne temperature, inner edge from spin; blackbody colour; Doppler boost and gravitational redshift | Differential Keplerian rotation, turbulence carried with the gas |
| Broad-line gas clouds | light-months | Radius from the measured radius-luminosity relation; line width from orbital speed | Keplerian orbits |
| Dusty torus | light-years | Inner edge where dust evaporates, growing as the square root of luminosity; hides the core from the side | Slow rotation, drifting clumps |
| Jets and lobes | up to hundreds of thousands of light-years | Narrowing near the base; Doppler boost; counter-jet dimmed; apparent faster-than-light knots, including light travel time | Knots and turbulence streaming outward, gentle helical twist |
| Host galaxy | tens of thousands of light-years | Smooth elliptical light profile, far fainter than the core | None |

Core formulas, each with a test:

- Eddington luminosity `1.26e38 (M/Msun)` erg/s; luminosity is a chosen share of it.
- Radiative efficiency `1 - E_isco(spin)`; accretion rate `L / (efficiency c²)`.
- Jet Doppler factor `1 / (Γ(1 - β cos θ))`; apparent speed `β sin θ / (1 - β cos θ)`.
- What the viewer sees: down the jet, a **blazar**; inside the torus opening, a **quasar**; through the torus,
  a **hidden core**.

## Smooth and fluid movement

- Zoom is eased, and works on the logarithm of the size, so each step feels the same at every scale.
- Each layer is drawn in its own units and cross-faded over a wide band. This avoids the precision jitter
  that one shared coordinate system would cause.
- Noise is carried by the flow and re-seeded in two overlapping phases, so it never winds into stripes.
- Every clock advances by elapsed time and wraps on the CPU, so dropped frames do not cause jumps.
- Real time scales run from days to many thousands of years. Each scale is sped up by its own factor, and a
  caption states it.
- Soft glow is drawn at half resolution. Target: under 12 ms of GPU time per frame at 2160×1396.
- Reduced-motion setting starts paused. Nothing blinks faster than three times a second.

## The tab

- **Presets:** 3C 273, 3C 279 (a blazar) and TON 618 (one of the most massive known), plus your own.
- **Sliders:** Zoom, Viewing angle, Mass, Feeding rate, Spin, Jet speed. **Pause**, **From Earth**, **Reset**,
  hand control, a scale bar, and a readout.
- **Field guide** like the pulsar's, with figures for scale, viewing angle and faster-than-light motion.
- A tour, and a fourth door on the intro.

Preset values (mass, redshift, luminosity, jet angle and speed) are taken from published measurements during
the build, with sources listed in the guide. Several are uncertain by a factor of two or more, and the readout
says so.

## Parts

- `src/quasar/`: `physics.ts`, `presets.ts`, `readout.ts`, `camera.ts`, `renderer.ts`, `core.wgsl`,
  `volume.wgsl`, `guide/`
- `src/ui/quasar.ts`, `src/ui/quasar-guide.ts`
- Reused unchanged: bloom, composite, sky, blackbody and disk physics, hand control, the pill
- Edited: `index.html`, `src/main.ts`, `src/style.css`, intro, tour, README
- Tests: `tests/quasar*.test.ts`

## Build order

1. Physics and presets, tests first.
2. Black hole and disk.
3. Zoom, then clouds, torus, jets and galaxy.
4. Controls and readout. **Review point: you look at it in the browser.**
5. Field guide, tour and intro door.
6. Frame-time measurement, phone layout, README.

## Changes to existing pages

- The tab bar goes from three tabs to four. On phones it needs smaller labels or a second row.
- The intro goes from three doors to four.
- The tour and intro text change to mention four views.

## Simplifications

- Light bending near the hole ignores spin; spin only sets the disk's inner edge and efficiency. The disk is
  not the same model as Gargantua's.
- The torus has a fixed shape and opening angle.
- Jets are a prescribed flow with a set speed, not computed from the magnetic field.
- Cloud, dust and jet texture is painted.
