import { space } from "../audio/music";
import { ACTS, FLARE_AT, KNOCK_AT, SPIN, STAR_AT } from "./scenes";

/** The intro's sound effects, synthesised and laid out along the same clock as the pictures. */
export function soundtrack(ctx: BaseAudioContext) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  const volume = ctx.createGain();
  volume.gain.value = 0.55;
  volume.connect(limiter).connect(ctx.destination);
  const hall = space(ctx);
  hall.connect(volume);
  /** A group of sounds that can be faded away together. */
  const bus = () => {
    const out = ctx.createGain();
    out.connect(volume);
    out.connect(hall);
    return out;
  };
  const story = bus(), extras = bus();
  const t0 = ctx.currentTime + 0.05;

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const envelope = (to: AudioNode, at: number, level: number, attack: number, length: number) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    gain.gain.setTargetAtTime(0, at + attack, (length - attack) / 3);
    gain.connect(to);
    return gain;
  };
  /** A note, optionally sliding to another pitch. */
  const tone = (
    to: AudioNode, at: number, hz: number, level: number, attack: number, length: number,
    type: OscillatorType = "sine", slide = hz,
  ) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(slide, at + length);
    osc.connect(envelope(to, at, level, attack, length));
    osc.start(at);
    osc.stop(at + length * 1.6);
  };
  /** A rush of air: noise through a filter that sweeps from one pitch to another. */
  const rush = (to: AudioNode, at: number, fromHz: number, toHz: number, level: number, attack: number, length: number, type: BiquadFilterType = "bandpass") => {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(fromHz, at);
    filter.frequency.exponentialRampToValueAtTime(toHz, at + length);
    source.connect(filter).connect(envelope(to, at, level, attack, length));
    source.start(at);
    source.stop(at + length * 1.6);
  };
  const boom = (to: AudioNode, at: number, level: number) => {
    tone(to, at, 110, level, 0.01, 2.6, "sine", 28);
    tone(to, at, 220, level * 0.3, 0.01, 0.9, "triangle", 40);
    rush(to, at, 4000, 80, level * 0.9, 0.01, 2.4, "lowpass");
  };
  const bell = (to: AudioNode, at: number, hz: number, level: number) => {
    tone(to, at, hz, level, 0.01, 1.8);
    tone(to, at, hz * 2.76, level * 0.25, 0.01, 0.7);
  };

  // The point: a low hum that winds up.
  tone(story, t0, 46, 0.14, 2.2, 2.8, "sine", 70);
  rush(story, t0 + 0.9, 200, 5000, 0.16, 1.65, 1.75);
  boom(story, t0 + ACTS.bang, 0.75);
  // The galaxy: chimes climbing over a soft bed.
  [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349].forEach((hz, i) =>
    bell(story, t0 + ACTS.galaxy + 0.3 + i * 0.31, hz, 0.075));
  for (const hz of [131, 196, 262]) tone(story, t0 + ACTS.galaxy, hz, 0.06, 1.8, 4.4, "triangle");
  // The star catching light, then each world arriving.
  rush(story, t0 + ACTS.system - 0.4, 300, 3000, 0.14, 0.9, 1.6);
  for (const hz of [147, 220, 277, 370]) tone(story, t0 + ACTS.system + 0.3, hz, 0.07, 1.2, 3.6, "triangle");
  [659, 880, 740, 988].forEach((hz, i) => bell(story, t0 + ACTS.system + 1.2 + i * 0.55, hz, 0.11));
  // The collapse, and the blast.
  rush(story, t0 + ACTS.collapse, 6000, 120, 0.3, 0.9, 1);
  tone(story, t0 + ACTS.collapse, 900, 0.12, 0.8, 1, "sawtooth", 40);
  boom(story, t0 + ACTS.hole, 0.65);
  // The black hole: two deep notes beating against each other, and the disk swirling.
  for (const hz of [41, 41.7, 82.5]) tone(story, t0 + ACTS.hole, hz, 0.17, 1.2, 4.6);
  for (let i = 0; i < 5; i++) rush(story, t0 + ACTS.hole + 0.5 + i * 0.66, 260, 900, 0.09, 0.3, 0.8);
  // The pulsar: a blast, then a tick each time one of its beams swings towards us.
  boom(story, t0 + ACTS.pulsar, 0.32);
  for (let at = ACTS.pulsar + Math.PI / 2 / SPIN; at < ACTS.quasar; at += Math.PI / SPIN) {
    rush(story, t0 + at, 2400, 900, 0.3, 0.004, 0.09);
    bell(story, t0 + at, 1397, 0.07);
  }
  for (const hz of [110, 164.8]) tone(story, t0 + ACTS.pulsar + 0.3, hz, 0.06, 1, 3.4, "triangle");
  // The quasar: a swell that opens upwards, and the jets hissing out.
  boom(story, t0 + ACTS.quasar, 0.45);
  rush(story, t0 + ACTS.quasar + 0.2, 500, 7000, 0.14, 1.8, 3.6);
  for (const hz of [55, 110, 165, 220, 330]) tone(story, t0 + ACTS.quasar, hz, 0.06, 2, 4.4, "triangle");
  // The magnetar: the field winding up and creaking, then the crack, and a tail that pulses as it dies.
  const crack = ACTS.magnetar + FLARE_AT;
  tone(story, t0 + ACTS.magnetar, 60, 0.07, FLARE_AT * 0.9, FLARE_AT, "sawtooth", 240);
  [0.7, 1.3, 1.75, 2.05, 2.25].forEach((at) => rush(story, t0 + ACTS.magnetar + at, 900, 240, 0.12, 0.005, 0.1));
  boom(story, t0 + crack, 0.6);
  rush(story, t0 + crack, 8000, 600, 0.2, 0.02, 1.2);
  for (let i = 1; i <= 4; i++) tone(story, t0 + crack + i * 0.45, 330, 0.11 / i, 0.05, 0.35, "triangle", 220);
  // The gravastar: a calm hollow chord, then the knock and two echoes, each fainter.
  for (const hz of [73.4, 110, 146.8]) tone(story, t0 + ACTS.gravastar, hz, 0.07, 1.2, 4.4);
  for (let k = 0; k < 3; k++) {
    const at = t0 + ACTS.gravastar + KNOCK_AT + k * 0.75;
    bell(story, at, 494, 0.16 * 0.55 ** k);
    tone(story, at, 147, 0.14 * 0.55 ** k, 0.01, 0.6, "triangle", 110);
  }
  // The pillars: a slow wind through the dust under a warm chord, then a bell for each star that lights.
  rush(story, t0 + ACTS.pillars, 180, 900, 0.1, 2, 4);
  for (const hz of [87.3, 130.8, 174.6, 220]) tone(story, t0 + ACTS.pillars, hz, 0.065, 1.6, 4.6, "triangle");
  [1047, 1319, 1568].forEach((hz, i) => bell(story, t0 + ACTS.pillars + STAR_AT + i * 0.28, hz, 0.11));
  // The name: a shower of sparks.
  for (let i = 0; i < 22; i++) bell(story, t0 + ACTS.title + i * 0.09, 1047 * 2 ** ([0, 4, 7, 11, 14][i % 5] / 12), 0.035);
  for (const hz of [98, 147, 196, 247]) tone(story, t0 + ACTS.title, hz, 0.08, 2, 4.6, "triangle");

  const finale = (to: AudioNode, at: number) => {
    for (const hz of [131, 196, 262, 330, 494]) tone(to, at, hz, 0.07, 0.6, 4, "triangle");
    bell(to, at + 0.45, 784, 0.1);
    bell(to, at + 0.6, 1175, 0.1);
  };
  finale(story, t0 + ACTS.arrive);

  return {
    /** Cuts to the end: silence the story and ring the final chord. */
    skip() {
      story.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      finale(extras, ctx.currentTime + 0.1);
    },
    /** Going through a door. */
    warp() {
      story.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      rush(extras, ctx.currentTime, 150, 6000, 0.35, 0.5, 1.2);
      tone(extras, ctx.currentTime, 60, 0.3, 0.3, 1.3, "sine", 300);
    },
    hover(hz: number) {
      tone(extras, ctx.currentTime, hz, 0.06, 0.02, 0.6);
    },
  };
}
