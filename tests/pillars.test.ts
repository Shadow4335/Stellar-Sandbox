import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { basis, defaultCamera, MAX_DISTANCE, MIN_DISTANCE, orbitBy, viewScale, zoomBy } from "../src/pillars/camera";
import { parseShape } from "../src/pillars/data";

describe("the camera", () => {
  test("starts where Webb looks from: straight along the depth of the model, z up", () => {
    const { forward, right, up } = basis(defaultCamera);
    for (const [got, want] of [[forward, [0, 1, 0]], [right, [1, 0, 0]], [up, [0, 0, 1]]]) {
      got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
    }
  });

  test("turns all the way round but does not tip over", () => {
    expect(Math.abs(orbitBy(defaultCamera, 3000, 0).azimuth - defaultCamera.azimuth)).toBeGreaterThan(2 * Math.PI);
    expect(Math.abs(orbitBy(defaultCamera, 0, 1e4).elevation)).toBeLessThanOrEqual((50 * Math.PI) / 180 + 1e-9);
  });

  test("zooms within limits", () => {
    expect(zoomBy(defaultCamera, 0).distance).toBe(MIN_DISTANCE);
    expect(zoomBy(defaultCamera, 100).distance).toBe(MAX_DISTANCE);
  });

  test("keeps the width of the pillars on a tall screen", () => {
    for (const aspect of [1.8, 1, 0.46]) {
      expect(viewScale(defaultCamera, aspect) * aspect * defaultCamera.distance).toBeGreaterThanOrEqual(24 - 1e-9);
    }
  });
});

test("the shipped model fills its stated grid and is solid somewhere", () => {
  const shape = parseShape(new Uint8Array(gunzipSync(readFileSync("public/pillars/shape.bin"))));
  expect(shape.codes.length).toBe(shape.dims[0] * shape.dims[1] * shape.dims[2]);
  // Code 96 is the surface: -6 + 96 / 255 * 16 is just above nought.
  expect(shape.codes.filter((c) => c < 96).length).toBeGreaterThan(100_000);
});
