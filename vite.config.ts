import { wgslVitePlugin } from "@vgpu/wgsl/loader-vite";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** Asks for the two Latin fonts with the page, not after the stylesheet has been read. */
const preloadFonts: Plugin = {
  name: "preload-fonts",
  transformIndexHtml: {
    order: "post",
    handler: (_html, { bundle }) =>
      Object.keys(bundle ?? {})
        .filter((file) => /(genos|jura)-latin-wght-normal.*\.woff2$/.test(file))
        .map((file) => ({
          tag: "link",
          attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true, href: `/${file}` },
          injectTo: "head" as const,
        })),
  },
};

export default defineConfig({
  plugins: [wgslVitePlugin(), preloadFonts],
  test: { testTimeout: 120_000, fileParallelism: false },
});
