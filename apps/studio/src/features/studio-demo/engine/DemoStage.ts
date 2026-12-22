import gsap from "gsap";
import { arrangeFloats } from "./arrange";
import type { DemoSound } from "./DemoSound";

export type StageId = "hero" | "process" | "presets" | "start";

export interface DemoStageOptions {
  root: HTMLElement;
  sound: DemoSound;
  reducedMotion: boolean;
  onMix: (mix: number) => void;
  onStage: (stage: StageId) => void;
  onFrame: () => void;
}

export const HERO_MIX = 0.52;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const isStage = (value: string | undefined): value is StageId =>
  value === "hero" || value === "process" || value === "presets" || value === "start";

/**
 * Follows the scroll: tells which `[data-stage]` is in view, blends the sound
 * between them and hands the CSS its variables (`--mix`, `--scan`, `--level`).
 */
export class DemoStage {
  private readonly stages: HTMLElement[];
  private readonly fades: HTMLElement[];
  private readonly abort = new AbortController();
  private readonly observer: ResizeObserver;
  private arrangeTimer = 0;
  private introTween: gsap.core.Tween | null = null;
  private stage: StageId = "hero";
  private process = 0;
  private level = 0;
  private mix = HERO_MIX;

  constructor(private readonly options: DemoStageOptions) {
    const { root } = options;
    this.stages = [...root.querySelectorAll<HTMLElement>("[data-stage]")];
    this.fades = [...root.querySelectorAll<HTMLElement>("[data-fade]")];
    this.observer = new ResizeObserver(this.queueArrange);
    this.observer.observe(root);
    void document.fonts?.ready.then(this.queueArrange);
    document.fonts?.addEventListener?.("loadingdone", this.queueArrange, { signal: this.abort.signal });
    arrangeFloats(root);
    gsap.ticker.add(this.tick);
    this.playIntro();
  }

  private readonly queueArrange = () => {
    window.clearTimeout(this.arrangeTimer);
    if (this.abort.signal.aborted) return;
    this.arrangeTimer = window.setTimeout(() => arrangeFloats(this.options.root), 180);
  };

  private playIntro() {
    if (this.options.reducedMotion) {
      this.options.onMix(this.mix);
      return;
    }
    this.mix = 0;
    this.options.onMix(0);
    const proxy = { mix: 0 };
    this.introTween = gsap.to(proxy, {
      mix: HERO_MIX, duration: 1.7, delay: 0.5, ease: "power3.inOut",
      onUpdate: () => {
        this.mix = proxy.mix;
        this.options.onMix(proxy.mix);
      },
    });
  }

  /** 0 = original, 1 = master. */
  setMix(mix: number) {
    this.introTween?.kill();
    this.mix = clamp01(mix);
    this.options.onMix(this.mix);
  }

  private readonly tick = () => {
    if (document.hidden) return;
    const { root, sound, reducedMotion, onStage, onFrame } = this.options;
    const heard = reducedMotion ? 0 : sound.readLevel();
    this.level += (heard - this.level) * (heard > this.level ? 0.5 : 0.14);
    root.style.setProperty("--level", this.level.toFixed(3));
    this.fadeSteps();
    this.readStages((top, mix) => {
      if (top !== this.stage) {
        this.stage = top;
        onStage(top);
      }
      // In the preset section the pair only sounds when comparing with the original.
      sound.setMix(top === "presets" ? 0 : mix);
    });
    onFrame();
  };

  /** Blends the visible stages into one mix; the closest to the center leads. */
  private readStages(report: (top: StageId, mix: number) => void) {
    const height = window.innerHeight;
    let weight = 0, mix = 0, best = 0;
    let top: StageId | null = null;
    for (const element of this.stages) {
      const id = element.dataset.stage;
      if (!isStage(id)) continue;
      if (id === "process") this.readProcess(element);
      const rect = element.getBoundingClientRect();
      const k = Math.max(0, 1 - Math.abs(rect.top + rect.height / 2 - height / 2) / (height * 0.98)) ** 2;
      if (!k) continue;
      weight += k;
      mix += k * (id === "hero" ? this.mix : id === "process" ? this.processMix : 1);
      if (k > best) {
        best = k;
        top = id;
      }
    }
    if (top && weight >= 0.004) report(top, mix / weight);
  }

  private get processMix() {
    return clamp01((this.process - 0.56) / 0.34);
  }

  /** The steps drive Brik: he is scanned, then the master covers him. */
  private readProcess(stage: HTMLElement) {
    const section = stage.closest<HTMLElement>("[data-section]");
    if (!section) return;
    const rect = section.getBoundingClientRect();
    const from = window.innerHeight * 0.4;
    const to = window.innerHeight * 0.95 - rect.height;
    const target = clamp01((from - rect.top) / Math.max(1, from - to));
    this.process += (target - this.process) * (this.options.reducedMotion ? 1 : 0.12);
    const scanning = this.process > 0.24 && this.process < 0.62;
    const scan = 0.5 - 0.5 * Math.sin(((this.process - 0.24) / 0.38) * Math.PI * 3 - Math.PI / 2);
    stage.style.setProperty("--mix", this.processMix.toFixed(3));
    stage.style.setProperty("--scan", scan.toFixed(3));
    stage.style.setProperty("--scan-opacity", scanning ? "1" : "0");
  }

  /** On a phone the steps scroll under Brik: they fade before touching him. */
  private fadeSteps() {
    const phone = window.innerWidth <= 640;
    for (const element of this.fades) {
      const top = phone ? element.getBoundingClientRect().top / window.innerHeight : 1;
      element.style.opacity = phone ? String(clamp01((top - 0.47) / 0.09)) : "";
    }
  }

  dispose() {
    this.abort.abort();
    window.clearTimeout(this.arrangeTimer);
    gsap.ticker.remove(this.tick);
    this.observer.disconnect();
    this.introTween?.kill();
  }
}
