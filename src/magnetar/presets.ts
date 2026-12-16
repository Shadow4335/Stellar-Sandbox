/**
 * Real magnetars. Periods, their growth and the X-ray brightness are from the McGill Magnetar Catalog
 * (Olausen & Kaspi 2014) and the discovery papers; these change from year to year, sometimes severalfold.
 * The two angles and the twist are not well measured and are chosen for drawing.
 */
import { periodDotFor } from "./physics";

const DEG = Math.PI / 180;

export interface Magnetar {
  /** Seconds per turn. */
  period: number;
  /** How fast the period grows, s/s. */
  periodDot: number;
  /** Angle between the spin axis and the magnetic axis. */
  tilt: number;
  /** Angle between the spin axis and the line of sight to Earth. */
  view: number;
  /** How far the field is twisted, radians. */
  twist: number;
  /** X-ray brightness, erg/s. */
  xray?: number;
}

export interface Preset extends Magnetar {
  id: string;
  name: string;
  designation: string;
  note: string;
  xray: number;
  /** How much of a supernova remnant to draw in the sky, 0 to 1. */
  remnant: number;
}

export const PRESETS: Preset[] = [
  {
    id: "1806", name: "SGR 1806−20", designation: "The strongest known field", period: 7.55, periodDot: 4.95e-10,
    tilt: 45 * DEG, view: 60 * DEG, twist: 1.2, xray: 1.6e35, remnant: 0,
    note: "On 27 December 2004 it let out a flare so bright that it disturbed Earth's upper atmosphere from about 28,000 light-years away.",
  },
  {
    id: "1900", name: "SGR 1900+14", designation: "A repeating burster", period: 5.2, periodDot: 9.2e-11,
    tilt: 50 * DEG, view: 55 * DEG, twist: 1, xray: 9e34, remnant: 0,
    note: "Its giant flare of 27 August 1998, pulsing every 5.2 seconds, helped to show that magnetars are real.",
  },
  {
    id: "2259", name: "1E 2259+586", designation: "Inside a supernova remnant", period: 6.979, periodDot: 4.84e-13,
    tilt: 35 * DEG, view: 50 * DEG, twist: 0.5, xray: 1.7e34, remnant: 0.7,
    note: "A quieter one that shines in X-rays hundreds of times more brightly than its slowing spin could pay for.",
  },
  {
    id: "j1818", name: "Swift J1818", designation: "Swift J1818.0−1607", period: 1.36, periodDot: 9e-11,
    tilt: 55 * DEG, view: 58 * DEG, twist: 0.8, xray: 1e35, remnant: 0,
    note: "Found in 2020. At perhaps 250 years old it is one of the youngest, and it also sends radio pulses like a pulsar.",
  },
];

/** A magnetar of your own, with its spin slowing at the rate the chosen field implies. */
export const customMagnetar = (period: number, field: number, tilt: number, view: number, twist: number): Magnetar => ({
  period, tilt, view, twist, periodDot: periodDotFor(field, period),
});
