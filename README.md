# Gargantua

A live simulation of the black hole from *Interstellar*, built on [vgpu](https://vgpu.sh), with an
interactive explainer about black holes. An independent project, not affiliated with the film.

## Run it

```sh
npm install
npm run dev
```

Open the printed address in a browser with WebGPU (a current Chrome or Edge). The explainer tab works
without WebGPU.

## Controls

- Drag or arrow keys: orbit. Scroll, pinch or `+` / `-`: zoom.
- **As filmed** leaves out the colour and brightness shifts, as the film did. **With physics** adds them.
- **Spin** runs from 0 to 0.999 and opens at 0.6, the value used for the film's pictures.
- **Quality** sets the render resolution. Dragging always renders at reduced resolution.

## How it works

`src/physics/kerr.ts` integrates light rays in Kerr spacetime (Cartesian Kerr-Schild coordinates).
`src/render/trace.wgsl` is the same integrator on the GPU, and the tests compare the two. The GPU traces
each pixel once per view into a buffer, then shades the moving disk, stars and glow from it every frame.

## Simplifications

Thin disk with painted texture and colours; camera treated as standing in flat space; no lens flare;
starlight is bent but not colour-shifted.

## Check it

```sh
npm test          # physics, GPU-against-CPU and rendering tests
npm run build
npx vite-node scripts/snapshot.ts .   # writes film.png and physics.png
```
