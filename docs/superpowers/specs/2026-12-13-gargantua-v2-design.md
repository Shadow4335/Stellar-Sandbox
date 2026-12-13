# Gargantua v2: realistic gas, simulated motion (awaiting approval)

Builds on `2026-12-13-gargantua-design.md`. Anything not changed here still holds.

## Intent
Make Gargantua look more real and behave more physically. The user chose "A then B".

## Stage A: realistic gas and light
- A disk with thickness (flared, thin next to its radius) and 3D turbulent density, which both
  glows and absorbs along each ray.
- Temperature by radius from the Page-Thorne (Novikov-Thorne) profile for the current spin;
  colour from a blackbody at that temperature. Peak temperature is chosen to be visible
  (about 4500 to 6500 K; the film's disk used 4500 K). A real disk would be far hotter.
- With physics: the observed temperature is g times the emitted one, so colour and brightness
  shifts follow from one rule. As filmed: g = 1.
- Camera: a proper relativistic observer (zero angular momentum frame) instead of treating
  the camera as standing in flat space. Starlight is shifted to match.
- Error-controlled step size, for a sharper photon ring.

## Stage B: simulated gas
- A GPU simulation on a ring-shaped grid around the hole: gas orbits at the true Kerr rate,
  drifts inward, plunges inside the innermost stable orbit, and is stirred into clumps and
  spiral streaks. New gas enters at the outer edge.
- The renderer reads it for density and heating.
- Controls: pause, turbulence, infall speed, and "drop a clump".
- This is a simplified transport model, not magnetohydrodynamics. The explainer says so.

## Goals
- 30 fps or better at High on this Mac in a full window; still 60 fps at Low.
- The film look still reads as the film's Gargantua.

## Non-goals
Research-grade fluid or magnetic physics; lens flare or film assets; hosting.

## Approaches (drawing a thick disk)
1. March every ray through curved space every frame. Most exact, far too slow.
2. Bake each pixel's passes through the disk layer once per view, then each frame sample the
   gas along those short, nearly straight segments. Fast; ignores the slight bending inside
   the thin layer.
3. Fake thickness by stacking a few flat layers. Cheapest, visibly flat near edge-on.

Chosen: 2 (builder's call).

## Testing
CPU references for the temperature profile, blackbody colour and camera frame (checked against
the exact shadow size seen by a nearby observer); GPU compared with CPU; simulation checked
for no NaN, no negative density and steady total mass over a long run.
