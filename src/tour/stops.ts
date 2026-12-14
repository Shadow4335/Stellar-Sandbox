/** What the tour visits, in order, on each view. */
import type { Tour } from "./memory";

export interface Stop {
  /**
   * What to light up: the first of these selectors that is on screen. "view" is the middle of the
   * picture. A stop with nothing to light is shown in the middle of the screen.
   */
  at?: string[];
  title: string;
  text: string;
}

export const STOPS: Record<Tour, Stop[]> = {
  sim: [
    {
      title: "Welcome aboard",
      text: "One short flight round your ship before you take the controls. It takes about a minute.",
    },
    {
      at: ["view"],
      title: "Your window",
      text: "Drag to fly round the hole. Scroll or pinch to move closer. The light you see bends by Einstein's rules.",
    },
    {
      at: ["#sim .switches .segmented:first-child"],
      title: "Pick your monster",
      text: "A black hole swallows everything. A white hole is the same thing run backwards: it only pours out.",
    },
    {
      at: ["#sim .switches .segmented:last-child"],
      title: "Film or physics",
      text: "As filmed keeps the movie's calm, even disk. With physics lets speed light one side up and dim the other.",
    },
    {
      at: ["#sim .dials", "#controls .more"],
      title: "Tune the storm",
      text: "Spin twists space itself, Turbulence stirs the gas and Infall sets how fast it moves. Small screens keep them under More.",
    },
    {
      at: ["#drop"],
      title: "Feed it",
      text: "Throw in a clump of gas and watch the orbits smear it into a spiral.",
    },
    {
      at: ["#sim .pair", "#pause"],
      title: "Hold on, come back",
      text: "Pause stops time and the arrow brings your view home. The chevron above folds the whole console away.",
    },
    {
      at: ["#sim #hand", "#controls .more"],
      title: "Fly with your hands",
      text: "Turn on the camera: pinch and drag to orbit, pinch with both hands and spread to zoom, twist a pinch to roll. Nothing leaves your device.",
    },
    {
      at: ["#pill"],
      title: "Your field guide",
      text: "Questions drift past here. Press one for the science, with things you can play with.",
    },
    {
      at: ["#music"],
      title: "Set the mood",
      text: "Music starts and stops here. Beside it, lower Quality if your machine runs warm.",
    },
    {
      at: ["#tab-solar"],
      title: "Now go and look",
      text: "The Solar System is next door, with a short flight of its own. The ? button replays this one.",
    },
  ],
  solar: [
    {
      title: "Welcome to Sol",
      text: "Eight planets, five dwarf planets and tens of thousands of rocks, all on their own orbits.",
    },
    {
      at: ["view"],
      title: "Touch a world",
      text: "Click any planet or moon to fly to it and open its card. Drag to orbit, scroll or pinch to zoom.",
    },
    {
      at: ["#solar .segmented"],
      title: "Two truths",
      text: "Visible squeezes the distances so everything fits. Real shows how empty space truly is.",
    },
    {
      at: ["#solar .controls > .field"],
      title: "Run the clock",
      text: "From a crawl to years in seconds. Watch the inner planets race the outer ones.",
    },
    {
      at: ["#solar-belt"],
      title: "Ride a rock",
      text: "Drop into the asteroid belt and travel beside a tumbling boulder.",
    },
    {
      at: ["#solar-outer"],
      title: "Go all the way out",
      text: "Pull back past Neptune to the icy Kuiper Belt.",
    },
    {
      at: ["#solar-rogue"],
      title: "Cause some trouble",
      text: "Send a failed star through and watch its gravity scatter the belts. Reset repairs the damage.",
    },
    {
      at: ["#solar .pair:last-of-type", "#solar-pause"],
      title: "Pause, reset, hands",
      text: "Stop time, return home, or steer with your hands in front of the camera.",
    },
    {
      at: ["#tab-sim"],
      title: "The ship is yours",
      text: "Gargantua waits on the other tab. The ? button replays this flight whenever you like.",
    },
  ],
};
