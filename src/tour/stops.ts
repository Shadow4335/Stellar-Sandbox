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
      at: ["#explore"],
      title: "Now go and look",
      text: "Every other place is in here, the Solar System first. The ? button replays this flight.",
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
      at: ["#explore"],
      title: "The ship is yours",
      text: "Gargantua and the rest wait in here. The ? button replays this flight whenever you like.",
    },
  ],
  pulsar: [
    {
      title: "Welcome to a lighthouse",
      text: "A pulsar is the dead core of a star, spinning with a beam of light on each pole. Here is a short flight round it.",
    },
    {
      at: ["view"],
      title: "Twelve kilometres wide",
      text: "It holds more than the Sun. Drag to fly round it. Its gravity bends light so far that you can see round the back.",
    },
    {
      at: ["#pulsar .presets"],
      title: "Four real pulsars",
      text: "From the Crab, born in a supernova in 1054, to a millisecond pulsar turning 174 times a second.",
    },
    {
      at: ["#pulsar .dials"],
      title: "Build your own",
      text: "Spin is how fast it turns. Tilt leans its magnet away from the spin axis. View decides whether a beam ever sweeps past Earth.",
    },
    {
      at: ["#pulsar .controls > .field"],
      title: "Slow motion",
      text: "Real pulsars turn up to hundreds of times a second, so the picture is slowed. The caption says by how much.",
    },
    {
      at: ["#pulsar-earth"],
      title: "Look from Earth",
      text: "Each time a beam sweeps over us we see one pulse. The chart in the readout draws exactly that.",
    },
    {
      at: ["#pulsar-listen"],
      title: "Hear it",
      text: "Pulses played at their true rate. The Crab buzzes, the first pulsar ticks, and a pulsar missing Earth is silent.",
    },
    {
      at: ["#pulsar-pill"],
      title: "Your field guide",
      text: "Questions drift past here: why it blinks, how you can see its far side, why it slows down. Press one for the answer, with figures to play with.",
    },
    {
      at: ["#pulsar-readout", "#pulsar .pair:last-of-type"],
      title: "The numbers",
      text: "Field, age, power and light cylinder, worked out from the spin and how fast it is slowing.",
    },
    {
      at: ["#explore"],
      title: "Other worlds",
      text: "Gargantua, the Solar System, a quasar, a magnetar, a gravastar and the Pillars of Creation are a click away. The ? button replays this flight.",
    },
  ],
  quasar: [
    {
      title: "Welcome to a quasar",
      text: "A giant black hole in a distant galaxy, feeding so fast that it outshines every star around it. Here is a short flight.",
    },
    {
      at: ["view"],
      title: "The engine",
      text: "A black hole and the disk of hot gas falling into it. Drag to fly round. Scroll or pinch to pull out, as far as the ends of the jets.",
    },
    {
      at: ["#quasar .presets"],
      title: "Three real quasars",
      text: "3C 273, the first one recognised. 3C 279, whose jet points at us. TON 618, with one of the largest black holes known.",
    },
    {
      at: ["#quasar .dials"],
      title: "One long zoom",
      text: "Zoom climbs from the disk past gas clouds, dust, the galaxy and the jets. Angle turns you from down the jet to edge on.",
    },
    {
      at: ["#quasar .dials ~ .dials"],
      title: "Build your own",
      text: "Mass, how fast it is fed, how fast it spins and how fast its jets move. The picture and the numbers follow.",
    },
    {
      at: ["#quasar .scale"],
      title: "Keep your bearings",
      text: "This ruler shows how long a stretch of the picture is, from light-hours to hundreds of thousands of light-years.",
    },
    {
      at: ["#quasar-earth"],
      title: "Look from Earth",
      text: "See the chosen quasar from the side we really see it from.",
    },
    {
      at: ["#quasar-pill"],
      title: "Your field guide",
      text: "Why it is so bright, how you weigh it, how a jet seems to outrun light. Press a question for the answer, with figures to play with.",
    },
    {
      at: ["#quasar-readout", "#quasar .pair:last-of-type"],
      title: "The numbers",
      text: "Mass, brightness, feeding rate and sizes, and what the object looks like from where you are.",
    },
    {
      at: ["#explore"],
      title: "Seven worlds",
      text: "Gargantua, the Solar System, a pulsar, a magnetar, a gravastar and the Pillars of Creation are a click away. The ? button replays this flight.",
    },
  ],
  magnetar: [
    {
      title: "Welcome to a magnetar",
      text: "A dead star the size of a city, with the strongest magnetic field known. Here is a short flight round it.",
    },
    {
      at: ["view"],
      title: "A twisted field",
      text: "The lines are its magnetic field, wound up, with current running along them. Drag to fly round. Scroll or pinch to come close.",
    },
    {
      at: ["#magnetar .presets"],
      title: "Four real magnetars",
      text: "Including SGR 1806−20, which in 2004 let out a flare that was felt at Earth.",
    },
    {
      at: ["#magnetar .dials"],
      title: "Wind it up",
      text: "Twist bends the field and lights it. Spin, field, tilt and view build a magnetar of your own.",
    },
    {
      at: ["#magnetar-quake"],
      title: "Set off a starquake",
      text: "The crust cracks, the field snaps to a smaller twist, and a giant flare follows.",
    },
    {
      at: ["#magnetar-earth"],
      title: "Look from Earth",
      text: "Turn to see the star from the line of sight the readout measures.",
    },
    {
      at: ["#magnetar-pill"],
      title: "Your field guide",
      text: "How strong the field is, what powers it and whether a flare could hurt us, with figures to play with.",
    },
    {
      at: ["#magnetar-readout", "#magnetar .pair:last-of-type"],
      title: "The numbers",
      text: "Field, age and power, with the light an X-ray telescope would record, in quiet times and in a flare.",
    },
    {
      at: ["#explore"],
      title: "Seven worlds",
      text: "Gargantua, the Solar System, a pulsar, a quasar, a gravastar and the Pillars of Creation are a click away. The ? button replays this flight.",
    },
  ],
  gravastar: [
    {
      title: "Welcome to a gravastar",
      text: "An idea for what might sit where we think black holes do. Nobody has seen one. Here is a short flight round it.",
    },
    {
      at: ["view"],
      title: "No horizon",
      text: "A thin shell round a core of empty, pushing space, with a disk of gas outside. Drag to fly round. Scroll or pinch to come close.",
    },
    {
      at: ["#gravastar .presets"],
      title: "Three masses",
      text: "What a merger leaves, the centre of our galaxy, and the giant in M87, each shown as if it were a gravastar.",
    },
    {
      at: ["#gravastar .dials"],
      title: "Open it up",
      text: "Set the shell's size and mass. Make it see-through to watch light cross the core, or turn up its heat.",
    },
    {
      at: ["#gravastar-strike"],
      title: "Strike it",
      text: "Gravitational waves ring it, and a chart compares them with a black hole's. Tight shells answer with echoes.",
    },
    {
      at: ["#gravastar-hole"],
      title: "Compare",
      text: "Swap in a black hole of the same mass and see how little changes by eye.",
    },
    {
      at: ["#gravastar-pill"],
      title: "Your field guide",
      text: "Why anyone would propose one, what holds it up and whether it could be real, with figures to play with.",
    },
    {
      at: ["#gravastar-readout", "#gravastar .pair:last-of-type"],
      title: "The numbers",
      text: "Sizes, pressure, clock rates, and whether today's telescopes or detectors could tell.",
    },
    {
      at: ["#explore"],
      title: "Seven worlds",
      text: "Gargantua, the Solar System, a pulsar, a quasar, a magnetar and the Pillars of Creation are a click away. The ? button replays this flight.",
    },
  ],
  pillars: [
    {
      title: "Welcome to the Pillars of Creation",
      text: "Towers of gas in the Eagle Nebula where stars are being born. Here is a short flight round them.",
    },
    {
      at: ["view"],
      title: "Fly round them",
      text: "Drag to turn. Scroll or pinch to come close. Straight ahead is the view the Webb telescope had.",
    },
    {
      at: ["#pillars-readout", "#pillars .pair"],
      title: "What is real",
      text: "The shape is NASA's model and the colour is Webb's. This panel says which parts had to be invented.",
    },
    {
      at: ["#explore"],
      title: "Seven worlds",
      text: "Six more places are a click away. The ? button replays this flight.",
    },
  ],
};
