import { wgslVitePlugin } from "@vgpu/wgsl/loader-vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [wgslVitePlugin()],
  test: { testTimeout: 120_000, fileParallelism: false },
});
