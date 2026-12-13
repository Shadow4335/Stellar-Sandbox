/** The notes of the background music, as MIDI numbers. An original piece, one mood per view. */
export type View = "sim" | "solar";

export interface Mood {
  chords: number[][]; // lowest note first: it is also the drone
  stars: number[]; // the high notes that twinkle over the chords
  cutoff: number; // Hz: how open the pad's filter is
}

export const MOODS: Record<View, Mood> = {
  // Low and dark: Dm(add9), B♭maj9, Gm9, Asus4(add9).
  sim: {
    chords: [[38, 50, 57, 64, 65], [34, 50, 53, 60, 69], [31, 50, 55, 58, 69], [33, 52, 57, 59, 62]],
    stars: [74, 76, 77, 81],
    cutoff: 650,
  },
  // Higher and open: Fmaj7♯11, G(add9), Em7, Am9.
  solar: {
    chords: [[41, 57, 60, 64, 71], [43, 55, 59, 62, 69], [40, 55, 59, 62, 67], [45, 57, 60, 64, 71]],
    stars: [76, 79, 81, 83, 86, 88],
    cutoff: 1700,
  },
};

export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
