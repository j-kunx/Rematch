// The one sound that sounds.js does not have.
import { soundOn } from "./sounds.js";

let context;
let noise;
let last = 0;
/** An explosion: noise that gets darker. Many at once count as one. */
export function boom() {
  if (!soundOn()) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") context.resume().catch(() => {});
    const now = context.currentTime;
    if (context.state !== "running" || now - last < 0.07) return;
    last = now;
    if (!noise) {
      noise = context.createBuffer(1, context.sampleRate * 0.6, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const source = Object.assign(context.createBufferSource(), { buffer: noise });
    const filter = Object.assign(context.createBiquadFilter(), { type: "lowpass" });
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 0.45);
    const volume = context.createGain();
    volume.gain.setValueAtTime(0.32, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    source.connect(filter).connect(volume).connect(context.destination);
    source.start(now);
  } catch {
    // The game works without sound.
  }
}
