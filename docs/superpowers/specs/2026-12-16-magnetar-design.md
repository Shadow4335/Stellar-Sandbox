# Magnetar tab: design

## Intent

Add a fifth view, **Magnetar**: a neutron star whose magnetic field, not its spin, powers it. You can twist
the field, watch X-rays light up around it, and set off a giant flare.

**Goals**

- A twisted magnetic field computed from a published model, not drawn by hand.
- Numbers (field, age, power, sizes) worked out from the period, its rate of change and the twist.
- A giant flare you trigger: crust crack, short bright spike, then a fading tail that pulses as the star turns.
- Smooth motion at 60 fps at full window size, checked by measuring.

**Non-goals:** a magnetohydrodynamic simulation, sound inside the tab (the intro does get sound), and any
change to what the other four views draw.

**This has failed if** it looks like the Pulsar tab in a new colour, the flare strobes, or a drawn effect is
presented as computed physics.

## Approaches considered

| Approach | Gain | Cost | Decision |
|---|---|---|---|
| A. Its own tab | Room for the twisted field and flares | Most work; five tabs crowd the header | **Chosen** |
| B. Switch in the Pulsar tab | Reuses the view and header | Changes the Pulsar view | Rejected |
| C. Presets in the Pulsar tab | Quickest | Looks like a pulsar, no flares | Rejected |

## What you see

| Part | Physics | Motion |
|---|---|---|
| Star | 1.4 Suns, 12 km; bent light as in the Pulsar tab; hot spots where twisted field lines land | Turns once every few seconds, shown at its real rate |
| Twisted field | Self-similar twisted dipole (Thompson, Lyutikov and Kulkarni 2002), solved for the chosen twist; no twist gives the plain dipole | Currents stream along the lines |
| X-ray glow | Brightest near the radius where electrons resonate with 1 keV X-rays, about ten star radii | Shimmers with the currents |
| Giant flare | Spike under a second, then a trapped fireball fading over minutes, pulsing with the spin | Field snaps to a smaller twist; the tail plays faster than life and a caption says so |
| Sky | The shared starfield and Milky Way | None |

Core formulas, each with a test:

- Surface field `3.2e19 sqrt(P Pdot)` gauss; age `P / 2 Pdot`; spin-down power `4π² I Pdot / P³`.
- The twisted dipole: the solved field matches a dipole at zero twist and grows more twisted with the setting.
- Resonant radius `R (B / 2 B_res)^(1/3)`, with `B_res` the field where the electron cyclotron energy is 1 keV.
- Field compared with the quantum critical field, 4.4 × 10¹³ gauss.

X-rays are invisible, so their colours are chosen. The caption says so.

## The tab

- **Presets:** SGR 1806−20, SGR 1900+14, 1E 2259+586 and Swift J1818.0−1607, plus your own.
- **Sliders:** Period, Field, Twist, Tilt, Viewing angle, Zoom.
- **Buttons:** Starquake, Pause, From Earth, Reset, hand control, Readout.
- **Light curve** of what a telescope would record, including the flare.
- **Field guide:** how strong the field is, what powers it, the twist, giant flares, whether one could hurt
  us, and how it differs from a pulsar. Sources listed.
- A tour, a fifth intro door and a magnetar act in the intro.

Preset values come from the McGill Magnetar Catalog during the build and are listed with their sources.

## Safety

The flare brightens once and fades. Nothing flashes more than three times a second. With reduced motion set,
the view starts paused and the flare's peak is dimmed.

## Parts

- New: `src/magnetar/` (`physics.ts`, `twist.ts`, `presets.ts`, `readout.ts`, `renderer.ts`,
  `magnetar.wgsl`, `guide/`), `src/ui/magnetar.ts`, `src/ui/magnetar-guide.ts`, `tests/magnetar*.test.ts`
- Reused unchanged: the pulsar's camera and star physics, bloom, composite, sky, hand control, the pill
- Edited: `index.html`, `src/main.ts`, `src/style.css`, intro, tour, README

## Build order

1. Physics, twisted field and presets, tests first.
2. Star and twisted field.
3. X-ray glow, then the flare.
4. Controls, readout and light curve. **Review point: you look at it in the browser.**
5. Field guide, tour, intro door and intro act.
6. Header for five tabs, frame-time measurement, phone layout, README (with the missing Quasar section).

## Changes to existing pages

- The tab bar goes from four tabs to five, in one row. On phones "Solar System" is shortened to "Solar", and
  all labels may get smaller.
- The intro goes from four doors to five, with smaller door art on phones, and runs about 4 seconds longer.
- Text that says "four" changes to "five".
- The last card of another view's tour mentions the magnetar.

## Simplifications

- The twisted field is the idealised self-similar one; a real star's twist is patchy.
- The X-ray glow is placed by the resonant radius, not by tracing how photons scatter.
- The crust crack and fireball are painted. Flare timing follows the 2004 flare of SGR 1806−20.
