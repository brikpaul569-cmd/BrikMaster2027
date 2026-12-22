import * as THREE from "three";
import type { CharacterId } from "./characters";
import { BASE_SHAPE } from "./characters";
import { drawFace } from "./faces";
import { BODY_FRAGMENT, BODY_VERTEX, PROP_FRAGMENT, PROP_VERTEX } from "./shaders";

export type Uniforms = Record<string, THREE.IUniform>;

const TAU = Math.PI * 2;

/** Shaders write display colors directly, so colors skip the linear conversion. */
export const displayColor = (css: string) =>
  new THREE.Color().setStyle(css, THREE.LinearSRGBColorSpace);

/** The parametric grid the vertex shader turns into Brik: x = angle, y = height. */
export function bodyGrid(around: number, down: number) {
  const geometry = new THREE.BufferGeometry();
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j++) {
    for (let i = 0; i <= around; i++) {
      position.push((i / around) * TAU - Math.PI, 0.002 + (j / down) * 1.298, 0);
    }
  }
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i;
      const b = a + around + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Rows of dots over the same surface, evenly spaced. */
export function dotCloud(rows: number, perRow: number) {
  const position: number[] = [];
  const random: number[] = [];
  for (let j = 0; j < rows; j++) {
    const v = 0.015 + (j / (rows - 1)) * 0.985;
    const q = Math.min(v / 0.36, 1) * (Math.PI / 2);
    const t = Math.max(0, (v - 0.36) / 0.64);
    const count = Math.max(3, Math.round(Math.sin(q) * (1 + 0.4 * t ** 2.4) * perRow));
    for (let i = 0; i < count; i++) {
      position.push(((i + (j % 2) * 0.5) / count) * TAU - Math.PI, v, 0);
      random.push(Math.random(), Math.random(), Math.random());
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("aAz", new THREE.Float32BufferAttribute(random, 3));
  return geometry;
}

function hornGeometry(side: 1 | -1) {
  const curve = new THREE.CatmullRomCurve3(
    [[0.15, 0.37, 0], [0.205, 0.45, 0.01], [0.225, 0.53, 0.01], [0.185, 0.62, 0]].map(
      ([x, y, z]) => new THREE.Vector3(x * side, y, z),
    ),
  );
  const segments = 24;
  const radial = 14;
  const geometry = new THREE.TubeGeometry(curve, segments, 0.052, radial);
  const position = geometry.attributes.position;
  // Taper the tube to a point.
  for (let i = 0; i <= segments; i++) {
    const center = curve.getPointAt(i / segments);
    const scale = Math.sqrt(Math.max(0, 1 - i / segments)) * 0.98 + 0.02;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      position.setXYZ(
        k,
        center.x + (position.getX(k) - center.x) * scale,
        center.y + (position.getY(k) - center.y) * scale,
        center.z + (position.getZ(k) - center.z) * scale,
      );
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

function noteGeometries() {
  const head = (x: number, y: number, rx: number, ry: number) =>
    new THREE.Shape().absellipse(x, y, rx, ry, 0, TAU, false, 0.35) as THREE.Shape;
  const outline = (points: [number, number][]) =>
    new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const single = [
    head(-0.12, -0.34, 0.17, 0.125),
    outline([[0.005, -0.3], [0.055, -0.3], [0.055, 0.18], [0.2, 0.06], [0.27, -0.1], [0.25, 0.12], [0.12, 0.28], [0.055, 0.46], [0.005, 0.46]]),
  ];
  const beamed = [
    head(-0.3, -0.32, 0.15, 0.11),
    head(0.2, -0.24, 0.15, 0.11),
    outline([[-0.2, -0.3], [-0.155, -0.3], [-0.155, 0.2], [0.3, 0.29], [0.3, -0.22], [0.345, -0.22], [0.345, 0.46], [-0.2, 0.36]]),
  ];
  return [single, beamed].map((shapes) => {
    const geometry = new THREE.ExtrudeGeometry(shapes, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 18,
    });
    geometry.translate(0, 0, -0.035);
    return geometry;
  });
}

/** Geometries, face textures and materials shared by every ghost on the page. */
export class GhostKit {
  readonly small = bodyGrid(108, 40);
  readonly horns = [hornGeometry(-1), hornGeometry(1)];
  readonly halo = new THREE.TorusGeometry(0.17, 0.016, 12, 48).rotateX(1.35).translate(0, 0.63, 0);
  readonly notes = noteGeometries();
  readonly ribbon = new THREE.PlaneGeometry(2.4, 1);
  private readonly faces = new Map<CharacterId, THREE.Texture>();

  /** Uniforms every ghost reads from the main one: pointer and audio level. */
  constructor(private readonly shared: Uniforms) {}

  face(id: CharacterId) {
    let texture = this.faces.get(id);
    if (!texture) {
      texture = new THREE.CanvasTexture(drawFace(id));
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.anisotropy = 4;
      this.faces.set(id, texture);
    }
    return texture;
  }

  bodyMaterial(uniforms: Uniforms) {
    return new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms,
      vertexShader: BODY_VERTEX,
      fragmentShader: BODY_FRAGMENT,
    });
  }

  propMaterial(uniforms: Uniforms) {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms,
      vertexShader: PROP_VERTEX,
      fragmentShader: PROP_FRAGMENT,
    });
  }

  /** Independent uniforms for a small ghost, note or ribbon. */
  uniforms(own: Record<string, unknown> = {}): Uniforms {
    const uniforms: Uniforms = {};
    for (const [key, { value }] of Object.entries(this.shared)) uniforms[key] = { value };
    Object.assign(uniforms, {
      uRaton: this.shared.uRaton,
      uN: this.shared.uN,
      uOp: { value: 1 },
      uDim: { value: 0.82 },
      uM: { value: 1 },
      uScan: { value: -1 },
      uCaja: { value: new THREE.Vector4(0, 0, 1e9, 1) },
      uCol: { value: displayColor("#ffb77a") },
      uVuelo: { value: BASE_SHAPE.flare },
      uPliegue: { value: BASE_SHAPE.fold },
      uBorde: { value: BASE_SHAPE.hem },
      uFilo: { value: 0 },
      uNegro: { value: 0 },
      uContorno: { value: 0 },
      uGrano: { value: 0 },
    });
    for (const [key, value] of Object.entries(own)) uniforms[key] = { value };
    return uniforms;
  }

  /** A small character with its props. */
  buildSmallGhost(id: CharacterId, uniforms: Uniforms) {
    uniforms.tCara = { value: this.face(id) };
    const group = new THREE.Group();
    group.add(new THREE.Mesh(this.small, this.bodyMaterial(uniforms)));
    if (id === "devil") {
      for (const horn of this.horns) group.add(new THREE.Mesh(horn, this.propMaterial(uniforms)));
    }
    if (id === "angel") group.add(new THREE.Mesh(this.halo, this.propMaterial(uniforms)));
    return group;
  }

  dispose() {
    [this.small, ...this.horns, this.halo, ...this.notes, this.ribbon].forEach((g) => g.dispose());
    this.faces.forEach((texture) => texture.dispose());
    this.faces.clear();
  }
}
