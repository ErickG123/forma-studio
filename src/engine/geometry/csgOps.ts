import * as THREE from 'three';
import type { CsgOperation, ObjectModifier } from '@shared/types';
import { mirrorGeometry, subdivideGeometry } from './meshOps.ts';

const EPSILON = 1e-5;
const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

class CSGVertex {
  pos: THREE.Vector3;
  normal: THREE.Vector3;
  uv: THREE.Vector2;

  constructor(pos: THREE.Vector3, normal: THREE.Vector3, uv: THREE.Vector2) {
    this.pos = pos.clone();
    this.normal = normal.clone();
    this.uv = uv.clone();
  }

  clone(): CSGVertex {
    return new CSGVertex(this.pos, this.normal, this.uv);
  }

  flip(): void {
    this.normal.negate();
  }

  interpolate(other: CSGVertex, t: number): CSGVertex {
    return new CSGVertex(
      this.pos.clone().lerp(other.pos, t),
      this.normal.clone().lerp(other.normal, t).normalize(),
      this.uv.clone().lerp(other.uv, t)
    );
  }
}

class CSGPlane {
  normal: THREE.Vector3;
  w: number;

  constructor(normal: THREE.Vector3, w: number) {
    this.normal = normal.clone();
    this.w = w;
  }

  static fromPoints(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): CSGPlane | null {
    const ab = b.clone().sub(a);
    const ac = c.clone().sub(a);
    const n = ab.cross(ac);
    const len = n.length();
    if (len < 1e-9) return null;
    n.divideScalar(len);
    return new CSGPlane(n, n.dot(a));
  }

  clone(): CSGPlane {
    return new CSGPlane(this.normal, this.w);
  }

  flip(): void {
    this.normal.negate();
    this.w = -this.w;
  }

  splitPolygon(
    polygon: CSGPolygon,
    coplanarFront: CSGPolygon[],
    coplanarBack: CSGPolygon[],
    front: CSGPolygon[],
    back: CSGPolygon[]
  ): void {
    let polygonType = 0;
    const types: number[] = [];
    for (let i = 0; i < polygon.vertices.length; i++) {
      const t = this.normal.dot(polygon.vertices[i].pos) - this.w;
      const type = t < -EPSILON ? BACK : t > EPSILON ? FRONT : COPLANAR;
      polygonType |= type;
      types.push(type);
    }

    switch (polygonType) {
      case COPLANAR:
        (this.normal.dot(polygon.plane.normal) > 0 ? coplanarFront : coplanarBack).push(polygon);
        break;
      case FRONT:
        front.push(polygon);
        break;
      case BACK:
        back.push(polygon);
        break;
      case SPANNING: {
        const f: CSGVertex[] = [];
        const b: CSGVertex[] = [];
        for (let i = 0; i < polygon.vertices.length; i++) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i];
          const tj = types[j];
          const vi = polygon.vertices[i];
          const vj = polygon.vertices[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const denom = this.normal.dot(vj.pos.clone().sub(vi.pos));
            const t = Math.abs(denom) > 1e-12 ? (this.w - this.normal.dot(vi.pos)) / denom : 0.5;
            const v = vi.interpolate(vj, Math.max(0, Math.min(1, t)));
            f.push(v);
            b.push(v.clone());
          }
        }
        if (f.length >= 3) {
          const p = CSGPolygon.tryCreate(f);
          if (p) front.push(p);
        }
        if (b.length >= 3) {
          const p = CSGPolygon.tryCreate(b);
          if (p) back.push(p);
        }
        break;
      }
    }
  }
}

class CSGPolygon {
  vertices: CSGVertex[];
  plane: CSGPlane;

  constructor(vertices: CSGVertex[], plane: CSGPlane) {
    this.vertices = vertices;
    this.plane = plane;
  }

  static tryCreate(vertices: CSGVertex[]): CSGPolygon | null {
    if (vertices.length < 3) return null;
    for (let i = 1; i < vertices.length - 1; i++) {
      const plane = CSGPlane.fromPoints(vertices[0].pos, vertices[i].pos, vertices[i + 1].pos);
      if (plane) return new CSGPolygon(vertices, plane);
    }
    return null;
  }

  clone(): CSGPolygon {
    return new CSGPolygon(
      this.vertices.map((v) => v.clone()),
      this.plane.clone()
    );
  }

  flip(): void {
    this.vertices.reverse().forEach((v) => v.flip());
    this.plane.flip();
  }
}

class BSPNode {
  plane: CSGPlane | null = null;
  front: BSPNode | null = null;
  back: BSPNode | null = null;
  polygons: CSGPolygon[] = [];

  constructor(polygons?: CSGPolygon[]) {
    if (polygons && polygons.length > 0) {
      this.build(polygons);
    }
  }

  clone(): BSPNode {
    const node = new BSPNode();
    node.plane = this.plane ? this.plane.clone() : null;
    node.front = this.front ? this.front.clone() : null;
    node.back = this.back ? this.back.clone() : null;
    node.polygons = this.polygons.map((p) => p.clone());
    return node;
  }

  invert(): void {
    for (const p of this.polygons) p.flip();
    if (this.plane) this.plane.flip();
    if (this.front) this.front.invert();
    if (this.back) this.back.invert();
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }

  clipPolygons(polygons: CSGPolygon[]): CSGPolygon[] {
    if (!this.plane) return polygons.slice();
    let front: CSGPolygon[] = [];
    let back: CSGPolygon[] = [];
    for (const p of polygons) {
      this.plane.splitPolygon(p, front, back, front, back);
    }
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }

  clipTo(bsp: BSPNode): void {
    this.polygons = bsp.clipPolygons(this.polygons);
    if (this.front) this.front.clipTo(bsp);
    if (this.back) this.back.clipTo(bsp);
  }

  allPolygons(): CSGPolygon[] {
    let list = this.polygons.slice();
    if (this.front) list = list.concat(this.front.allPolygons());
    if (this.back) list = list.concat(this.back.allPolygons());
    return list;
  }

  build(polygons: CSGPolygon[]): void {
    if (polygons.length === 0) return;
    if (!this.plane) this.plane = polygons[0].plane.clone();
    const front: CSGPolygon[] = [];
    const back: CSGPolygon[] = [];
    for (const p of polygons) {
      this.plane.splitPolygon(p, this.polygons, this.polygons, front, back);
    }
    if (front.length > 0) {
      if (!this.front) this.front = new BSPNode();
      this.front.build(front);
    }
    if (back.length > 0) {
      if (!this.back) this.back = new BSPNode();
      this.back.build(back);
    }
  }
}

function geometryToPolygons(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): CSGPolygon[] {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const norm = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
  const det = matrix.determinant();
  const flipWinding = det < 0;

  const polygons: CSGPolygon[] = [];
  const triCount = Math.floor(pos.count / 3);
  for (let f = 0; f < triCount; f++) {
    const i0 = f * 3;
    const i1 = flipWinding ? f * 3 + 2 : f * 3 + 1;
    const i2 = flipWinding ? f * 3 + 1 : f * 3 + 2;

    const verts: CSGVertex[] = [];
    for (const idx of [i0, i1, i2]) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, idx).applyMatrix4(matrix);
      const n = norm
        ? new THREE.Vector3().fromBufferAttribute(norm, idx).applyMatrix3(normalMatrix).normalize()
        : new THREE.Vector3(0, 1, 0);
      const u = uv ? new THREE.Vector2().fromBufferAttribute(uv, idx) : new THREE.Vector2(0, 0);
      verts.push(new CSGVertex(p, n, u));
    }
    const poly = CSGPolygon.tryCreate(verts);
    if (poly) polygons.push(poly);
  }
  if (g !== geometry) g.dispose();
  return polygons;
}

function polygonsToGeometry(polygons: CSGPolygon[], targetInverseMatrix?: THREE.Matrix4): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const inv = targetInverseMatrix ?? new THREE.Matrix4();

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();

  for (const poly of polygons) {
    const verts = poly.vertices;
    if (verts.length < 3) continue;
    for (let i = 1; i < verts.length - 1; i++) {
      a.copy(verts[0].pos).applyMatrix4(inv);
      b.copy(verts[i].pos).applyMatrix4(inv);
      c.copy(verts[i + 1].pos).applyMatrix4(inv);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      if (ab.cross(ac).lengthSq() < 1e-12) continue;

      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      uvs.push(verts[0].uv.x, verts[0].uv.y, verts[i].uv.x, verts[i].uv.y, verts[i + 1].uv.x, verts[i + 1].uv.y);
    }
  }

  if (positions.length < 9) {
    throw new Error('A operação booleana resultou em geometria vazia (os objetos não se sobrepõem ou se anulam).');
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Executa uma operação booleana CSG real (União, Diferença A-B ou Interseção A∩B)
 * entre duas geometrias com suas respectivas matrizes de transformação.
 */
export function performCsgBoolean(
  geomA: THREE.BufferGeometry,
  matrixA: THREE.Matrix4,
  geomB: THREE.BufferGeometry,
  matrixB: THREE.Matrix4,
  operation: CsgOperation,
  targetInverseMatrix?: THREE.Matrix4
): THREE.BufferGeometry {
  const polysA = geometryToPolygons(geomA, matrixA);
  const polysB = geometryToPolygons(geomB, matrixB);
  if (polysA.length === 0 || polysB.length === 0) {
    throw new Error('Geometria de entrada vazia para operação CSG.');
  }

  const a = new BSPNode(polysA);
  const b = new BSPNode(polysB);

  if (operation === 'union') {
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
  } else if (operation === 'difference') {
    a.invert();
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    a.invert();
  } else if (operation === 'intersection') {
    a.invert();
    b.clipTo(a);
    b.invert();
    a.clipTo(b);
    b.clipTo(a);
    a.build(b.allPolygons());
    a.invert();
  }

  const inv = targetInverseMatrix ?? matrixA.clone().invert();
  return polygonsToGeometry(a.allPolygons(), inv);
}

/**
 * Calcula o volume assinado de uma malha fechada (útil para validar operações booleanas CSG).
 */
export function computeMeshSignedVolume(geometry: THREE.BufferGeometry): number {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const triCount = Math.floor(pos.count / 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let sum = 0;

  for (let f = 0; f < triCount; f++) {
    a.fromBufferAttribute(pos, f * 3);
    b.fromBufferAttribute(pos, f * 3 + 1);
    c.fromBufferAttribute(pos, f * 3 + 2);
    cross.crossVectors(b, c);
    sum += a.dot(cross) / 6;
  }
  if (g !== geometry) g.dispose();
  return Math.abs(sum);
}

/**
 * Avalia uma pilha de modificadores não-destrutivos (mirror, subdivide) sobre a geometria base.
 */
export function applyModifierStack(
  baseGeometry: THREE.BufferGeometry,
  modifiers: ObjectModifier[] | undefined
): THREE.BufferGeometry {
  let current = baseGeometry.clone();
  if (!modifiers || modifiers.length === 0) return current;

  for (const mod of modifiers) {
    if (!mod.enabled) continue;
    if (mod.type === 'mirror') {
      const next = mirrorGeometry(current, mod.axis ?? 'x');
      current.dispose();
      current = next;
    } else if (mod.type === 'subdivide') {
      const levels = Math.min(2, Math.max(1, mod.levels ?? 1));
      for (let i = 0; i < levels; i++) {
        const triCount = current.index
          ? current.index.count / 3
          : current.getAttribute('position').count / 3;
        if (triCount > 12000) break; // proteção contra explosão poligonal
        const next = subdivideGeometry(current);
        current.dispose();
        current = next;
      }
    }
  }
  return current;
}
