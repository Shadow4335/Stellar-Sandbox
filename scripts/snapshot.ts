// Renders both looks headlessly to PNG: npx vite-node scripts/snapshot.ts <outDir>
import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { target } from "vgpu";
import { init } from "vgpu/node";
import { createRenderer } from "../src/render/renderer";

const [width, height] = [1280, 720];
const outDir = process.argv.at(-1)!;
const gpu = await init();
for (const look of ["film", "physics"] as const) {
  const out = target(gpu, { size: [width, height] });
  createRenderer(gpu, out, { look, spin: 0.6, quality: "high" }).frame(5);
  const png = new PNG({ width, height });
  png.data.set(await out.color.read({ mipLevel: 0, region: "all" }));
  writeFileSync(`${outDir}/${look}.png`, PNG.sync.write(png));
}
gpu.dispose();
