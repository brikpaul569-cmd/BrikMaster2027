import gsap from "gsap";
import * as THREE from "three";
import {
  BASE_SHAPE, CHARACTER_SHAPES, DEFAULT_LIGHT, DEMO_PRESETS,
  type CharacterId, type ShapeParams,
} from "./characters";
import type { DemoSound } from "./DemoSound";
import { Floaters } from "./floaters";
import { bodyGrid, displayColor, dotCloud, GhostKit, type Uniforms } from "./ghostKit";
import {
  BOKEH_FRAGMENT, BOKEH_VERTEX, DOTS_FRAGMENT, DOTS_VERTEX, FLOOR_FRAGMENT,
  HALO_FRAGMENT, PLANE_VERTEX, WAVE_FRAGMENT,
} from "./shaders";

export type StageId = "hero" | "process" | "presets" | "start";

export interface GhostSceneOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  sound: DemoSound;
  reducedMotion: boolean;
  bandColor: string;
  onMix: (mix: number) => void;
  onStage: (stage: StageId) => void;
  onFrame: () => void;
}

/** The friends around Brik in the last section: position and size. */
const CREW: { id: CharacterId; x: number; y: number; size: number; own?: Record<string, unknown> }[] = [
  { id: "angel", x: -0.78, y: 0.3, size: 0.23 },
  { id: "devil", x: 0.8, y: 0.26, size: 0.25, own: { uNegro: 1 } },
  { id: "star", x: -1.12, y: -0.1, size: 0.19 },
  { id: "electric", x: 1.12, y: -0.16, size: 0.2, own: { uNegro: 1 } },
  { id: "angry", x: -0.7, y: -0.42, size: 0.17, own: { uNegro: 1, uFilo: 1, uBorde: 0.17 } },
  { id: "asleep", x: 0.7, y: -0.44, size: 0.18, own: { uVuelo: 0.6 } },
];

const HERO_MIX = 0.52;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const isStage = (value: string | undefined): value is StageId =>
  value === "hero" || value === "process" || value === "presets" || value === "start";

/**
 * Draws Brik on one fixed canvas behind the page. The CSS decides where he is
 * and how big: he travels between the `[data-stage]` boxes of the HTML.
 */
export class GhostScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 10, 9000);
  private readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly horns = new THREE.Group();
  private readonly uniforms: Uniforms;
  private readonly wave: THREE.DataTexture;
  private readonly kit: GhostKit;
  private readonly floaters: Floaters;
  private readonly crew: { group: THREE.Group; uniforms: Uniforms; spec: (typeof CREW)[number]; phase: number }[];
  private readonly stages: HTMLElement[];
  private readonly fades: HTMLElement[];
  private readonly rowCount: number;
  private readonly phone = window.innerWidth < 700;
  private readonly abort = new AbortController();
  private readonly observers: ResizeObserver[] = [];
  private arrangeTimer = 0;
  private width = 1;
  private height = 1;
  private readonly pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0, active: false };
  private readonly shape: ShapeParams = { ...BASE_SHAPE };
  private readonly motion = { intro: 0, spin: 0 };
  private spinTween: gsap.core.Tween | null = null;
  private introTween: gsap.core.Tween | null = null;
  private character: CharacterId = "classic";
  private stage: StageId = "hero";
  private presetIndex = 0;
  private process = 0;
  private level = 0;
  private mix = HERO_MIX;

  constructor(private readonly options: GhostSceneOptions) {
    const { canvas, root, reducedMotion } = options;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: true, powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;

    this.wave = new THREE.DataTexture(new Uint8Array(512).fill(128), 512, 1, THREE.RedFormat);
    this.wave.magFilter = this.wave.minFilter = THREE.LinearFilter;
    this.wave.needsUpdate = true;
    this.uniforms = Object.fromEntries(
      Object.entries({
        uT: 0, uM: 0, uN: 0, uAmp: 1, uScan: -1, uVuelo: 0.4, uPliegue: 0.085, uBorde: 0.105,
        uFilo: 0, uNegro: 0, uContorno: 0, uGrano: 0, uOp: 1, uDim: 1, uEnt: 0, uPx: 1,
        uOjo: 1, uHero: 1,
        uRaton: new THREE.Vector2(),
        uCaja: new THREE.Vector4(0, 0, 1, 1),
        uCol: displayColor(DEFAULT_LIGHT),
        tOnda: this.wave,
      }).map(([key, value]) => [key, { value }]),
    );
    this.kit = new GhostKit(this.uniforms);
    this.uniforms.tCara = { value: this.kit.face("classic") };

    this.scene.add(this.group);
    this.group.add(this.body);
    this.rowCount = this.buildBody();
    this.buildBackdrop();
    this.crew = this.buildCrew();
    this.scene.traverse((object) => {
      object.frustumCulled = false;
    });

    this.floaters = new Floaters(root, this.kit, options.bandColor, reducedMotion);
    this.stages = [...root.querySelectorAll<HTMLElement>("[data-stage]")];
    this.fades = [...root.querySelectorAll<HTMLElement>("[data-fade]")];

    this.resize();
    this.listen();
    this.floaters.arrange();
    this.render(0);
    gsap.ticker.add(this.tick);
    this.playIntro();
  }

  private buildBody() {
    const { phone, uniforms, kit } = this;
    const clay = new THREE.Mesh(bodyGrid(phone ? 200 : 260, phone ? 90 : 120), kit.bodyMaterial(uniforms));
    clay.renderOrder = 6;
    const rows = phone ? 74 : 100;
    const dots = new THREE.Points(
      dotCloud(rows, phone ? 120 : 170),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms,
        vertexShader: DOTS_VERTEX, fragmentShader: DOTS_FRAGMENT,
      }),
    );
    dots.renderOrder = 7;
    for (const geometry of kit.horns) {
      const horn = new THREE.Mesh(geometry, kit.propMaterial(uniforms));
      horn.renderOrder = 5;
      this.horns.add(horn);
    }
    this.body.add(clay, dots, this.horns);
    return rows;
  }

  /** Glow, out-of-focus studio lights, the waveform and the light on the floor. */
  private buildBackdrop() {
    const plane = (w: number, h: number, fragmentShader: string, z: number, order: number) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, depthTest: false, uniforms: this.uniforms,
          vertexShader: PLANE_VERTEX, fragmentShader,
        }),
      );
      mesh.position.z = z;
      mesh.renderOrder = order;
      this.group.add(mesh);
      return mesh;
    };
    plane(2.4, 1.9, HALO_FRAGMENT, -0.6, 0);
    const lights: number[] = [];
    for (let i = 0; i < (this.phone ? 12 : 22); i++) {
      const c = i * 2.399;
      lights.push(Math.cos(c) * (0.42 + (i % 5) * 0.085), Math.sin(c * 1.3) * 0.42 - 0.05, -0.9 - (i % 4) * 0.3);
    }
    const bokeh = new THREE.Points(
      new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lights, 3)),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, uniforms: this.uniforms,
        vertexShader: BOKEH_VERTEX, fragmentShader: BOKEH_FRAGMENT,
      }),
    );
    bokeh.renderOrder = 1;
    this.group.add(bokeh);
    plane(1.5, 0.62, WAVE_FRAGMENT, -0.42, 2);
    plane(2.3, 0.6, FLOOR_FRAGMENT, -0.2, 3).position.y = -0.6;
  }

  private buildCrew() {
    return CREW.map((spec, phase) => {
      const uniforms = this.kit.uniforms({ uDim: 1, ...spec.own });
      uniforms.uOp = this.uniforms.uOp;
      const group = this.kit.buildSmallGhost(spec.id, uniforms);
      group.visible = false;
      this.group.add(group);
      return { group, uniforms, spec, phase };
    });
  }

  private listen() {
    const { signal } = this.abort;
    window.addEventListener(
      "pointermove",
      (event) => {
        this.pointer.active = event.pointerType !== "touch";
        this.pointer.x = (event.clientX / this.width) * 2 - 1;
        this.pointer.y = 1 - (event.clientY / this.height) * 2;
      },
      { passive: true, signal },
    );
    const canvasObserver = new ResizeObserver(() => this.resize());
    canvasObserver.observe(this.options.canvas);
    const layoutObserver = new ResizeObserver(this.queueArrange);
    layoutObserver.observe(this.options.root);
    this.observers.push(canvasObserver, layoutObserver);
    void document.fonts?.ready.then(this.queueArrange);
    document.fonts?.addEventListener?.("loadingdone", this.queueArrange, { signal });
  }

  private readonly queueArrange = () => {
    window.clearTimeout(this.arrangeTimer);
    if (this.abort.signal.aborted) return;
    this.arrangeTimer = window.setTimeout(() => this.floaters.arrange(), 180);
  };

  private get pixelRatio() {
    return Math.min(window.devicePixelRatio || 1, this.phone ? 1.75 : 1.5);
  }

  private resize() {
    const { canvas } = this.options;
    this.width = canvas.clientWidth || 1;
    this.height = canvas.clientHeight || 1;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    // One world unit is one CSS pixel at z = 0.
    this.camera.position.z = this.height / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.updateProjectionMatrix();
  }

  private playIntro() {
    if (this.options.reducedMotion) {
      this.motion.intro = 1;
      this.options.onMix(this.mix);
      return;
    }
    gsap.to(this.motion, { intro: 1, duration: 1.9, ease: "power2.out" });
    this.mix = 0;
    this.options.onMix(0);
    const proxy = { mix: 0 };
    this.introTween = gsap.to(proxy, {
      mix: HERO_MIX, duration: 1.7, delay: 1.1, ease: "power3.inOut",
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

  setPreset(index: number) {
    this.presetIndex = index;
    this.dressForStage();
  }

  private dressForStage() {
    if (this.stage === "presets") {
      const { character, light } = DEMO_PRESETS[this.presetIndex];
      this.become(character, light);
    } else {
      this.become(this.stage === "start" ? "smiling" : "classic", DEFAULT_LIGHT);
    }
  }

  /** Brik turns once and the face changes while his back is to the viewer. */
  private become(character: CharacterId, light: string) {
    const color = displayColor(light);
    gsap.to(this.uniforms.uCol.value as THREE.Color, { r: color.r, g: color.g, b: color.b, duration: 0.6 });
    if (this.character === character) return;
    this.character = character;
    const speed = this.options.reducedMotion ? 0 : 1;
    const from = this.motion.spin % (Math.PI * 2);
    const proxy = { turn: 0 };
    let changed = false;
    const changeFace = () => {
      if (changed) return;
      changed = true;
      this.uniforms.tCara.value = this.kit.face(character);
    };
    this.spinTween?.kill();
    this.spinTween = gsap.to(proxy, {
      turn: 1, duration: 0.95 * speed, ease: "power2.inOut",
      onUpdate: () => {
        this.motion.spin = from + (Math.PI * 2 - from) * proxy.turn;
        if (this.motion.spin > Math.PI) changeFace();
      },
      onComplete: () => {
        this.motion.spin = 0;
        changeFace();
      },
    });
    gsap.to(this.shape, {
      ...BASE_SHAPE, ...CHARACTER_SHAPES[character],
      duration: 0.8 * speed, delay: 0.18 * speed, ease: "back.out(1.6)", overwrite: true,
    });
  }

  private readonly tick = (time: number) => {
    if (!document.hidden) this.render(time);
  };

  /** Blends the visible stages into one position, size and mix. */
  private readStages() {
    const { height: H } = this;
    let weight = 0, x = 0, y = 0, size = 0, width = 0, mix = 0, start = 0, wave = 0, best = 0;
    let top: StageId | null = null;
    for (const element of this.stages) {
      const id = element.dataset.stage;
      if (!isStage(id)) continue;
      const rect = element.getBoundingClientRect();
      const centerY = rect.top + rect.height / 2;
      const k = Math.max(0, 1 - Math.abs(centerY - H / 2) / (H * 0.98)) ** 2;
      if (id === "process") this.readProcess(element);
      if (!k) continue;
      const crowded = id === "start" && rect.width < 560;
      weight += k;
      x += k * (rect.left + rect.width / 2);
      y += k * centerY;
      width += k * rect.width;
      size += k * Math.min(
        rect.height * (id === "start" ? 0.8 : 0.86),
        rect.width * (id === "start" ? (crowded ? 0.62 : 0.9) : 0.98),
      );
      if (id === "start") start += k;
      if (id === "hero" || id === "process") wave += k;
      mix += k * (id === "hero" ? this.mix : id === "process" ? clamp01((this.process - 0.56) / 0.34) : 1);
      if (k > best) {
        best = k;
        top = id;
      }
    }
    if (weight < 0.004 || !top) return null;
    return {
      top, opacity: Math.min(1, best * 5), x: x / weight, y: y / weight, size: size / weight,
      width: width / weight, mix: mix / weight, start: start / weight, wave: wave / weight,
    };
  }

  private readProcess(stage: HTMLElement) {
    const section = stage.closest<HTMLElement>("[data-section]");
    if (!section) return;
    const rect = section.getBoundingClientRect();
    const from = this.height * 0.4;
    const to = this.height * 0.95 - rect.height;
    const target = clamp01((from - rect.top) / Math.max(1, from - to));
    this.process += (target - this.process) * (this.options.reducedMotion ? 1 : 0.12);
  }

  /** On a phone the steps scroll under Brik: they fade before touching him. */
  private fadeSteps() {
    const phone = this.width <= 640;
    for (const element of this.fades) {
      const top = phone ? element.getBoundingClientRect().top / this.height : 1;
      element.style.opacity = phone ? String(clamp01((top - 0.47) / 0.09)) : "";
    }
  }

  private render(seconds: number) {
    const { uniforms, pointer, options, width: W, height: H } = this;
    const time = options.reducedMotion ? 0 : seconds;
    pointer.smoothX += (pointer.x - pointer.smoothX) * 0.07;
    pointer.smoothY += (pointer.y - pointer.smoothY) * 0.07;
    (uniforms.uRaton.value as THREE.Vector2).set(pointer.smoothX, pointer.smoothY);
    const heard = options.sound.readLevel();
    this.level += (heard - this.level) * (heard > this.level ? 0.5 : 0.14);
    uniforms.uN.value = options.reducedMotion ? this.level * 0.3 : this.level;
    this.fadeSteps();

    const view = this.readStages();
    this.renderer.clear();
    this.group.visible = view !== null;
    if (view) {
      if (view.top !== this.stage) {
        this.stage = view.top;
        this.dressForStage();
        options.onStage(view.top);
      }
      // In the preset section the pair only sounds when comparing with the original.
      options.sound.setMix(view.top === "presets" ? 0 : view.mix);
      if (options.sound.audible) {
        (this.wave.image.data as Uint8Array).set(options.sound.samples);
        this.wave.needsUpdate = true;
      }
      this.poseBrik(view, time);
    }
    this.floaters.frame({
      time: seconds, cameraDistance: this.camera.position.z, width: W, height: H,
      pointerX: ((pointer.x + 1) / 2) * W, pointerY: ((1 - pointer.y) / 2) * H,
      pointerActive: pointer.active, level: this.level,
    });
    if (view) {
      this.renderer.render(this.scene, this.camera);
      this.renderer.clearDepth();
    }
    this.renderer.render(this.floaters.scene, this.camera);
    options.onFrame();
  }

  private poseBrik(view: NonNullable<ReturnType<GhostScene["readStages"]>>, time: number) {
    const { uniforms: u, shape: s, pointer, motion, width: W, height: H } = this;
    u.uOp.value = view.opacity;
    u.uT.value = time;
    u.uM.value = view.mix;
    u.uAmp.value = s.pulse;
    u.uVuelo.value = s.flare;
    u.uPliegue.value = s.fold;
    u.uBorde.value = s.hem;
    u.uFilo.value = s.jag;
    u.uNegro.value = s.dark;
    u.uContorno.value = s.outline;
    u.uGrano.value = s.grain;
    u.uEnt.value = motion.intro;
    u.uHero.value = view.wave;
    u.uPx.value = ((view.size * 1.25) / this.rowCount) * this.pixelRatio;
    const scanning = view.top === "process" && this.process > 0.24 && this.process < 0.62;
    u.uScan.value = scanning
      ? 0.5 + 0.62 * Math.sin(((this.process - 0.24) / 0.38) * Math.PI * 3 - Math.PI / 2)
      : -1;
    const blink = time % 4.7;
    u.uOjo.value = !this.options.reducedMotion && blink < 0.24 ? Math.max(0.05, Math.abs(blink / 0.12 - 1)) : 1;

    const x = view.x - W / 2;
    this.group.position.set(x, H / 2 - view.y + Math.sin(time * 1.1) * view.size * 0.014 + view.size * 0.03, 0);
    this.group.scale.setScalar(view.size);
    (u.uCaja.value as THREE.Vector4).set(x, 0, view.size * 0.92, 1);
    this.body.scale.set(s.width, s.height, 1);
    this.body.rotation.set(
      -pointer.smoothY * 0.16 + 0.05,
      pointer.smoothX * 0.42 + motion.spin + Math.sin(time * 0.6) * 0.07,
      Math.sin(time * 0.7) * 0.035,
    );
    this.horns.visible = s.horns > 0.02;
    this.horns.scale.setScalar(Math.max(0.001, s.horns));
    this.horns.position.y = (1 - s.horns) * 0.3;

    const ease = view.start * view.start * (3 - 2 * view.start);
    for (const { group, uniforms, spec, phase } of this.crew) {
      group.visible = view.start > 0.02;
      if (!group.visible) continue;
      const reach = (view.width / view.size) * 0.5 - spec.size * 0.62;
      const px = Math.sign(spec.x) * Math.min(Math.abs(spec.x), reach);
      group.position.set(px * ease, (spec.y + Math.sin(time * 0.9 + phase * 1.7) * 0.025) * ease, -0.25 + (phase % 3) * 0.12);
      group.scale.setScalar(spec.size * Math.max(0.01, ease));
      group.rotation.set(
        -pointer.smoothY * 0.2,
        pointer.smoothX * 0.5 - px * 0.35 + Math.sin(time * 0.5 + phase) * 0.25,
        Math.sin(time * 0.8 + phase * 2.1) * 0.16,
      );
      uniforms.uT.value = time + phase * 3;
      const wink = (time + phase * 0.9) % 5.3;
      uniforms.uOjo.value = !this.options.reducedMotion && wink < 0.22 ? Math.max(0.06, Math.abs(wink / 0.11 - 1)) : 1;
    }
  }

  dispose() {
    this.abort.abort();
    window.clearTimeout(this.arrangeTimer);
    gsap.ticker.remove(this.tick);
    this.observers.forEach((observer) => observer.disconnect());
    this.introTween?.kill();
    this.spinTween?.kill();
    gsap.killTweensOf([this.shape, this.motion, this.uniforms.uCol.value]);
    for (const scene of [this.scene, this.floaters.scene]) {
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose();
          (object.material as THREE.Material).dispose();
        }
      });
    }
    this.wave.dispose();
    this.kit.dispose();
    this.renderer.dispose();
  }
}
