/** Sizes, orbits and looks of the Sun, planets, dwarf planets and large moons. */

/** JPL "approximate positions" elements at J2000: a (AU), e, I, L, longitude of perihelion, of node (degrees). */
export type Six = [number, number, number, number, number, number];

export interface Body {
  name: string;
  kind: "star" | "planet" | "dwarf" | "moon";
  radiusKm: number;
  /** Linear RGB. */
  color: [number, number, number];
  /** How solar.wgsl lights it, and what it draws while there is no map. */
  surface: number;
  /** Layer in the stack of surface maps (see maps.ts). */
  map?: number;
  /** Axial tilt, and the ecliptic longitude the north pole leans towards (degrees). */
  tilt: number;
  poleLon?: number;
  rotationHours: number;
  /** Planets and dwarf planets: elements and their change per century. */
  elements?: [Six, Six];
  parent?: string;
  /** Moons: orbit around the parent. Inclination is to the parent's equator (the Moon: to the ecliptic). */
  orbit?: { aKm: number; periodDays: number; e: number; incline: number; phase: number };
  /** Ring edges in planet radii. */
  rings?: { inner: number; outer: number };
  /** For a body that is not round: its two shorter axes, as shares of the longest. */
  axes?: [number, number];
  /** Keeps one face to this moon. */
  lockedTo?: string;
  /** Moons heavy enough to swing their parent: the parent's share of the gap between them. */
  recoil?: number;
}

const planet = (
  name: string, radiusKm: number, color: Body["color"], surface: number, tilt: number, rotationHours: number,
  elements: [Six, Six], extra: Partial<Body> = {},
): Body => ({ name, kind: "planet", radiusKm, color, surface, tilt, rotationHours, elements, ...extra });

/**
 * A dwarf planet from its JPL Small-Body Database orbit: a (AU), e, then inclination, node, argument of
 * perihelion, mean anomaly (degrees) at Julian day 2461200.5 and mean motion (degrees a day).
 */
const dwarf = (
  name: string, radiusKm: number, color: Body["color"], surface: number, tilt: number, rotationHours: number,
  [a, e, i, node, w, anomaly, n]: [number, number, number, number, number, number, number], extra: Partial<Body> = {},
): Body => {
  const sinceJ2000 = 2461200.5 - 2451545;
  return {
    name, kind: "dwarf", radiusKm, color, surface, tilt, rotationHours,
    elements: [[a, e, i, anomaly + w + node - n * sinceJ2000, w + node, node], [0, 0, 0, n * 36525, 0, 0]],
    ...extra,
  };
};

const moon = (
  name: string, parent: string, radiusKm: number, color: Body["color"], surface: number,
  aKm: number, periodDays: number, e: number, incline: number, phase: number,
): Body => ({
  name, kind: "moon", parent, radiusKm, color, surface, tilt: 0, rotationHours: periodDays * 24,
  orbit: { aKm, periodDays, e, incline, phase },
});

export const BODIES: Body[] = [
  { name: "Sun", kind: "star", radiusKm: 695_700, color: [1, 0.62, 0.22], surface: 0, tilt: 7.25, rotationHours: 609.12 },
  planet("Mercury", 2439.7, [0.32, 0.29, 0.26], 1, 0.03, 1407.6, [
    [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]]),
  planet("Venus", 6051.8, [0.78, 0.6, 0.3], 2, 177.4, 5832.5, [
    [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]]),
  planet("Earth", 6371, [0.05, 0.16, 0.42], 3, 23.4, 23.93, [
    [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]]),
  planet("Mars", 3389.5, [0.55, 0.2, 0.08], 4, 25.2, 24.62, [
    [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]]),
  planet("Jupiter", 69_911, [0.6, 0.46, 0.32], 5, 3.1, 9.93, [
    [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]]),
  planet("Saturn", 60_268, [0.72, 0.57, 0.33], 6, 26.7, 10.66, [
    [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
    { poleLon: 79.5, rings: { inner: 1.24, outer: 2.27 } }),
  planet("Uranus", 25_362, [0.33, 0.66, 0.72], 7, 97.8, 17.24, [
    [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]]),
  planet("Neptune", 24_622, [0.09, 0.22, 0.7], 7, 28.3, 16.11, [
    [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]]),
  dwarf("Ceres", 469.7, [0.2, 0.19, 0.18], 11, 4, 9.07,
    [2.765552595, 0.079692295, 10.587802, 80.248627, 73.294214, 274.419346, 0.214304451]),
  // Pluto has its own entry in JPL's table of planets.
  {
    name: "Pluto", kind: "dwarf", radiusKm: 1188.3, color: [0.55, 0.4, 0.28], surface: 12, tilt: 122.5,
    rotationHours: 153.29, lockedTo: "Charon", elements: [
      [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
      [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482]],
  },
  // Haumea spins so fast that it is stretched into an egg.
  dwarf("Haumea", 780, [0.75, 0.76, 0.78], 13, 28, 3.92,
    [43.06029, 0.194443, 28.208473, 121.786056, 240.690547, 223.210412, 0.003488098], { axes: [0.8, 0.52] }),
  dwarf("Makemake", 715, [0.55, 0.28, 0.16], 14, 30, 22.83,
    [45.570933, 0.158889, 29.027856, 79.294834, 297.092273, 169.937996, 0.00320385]),
  dwarf("Eris", 1163, [0.8, 0.8, 0.78], 15, 78, 378.9,
    [67.933947, 0.438238, 43.925828, 36.004772, 150.794924, 211.774434, 0.001760248]),
  moon("Moon", "Earth", 1737.4, [0.3, 0.29, 0.28], 1, 384_400, 27.3217, 0.0549, 5.1, 3.8),
  moon("Io", "Jupiter", 1821.6, [0.8, 0.62, 0.12], 8, 421_800, 1.769138, 0.004, 0, 0.4),
  moon("Europa", "Jupiter", 1560.8, [0.66, 0.6, 0.5], 9, 671_100, 3.551181, 0.009, 0.5, 2.1),
  moon("Ganymede", "Jupiter", 2634.1, [0.36, 0.32, 0.27], 1, 1_070_400, 7.154553, 0.001, 0.2, 4.4),
  moon("Callisto", "Jupiter", 2410.3, [0.17, 0.15, 0.13], 1, 1_882_700, 16.689018, 0.007, 0.3, 5.6),
  moon("Titan", "Saturn", 2574.7, [0.68, 0.4, 0.08], 10, 1_221_870, 15.945, 0.029, 0.3, 1.3),
  // Triton goes backwards: its orbit is tipped past 90 degrees.
  moon("Triton", "Neptune", 1353.4, [0.55, 0.45, 0.42], 1, 354_759, 5.876854, 0.00002, 156.9, 2.9),
  // Charon is so large that the two circle a point in the space between them.
  { ...moon("Charon", "Pluto", 606, [0.3, 0.29, 0.28], 16, 19_591, 6.3872, 0.0002, 0, 1), recoil: 0.109 },
];

const MAPS: Record<string, number> = {
  Sun: 0, Mercury: 1, Venus: 2, Earth: 3, Mars: 4, Jupiter: 5, Saturn: 6, Uranus: 7, Neptune: 8, Moon: 9,
};
for (const b of BODIES) b.map = MAPS[b.name];

export const body = (name: string) => BODIES.find((b) => b.name === name)!;
