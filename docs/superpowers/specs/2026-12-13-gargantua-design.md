# Gargantua: design (approved 2026-12-13)

## Intent
A live, interactive Gargantua (the black hole in Interstellar) in the browser, built on vgpu,
plus an explainer tab that teaches a curious non-physicist how black holes work.

## Goals
- Simulation tab: full-screen render, drag to orbit, scroll to zoom. Controls: Film / Physics
  toggle, spin, quality. Opens on the film look.
- Film look: symmetric warm disk, no Doppler or gravitational colour shift, as in the movie.
- Physics look: Doppler beaming and redshift, so one side of the disk is brighter and bluer.
- Explainer tab: light-ray launcher (escape / orbit / capture), time-dilation slider with
  Miller's planet (1 hour = 7 years), spaghettification calculator, clickable anatomy diagram,
  fun fact cards.

## Non-goals
- Research-grade accuracy or offline film-quality rendering.
- Film assets, music, or branding.
- Hosting or deployment. It runs locally.
- A fallback renderer for browsers without WebGPU (show a clear message instead).

## Stack
TypeScript, Vite, vgpu, no UI framework. Target: WebGPU browser such as Chrome.

## Approaches
1. Raymarch every pixel every frame. Simple, slow at high resolution.
2. Bake ray paths into a G-buffer when the camera or spin changes, then shade the animated disk
   from it each frame (the idea in vgpu's `optimized-black-hole` example). Fast when still,
   costs a rebake while orbiting.
3. Precompute lookup tables offline. Fastest, but inflexible with a spin control.

Chosen: 2 (builder's call, since the stack was left to the builder). Orbiting is interactive,
so the rebake runs at reduced resolution while dragging.

## Left to the builder
- Ray equations for spin (Kerr null geodesics, or a documented approximation if Kerr is too
  slow; any approximation must be stated in the explainer).
- Disk texture, bloom, tone mapping, UI styling.
