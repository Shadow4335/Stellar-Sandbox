/** Real quasars. Masses, brightnesses and jet numbers are published estimates, several good to a factor of a few. */
import type { Quasar } from "./physics";

const DEG = Math.PI / 180;

export interface Preset extends Quasar {
  id: string;
  name: string;
  redshift: number;
  /** Years the light has been travelling. */
  lookback: number;
  /** Angle between the approaching jet and our line of sight. */
  view: number;
  /** Length of each jet, in light-years. */
  jetLength: number;
  note: string;
}

export const PRESETS: Preset[] = [
  {
    id: "3c273", name: "3C 273", redshift: 0.158, lookback: 2.0e9, view: 12 * DEG, jetLength: 200_000,
    mass: 8.9e8, eddington: 0.36, spin: 0.7, gamma: 14, jet: 1,
    note: "The first quasar recognised, by Maarten Schmidt in 1963. Bright enough to see with a small telescope from two billion light-years away.",
  },
  {
    id: "3c279", name: "3C 279", redshift: 0.536, lookback: 5.3e9, view: 2.4 * DEG, jetLength: 100_000,
    mass: 5e8, eddington: 0.1, spin: 0.9, gamma: 20, jet: 1,
    note: "A blazar: its jet points almost straight at us, and knots in it seem to move at twenty times the speed of light.",
  },
  {
    id: "ton618", name: "TON 618", redshift: 2.219, lookback: 10.8e9, view: 25 * DEG, jetLength: 50_000,
    mass: 4e10, eddington: 0.08, spin: 0.5, gamma: 3, jet: 0.25,
    note: "One of the most massive black holes known, some forty billion Suns. Little is known of its jets, so they are drawn faint.",
  },
];

/** Jets are thought to draw their power from the hole's spin, roughly as its square. */
export const customQuasar = (mass: number, eddington: number, spin: number, gamma: number): Quasar => ({
  mass, eddington, spin, gamma, jet: Math.min(spin * spin, 1),
});
