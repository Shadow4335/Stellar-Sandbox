/** The numbers beside the magnetar, in words a person would use. */
import { characteristicAge, compactness, fieldStrength, schwarzschildRadius, spinDownPower, STAR } from "../pulsar/physics";
import { age, period, scientific, suns } from "../pulsar/readout";
import { criticalRatio, fieldEnergy, FLARE, flareLight, quietFlux, resonantRadius } from "./physics";
import type { Magnetar } from "./presets";

const SUN_POWER = 3.828e33;

/** One turn of quiet X-ray brightness as Earth sees it, brightest 1. */
export function quietCurve(m: Magnetar, samples: number): number[] {
  const u = compactness(STAR.radiusKm, schwarzschildRadius(STAR.massSun));
  const curve = Array.from({ length: samples }, (_, i) => quietFlux(m.tilt, m.view, (i / samples) * 2 * Math.PI, u));
  const peak = Math.max(...curve);
  return curve.map((v) => v / peak);
}

/** The whole giant flare, on a logarithmic scale from a thousandth of the spike (0) to the spike (1). */
export function flareCurve(periodSeconds: number, samples: number): number[] {
  return Array.from({ length: samples }, (_, i) => {
    const v = flareLight((i / (samples - 1)) * FLARE.tail, periodSeconds);
    return Math.max(1 + Math.log10(Math.max(v, 1e-3)) / 3, 0);
  });
}

export function readout(m: Magnetar, p: number) {
  const field = fieldStrength(m);
  const spin = spinDownPower(m);
  const rows: [string, string][] = [
    ["Spin", `once every ${period(m.period)}, slowing by ${(m.periodDot * 31_557_600 * 1000).toPrecision(2)} ms a year`],
    ["Field", `${scientific(field)} gauss`],
    ["Against a fridge magnet", `${scientific(field / 100)} times stronger`],
    ["Against the quantum limit", `${criticalRatio(field).toFixed(criticalRatio(field) < 10 ? 1 : 0)} times`],
    ["Energy in the field", `${scientific(fieldEnergy(field))} erg`],
    ["Age", age(characteristicAge(m))],
    ["Spin gives up", `${scientific(spin)} erg/s`],
  ];
  if (m.xray) {
    rows.push(
      ["X-rays", `${scientific(m.xray)} erg/s, ${suns(m.xray)}`],
      ["Powered by", m.xray > spin ? "the field: the spin cannot pay for this" : "the spin could cover it, for now"],
    );
  } else if ("id" in m) {
    rows.push(["X-rays", "no steady figure listed: it was found during an outburst"]);
  }
  rows.push(
    ["1 keV resonance", `${resonantRadius(field, 1, p).toFixed(1)} star radii out`],
    ["Twist", `${Math.round((m.twist * 180) / Math.PI)}°`],
    ["A giant flare", `${scientific(FLARE.spikeErg)} erg in ${FLARE.spike} s, as much as the Sun in ${age(FLARE.spikeErg / SUN_POWER / 31_557_600)}`],
  );
  return { rows };
}
