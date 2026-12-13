// Colour of a blackbody: Planck's law weighed by the CIE 1931 observer
// (multi-lobe fits from Wyman, Sloan and Shirley 2013), in linear sRGB.
import type { Vec3 } from "./kerr";

const lobe = (l: number, mu: number, below: number, above: number) =>
  Math.exp(-0.5 * ((l - mu) / (l < mu ? below : above)) ** 2);

function integrate(kelvin: number): Vec3 {
  let X = 0, Y = 0, Z = 0;
  for (let nm = 380; nm <= 780; nm += 5) {
    const l = nm * 1e-9;
    const radiance = 1 / (l ** 5 * Math.expm1(0.014387769 / (l * kelvin)));
    X += radiance * (1.056 * lobe(nm, 599.8, 37.9, 31) + 0.362 * lobe(nm, 442, 16, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2));
    Y += radiance * (0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1));
    Z += radiance * (1.217 * lobe(nm, 437, 11.8, 36) + 0.681 * lobe(nm, 459, 26, 13.8));
  }
  return [X, Y, Z];
}

const REFERENCE = integrate(6500)[1];

/** Linear sRGB, with a 6500 K body at luminance 1. Negative (out of gamut) channels are clipped. */
export function blackbodyRGB(kelvin: number): Vec3 {
  const [X, Y, Z] = integrate(kelvin).map((v) => v / REFERENCE);
  return [
    Math.max(0, 3.2406 * X - 1.5372 * Y - 0.4986 * Z),
    Math.max(0, -0.9689 * X + 1.8758 * Y + 0.0415 * Z),
    Math.max(0, 0.0557 * X - 0.204 * Y + 1.057 * Z),
  ];
}

/** RGBA rows of colour at unit luminance; brightness is the shader's job. */
export function blackbodyTable(size: number, minK: number, maxK: number): Float32Array {
  const table = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) {
    const [r, g, b] = blackbodyRGB(minK + ((maxK - minK) * i) / (size - 1));
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    table.set([r / y, g / y, b / y, 1], i * 4);
  }
  return table;
}
