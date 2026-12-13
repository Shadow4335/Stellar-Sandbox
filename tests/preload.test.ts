import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const answer = (ok = true) => ({ ok, status: ok ? 200 : 404, blob: async () => new Blob(), arrayBuffer: async () => new ArrayBuffer(0) });

it("downloads each surface map once, however often it is asked for", async () => {
  const fetch = vi.fn(async (_url: string) => answer());
  vi.stubGlobal("fetch", fetch);
  const { fetchMaps, MAP_FILES } = await import("../src/solar/maps");
  await Promise.all([fetchMaps(), fetchMaps()]);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(MAP_FILES.map((file) => `/textures/${file}`));
});

it("tries the maps again after a failed download", async () => {
  const fetch = vi.fn(async (_url: string) => answer(false));
  vi.stubGlobal("fetch", fetch);
  const { fetchMaps } = await import("../src/solar/maps");
  await expect(fetchMaps()).rejects.toThrow("404");
  fetch.mockImplementation(async () => answer());
  await expect(fetchMaps()).resolves.toHaveLength(13);
});

it("fetches the hand tracker's files once, ahead of the camera", async () => {
  const fetch = vi.fn(async (_url: string) => answer());
  vi.stubGlobal("fetch", fetch);
  const { preloadDetector } = await import("../src/input/mediapipe");
  preloadDetector();
  preloadDetector();
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "/mediapipe/wasm/vision_wasm_internal.js",
    "/mediapipe/wasm/vision_wasm_internal.wasm",
    "/mediapipe/hand_landmarker.task",
  ]);
});
