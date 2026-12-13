import { frequency, MOODS, type View } from "./score";

/** Background music, synthesised on the spot: slow pads over a drone, with stars twinkling above. */
const CHORD = 12; // seconds from one chord to the next
const SWELL = 5; // seconds each chord takes to rise, and again to fade

/** A large empty space to put sounds in: reverb from an impulse of noise that dies away. */
export function space(ctx: BaseAudioContext) {
  const reverb = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  reverb.buffer = impulse;
  return reverb;
}

/** Builds the instrument on a context. `schedule(t)` writes the music up to time t. */
export function compose(ctx: BaseAudioContext, view: () => View) {
  const limiter = ctx.createDynamicsCompressor();
  const master = ctx.createGain();
  master.connect(limiter).connect(ctx.destination);

  const reverb = space(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  reverb.connect(wet).connect(master);

  // Echoes for the stars.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.66;
  const again = ctx.createGain();
  again.gain.value = 0.45;
  echo.connect(again).connect(echo);
  echo.connect(reverb);

  // One channel per mood, so that changing view can cross-fade between them.
  const channel = (name: View) => {
    const out = ctx.createGain();
    out.gain.value = name === view() ? 1 : 0;
    out.connect(master);
    out.connect(reverb);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = MOODS[name].cutoff;
    filter.connect(out);
    // The filter breathes slowly.
    const breath = ctx.createOscillator(), depth = ctx.createGain();
    breath.frequency.value = 0.04;
    depth.gain.value = MOODS[name].cutoff * 0.35;
    breath.connect(depth).connect(filter.frequency);
    breath.start();
    return { out, filter };
  };
  const channels = { sim: channel("sim"), solar: channel("solar") };

  /** One oscillator that rises, holds and fades. */
  const voice = (
    to: AudioNode, type: OscillatorType, hz: number, at: number, level: number,
    attack: number, length: number, detune = 0,
  ) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    osc.detune.value = detune;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    gain.gain.setTargetAtTime(0, at + Math.max(attack, length - SWELL), SWELL / 4);
    osc.connect(gain).connect(to);
    osc.start(at);
    osc.stop(at + length + SWELL);
  };

  let playing = view();
  let next = 0, step = 0;
  return {
    master,
    schedule(until: number) {
      const now = view();
      if (now !== playing) {
        playing = now;
        for (const name of ["sim", "solar"] as const)
          channels[name].out.gain.setTargetAtTime(name === now ? 1 : 0, ctx.currentTime, 1);
        next = ctx.currentTime; // start the new mood's chord at once
      }
      const { chords, stars } = MOODS[playing];
      const { out, filter } = channels[playing];
      // After a long pause, carry on from now instead of catching up.
      next = Math.max(next, ctx.currentTime);
      for (; next < until; next += CHORD, step++) {
        const [root, ...rest] = chords[step % chords.length];
        voice(out, "sine", frequency(root), next, 0.16, SWELL, CHORD + SWELL);
        for (const note of rest)
          for (const detune of [-7, 7])
            voice(filter, "sawtooth", frequency(note), next, 0.028, SWELL, CHORD + SWELL, detune);
        for (let at = next + 1 + Math.random() * 2; at < next + CHORD; at += 2 + Math.random() * 3) {
          const hz = frequency(stars[Math.floor(Math.random() * stars.length)]);
          voice(out, "sine", hz, at, 0.04, 0.02, SWELL + 0.3);
          voice(echo, "sine", hz, at, 0.03, 0.02, SWELL + 0.3);
        }
      }
    },
  };
}

/** The header's music button. Silent until pressed, as browsers require a press before any sound. */
export function mountMusic(button: HTMLButtonElement) {
  let ctx: AudioContext | undefined;
  let band: ReturnType<typeof compose> | undefined;
  let tick = 0, rest = 0;
  const view = (): View =>
    document.querySelector("#tab-solar")!.getAttribute("aria-selected") === "true" ? "solar" : "sim";
  const on = () => button.getAttribute("aria-pressed") === "true";

  const play = () => {
    clearTimeout(rest);
    ctx ??= new AudioContext();
    band ??= compose(ctx, view);
    void ctx.resume();
    band.master.gain.setTargetAtTime(0.8, ctx.currentTime, 0.6);
    const write = () => band!.schedule(ctx!.currentTime + 2);
    clearInterval(tick);
    write();
    tick = window.setInterval(write, 500);
  };
  const stop = () => {
    clearInterval(tick);
    band!.master.gain.setTargetAtTime(0, ctx!.currentTime, 0.2);
    rest = window.setTimeout(() => void ctx!.suspend(), 1000);
  };

  button.addEventListener("click", () => {
    button.setAttribute("aria-pressed", String(!on()));
    if (on()) play();
    else stop();
  });
  document.addEventListener("visibilitychange", () => {
    if (!on()) return;
    if (document.hidden) void ctx!.suspend();
    else void ctx!.resume();
  });
}
