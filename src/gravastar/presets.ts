/** Masses of real objects, shown as they would be if each were a gravastar. None is known to be one. */
export interface Preset {
  id: string;
  name: string;
  designation: string;
  mass: number;
  note: string;
  /** Gas it is thought to be taking in, in Suns a year. */
  accretion?: number;
}

export const PRESETS: Preset[] = [
  {
    id: "merger", name: "30 Suns", designation: "The size of a merger's remnant", mass: 30,
    note: "Two heavy stars' remains merging leave something like this. Only its gravitational waves could say what it is.",
  },
  {
    id: "sgra", name: "Sagittarius A*", designation: "At the centre of our galaxy", mass: 4.3e6, accretion: 7e-9,
    note: "Taken to be a black hole. The Event Horizon Telescope pictured its dark shadow in 2022.",
  },
  {
    id: "m87", name: "M87*", designation: "The first ever pictured", mass: 6.5e9, accretion: 1e-3,
    note: "Taken to be a black hole. Its picture, released in 2019, shows a ring of light round a dark middle.",
  },
];
