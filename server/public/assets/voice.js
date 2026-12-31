// Voice chat through the server. There is no WebRTC here on purpose: that connects players directly and shows them each
// other's IP address. The microphone opens only after a click, and closes with the page.
const RATE = 48000;
/** Seconds that voices wait before they play, so that small delays on the way are not heard. */
const CUSHION = 0.09;
/** With more than this waiting, some is skipped to catch up. */
const BEHIND = 0.45;
/** Louder than this counts as speech. Pauses are not sent. */
const QUIET = 0.006;
/** Pieces of 40 ms that are still sent after someone stops talking. */
const TAIL = 12;

export const canTalk = () => Boolean(navigator.mediaDevices?.getUserMedia && window.AudioEncoder && window.AudioDecoder && window.AudioWorkletNode);

const loudness = (samples) => {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / samples.length);
};

export class Voice {
  #send;
  #changed;
  #context;
  #stream;
  #encoder;
  #out;
  #speakers = new Map();
  #muted = false;
  #silenced = false;
  #attempt = 0;
  /** How loud I am, for the button. */
  level = 0;
  on = false;
  /** False if there is no microphone or it was not allowed. The others can still be heard. */
  microphone = false;

  /** `send(packet)` gets each piece of speech, `changed()` is called when `on` or `microphone` change. */
  constructor(send, changed) {
    this.#send = send;
    this.#changed = changed;
    addEventListener("pagehide", () => this.leave());
  }

  /** Has to be called from a click. */
  async join() {
    if (this.on || this.#context) return;
    const attempt = ++this.#attempt;
    const context = (this.#context = new AudioContext({ latencyHint: "interactive" }));
    void context.resume();
    this.#out = context.createDynamicsCompressor(); // So that several voices at once are not too loud
    this.#out.connect(context.destination);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      await context.audioWorklet.addModule("/assets/voice-worklet.js");
    } catch (error) {
      console.warn("No microphone:", error.name);
      for (const track of stream?.getTracks() ?? []) track.stop();
      stream = undefined;
    }
    if (attempt !== this.#attempt) return stream?.getTracks().forEach((track) => track.stop()); // Left in the meantime
    if (stream) this.#record(stream);
    this.on = true;
    this.#changed();
  }

  #record(stream) {
    this.#stream = stream;
    this.microphone = true;
    this.#apply();
    stream.getTracks()[0].addEventListener("ended", () => {
      if (this.#stream !== stream) return;
      this.microphone = false;
      this.#changed();
    });
    this.#encoder = new AudioEncoder({
      output: (chunk) => {
        const packet = new Uint8Array(chunk.byteLength);
        chunk.copyTo(packet);
        if (!this.#closedMic()) this.#send(packet);
      },
      error: (error) => {
        console.error("Voice:", error);
        this.microphone = false;
        for (const track of stream.getTracks()) track.stop();
        this.#changed();
      },
    });
    this.#encoder.configure({ codec: "opus", sampleRate: RATE, numberOfChannels: 1, bitrate: 32000, opus: { application: "voip", frameDuration: 40000 } });
    const recorder = new AudioWorkletNode(this.#context, "recorder", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
    this.#context.createMediaStreamSource(stream).connect(recorder);
    let at = 0;
    let tail = 0;
    let before; // The piece before speech starts holds its first sound
    const encode = (samples) => {
      if (this.#encoder?.state !== "configured") return;
      const data = new AudioData({ format: "f32", sampleRate: RATE, numberOfChannels: 1, numberOfFrames: samples.length, timestamp: at, data: samples });
      at += (samples.length / RATE) * 1e6;
      this.#encoder.encode(data);
      data.close();
    };
    recorder.port.onmessage = ({ data: samples }) => {
      if (this.#stream !== stream) return;
      if (this.#closedMic()) {
        this.level = tail = 0;
        before = undefined;
        return;
      }
      const loud = loudness(samples);
      this.level = loud;
      if (loud > QUIET) {
        if (!tail && before) encode(before);
        tail = TAIL;
      }
      before = tail ? undefined : samples;
      if (!tail) return;
      tail -= 1;
      encode(samples);
    };
  }

  #closedMic = () => this.#muted || this.#silenced || !this.microphone;
  /** A closed microphone gets silence from the browser itself, so nothing can slip through. */
  #apply() {
    for (const track of this.#stream?.getTracks() ?? []) track.enabled = !this.#muted && !this.#silenced;
  }
  get muted() {
    return this.#muted;
  }
  set muted(on) {
    this.#muted = on;
    this.#apply();
  }
  /** Closed by the game, whatever the button says. */
  set silenced(on) {
    this.#silenced = on;
    this.#apply();
  }

  leave() {
    this.#attempt += 1;
    for (const track of this.#stream?.getTracks() ?? []) track.stop();
    if (this.#encoder && this.#encoder.state !== "closed") this.#encoder.close();
    this.hush();
    if (this.#context) void this.#context.close();
    this.#stream = this.#encoder = this.#context = this.#out = undefined;
    const was = this.on;
    this.on = this.microphone = false;
    this.level = 0;
    if (was) this.#changed();
  }

  /** Stops all voices at once, also what is still waiting to play. */
  hush() {
    for (const speaker of this.#speakers.values()) {
      if (speaker.decoder.state !== "closed") speaker.decoder.close();
      for (const source of speaker.playing) source.stop();
    }
    this.#speakers.clear();
  }

  /** A packet of speech from someone. */
  hear(id, packet) {
    if (!this.on) return;
    let speaker = this.#speakers.get(id);
    if (!speaker || speaker.decoder.state === "closed") {
      const now = performance.now();
      if (speaker && now - speaker.since < 1000) return; // Broken packets
      speaker = { next: 0, at: 0, since: now, playing: new Set(), levels: [] };
      const mine = speaker;
      mine.decoder = new AudioDecoder({ output: (data) => this.#play(mine, data), error: (error) => console.warn("Voice:", error.message) });
      mine.decoder.configure({ codec: "opus", sampleRate: RATE, numberOfChannels: 1 });
      this.#speakers.set(id, mine);
    }
    speaker.decoder.decode(new EncodedAudioChunk({ type: "key", timestamp: speaker.at, data: packet }));
    speaker.at += 40000;
  }

  #play(speaker, data) {
    const context = this.#context;
    const { numberOfFrames: length, sampleRate } = data;
    const samples = new Float32Array(length);
    data.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
    data.close();
    if (!context) return;
    const now = context.currentTime;
    if (speaker.next < now) speaker.next = now + CUSHION;
    if (speaker.next > now + BEHIND) return;
    const buffer = context.createBuffer(1, length, sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.#out);
    source.start(speaker.next);
    speaker.playing.add(source);
    source.onended = () => speaker.playing.delete(source);
    speaker.levels.push([speaker.next, loudness(samples)]);
    if (speaker.levels.length > 60) speaker.levels.shift();
    speaker.next += buffer.duration;
  }

  /** How loud someone is right now, about 0 to 0.2. */
  levelOf(id) {
    const speaker = this.#speakers.get(id);
    if (!speaker || !this.#context) return 0;
    const now = this.#context.currentTime;
    if (speaker.next <= now) return 0;
    return speaker.levels.findLast(([at]) => at <= now)?.[1] ?? 0;
  }
}
