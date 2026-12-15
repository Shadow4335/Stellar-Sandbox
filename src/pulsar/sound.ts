/** The pulsar as sound: its pulse, at the rate it really arrives. Radio astronomers play it the same way. */
import { lightCurve, type Pulsar } from "./physics";

/**
 * One turn of the pulse train. The light curve sets how loud the noise is at each moment, so a slow star
 * ticks and a fast one buzzes at its own pitch. Silent when no beam crosses Earth.
 */
export function pulseBuffer(pulsar: Pulsar, sampleRate: number): Float32Array<ArrayBuffer> {
  const n = Math.max(1, Math.round(pulsar.period * sampleRate));
  const out = new Float32Array(n);
  const curve = lightCurve(pulsar, 720);
  if (Math.max(...curve) < 0.05) return out;
  // The same noise every time, so the loop does not change under a parameter change.
  let seed = 7;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let fast = 0;
  let slow = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * curve.length;
    const k = Math.floor(x);
    const loud = curve[k] + (curve[(k + 1) % curve.length] - curve[k]) * (x - k);
    const white = noise();
    // The difference of two low-passed noises: a band of it, like the hiss of a radio between stations.
    fast += 0.5 * (white - fast);
    slow += 0.04 * (white - slow);
    out[i] = (fast - slow) * loud * loud;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] = (out[i] / peak) * 0.9;
  return out;
}

export function createPulseSound() {
  let context: AudioContext | undefined;
  let gain: GainNode | undefined;
  let source: AudioBufferSourceNode | undefined;

  const stopSource = () => {
    if (!source || !context || !gain) return;
    const old = source;
    gain.gain.setTargetAtTime(0, context.currentTime, 0.015);
    window.setTimeout(() => {
      try {
        old.stop();
      } catch {
        // Already stopped.
      }
    }, 120);
    source = undefined;
  };

  return {
    play(pulsar: Pulsar) {
      context ??= new AudioContext();
      void context.resume();
      if (!gain) {
        gain = context.createGain();
        gain.connect(context.destination);
      }
      stopSource();
      const data = pulseBuffer(pulsar, context.sampleRate);
      const buffer = context.createBuffer(1, data.length, context.sampleRate);
      buffer.copyToChannel(data, 0);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      gain.gain.cancelScheduledValues(context.currentTime);
      gain.gain.setTargetAtTime(0.3, context.currentTime + 0.02, 0.03);
      source.start();
    },
    stop: stopSource,
    get playing() {
      return source !== undefined;
    },
  };
}
