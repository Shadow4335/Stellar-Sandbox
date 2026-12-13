# Gargantua Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A live browser Gargantua on vgpu, with a film/physics toggle and an interactive explainer tab.

**Architecture:** One Kerr light-ray integrator written twice: TypeScript (f64, the tested reference,
also drives the explainer's ray launcher) and WGSL. The GPU bakes ray results into a G-buffer when
camera, spin or size change, then shades the animated disk, stars, bloom and tone map every frame.

**Tech Stack:** TypeScript, Vite, vgpu 0.6.0, `@vgpu/wgsl` Vite loader, vitest, pngjs (tests only).

**Spec:** `docs/superpowers/specs/2026-12-13-gargantua-design.md`

## Global Constraints

- vgpu API shapes come from the installed docs (`node_modules/.bin/vgpu docs`), not memory.
- No UI framework, no film assets or music, no deployment.
- Without WebGPU: show a message; the explainer tab still works.
- Units: G = c = M = 1 in all ray code. Spin axis +z, disk in z = 0, disk rotates toward +φ.
- Spin range 0 to 0.999, default 0.6. Disk from ISCO(spin) to 20. Default view 3.4° above the
  disk, distance 40. Default look: film.
- Any approximation is stated in the explainer.
- No git commits unless the user asks.

## Review Focus

- WebGPU missing or device lost: readable message, no blank page.
- Window resize, or tab hidden then shown: canvas stays sharp, no stretched or stale G-buffer.
- Camera dragged over a pole or zoomed to the limits: no NaN pixels, no flip (clamp elevation ±80°, distance 12 to 80).
- Spin at 0 and 0.999: no NaN, no speckle ring at the horizon.
- Explainer inputs at slider extremes: finite, readable numbers.

## Files

| File | Job |
|---|---|
| `src/physics/kerr.ts` | Ray integrator, horizon, ISCO, redshift (CPU) |
| `src/physics/calc.ts` | Time dilation and tidal calculators |
| `src/render/trace.wgsl` | Same integrator in WGSL |
| `src/render/bake.wgsl`, `shade.wgsl`, `bloom.wgsl`, `composite.wgsl` | GPU passes |
| `src/render/camera.ts` | Orbit state, clamps, camera basis |
| `src/render/renderer.ts` | Pass graph, rebake logic, quality |
| `src/ui/sim.ts` | Controls and pointer input |
| `src/explainer/{index,rays,dilation,spaghetti,anatomy,facts}.ts` | Explainer widgets |
| `src/main.ts`, `index.html`, `src/style.css` | Tabs and layout |

---

### Task 1: Scaffold and CPU physics

**Files:** Create `vite.config.ts`, `tsconfig.json`, `.gitignore`, `src/wgsl-env.d.ts`,
`src/physics/kerr.ts`, `tests/kerr.test.ts`; modify `package.json` (`"type": "module"`, scripts
`dev`, `build` = `tsc --noEmit && vite build`, `test` = `vitest run`; add `@vgpu/wgsl`, `pngjs`).

**Produces:**
```ts
type Vec3 = [number, number, number];
horizonRadius(a: number): number
iscoRadius(a: number): number                 // prograde, Bardeen-Press-Teukolsky
ksRadius(pos: Vec3, a: number): number
initRay(pos: Vec3, dir: Vec3, a: number): {x: Vec3; p: Vec3}   // backward ray from a camera
hamiltonian(x: Vec3, p: Vec3, a: number): number
traceRay(pos: Vec3, dir: Vec3, a: number, opts?: {diskOuter?: number; maxSteps?: number; recordPath?: boolean}):
  {outcome: "captured" | "escaped"; hits: {r: number; phi: number; g: number}[]; direction: Vec3; path: Vec3[]}
redshift(r: number, a: number, lambda: number): number
```

- [ ] **Step 1: Failing tests**

```ts
test("radii", () => {
  expect(horizonRadius(0)).toBeCloseTo(2, 10);
  expect(iscoRadius(0)).toBeCloseTo(6, 6);
  expect(iscoRadius(0.6)).toBeCloseTo(3.829, 2);
});
// Equatorial photon from (60,0,0) with physical impact parameter λ = -(x*py - y*px).
// Captured iff λ is between the exact Kerr critical values.
const pro = (a) => -a + 6 * Math.cos(Math.acos(-a) / 3);
const retro = (a) => -a - 6 * Math.cos(Math.acos(a) / 3);
test.each([0, 0.6, 0.999])("shadow edges a=%f", (a) => {
  for (const edge of [pro(a), retro(a)]) {
    expect(traceRay(...aimed(edge * 0.98, a)).outcome).toBe("captured");
    expect(traceRay(...aimed(edge * 1.02, a)).outcome).toBe("escaped");
  }
});
test("H stays near zero along a bent ray", ...); // |H| < 1e-4 at every path point, a = 0.9
test("approaching side is blueshifted", () => {
  expect(redshift(10, 0, +9)).toBeGreaterThan(1);
  expect(redshift(10, 0, -9)).toBeLessThan(0.75);
});
```
`aimed(b, a)` is a test helper that bisects the direction angle until the initial λ equals `b`.

- [ ] **Step 2:** `npm test` fails (module missing).
- [ ] **Step 3: Implement.** Kerr-Schild Cartesian coordinates, RK4. A backward ray in spin `a`
  is a forward ray in spin `-a`, so integrate with `s = -a` (regular at the horizon) and `p_t = -1`:

```
r²  = ½(ρ² − s² + √((ρ² − s²)² + 4s²z²)),  D = r⁴ + s²z²,  A = r² + s²
f   = 2r³/D
l   = ((rx + sy)/A, (ry − sx)/A, z/r),     k = 1 + l·p
dx  = p − f k l
dp  = ½ (∇f) k² + f k ∇(l·p)
∇r  = (x r³, y r³, z r A)/D
∇f  = 6r²∇r/D − 2r³(4r³∇r + 2s²z ẑ)/D²
N   = r(x px + y py) + s(y px − x py),     l·p = N/A + z pz/r
∇(l·p) = ∇N/A − 2rN∇r/A² + (pz/r) ẑ − z pz ∇r/r²
∇N  = ∇r (x px + y py) + r(px, py, 0) + s(−py, px, 0)
initRay: n = unit(dir), m = l·n, p = n · (fm + √(f²m² + (1 − fm²)(1 + f))) / (1 − fm²)
step: h = clamp(0.08 (r − 0.9 r₊), 0.005, 0.08 r)
captured: r < 1.02 r₊, or maxSteps (default 2000) used up
escaped: r > max(100, camera distance + 10) and moving outward
disk hit: z changes sign, interpolate, keep if iscoRadius(a) ≤ r ≤ diskOuter (first 2)
g = 1/(uᵗ(1 − Ωλ)),  Ω = 1/(r^1.5 + a),  λ = −(x py − y px)
uᵗ = 1/√(−(g_tt + 2 g_tφ Ω + g_φφ Ω²))     (Boyer-Lindquist, equatorial, spin +a)
```
- [ ] **Step 4:** `npm test` passes.

### Task 2: GPU bake that matches the CPU

**Files:** Create `src/render/trace.wgsl`, `bake.wgsl`, `camera.ts`, `tests/bake.test.ts`.

**Consumes:** Task 1. **Produces:**
```ts
interface Orbit { azimuth: number; elevation: number; distance: number; fov: number }
defaultOrbit: Orbit
clampOrbit(o: Orbit): Orbit
cameraBasis(o: Orbit): {position: Vec3; forward: Vec3; right: Vec3; up: Vec3}
pixelDirection(o: Orbit, uv: [number, number], aspect: number): Vec3
```
Bake output, three `rgba16float` attachments: `hit1 = (r, phi, g, 1)`, `hit2` likewise,
`sky = (dir.xyz, escaped ? 1 : 0)`. WGSL step limit 500, step factor tuned in f32.

- [ ] **Step 1: Failing tests** (headless `vgpu/node`): bake 64×36 at spin 0.6 and compare with
  `traceRay` on a fixed grid of 40 pixels: outcome matches for at least 38; where both hit the disk
  `|r_gpu − r_cpu| < 0.2` and `|g_gpu − g_cpu| < 0.02`. No NaN or Inf in any channel at spin 0 and 0.999.
  Also `clampOrbit` keeps elevation within ±80° and distance within [12, 80].
- [ ] **Step 2:** `npm test` fails.
- [ ] **Step 3:** Implement (read the vgpu docs for `draw`/`effect`, multiple render targets, pixel
  readback and `resolveShader` first).
- [ ] **Step 4:** `npm test` passes.

### Task 3: Shading, both looks, bloom

**Files:** Create `shade.wgsl`, `bloom.wgsl`, `composite.wgsl`, `renderer.ts`, `tests/render.test.ts`,
`scripts/snapshot.ts`.

**Produces:**
```ts
interface Settings { look: "film" | "physics"; spin: number; quality: "low" | "medium" | "high" }
createRenderer(gpu, output, settings: Settings): {
  setOrbit(o: Orbit, dragging: boolean): void; update(s: Partial<Settings>): void;
  resize(width: number, height: number): void; frame(time: number): void; dispose(): void }
```
Disk: procedural noise sheared by Ω(r), two-phase crossfade so it never winds up. Film: warm
palette, ignores `g`. Physics: intensity × g³ and colour temperature × g. Stars from `sky.xyz`.
Quality scale 0.5 / 0.75 / 1.0; 0.35 while dragging. Rebake only on orbit, spin, quality or size change.

- [ ] **Step 1: Failing tests:** at 320×180 default view, film look: left and right disk-region
  brightness within 20% of each other; physics look: left at least 2× right; shadow centre pixel
  is near black in both.
- [ ] **Step 2:** `npm test` fails.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` passes; `node_modules/.bin/vite-node scripts/snapshot.ts` writes
  `film.png` and `physics.png`; look at both and tune until the film view reads as Gargantua
  (disk band across the shadow, halo arcing above and below, thin photon ring).

### Task 4: App shell and simulation tab

**Files:** Create `index.html`, `src/main.ts`, `src/style.css`, `src/ui/sim.ts`.

**Consumes:** `createRenderer`, `clampOrbit`, `defaultOrbit`.

Controls: Film/Physics toggle, spin slider, quality select, reset view. Drag orbits, wheel and
pinch zoom. Tabs: Simulation, Explainer; rendering pauses on the Explainer tab.

- [ ] **Step 1:** Implement, including the no-WebGPU and device-lost messages.
- [ ] **Step 2:** `npm run build` succeeds.
- [ ] **Step 3:** In a real browser: drag, zoom, toggle, spin extremes, resize, tab switching.
  No console errors. Note frame rate at High.

### Task 5: Explainer tab

**Files:** Create `src/physics/calc.ts`, `tests/calc.test.ts`, `src/explainer/*.ts`.

**Consumes:** `traceRay`, `horizonRadius`, `iscoRadius`.
**Produces:** `hoverTimeFactor(rOverHorizon: number): number` = `1/√(1 − 1/x)`;
`tidalStretch(solarMasses: number, heightM: number, radiusM: number): number` = `2GMh/r³`;
`schwarzschildRadiusM(solarMasses: number): number`; `mountExplainer(el: HTMLElement): void`.

- [ ] **Step 1: Failing tests**

```ts
expect(hoverTimeFactor(2)).toBeCloseTo(Math.SQRT2, 6);
expect(schwarzschildRadiusM(1e8) / 2.953e11).toBeCloseTo(1, 2);
expect(tidalStretch(1e8, 1.8, schwarzschildRadiusM(1e8)) / 1.86e-6).toBeCloseTo(1, 1);
expect(tidalStretch(10, 1.8, schwarzschildRadiusM(10)) / 1.86e8).toBeCloseTo(1, 1);
```
- [ ] **Step 2:** fails. **Step 3:** implement `calc.ts`. **Step 4:** passes.
- [ ] **Step 5: Widgets.** Ray launcher (2D canvas, equatorial, impact parameter and spin sliders,
  escaped / captured verdict, plus "orbits first" when the ray circles more than once); time-dilation slider (hovering observer, non-spinning) with a Miller's
  planet preset (1 hour = 7 years, factor ≈ 61,000, needs spin within about 1.3×10⁻¹⁴ of maximum
  and an orbit, not hovering); spaghettification calculator (mass 1 to 10¹⁰ suns, torn inside or
  outside the horizon at 10 g); clickable SVG anatomy (singularity, event horizon, ergosphere,
  photon orbit, ISCO, accretion disk, shadow); fact cards on Thorne, the film's rendering, M87*,
  Sgr A* and gravitational waves; "what this simulation simplifies" note (thin disk, artistic
  colours, camera treated as locally flat, spin capped at 0.999).
  Check each fact against a source before writing it.
- [ ] **Step 6:** `npm test && npm run build`; click through every widget in a browser.

### Task 6: README

- [ ] `README.md`: `npm install`, `npm run dev`, browser requirement, controls, simplifications.
