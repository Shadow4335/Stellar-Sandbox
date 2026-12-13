# Gargantua v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A thick, physically coloured, glowing and absorbing disk fed by a live gas simulation.

**Architecture:** The bake traces each pixel from a relativistic camera frame and records up to three
passes through the disk layer. Each frame the shader marches gas along those short segments, reading
density and heat from a compute simulation on a polar grid. CPU versions of the new physics are the
tested references.

**Tech Stack:** As v1.

**Spec:** `docs/superpowers/specs/2026-12-13-gargantua-v2-design.md`

**Prerequisite:** fix the v1 final-review findings (each with a failing test first) and commit.

## Global Constraints

- All v1 constraints hold (units G = c = M = 1, spin 0 to 0.999, film look default, vgpu APIs from
  the installed docs).
- Branch `gargantua-v2`; commit after each task.
- 30 fps or better at High, 60 at Low, full window on this Mac.
- Every new simplification is listed in the explainer.

## Review Focus

- Tab hidden for minutes, then shown: simulation takes one bounded step, no blow-up.
- "Drop a clump" pressed repeatedly: brightness stays bounded, gas drains afterwards.
- Spin changed while running: disk inner edge and orbit rates update, no NaN.
- Camera inside the disk layer's height or at distance 12: no black or white frame.
- A device with smaller GPU limits: clear message or lower quality, not a blank canvas.

---

### Task 1: Camera frame and adaptive integrator (CPU)

**Files:** Create `src/physics/observer.ts`, `tests/observer.test.ts`; modify `src/physics/kerr.ts`.

**Produces:**
```ts
interface Frame { pos: Vec3; u: Vec4; e: [Vec4, Vec4, Vec4] }   // e = right, up, forward
cameraFrame(pos, basis: {right: Vec3; up: Vec3; forward: Vec3}, a: number): Frame
frameRay(frame: Frame, n: Vec3, a: number): {x: Vec3; p: Vec3; eCam: number}
traceState(x: Vec3, p: Vec3, a: number, opts): TraceResult   // Dormand-Prince 5(4), tol option
segments added to TraceResult: {from: Vec3; to: Vec3}[]      // first 3 stretches inside the disk layer
```
`traceRay` keeps its signature (used by the explainer) and calls `traceState`.

Camera frame, in the traced spacetime (`s = -a`, `g = η + f l l`, `l_μ = (1, l)`), for the
zero-angular-momentum observer:
```
u_μ ∝ -(1, -(2r/Δ) ∂_i r),  Δ = r² - 2r + s²   → raise, normalise to u·u = -1
e_k = Gram-Schmidt of (0, basis_k) against u and each other, using g
photon p^μ = u^μ + n^k e_k^μ;  lower; divide by -p_t;  eCam = -p_μ u^μ
```
Disk layer: `|z| < 2 H(r)`, `H = 0.02 r`, `1.1 r₊ ≤ r ≤ 20`. Near it limit the step to
`max(0.5 |z|, H)`.

- [ ] **Step 1: Failing tests:** frame vectors orthonormal to 1e-10 at spin 0.9; `frameRay` momentum
  satisfies `|H| < 1e-10`; at spin 0, distance 10 the shadow half-angle equals
  `asin(√27 · √0.8 / 10)` within 0.2% and `eCam = 1/√0.8`; v1 shadow-edge tests still pass with
  drift `< 1e-5`; an edge-on ray through the disk yields one segment whose ends satisfy `|z| ≤ 2H`.
- [ ] **Step 2:** `npm test` fails. **Step 3:** implement. **Step 4:** passes. **Step 5:** commit.

### Task 2: Disk temperature and colour (CPU)

**Files:** Create `src/physics/disk.ts`, `src/physics/blackbody.ts`, `tests/disk.test.ts`.

**Produces:**
```ts
pageThorneFlux(r: number, a: number): number        // unnormalised, 0 at and inside ISCO
temperatureProfile(a: number, size: number): Float32Array   // r in [iscoRadius(a), 20], peak = 1
blackbodyRGB(kelvin: number): Vec3                  // linear sRGB, Planck × CIE 1931 (Wyman fits)
blackbodyTable(size: number, minK: number, maxK: number): Float32Array  // rgba
```
Flux, `x = √r`, `x0 = √isco`, `x1,2 = 2cos((acos a ∓ π)/3)`, `x3 = -2cos(acos a / 3)`:
```
F = B / (x⁴ (x³ - 3x + 2a))
B = x - x0 - 1.5 a ln(x/x0) - Σ_i 3 (x_i - a)² / (x_i (x_i - x_j)(x_i - x_k)) · ln((x - x_i)/(x0 - x_i))
drop a term whose |x_i| < 1e-6 (spin 0)
```
- [ ] **Step 1: Failing tests:** flux 0 at ISCO; at spin 0 the maximum is at `r = 9.55 ± 0.15`;
  `flux(2000)/flux(1000)` within 5% of `1/8`; finite at spin 0 and 0.999; 6500 K is near white
  (channels within 15%), 3000 K has `r > g > b`, 15000 K has `b > r`; luminance rises with T.
- [ ] **Steps 2-5** as Task 1.

### Task 3: GPU bake v2

**Files:** Modify `trace.wgsl`, `bake.wgsl` (now compute), `bake.ts`, `tests/bake.test.ts`.

**Consumes:** Task 1. **Produces:** an `rgba16float` 2D array texture, 8 layers:
`header = (λ, eCam, segmentCount, escaped)`, `sky = (dir, 0)`, then `from`, `to` for 3 segments.
`createBake(gpu, size).render(orbit, spin)` keeps its signature.

- [ ] **Step 1: Failing tests:** on the v1 40-pixel grid at spin 0.6, outcome matches CPU for ≥ 38,
  segment counts match for ≥ 36, matching segment ends within 0.25; no NaN at spin 0 and 0.999.
- [ ] **Steps 2-5.** Read vgpu docs for compute and storage textures first.

### Task 4: Volumetric shading

**Files:** Modify `shade.wgsl`, `renderer.ts`, `tests/render.test.ts`, `scripts/snapshot.ts`.

**Consumes:** Tasks 2 and 3. `Settings` unchanged.

Per segment, nearest first: sample along the chord (6 / 10 / 14 by quality, jittered), density =
surface density × `exp(-z²/2H²)` × 3D noise detail; emitted `T = Tpeak · profile(r)` with a small
floor inside ISCO; physics look uses `g·T` where `g = redshift(r, a, λ) · eCam`, film uses `T`;
source = `blackbody(gT) · (gT/Tpeak)⁴`; absorb by `exp(-κρ ds)`. Surface density is a fixed
profile until Task 6. `Tpeak = 5500 K`. Stars are shifted by `eCam` in the physics look.

- [ ] **Step 1: Failing tests:** v1 look tests still hold (film symmetric at spin 0, physics left ≥ 2×
  right, shadow dark); at 2° elevation the disk covers more rows at x = 40 than a zero-thickness
  disk would (≥ 4 of 180); disk behind gas is dimmed (absorption).
- [ ] **Steps 2-4.** Look at both snapshots and tune until it reads as Gargantua. **Step 5:** commit.

### Task 5: Gas simulation

**Files:** Create `src/sim/gas.wgsl`, `src/sim/gas.ts`, `tests/gas.test.ts`.

**Produces:**
```ts
createGas(gpu, spin: number): {
  buffer;                       // vec4 per cell: density, heat, 0, 0; 192 radial (log r) × 512 azimuthal
  step(dt: number, controls: {turbulence: number; infall: number}): void   // dt in M, clamped to 2
  dropClump(r: number, phi: number): void
  setSpin(a: number): void
  read(): Promise<Float32Array>
}
```
Conservative update: each ring rotates by `Ω dt`, `Ω = 1/(r^1.5 + a)` (periodic interpolation);
then upwind finite-volume fluxes for inward drift (fast inside ISCO) and a divergence-free
turbulence from a time-varying stream function, substepped to keep Courant < 0.5. Outer edge
refills to the profile; inner edge drains. Heat follows the gas and decays.

- [ ] **Step 1: Failing tests:** 2000 steps: no NaN, no negative density, total mass within 20% of
  start; a clump at r = 10, spin 0.6, turbulence and infall 0, after `t = 50` is at azimuth
  `φ0 + 50 Ω(10)` within one cell; `dropClump` adds mass; `step(1000, …)` behaves as `step(2, …)`.
- [ ] **Steps 2-5.**

### Task 6: Wire in, controls, explainer, speed

**Files:** Modify `renderer.ts`, `shade.wgsl`, `ui/sim.ts`, `index.html`, `style.css`,
`explainer/index.ts`, `README.md`.

Controls: Pause, Turbulence, Infall, "Drop a clump". Simulation steps only while the tab is shown.
Reduced motion starts paused. Explainer: temperature and colour section, and the simplifications
(transport model not MHD, temperature lowered, slab drawn with straight segments).

- [ ] **Step 1:** Failing test: a dropped clump changes rendered disk pixels after some frames.
- [ ] **Step 2-4:** implement, test, build.
- [ ] **Step 5:** headless Chrome: every control, spin extremes, resize; record fps at Low and High and
  meet the target (reduce samples or resolution if not). Commit.
