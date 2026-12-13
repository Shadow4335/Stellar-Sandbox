// Relativistic thin-disk emission (Page & Thorne 1974). G = c = M = 1.
import { iscoRadius } from "./kerr";

const DISK_OUTER = 20;

/** Energy flux leaving the disk face at radius r, without the accretion-rate constant. */
export function pageThorneFlux(r: number, a: number): number {
  const isco = iscoRadius(a);
  if (r <= isco) return 0;
  const x = Math.sqrt(r);
  const x0 = Math.sqrt(isco);
  const third = Math.acos(a) / 3;
  // The three roots of x^3 - 3x + 2a.
  const roots = [2 * Math.cos(third - Math.PI / 3), 2 * Math.cos(third + Math.PI / 3), -2 * Math.cos(third)];
  let bracket = x - x0 - 1.5 * a * Math.log(x / x0);
  roots.forEach((xi, i) => {
    if (Math.abs(xi) < 1e-6) return;
    const [xj, xk] = roots.filter((_, n) => n !== i);
    bracket -= ((3 * (xi - a) ** 2) / (xi * (xi - xj) * (xi - xk))) * Math.log((x - xi) / (x0 - xi));
  });
  return Math.max(0, bracket / (x ** 4 * (x ** 3 - 3 * x + 2 * a)));
}

/** Temperature from the inner edge to the outer edge, scaled so the hottest radius is 1. */
export function temperatureProfile(a: number, size: number): Float32Array {
  const isco = iscoRadius(a);
  const flux = Array.from({ length: size }, (_, i) =>
    pageThorneFlux(isco + ((DISK_OUTER - isco) * i) / (size - 1), a),
  );
  const peak = Math.max(...flux);
  return Float32Array.from(flux, (f) => (f / peak) ** 0.25);
}
