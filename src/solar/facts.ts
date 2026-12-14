/** Figures from NASA's planetary and satellite fact sheets (rounded). */

export interface Facts {
  mass: string;
  distance: string;
  day: string;
  year: string;
  moons: string;
  temperature: string;
}

const f = (mass: string, distance: string, day: string, year: string, moons: string, temperature: string): Facts =>
  ({ mass, distance, day, year, moons, temperature });

export const FACTS: Record<string, Facts> = {
  Sun: f("1,988,500 × 10²⁴ kg", "Centre of the system", "25 days at the equator", "About 230 million years round the galaxy", "8 planets and 5 dwarf planets", "5,500 °C at the surface"),
  Mercury: f("0.330 × 10²⁴ kg", "57.9 million km from the Sun", "4,223 hours", "88 days", "0", "167 °C"),
  Venus: f("4.87 × 10²⁴ kg", "108.2 million km from the Sun", "2,802 hours", "224.7 days", "0", "464 °C"),
  Earth: f("5.97 × 10²⁴ kg", "149.6 million km from the Sun", "24 hours", "365.2 days", "1", "15 °C"),
  Mars: f("0.642 × 10²⁴ kg", "228 million km from the Sun", "24.7 hours", "687 days", "2", "−65 °C"),
  Jupiter: f("1,898 × 10²⁴ kg", "778.5 million km from the Sun", "9.9 hours", "11.9 years", "95 (more found since)", "−110 °C"),
  Saturn: f("568 × 10²⁴ kg", "1,432 million km from the Sun", "10.7 hours", "29.4 years", "146 (more found since)", "−140 °C"),
  Uranus: f("86.8 × 10²⁴ kg", "2,867 million km from the Sun", "17.2 hours", "83.7 years", "28", "−195 °C"),
  Neptune: f("102 × 10²⁴ kg", "4,515 million km from the Sun", "16.1 hours", "163.7 years", "16", "−200 °C"),
  Moon: f("0.0735 × 10²⁴ kg", "384,400 km from Earth", "29.5 Earth days", "27.3 days round Earth", "0", "about −20 °C"),
  Io: f("0.0893 × 10²⁴ kg", "421,800 km from Jupiter", "1.77 days", "1.77 days round Jupiter", "0", "about −160 °C"),
  Europa: f("0.048 × 10²⁴ kg", "671,100 km from Jupiter", "3.55 days", "3.55 days round Jupiter", "0", "about −160 °C"),
  Ganymede: f("0.148 × 10²⁴ kg", "1.07 million km from Jupiter", "7.15 days", "7.15 days round Jupiter", "0", "about −160 °C"),
  Callisto: f("0.108 × 10²⁴ kg", "1.88 million km from Jupiter", "16.7 days", "16.7 days round Jupiter", "0", "about −140 °C"),
  Titan: f("0.135 × 10²⁴ kg", "1.22 million km from Saturn", "15.9 days", "15.9 days round Saturn", "0", "about −179 °C"),
  Ceres: f("0.000938 × 10²⁴ kg", "414 million km from the Sun", "9.1 hours", "4.6 years", "0", "about −105 °C"),
  Pluto: f("0.0130 × 10²⁴ kg", "5,906 million km from the Sun", "153 hours", "248 years", "5", "about −225 °C"),
  Haumea: f("0.0040 × 10²⁴ kg", "6,450 million km from the Sun", "3.9 hours", "284 years", "2", "about −240 °C"),
  Makemake: f("0.0031 × 10²⁴ kg", "6,800 million km from the Sun", "22.8 hours", "306 years", "1", "about −240 °C"),
  Eris: f("0.0166 × 10²⁴ kg", "10,150 million km from the Sun", "15.8 days", "559 years", "1", "about −243 °C"),
  Charon: f("0.00159 × 10²⁴ kg", "19,600 km from Pluto", "6.4 days", "6.4 days round Pluto", "0", "about −220 °C"),
  Triton: f("0.0214 × 10²⁴ kg", "354,800 km from Neptune", "5.9 days", "5.9 days round Neptune, backwards", "0", "about −235 °C"),
};
