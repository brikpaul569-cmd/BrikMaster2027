import * as THREE from "three";
import type { CharacterId } from "./characters";
import { displayColor, type GhostKit, type Uniforms } from "./ghostKit";
import { PLANE_VERTEX, RIBBON_FRAGMENT } from "./shaders";

type Kind = "ghost" | "note" | "ribbon";

interface Item {
  group: THREE.Group;
  uniforms: Uniforms;
  kind: Kind;
  dark: number;
}

interface Floater extends Item {
  section: string;
  order: number;
  phase: number;
  x: number;
  y: number;
  size: number;
  swing: number;
  pushX: number;
  pushY: number;
  placed: boolean;
}

type PlanEntry =
  | { ghost: CharacterId; dark?: number; own?: Record<string, unknown> }
  | { note: 0 | 1 }
  | { ribbon: true };

/** Few per section on purpose: at most three ghosts, fewer on a phone. */
const PLAN: Record<string, PlanEntry[]> = {
  hero: [{ ghost: "angel" }, { note: 0 }, { note: 1 }, { ribbon: true }],
  process: [
    { ghost: "crossed" }, { ghost: "electric", dark: 1 }, { ghost: "star" },
    { note: 1 }, { note: 0 }, { note: 1 }, { note: 0 }, { ribbon: true }, { ribbon: true },
  ],
  presets: [{ ghost: "smiling" }, { note: 0 }, { note: 1 }, { ribbon: true }],
  ownership: [
    { ghost: "devil", dark: 1 },
    { ghost: "angry", dark: 1, own: { uFilo: 1, uBorde: 0.17 } },
    { ghost: "asleep", dark: 1, own: { uVuelo: 0.6 } },
    { note: 1 }, { note: 0 }, { note: 1 }, { ribbon: true },
  ],
  start: [{ note: 0 }, { note: 1 }, { note: 0 }, { note: 1 }, { ribbon: true }],
};

/** Depth of the flying layer behind the page plane. */
const DEPTH = 280;
const CLIP_WIDTH = 148;
const CLIP_HEIGHT = 64;

type Box = [left: number, top: number, right: number, bottom: number];

/** Deterministic, so a resize does not reshuffle the page. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

export interface FlightFrame {
  time: number;
  cameraDistance: number;
  width: number;
  height: number;
  pointerX: number;
  pointerY: number;
  pointerActive: boolean;
  level: number;
}

/**
 * Small ghosts, notes and ribbons that fly around the content. They look for
 * the free gaps of each section, so they never sit on top of the text.
 */
export class Floaters {
  readonly scene = new THREE.Scene();
  private readonly band: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly floaters: Floater[] = [];
  private readonly travellers: Item[];

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: GhostKit,
    bandColor: string,
    private readonly reducedMotion: boolean,
  ) {
    this.band = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: displayColor(bandColor), depthTest: false, depthWrite: false }),
    );
    this.band.renderOrder = -9;
    this.scene.add(this.band);
    for (const [section, entries] of Object.entries(PLAN)) {
      entries.forEach((entry, order) => {
        this.floaters.push({
          ...this.build(entry),
          section,
          order,
          phase: order * 2.4 + section.length,
          x: 0, y: 0, size: 0, swing: 0, pushX: 0, pushY: 0,
          placed: false,
        });
      });
    }
    this.travellers = [
      this.build({ ghost: "smiling" }), this.build({ note: 1 }),
      this.build({ note: 0 }), this.build({ note: 1 }),
    ];
  }

  private build(entry: PlanEntry): Item {
    const { kit } = this;
    const dark = "ghost" in entry ? (entry.dark ?? 0) : 0;
    const uniforms = kit.uniforms({ uNegro: dark, ...("ghost" in entry ? entry.own : undefined) });
    let group = new THREE.Group();
    let kind: Kind = "ribbon";
    if ("ghost" in entry) {
      kind = "ghost";
      group = kit.buildSmallGhost(entry.ghost, uniforms);
    } else if ("note" in entry) {
      kind = "note";
      group.add(new THREE.Mesh(kit.notes[entry.note], kit.propMaterial(uniforms)));
    } else {
      group.add(
        new THREE.Mesh(
          kit.ribbon,
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms,
            vertexShader: PLANE_VERTEX,
            fragmentShader: RIBBON_FRAGMENT,
          }),
        ),
      );
    }
    group.traverse((object) => {
      object.frustumCulled = false;
    });
    group.visible = false;
    this.scene.add(group);
    return { group, uniforms, kind, dark };
  }

  /** Finds a free spot for every floater and audio clip. */
  arrange() {
    const phone = window.innerWidth < 700;
    const width = this.root.clientWidth;
    const scroll = window.scrollY;
    for (const id of Object.keys(PLAN)) {
      const section = this.root.querySelector<HTMLElement>(`[data-section="${id}"]`);
      if (!section) continue;
      const bounds = section.getBoundingClientRect();
      const random = seeded(id.length * 97 + 13);
      const taken: Box[] = [];
      const block = (r: { left: number; top: number; right: number; bottom: number }) =>
        taken.push([r.left, r.top + scroll, r.right, r.bottom + scroll]);

      const texts = [...section.querySelectorAll<HTMLElement>("[data-avoid-text]")];
      if (id === "hero") texts.push(...this.root.querySelectorAll<HTMLElement>("header [data-avoid-text]"));
      for (const element of texts) {
        const range = document.createRange();
        range.selectNodeContents(element);
        for (const rect of range.getClientRects()) if (rect.width > 2) block(rect);
      }
      section.querySelectorAll<HTMLElement>("[data-avoid]").forEach((e) => block(e.getBoundingClientRect()));

      const stage = section.querySelector<HTMLElement>("[data-stage]");
      if (stage && !(phone && id === "process")) {
        const rect = stage.getBoundingClientRect();
        const reach = id === "start" ? (phone ? 1.6 : 2.05) : 0.98;
        const half = (Math.min(rect.width, rect.height) * reach) / 2;
        const center = rect.left + rect.width / 2;
        // The stage of "process" is sticky: it owns its whole column.
        const column = id === "process" ? bounds : rect;
        block({ left: center - half, right: center + half, top: column.top, bottom: column.bottom });
      }

      const inset = id === "hero" ? 70 : 10;
      const place = (w: number, h: number, gap: number) => {
        let best: { x: number; y: number; gap: number } | null = null;
        let bestScore = -1;
        for (let k = 0; k < 700; k++) {
          const x = w / 2 + 8 + random() * (width - w - 16);
          const y = bounds.top + scroll + h / 2 + inset + random() * (bounds.height - h - inset - 10);
          let distance = Infinity;
          for (const [left, top, right, bottom] of taken) {
            const dx = Math.max(left - x - w / 2, x - w / 2 - right, 0);
            const dy = Math.max(top - y - h / 2, y - h / 2 - bottom, 0);
            distance = Math.min(distance, Math.hypot(dx, dy));
            if (distance < gap) break;
          }
          if (distance < gap) continue;
          const score = Math.min(distance, 130) + random() * 70;
          if (score > bestScore) {
            bestScore = score;
            best = { x, y, gap: distance };
          }
        }
        if (best) taken.push([best.x - w / 2, best.y - h / 2, best.x + w / 2, best.y + h / 2]);
        return best;
      };

      const clip = section.querySelector<HTMLElement>("[data-clip]");
      if (clip) {
        const spot = place(CLIP_WIDTH + 4, CLIP_HEIGHT + 4, phone ? 8 : 16);
        clip.hidden = !spot;
        if (spot) {
          clip.style.left = `${spot.x - bounds.left - CLIP_WIDTH / 2}px`;
          clip.style.top = `${spot.y - scroll - bounds.top - CLIP_HEIGHT / 2}px`;
        }
      }
      for (const f of this.floaters) {
        if (f.section !== id) continue;
        if (f.kind === "ghost") f.size = phone ? 46 : 62 + random() * 30;
        else if (f.kind === "note") f.size = phone ? 26 : 34 + random() * 16;
        else f.size = phone ? 24 : 34;
        const spot =
          phone && f.order > 4
            ? null
            : place(f.kind === "ribbon" ? f.size * 2.4 : f.size * 1.1, f.size * 1.15, phone ? 9 : 16);
        f.placed = spot !== null;
        if (spot) {
          f.x = spot.x;
          f.y = spot.y;
          f.swing = Math.min(spot.gap * 0.55, 24);
        }
      }
    }
  }

  frame(frame: FlightFrame) {
    const { width: W, height: H, level } = frame;
    const time = this.reducedMotion ? 0 : frame.time;
    const k = (frame.cameraDistance + DEPTH) / frame.cameraDistance;
    const bandSection = this.root.querySelector<HTMLElement>('[data-section="ownership"]');
    const band = bandSection?.getBoundingClientRect() ?? { top: -1, bottom: -1, height: 0 };
    this.band.visible = band.bottom > -50 && band.top < H + 50;
    this.band.scale.set(W * 1.1, Math.max(1, band.height), 1);
    this.band.position.set(0, H / 2 - (band.top + band.height / 2), 0);

    const draw = (
      item: Item, phase: number, x: number, y: number, size: number, turn: number, tilt: number,
    ) => {
      const { group, uniforms, kind } = item;
      group.visible = y > -size && y < H + size && x > -size * 2 && x < W + size * 2;
      if (!group.visible) return;
      const onBand = y > band.top && y < band.bottom;
      // Over the beige band everything turns into ink.
      uniforms.uNegro.value += ((onBand ? 1 : item.dark) - uniforms.uNegro.value) * (this.reducedMotion ? 1 : 0.16);
      uniforms.uDim.value = onBand ? 1 : 0.82;
      group.position.set((x - W / 2) * k, (H / 2 - y) * k, -DEPTH);
      group.scale.setScalar(size * k * (1 + level * (kind === "note" ? 0.22 : 0.05)));
      group.rotation.set(0, turn, tilt);
      uniforms.uT.value = time + phase;
      const blink = (time + phase) % 5.6;
      uniforms.uOjo.value = !this.reducedMotion && blink < 0.22 ? Math.max(0.06, Math.abs(blink / 0.11 - 1)) : 1;
    };

    const scroll = window.scrollY;
    for (const f of this.floaters) {
      const base = f.y - scroll;
      if (!f.placed || base < -160 || base > H + 160) {
        f.group.visible = false;
        continue;
      }
      const y = base + (base - H / 2) * 0.03 + Math.sin(time * 0.8 + f.phase) * f.swing * 0.75;
      const x = f.x + Math.sin(time * 0.43 + f.phase * 1.7) * f.swing;
      // They dodge the cursor.
      const dx = x + f.pushX - frame.pointerX;
      const dy = y + f.pushY - frame.pointerY;
      const distance = Math.hypot(dx, dy) || 1;
      const push = this.reducedMotion || !frame.pointerActive ? 0 : Math.max(0, 1 - distance / 110) * 34;
      f.pushX += ((dx / distance) * push - f.pushX) * 0.08;
      f.pushY += ((dy / distance) * push - f.pushY) * 0.08;
      const heading = Math.cos(time * 0.43 + f.phase * 1.7);
      let turn = 0;
      let tilt = Math.sin(time * 0.5 + f.phase) * 0.08;
      if (f.kind === "ghost") {
        turn = heading * 0.55;
        tilt = -heading * 0.16;
      } else if (f.kind === "note") {
        turn = Math.sin(time * 0.6 + f.phase) * 0.42;
        tilt = Math.sin(time * 0.9 + f.phase) * 0.2;
      }
      draw(f, f.phase, x + f.pushX, y + f.pushY, f.size, turn, tilt);
    }

    // Every 19 s one Brik crosses the screen, followed by three notes.
    const lap = (time - 5) / 19;
    const cycle = (time - 5) % 19;
    const direction = Math.floor(lap) % 2 ? -1 : 1;
    this.travellers.forEach((item, i) => {
      const p = (cycle - i * 0.34) / 8;
      if (this.reducedMotion || time < 5 || p < 0 || p > 1) {
        item.group.visible = false;
        return;
      }
      const span = W + 240;
      const x = direction > 0 ? -120 + p * span : W + 120 - p * span;
      const y = H * (direction > 0 ? 0.13 : 0.9) + Math.sin(p * 9) * H * 0.045;
      const phone = W < 700;
      if (i === 0) {
        draw(item, i, x, y, phone ? 44 : 70, direction * 0.75, -direction * (0.22 + Math.cos(p * 9) * 0.12));
      } else {
        draw(item, i, x, y, phone ? 24 : 32, Math.sin(time * 2 + i) * 0.5, Math.sin(time * 3 + i) * 0.25);
      }
    });
  }
}
