// Runs next to the sound card: cuts the microphone into pieces of 40 ms with 48,000 samples a second, for voice.js.
const SIZE = 1920;
class Recorder extends AudioWorkletProcessor {
  #piece = new Float32Array(SIZE);
  #filled = 0;
  /** Where the next sample is, counted in samples of the microphone from the start of this block. */
  #at = 0;
  #last = 0;
  process([[input]]) {
    if (!input) return true;
    const step = sampleRate / 48000;
    for (; this.#at < input.length; this.#at += step) {
      const i = Math.floor(this.#at);
      const before = i ? input[i - 1] : this.#last;
      this.#piece[this.#filled++] = before + (input[i] - before) * (this.#at - i);
      if (this.#filled < SIZE) continue;
      this.port.postMessage(this.#piece, [this.#piece.buffer]);
      this.#piece = new Float32Array(SIZE);
      this.#filled = 0;
    }
    this.#at -= input.length;
    this.#last = input[input.length - 1];
    return true;
  }
}
registerProcessor("recorder", Recorder);
