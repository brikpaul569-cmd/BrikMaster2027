import type { DemoPresetId } from "./characters";

/** AGENTS.md: every Web Audio parameter moves with this constant. */
const SMOOTH = 0.02;
const LOOP_SECONDS = 22.5;
/** The excerpt opens with a break; the preset section starts at the drop. */
const DROP_AT = 3.75;
const OUTPUT_GAIN = 0.95;
const DUCKED_GAIN = 0.06;

export type SoundStatus = "idle" | "loading" | "playing" | "error";

export interface SoundSnapshot {
  status: SoundStatus;
  clip: number | null;
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Plays the demo song. The original and the master run in sync, so moving the
 * mix is a plain crossfade; every preset is a complete master that enters at
 * the same point of the song. Nothing here processes the audio.
 */
export class DemoSound {
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private output: GainNode | null = null;
  private pair: GainNode | null = null;
  private original: GainNode | null = null;
  private master: GainNode | null = null;
  private startedAt = 0;
  private preset: (Voice & { id: DemoPresetId }) | null = null;
  private wantedPreset: DemoPresetId | null = null;
  private clipVoice: Voice | null = null;
  private clipRequest = 0;
  private toggling = false;
  private readonly files = new Map<string, Promise<ArrayBuffer>>();
  private readonly listeners = new Set<() => void>();
  private snapshot: SoundSnapshot = { status: "idle", clip: null };
  readonly samples = new Uint8Array(512).fill(128);

  constructor(private readonly baseUrl: string) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  private update(next: Partial<SoundSnapshot>) {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach((listener) => listener());
  }

  get playing() {
    return this.snapshot.status === "playing";
  }

  get audible() {
    return this.playing || this.clipVoice !== null;
  }

  /** Position in the loop, 0 to 1. */
  get progress() {
    if (!this.playing || !this.context) return 0;
    const elapsed = Math.max(0, this.context.currentTime - this.startedAt);
    return (elapsed % LOOP_SECONDS) / LOOP_SECONDS;
  }

  /** Loudness of what is sounding now, 0 to 1. */
  readLevel() {
    if (!this.audible || !this.analyser) return 0;
    this.analyser.getByteTimeDomainData(this.samples);
    let sum = 0;
    for (const value of this.samples) sum += ((value - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 2.6);
  }

  private fetchFile(name: string) {
    let file = this.files.get(name);
    if (!file) {
      file = fetch(`${this.baseUrl}/${name}.mp3`).then((response) => {
        if (!response.ok) throw new Error(`${name}: ${response.status}`);
        return response.arrayBuffer();
      });
      file.catch(() => this.files.delete(name));
      this.files.set(name, file);
    }
    return file;
  }

  /** Downloads a preset ahead of the click. */
  prefetch(id: DemoPresetId) {
    if (this.master) this.fetchFile(id).catch(() => undefined);
  }

  private async decode(context: AudioContext, name: string) {
    // decodeAudioData detaches its input, so it gets a copy.
    return context.decodeAudioData((await this.fetchFile(name)).slice(0));
  }

  private ensureContext() {
    if (!this.context) {
      this.context = new AudioContext();
      this.analyser = new AnalyserNode(this.context, { fftSize: 512 });
      this.analyser.connect(this.context.destination);
    }
    return { context: this.context, analyser: this.analyser as AnalyserNode };
  }

  private ramp(node: GainNode | null, value: number) {
    if (node && this.context) {
      node.gain.setTargetAtTime(value, this.context.currentTime, SMOOTH);
    }
  }

  private async load(offset: number) {
    const { context, analyser } = this.ensureContext();
    const [originalBuffer, masterBuffer] = await Promise.all([
      this.decode(context, "original"),
      this.decode(context, "universal"),
    ]);
    const silent = () => new GainNode(context, { gain: 0 });
    this.original = silent();
    this.master = silent();
    this.pair = new GainNode(context, { gain: 1 });
    this.output = silent();
    this.pair.connect(this.output).connect(analyser);
    const at = context.currentTime + 0.06;
    this.startedAt = at - offset;
    const tracks = [
      [originalBuffer, this.original],
      [masterBuffer, this.master],
    ] as const;
    for (const [buffer, gain] of tracks) {
      const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopEnd: LOOP_SECONDS });
      source.connect(gain).connect(this.pair);
      source.start(at, offset);
    }
  }

  async toggle() {
    if (this.toggling) return;
    this.toggling = true;
    this.stopClip();
    try {
      const { context } = this.ensureContext();
      await context.resume();
      if (!this.master) {
        this.update({ status: "loading" });
        await this.load(this.wantedPreset ? DROP_AT : 0);
        const pending = this.wantedPreset;
        this.wantedPreset = null;
        void this.selectPreset(pending);
      }
      const play = !this.playing;
      this.update({ status: play ? "playing" : "idle" });
      this.ramp(this.output, play ? OUTPUT_GAIN : 0);
      if (!play) this.suspendWhenQuiet();
    } catch (error) {
      console.warn("Studio demo audio failed", error);
      this.update({ status: "error" });
    } finally {
      this.toggling = false;
    }
  }

  private suspendWhenQuiet() {
    window.setTimeout(() => {
      if (!this.audible) void this.context?.suspend().catch(() => undefined);
    }, 300);
  }

  /** 0 = only the original, 1 = only the master. */
  setMix(mix: number) {
    this.ramp(this.original, 1 - mix);
    this.ramp(this.master, mix);
  }

  private release(voice: Voice | null) {
    if (!voice || !this.context) return;
    this.ramp(voice.gain, 0);
    voice.source.onended = null;
    voice.source.stop(this.context.currentTime + 0.2);
  }

  /** `null` returns to the original/master pair. */
  async selectPreset(id: DemoPresetId | null) {
    if (this.wantedPreset === id) return;
    this.wantedPreset = id;
    const { context, output } = this;
    if (!context || !output || !this.master) return;
    if (!id) {
      this.ramp(this.pair, 1);
      this.release(this.preset);
      this.preset = null;
      return;
    }
    try {
      const buffer = await this.decode(context, id);
      if (this.wantedPreset !== id) return;
      const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopEnd: LOOP_SECONDS });
      const gain = new GainNode(context, { gain: 0 });
      source.connect(gain).connect(output);
      const at = context.currentTime + 0.02;
      source.start(at, Math.max(0, at - this.startedAt) % LOOP_SECONDS);
      this.ramp(gain, 1);
      this.ramp(this.pair, 0);
      this.release(this.preset);
      this.preset = { source, gain, id };
    } catch (error) {
      if (this.wantedPreset === id) this.wantedPreset = this.preset?.id ?? null;
      console.warn("Studio demo preset failed", error);
    }
  }

  stopClip() {
    this.clipRequest++;
    if (!this.clipVoice) return;
    this.release(this.clipVoice);
    this.clipVoice = null;
    this.update({ clip: null });
    if (this.playing) this.ramp(this.output, OUTPUT_GAIN);
  }

  /** Plays two bars of the song on top; the loop ducks meanwhile. */
  async toggleClip(index: number) {
    const wasPlaying = this.snapshot.clip === index;
    this.stopClip();
    if (wasPlaying) {
      this.suspendWhenQuiet();
      return;
    }
    const request = this.clipRequest;
    try {
      const { context, analyser } = this.ensureContext();
      await context.resume();
      const buffer = await this.decode(context, `clip-${index + 1}`);
      if (request !== this.clipRequest) return;
      const source = new AudioBufferSourceNode(context, { buffer });
      const gain = new GainNode(context, { gain: OUTPUT_GAIN });
      source.connect(gain).connect(analyser);
      if (this.playing) this.ramp(this.output, DUCKED_GAIN);
      this.clipVoice = { source, gain };
      source.onended = () => {
        this.stopClip();
        if (!this.playing) this.suspendWhenQuiet();
      };
      source.start();
      this.update({ clip: index });
    } catch (error) {
      console.warn("Studio demo clip failed", error);
    }
  }

  /** Silences everything, for a hidden tab. */
  pause() {
    this.stopClip();
    if (this.playing) void this.toggle();
  }

  dispose() {
    this.clipRequest++;
    this.listeners.clear();
    void this.context?.close().catch(() => undefined);
    this.context = null;
    this.master = null;
    this.clipVoice = null;
    this.snapshot = { status: "idle", clip: null };
  }
}
