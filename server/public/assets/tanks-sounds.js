import { soundOn } from "./sounds.js";

// Deep sounds that need a falling pitch, which the shared ones do not have.
let context;
function start() {
  if (!soundOn()) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") context.resume().catch(() => {});
    return context.state === "running" ? context : undefined;
  } catch {
    // The game works without sound.
  }
}
/** A tone that falls or rises. */
function sweep(from, to, length, loud, type = "triangle") {
  const ctx = start();
  if (!ctx) return;
  const [tone, volume, at] = [ctx.createOscillator(), ctx.createGain(), ctx.currentTime];
  tone.type = type;
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(to, at + length);
  volume.gain.setValueAtTime(loud, at);
  volume.gain.exponentialRampToValueAtTime(0.001, at + length);
  tone.connect(volume).connect(ctx.destination);
  tone.start(at);
  tone.stop(at + length);
}
/** Noise that gets duller. */
function rumble(from, to, length, loud) {
  const ctx = start();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, Math.ceil(length * ctx.sampleRate), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const [noise, filter, volume, at] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain(), ctx.currentTime];
  noise.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  volume.gain.setValueAtTime(loud, at);
  volume.gain.exponentialRampToValueAtTime(0.001, at + length);
  noise.connect(filter).connect(volume).connect(ctx.destination);
  noise.start(at);
}

export const shotSound = () => {
  sweep(320, 70, 0.16, 0.16);
  rumble(2400, 300, 0.12, 0.14);
};
export const boomSound = (radius) => {
  const size = Math.min(1, radius / 80);
  sweep(150 - 60 * size, 34, 0.25 + size * 0.5, 0.1 + size * 0.2);
  rumble(1800 - 900 * size, 90, 0.3 + size * 0.7, 0.14 + size * 0.24);
};
export const thudSound = () => sweep(140, 60, 0.12, 0.2);
export const dirtSound = () => rumble(700, 150, 0.35, 0.2);
export const popSound = () => sweep(300, 900, 0.14, 0.09);
