// Short sounds made on the spot, so there are no sound files to load.
let context;
const NOTES = {
  // [frequency, start, length] in seconds
  tick: [[900, 0, 0.04]],
  start: [[392, 0, 0.1], [523, 0.1, 0.16]],
  right: [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.22]],
  guessed: [[659, 0, 0.12]],
  good: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.25]],
  over: [[330, 0, 0.16], [262, 0.16, 0.3]],
  win: [[523, 0, 0.12], [523, 0.14, 0.12], [523, 0.28, 0.12], [784, 0.42, 0.45]],
  join: [[440, 0, 0.07], [587, 0.07, 0.1]],
  leave: [[440, 0, 0.07], [330, 0.07, 0.1]],
};

export const soundOn = () => !localStorage.getItem("quiet");
export const toggleSound = () => (soundOn() ? localStorage.setItem("quiet", "1") : localStorage.removeItem("quiet"));

export function play(name) {
  if (!soundOn()) return;
  try {
    context ??= new AudioContext();
    // Browsers keep sound off until the first click on the page.
    if (context.state === "suspended") context.resume().catch(() => {});
    if (context.state !== "running") return;
    for (const [frequency, start, length] of NOTES[name]) {
      const at = context.currentTime + start;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = "triangle";
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.12, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + length);
      tone.connect(volume).connect(context.destination);
      tone.start(at);
      tone.stop(at + length);
    }
  } catch {
    // The game works without sound.
  }
}
