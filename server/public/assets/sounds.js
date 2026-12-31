// Short sounds made on the spot, so there are no sound files to load.
let context;
const NOTES = {
  // [frequency, start, length] in seconds. With true at the end it is noise around the frequency.
  tick: [[900, 0, 0.04]],
  start: [[392, 0, 0.1], [523, 0.1, 0.16]],
  right: [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.22]],
  guessed: [[659, 0, 0.12]],
  good: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.25]],
  over: [[330, 0, 0.16], [262, 0.16, 0.3]],
  win: [[523, 0, 0.12], [523, 0.14, 0.12], [523, 0.28, 0.12], [784, 0.42, 0.45]],
  pass: [[587, 0, 0.07], [880, 0.06, 0.09]],
  wrong: [[196, 0, 0.12]],
  bang: [[98, 0, 0.5], [65, 0, 0.8], [147, 0.03, 0.25], [49, 0.1, 0.9]],
  putt: [[330, 0, 0.05], [220, 0.02, 0.06]],
  knock: [[280, 0, 0.05]],
  cup: [[392, 0, 0.07], [523, 0.07, 0.08], [784, 0.15, 0.2]],
  splash: [[180, 0, 0.12], [140, 0.08, 0.14], [110, 0.18, 0.2]],
  out: [[294, 0, 0.1], [220, 0.1, 0.22]],
  card: [[2600, 0, 0.07, true]],
  fold: [[1300, 0, 0.14, true]],
  chips: [[4200, 0, 0.03, true], [5200, 0.05, 0.03, true], [4600, 0.09, 0.05, true], [2900, 0, 0.03]],
  quack: [[640, 0, 0.07], [430, 0.05, 0.12]],
  join: [[440, 0, 0.07], [587, 0.07, 0.1]],
  leave: [[440, 0, 0.07], [330, 0.07, 0.1]],
};

export const soundOn = () => !localStorage.getItem("quiet");
export const toggleSound = () => (soundOn() ? localStorage.setItem("quiet", "1") : localStorage.removeItem("quiet"));

/** Random samples, the sound of cards and chips. */
function hiss(length) {
  const buffer = context.createBuffer(1, Math.ceil(length * context.sampleRate), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return Object.assign(context.createBufferSource(), { buffer });
}

export function play(name) {
  if (!soundOn()) return;
  try {
    context ??= new AudioContext();
    // Browsers keep sound off until the first click on the page.
    if (context.state === "suspended") context.resume().catch(() => {});
    if (context.state !== "running") return;
    for (const [frequency, start, length, noise] of NOTES[name]) {
      const at = context.currentTime + start;
      const tone = noise ? hiss(length) : context.createOscillator();
      const volume = context.createGain();
      if (noise) {
        const filter = context.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = frequency;
        tone.connect(filter).connect(volume);
      } else {
        tone.type = "triangle";
        tone.frequency.value = frequency;
        tone.connect(volume);
      }
      volume.gain.setValueAtTime(noise ? 0.4 : 0.12, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + length);
      volume.connect(context.destination);
      tone.start(at);
      tone.stop(at + length);
    }
  } catch {
    // The game works without sound.
  }
}
