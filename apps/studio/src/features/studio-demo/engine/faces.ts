import type { CharacterId } from "./characters";

const EYE_Y = 0.135;
const EYE_X = 0.118;
/** Red channel: eyes (they blink). Green channel: everything else. */
const EYES = "#f00";
const REST = "#0f0";

type Point = readonly [number, number];

/** Draws a character's face mask. One unit is Brik's height. */
export function drawFace(id: CharacterId, size = 512): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  if (!c) return canvas;

  c.fillStyle = "#000";
  c.fillRect(0, 0, size, size);
  c.globalCompositeOperation = "lighter";
  c.translate(size / 2, size * 0.625);
  c.scale(size / 0.8, -size / 0.8);
  c.lineCap = c.lineJoin = "round";

  const oval = (x: number, y: number, rx: number, ry = rx, color = EYES) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  };
  const line = (points: readonly Point[], width: number) => {
    c.strokeStyle = REST;
    c.lineWidth = width;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  /** Angles in half turns. */
  const arc = (x: number, y: number, r: number, from: number, to: number, width: number) => {
    c.strokeStyle = REST;
    c.lineWidth = width;
    c.beginPath();
    c.arc(x, y, r, from * Math.PI, to * Math.PI);
    c.stroke();
  };
  const roundEyes = (r: number) => {
    oval(-EYE_X, EYE_Y, r);
    oval(EYE_X, EYE_Y, r);
  };
  /** The brand mark: the right eye drops like a musical note. */
  const noteFace = () => {
    roundEyes(0.05);
    line([[EYE_X + 0.004, EYE_Y - 0.03], [EYE_X + 0.02, EYE_Y - 0.14]], 0.011);
    oval(EYE_X + 0.022, EYE_Y - 0.155, 0.027, 0.032, REST);
  };

  const faces: Record<CharacterId, () => void> = {
    classic: noteFace,
    outline: noteFace,
    devil: () => roundEyes(0.05),
    angel: () => roundEyes(0.045),
    angry: () => {
      for (const s of [-1, 1]) {
        c.save();
        c.beginPath();
        c.moveTo(s * 0.02, EYE_Y - 0.012);
        c.lineTo(s * 0.21, EYE_Y + 0.07);
        c.lineTo(s * 0.25, EYE_Y - 0.2);
        c.lineTo(0, EYE_Y - 0.2);
        c.clip();
        oval(s * EYE_X, EYE_Y, 0.062);
        c.restore();
      }
    },
    star: () => {
      for (const s of [-1, 1]) {
        const at = (angle: number, r: number): Point => [
          s * EYE_X + Math.cos(angle) * r,
          EYE_Y + Math.sin(angle) * r,
        ];
        c.fillStyle = EYES;
        c.beginPath();
        c.moveTo(...at(0, 0.074));
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          c.quadraticCurveTo(...at(a + Math.PI / 4, 0.012), ...at(a + Math.PI / 2, 0.074));
        }
        c.fill();
      }
    },
    sheet: () => {
      oval(-0.078, EYE_Y + 0.01, 0.033, 0.055);
      oval(0.078, EYE_Y + 0.01, 0.033, 0.055);
    },
    asleep: () => {
      arc(-EYE_X, EYE_Y + 0.02, 0.048, 1.1, 1.9, 0.02);
      arc(EYE_X, EYE_Y + 0.02, 0.048, 1.1, 1.9, 0.02);
      arc(0, EYE_Y - 0.05, 0.02, 1.15, 1.85, 0.013);
    },
    electric: () => {
      const bolt: Point[] = [
        [0.022, 0.085], [-0.05, -0.012], [-0.006, -0.006],
        [-0.03, -0.085], [0.05, 0.018], [0.006, 0.012],
      ];
      for (const s of [-EYE_X, EYE_X]) {
        c.fillStyle = EYES;
        c.beginPath();
        bolt.forEach(([x, y]) => c.lineTo(x + s, y + EYE_Y));
        c.fill();
      }
    },
    crossed: () => {
      for (const s of [-EYE_X, EYE_X]) {
        line([[s - 0.036, EYE_Y - 0.036], [s + 0.036, EYE_Y + 0.036]], 0.02);
        line([[s - 0.036, EYE_Y + 0.036], [s + 0.036, EYE_Y - 0.036]], 0.02);
      }
    },
    smiling: () => {
      arc(-EYE_X, EYE_Y - 0.02, 0.046, 0.12, 0.88, 0.022);
      arc(EYE_X, EYE_Y - 0.02, 0.046, 0.12, 0.88, 0.022);
      arc(0, EYE_Y - 0.05, 0.07, 1.14, 1.86, 0.023);
    },
  };
  faces[id]();
  return canvas;
}
