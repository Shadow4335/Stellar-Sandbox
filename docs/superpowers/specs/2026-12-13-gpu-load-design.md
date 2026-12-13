# Lower GPU load: design

## Intent
Use less of the graphics card without losing detail.

## Measured
Headless, M5 Pro, 2160x1350, High: about 4.1 ms per frame; about 60% of it is recalculating the
disk's streak pattern at every sample. The app draws on every screen refresh (up to 120 Hz).

## Approaches
- **Chosen (all three):** tabulate the streak pattern once; cap drawing at 60 fps; stop redrawing
  while paused and nothing changes.
- Lower resolution or fewer samples: rejected, loses detail.

## Constraints
The picture must look the same. The table stays near 30 MB of graphics memory.

## Plan
1. `src/render/streaks.wgsl` holds the pattern; `streak-table.wgsl` fills a 1024x768x11 rgba8 3D
   texture (angle, radius 1..34, four neighbouring height slices per texel); `shade.wgsl` reads it
   with one fetch. Test: table against direct evaluation, then before/after snapshots.
2. `src/ui/pacer.ts`: `createPacer(fps)(now) => boolean`. Test: 60, 120, 144 Hz and a long gap.
3. `renderer.frame(time)` returns false and submits nothing when nothing changed. Test: paused,
   then each kind of change.
4. Headless Chrome: count canvas draws per second with vsync off and while paused; re-time a frame.
