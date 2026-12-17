# Gravastar tab: design

## Intent

Add a sixth view, **Gravastar**: a proposed alternative to a black hole, with no horizon and no singularity.
It shows what such an object would look like and how it could be told apart from a black hole.

**Goals**

- Light paths, redshift, shell stresses and ringing worked out from published equations.
- A comparison with a black hole of the same mass in one click.
- It is plain at every step that a gravastar is hypothetical and has never been observed.
- Smooth motion at 60 fps at full window size, checked by measuring.

**Non-goals:** spin, the formation of a gravastar, a merger simulation, sound inside the tab (the intro does
get sound), and any change to what the other five views draw.

**This has failed if** the view is only the black hole with a new label, a painted effect is presented as
computed physics, or it suggests gravastars are known to exist.

## Approaches considered

| Approach | Gain | Cost | Decision |
|---|---|---|---|
| A. Its own tab | Exact non-spinning maths, existing views unchanged | A sixth tab is tight on phones | **Chosen** |
| B. Third choice beside Black hole / White hole | No new tab, reuses the Gargantua disk | No spinning solution to match Gargantua, changes an existing view | Rejected |

## Model

The thin-shell gravastar of Visser and Wiltshire (2004), a simplified form of Mazur and Mottola's proposal:

- **Core:** de Sitter space, `f = 1 − r²/L²`. Its vacuum energy has negative pressure and pushes outward.
- **Shell:** infinitely thin, at radius `R` just outside the horizon radius `r_s = 2GM/c²`.
- **Outside:** Schwarzschild, `f = 1 − r_s/r`, the same as a black hole that does not spin.
- `L² = R³/r_s`, so the core supplies all the mass and `f` is continuous at the shell. The shell then has
  pressure but no mass of its own.

## What you see

| Part | Physics | Motion |
|---|---|---|
| Shell, opaque | Light that reaches `R` stops there. Below `R = 1.5 r_s` the silhouette is exactly a black hole's, and above it the silhouette grows | None |
| Shell, see-through | Light keeps the same local angle as it crosses. Inside de Sitter space its path is a straight chord in `r, φ` | Images through the core move as you orbit |
| Glow | Blackbody at a chosen temperature, shifted by `√(1 − r_s/R)` and dimmed by the fourth power of that | Slow mottling, painted |
| Disk (on or off) | Non-spinning thin disk from `3 r_s`, with Doppler and gravitational shifts | Keplerian |
| Sky | The shared starfield and Milky Way, bent | None |
| Echoes | Axial gravitational wave equation (Regge-Wheeler outside, its de Sitter form inside), solved numerically | A pulse runs in, and a chart draws what a distant detector records, beside the black hole's |

Core formulas, each with a test:

- Outside light paths `u'' = −u + 1.5 r_s u²`; inside, a straight chord; across the shell
  `b √f` is the same on both sides.
- Silhouette radius: `(3√3/2) r_s` for `R ≤ 1.5 r_s`, else `R / √(1 − r_s/R)`.
- Shell pressure from the Israel junction conditions, `p = 3 r_s / (16π R² √f)` with `G = c = 1`; its surface
  density is zero.
- The black hole's ringing from the same solver matches the known fundamental mode, `Mω = 0.3737 − 0.0890i`.
- Echo spacing matches twice the light travel time between the light ring and the centre.

The matching condition for waves at the shell is to be taken from Pani and others (2009) and checked during
the build.

## The tab

- **Presets:** "if it were a gravastar": a 30 Sun merger remnant, Sagittarius A* and M87*.
- **Sliders:** Mass, Shell size (`R/r_s − 1`, logarithmic, `10⁻⁶` to `1.8`), See-through, Shell temperature.
- **Buttons:** Black hole (swap to compare), Disk, Strike it, Pause, Reset, hand control, Readout.
- **Readout:** horizon and shell radii, silhouette size, redshift of the shell, shell pressure, echo delay in
  seconds, and whether today's telescopes or detectors could tell the difference.
- **Field guide:** what a gravastar is, why anyone proposed it, what holds it up, why it looks like a black
  hole, echoes, what observations say, and whether it is real. Sources listed.
- A tour, a sixth intro door and a gravastar act in the intro.

## Safety

Nothing flashes more than three times a second. With reduced motion set, the view starts paused.

## Parts

- New: `src/gravastar/` (`physics.ts`, `echo.ts`, `presets.ts`, `readout.ts`, `renderer.ts`,
  `gravastar.wgsl`, `guide/`), `src/ui/gravastar.ts`, `src/ui/gravastar-guide.ts`, `tests/gravastar*.test.ts`
- Reused unchanged: bloom, composite, sky, blackbody, disk physics, hand control, the pill
- Edited: `index.html`, `src/main.ts`, `src/style.css`, intro, tour, README

## Build order

1. Physics and light paths, tests first.
2. Shell, core, disk and sky.
3. Echo solver and chart.
4. Controls and readout. **Review point: you look at it in the browser.**
5. Field guide, tour, intro door and intro act.
6. Six-tab header, frame-time measurement, phone layout, README.

## Changes to existing pages

- The tab bar goes from five tabs to six. On phones it becomes two rows of three.
- The intro goes from five doors to six, with smaller door art, and runs about 4 seconds longer.
- Text that says "five" changes to "six".
- The last card of another view's tour mentions the gravastar.

## Simplifications

- No spin. Real compact objects spin, and only slowly spinning gravastar solutions are known.
- The shell has no thickness or mass of its own, only pressure. Ordinary matter cannot do that. The full
  proposal has a thick shell of stiff matter.
- See-through assumes the shell's matter lets light pass untouched. Nobody knows whether it would.
- The shell's temperature is a free choice, and its mottling is painted.
- The echoes are those of one simple pulse, not of a real merger.

## Added after the first look: a shell with mass

The user asked for a more realistic model and physics. A "Shell mass" slider (0 to 90% of the whole, 20% by
default) sets how much the de Sitter core does not supply. It replaces the fixed massless shell, which remains at 0.

- Surface density and pressure from the Israel junction conditions; the readout says whether pressure stays
  within energy density.
- Radial stability (Poisson and Visser's method): the range of sound speeds in the shell that hold it still.
- The core's clocks run √(f_core/f_shell) slower: light bends on crossing, and axial waves meet a spike in the
  potential and a far longer cavity.
- For Sagittarius A* and M87*, the glow a surface would have if infalling gas stopped on it (Broderick and
  Narayan), which is not seen.
- Still left out: spin. No exact rotating gravastar is known, so adding it would mean inventing the interior.
