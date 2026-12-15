/** Real pulsars, with the numbers astronomers have measured. The two angles are the best published fits. */
import type { Pulsar } from "./physics";

const DEG = Math.PI / 180;

export interface Preset extends Pulsar {
  id: string;
  name: string;
  designation: string;
  /** One line on why it matters. */
  note: string;
  /** How much of its supernova remnant to draw in the sky, 0 to 1. */
  remnant: number;
}

export const PRESETS: Preset[] = [
  {
    id: "crab", name: "Crab", designation: "PSR B0531+21", period: 0.033392, periodDot: 4.21e-13,
    tilt: 65 * DEG, view: 62 * DEG,
    remnant: 1,
    note: "Born in the supernova that Chinese astronomers saw in 1054. It spins 30 times a second and powers the whole Crab Nebula.",
  },
  {
    id: "vela", name: "Vela", designation: "PSR B0833-45", period: 0.0893, periodDot: 1.25e-13,
    tilt: 70 * DEG, view: 64 * DEG,
    remnant: 0.55,
    note: "About 11,000 years old and the brightest pulsar in gamma rays. It sometimes jumps faster in a glitch.",
  },
  {
    id: "first", name: "The first", designation: "PSR B1919+21", period: 1.3373, periodDot: 1.348e-15,
    tilt: 45 * DEG, view: 47 * DEG,
    remnant: 0,
    note: "Found in 1967 by Jocelyn Bell Burnell. Its steady pulses were first nicknamed LGM-1, for little green men.",
  },
  {
    id: "msp", name: "Millisecond", designation: "PSR J0437-4715", period: 0.005757, periodDot: 5.73e-20,
    tilt: 40 * DEG, view: 38 * DEG,
    remnant: 0,
    note: "Spun up to 174 turns a second by gas from a companion star. Its slowing is so small it keeps time like an atomic clock.",
  },
];

/** A pulsar of your own: its slowing is chosen to give the field of a typical young pulsar, 10^12 gauss. */
export const customPulsar = (period: number, tilt: number, view: number): Pulsar => ({
  period, tilt, view, periodDot: (1e12 / 3.2e19) ** 2 / period,
});
