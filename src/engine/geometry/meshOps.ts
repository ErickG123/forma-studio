import * as THREE from 'three';
import type { CustomGeometryData, MeshSelectMode, PrimitiveType } from '@shared/types';

export function createPrimitiveGeometry(type: PrimitiveType): THREE.BufferGeometry {
  switch (type) {
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1);
    case 'sphere':
      return new THREE.SphereGeometry(0.6, 24, 18);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    case 'cone':
      return new THREE.ConeGeometry(0.55, 1.1, 24);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.4, 0.7, 8, 16);
    case 'plane':
      return new THREE.PlaneGeometry(1.6, 1.6, 2, 2);
    case 'torus':
      return new THREE.TorusGeometry(0.55, 0.2, 16, 32);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function geometryToData(geometry: THREE.BufferGeometry): CustomGeometryData {
  const pos = geometry.getAttribute('position');
  const positions = Array.from(pos.array as Float32Array);
  const norm = geometry.getAttribute('normal');
  const normals = norm ? Array.from(norm.array as Float32Array) : undefined;
  const idx = geometry.getIndex();
  const indices = idx ? Array.from(idx.array) : undefined;
  const col = geometry.getAttribute('color');
  const colors = col ? Array.from(col.array as Float32Array) : undefined;
  const msk = geometry.getAttribute('mask');
  const mask = msk ? Array.from(msk.array as Float32Array) : undefined;
  const uv = geometry.getAttribute('uv');
  const uvs = uv ? Array.from(uv.array as Float32Array) : undefined;
  return { positions, normals, indices, colors, mask, uvs };
}

export function dataToGeometry(data: CustomGeometryData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  if (data.indices && data.indices.length > 0) {
    g.setIndex(data.indices);
  }
  if (data.colors && data.colors.length === data.positions.length) {
    g.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
  }
  if (data.mask && data.mask.length === data.positions.length / 3) {
    g.setAttribute('mask', new THREE.Float32BufferAttribute(data.mask, 1));
  }
  if (data.uvs && data.uvs.length === (data.positions.length / 3) * 2) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
  }
  if (data.normals && data.normals.length === data.positions.length) {
    g.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
  } else {
    g.computeVertexNormals();
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function ensureNonIndexed(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.computeVertexNormals();
  return g;
}

function getTriangleVertices(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, faceIndex: number) {
  const i = faceIndex * 3;
  return {
    a: new THREE.Vector3().fromBufferAttribute(pos, i),
    b: new THREE.Vector3().fromBufferAttribute(pos, i + 1),
    c: new THREE.Vector3().fromBufferAttribute(pos, i + 2),
  };
}

function pushTri(out: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
  out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}

/**
 * Extrai a normal de uma face triangular.
 */
function faceNormal(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): THREE.Vector3 {
  const cb = new THREE.Vector3().subVectors(c, b);
  const ab = new THREE.Vector3().subVectors(a, b);
  return cb.cross(ab).normalize();
}

/**
 * Extrusão real de uma face triangular ao longo da sua normal.
 */
export function extrudeFace(geometry: THREE.BufferGeometry, faceIndex: number, distance = 0.25): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  if (faceIndex < 0 || faceIndex >= triCount) return g;

  const out: number[] = [];
  for (let f = 0; f < triCount; f++) {
    const { a, b, c } = getTriangleVertices(pos, f);
    if (f !== faceIndex) {
      pushTri(out, a, b, c);
      continue;
    }
    const n = faceNormal(a, b, c).multiplyScalar(distance);
    const a2 = a.clone().add(n);
    const b2 = b.clone().add(n);
    const c2 = c.clone().add(n);

    // Topo extrudado
    pushTri(out, a2, b2, c2);
    // Paredes laterais
    pushTri(out, a, b, b2);
    pushTri(out, a, b2, a2);
    pushTri(out, b, c, c2);
    pushTri(out, b, c2, b2);
    pushTri(out, c, a, a2);
    pushTri(out, c, a2, c2);
  }

  const next = new THREE.BufferGeometry();
  next.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  next.computeVertexNormals();
  return next;
}

/**
 * Inset real de uma face triangular em direção ao centro.
 */
export function insetFace(geometry: THREE.BufferGeometry, faceIndex: number, factor = 0.25): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  if (faceIndex < 0 || faceIndex >= triCount) return g;

  const t = Math.min(0.85, Math.max(0.05, factor));
  const out: number[] = [];
  for (let f = 0; f < triCount; f++) {
    const { a, b, c } = getTriangleVertices(pos, f);
    if (f !== faceIndex) {
      pushTri(out, a, b, c);
      continue;
    }
    const center = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);
    const a2 = a.clone().lerp(center, t);
    const b2 = b.clone().lerp(center, t);
    const c2 = c.clone().lerp(center, t);

    // Face interna
    pushTri(out, a2, b2, c2);
    // Anel externo
    pushTri(out, a, b, b2);
    pushTri(out, a, b2, a2);
    pushTri(out, b, c, c2);
    pushTri(out, b, c2, b2);
    pushTri(out, c, a, a2);
    pushTri(out, c, a2, c2);
  }

  const next = new THREE.BufferGeometry();
  next.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  next.computeVertexNormals();
  return next;
}

/**
 * Bevel (chanfro) simples de uma face: combina inset + leve extrusão ao longo da normal.
 */
export function bevelFace(
  geometry: THREE.BufferGeometry,
  faceIndex: number,
  insetFactor = 0.18,
  height = 0.1
): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  if (faceIndex < 0 || faceIndex >= triCount) return g;

  const t = Math.min(0.7, Math.max(0.05, insetFactor));
  const out: number[] = [];
  for (let f = 0; f < triCount; f++) {
    const { a, b, c } = getTriangleVertices(pos, f);
    if (f !== faceIndex) {
      pushTri(out, a, b, c);
      continue;
    }
    const center = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);
    const n = faceNormal(a, b, c).multiplyScalar(height);
    const a2 = a.clone().lerp(center, t).add(n);
    const b2 = b.clone().lerp(center, t).add(n);
    const c2 = c.clone().lerp(center, t).add(n);

    pushTri(out, a2, b2, c2);
    pushTri(out, a, b, b2);
    pushTri(out, a, b2, a2);
    pushTri(out, b, c, c2);
    pushTri(out, b, c2, b2);
    pushTri(out, c, a, a2);
    pushTri(out, c, a2, c2);
  }

  const next = new THREE.BufferGeometry();
  next.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  next.computeVertexNormals();
  return next;
}

/**
 * Subdivisão real de malha por pontos médios (1 triângulo -> 4 triângulos).
 */
export function subdivideGeometry(geometry: THREE.BufferGeometry, maxTriangles = 48000): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color');
  const msk = g.getAttribute('mask');
  const triCount = Math.floor(pos.count / 3);
  if (triCount * 4 > maxTriangles) {
    throw new Error(`Limite de segurança atingido (${maxTriangles.toLocaleString('pt-BR')} triângulos).`);
  }

  const outPos: number[] = [];
  const outCol: number[] = [];
  const outMsk: number[] = [];

  for (let f = 0; f < triCount; f++) {
    const { a, b, c } = getTriangleVertices(pos, f);
    const ab = a.clone().add(b).multiplyScalar(0.5);
    const bc = b.clone().add(c).multiplyScalar(0.5);
    const ca = c.clone().add(a).multiplyScalar(0.5);

    pushTri(outPos, a, ab, ca);
    pushTri(outPos, ab, b, bc);
    pushTri(outPos, ca, bc, c);
    pushTri(outPos, ab, bc, ca);

    if (col) {
      const ca3 = new THREE.Vector3().fromBufferAttribute(col, f * 3);
      const cb3 = new THREE.Vector3().fromBufferAttribute(col, f * 3 + 1);
      const cc3 = new THREE.Vector3().fromBufferAttribute(col, f * 3 + 2);
      const cab = ca3.clone().add(cb3).multiplyScalar(0.5);
      const cbc = cb3.clone().add(cc3).multiplyScalar(0.5);
      const cca = cc3.clone().add(ca3).multiplyScalar(0.5);
      pushTri(outCol, ca3, cab, cca);
      pushTri(outCol, cab, cb3, cbc);
      pushTri(outCol, cca, cbc, cc3);
      pushTri(outCol, cab, cbc, cca);
    }

    if (msk) {
      const ma = msk.getX(f * 3);
      const mb = msk.getX(f * 3 + 1);
      const mc = msk.getX(f * 3 + 2);
      const mab = (ma + mb) * 0.5;
      const mbc = (mb + mc) * 0.5;
      const mca = (mc + ma) * 0.5;
      outMsk.push(ma, mab, mca, mab, mb, mbc, mca, mbc, mc, mab, mbc, mca);
    }
  }

  const next = new THREE.BufferGeometry();
  next.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (col) next.setAttribute('color', new THREE.Float32BufferAttribute(outCol, 3));
  if (msk) next.setAttribute('mask', new THREE.Float32BufferAttribute(outMsk, 1));
  next.computeVertexNormals();
  next.computeBoundingBox();
  next.computeBoundingSphere();
  return next;
}

/**
 * Espelhamento da geometria no eixo escolhido (inverte winding para manter normais corretas).
 */
export function mirrorGeometry(geometry: THREE.BufferGeometry, axis: 'x' | 'y' | 'z'): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  const sx = axis === 'x' ? -1 : 1;
  const sy = axis === 'y' ? -1 : 1;
  const sz = axis === 'z' ? -1 : 1;

  const out: number[] = [];
  for (let f = 0; f < triCount; f++) {
    const { a, b, c } = getTriangleVertices(pos, f);
    a.set(a.x * sx, a.y * sy, a.z * sz);
    b.set(b.x * sx, b.y * sy, b.z * sz);
    c.set(c.x * sx, c.y * sy, c.z * sz);
    // Troca b e c para preservar orientação da face
    pushTri(out, a, c, b);
  }

  const next = new THREE.BufferGeometry();
  next.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  next.computeVertexNormals();
  return next;
}

/**
 * Corte simples: divide a face selecionada pelo centro (3 triângulos) ou corta triângulos acima de Y=0.
 */
export function splitFaceCenter(geometry: THREE.BufferGeometry, faceIndex: number): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  if (faceIndex < 0 || faceIndex >= triCount) return g;

  const out: number[] = [];
  for (let f = 0; f < triCount; f++) {
    const { a, b, c } = getTriangleVertices(pos, f);
    if (f !== faceIndex) {
      pushTri(out, a, b, c);
      continue;
    }
    const center = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);
    pushTri(out, a, b, center);
    pushTri(out, b, c, center);
    pushTri(out, c, a, center);
  }

  const next = new THREE.BufferGeometry();
  next.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  next.computeVertexNormals();
  return next;
}

/**
 * Move um vértice específico (em espaço local) e atualiza vértices coincidentes.
 */
export function nudgeVertex(
  geometry: THREE.BufferGeometry,
  vertexIndex: number,
  delta: THREE.Vector3
): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  if (vertexIndex < 0 || vertexIndex >= pos.count) return g;

  const target = new THREE.Vector3().fromBufferAttribute(pos, vertexIndex);
  const eps = 1e-4;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    if (v.distanceTo(target) < eps) {
      pos.setXYZ(i, v.x + delta.x, v.y + delta.y, v.z + delta.z);
    }
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Recalcula normais suavizadas (mesclando vértices próximos) ou planas.
 */
export function smoothNormals(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  g.computeVertexNormals();
  const norm = g.getAttribute('normal') as THREE.BufferAttribute;

  const map = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const acc = map.get(key) || new THREE.Vector3();
    acc.x += norm.getX(i);
    acc.y += norm.getY(i);
    acc.z += norm.getZ(i);
    map.set(key, acc);
  }

  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const n = map.get(key)!.clone().normalize();
    norm.setXYZ(i, n.x, n.y, n.z);
  }
  norm.needsUpdate = true;
  return g;
}

export function getTriangleCount(geometry: THREE.BufferGeometry): number {
  const idx = geometry.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geometry.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

/**
 * Garante geometria não-indexada com atributo `color` (RGB linear) preenchido com `baseHex`.
 */
export function ensureVertexColors(geometry: THREE.BufferGeometry, baseHex: string): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = g.getAttribute('position');
  if (!g.getAttribute('color') || g.getAttribute('color').count !== pos.count) {
    const base = new THREE.Color(baseHex || '#94a3b8');
    const arr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      arr[i * 3] = base.r;
      arr[i * 3 + 1] = base.g;
      arr[i * 3 + 2] = base.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return g;
}

/**
 * Retorna os índices de todos os vértices (incluindo coincidentes) pertencentes ao elemento selecionado.
 */
export function getCoincidentElementIndices(
  geometry: THREE.BufferGeometry,
  mode: MeshSelectMode,
  index: number
): number[] {
  const pos = geometry.getAttribute('position');
  const idx = geometry.getIndex();
  const getPos = (vi: number) => {
    const real = idx ? idx.getX(vi) : vi;
    return new THREE.Vector3().fromBufferAttribute(pos, real);
  };

  const seeds: THREE.Vector3[] = [];
  if (mode === 'vertex') {
    if (index < 0 || index >= pos.count) return [];
    seeds.push(new THREE.Vector3().fromBufferAttribute(pos, index));
  } else if (mode === 'edge') {
    if (index + 1 >= (idx ? idx.count : pos.count)) return [];
    seeds.push(getPos(index), getPos(index + 1));
  } else {
    const base = index * 3;
    if (base + 2 >= (idx ? idx.count : pos.count)) return [];
    seeds.push(getPos(base), getPos(base + 1), getPos(base + 2));
  }

  const out: number[] = [];
  const eps = 1e-4;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    if (seeds.some((s) => v.distanceTo(s) < eps)) {
      out.push(i);
    }
  }
  return out;
}

/**
 * Calcula o centro local de um vértice, aresta ou face.
 */
export function getElementLocalCenter(
  geometry: THREE.BufferGeometry,
  mode: MeshSelectMode,
  index: number
): THREE.Vector3 | null {
  const pos = geometry.getAttribute('position');
  const idx = geometry.getIndex();
  const count = idx ? idx.count : pos.count;
  const getV = (vi: number) => {
    const real = idx ? idx.getX(vi) : vi;
    return new THREE.Vector3().fromBufferAttribute(pos, real);
  };

  if (mode === 'vertex') {
    if (index < 0 || index >= pos.count) return null;
    return new THREE.Vector3().fromBufferAttribute(pos, index);
  }
  if (mode === 'edge') {
    if (index < 0 || index + 1 >= count) return null;
    return getV(index).add(getV(index + 1)).multiplyScalar(0.5);
  }
  const base = index * 3;
  if (base < 0 || base + 2 >= count) return null;
  return getV(base).add(getV(base + 1)).add(getV(base + 2)).divideScalar(3);
}

/**
 * Desloca um conjunto de índices de vértices em espaço local.
 */
export function translateVertices(
  geometry: THREE.BufferGeometry,
  vertexIndices: number[],
  delta: THREE.Vector3
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (const vi of vertexIndices) {
    if (vi < 0 || vi >= pos.count) continue;
    pos.setXYZ(vi, pos.getX(vi) + delta.x, pos.getY(vi) + delta.y, pos.getZ(vi) + delta.z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Pinta uma face triangular inteira com a cor escolhida.
 */
export function paintFaceColor(
  geometry: THREE.BufferGeometry,
  faceIndex: number,
  hexColor: string,
  baseHex: string
): THREE.BufferGeometry {
  const g = ensureVertexColors(geometry, baseHex);
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const start = faceIndex * 3;
  if (start + 2 >= col.count) return g;
  const c = new THREE.Color(hexColor);
  for (let i = 0; i < 3; i++) {
    col.setXYZ(start + i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  return g;
}

/**
 * Pinta vértices próximos ao ponto de impacto do pincel em espaço local,
 * respeitando tamanho (raio), intensidade e suavidade.
 */
export function paintBrushAtPoint(
  geometry: THREE.BufferGeometry,
  localPoint: THREE.Vector3,
  radius: number,
  strength: number,
  softness: number,
  hexColor: string,
  baseHex: string,
  options: { mirrorX?: boolean; eraser?: boolean } = {}
): THREE.BufferGeometry {
  const g = ensureVertexColors(geometry, baseHex);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const target = new THREE.Color(options.eraser ? baseHex : hexColor);
  const cur = new THREE.Color();
  const v = new THREE.Vector3();
  const mirroredPoint = options.mirrorX
    ? new THREE.Vector3(-localPoint.x, localPoint.y, localPoint.z)
    : null;
  const r = Math.max(0.05, radius);
  const alphaBase = Math.min(1, Math.max(0.05, strength));
  const soft = Math.min(1, Math.max(0, softness));

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let dist = v.distanceTo(localPoint);
    if (mirroredPoint) {
      dist = Math.min(dist, v.distanceTo(mirroredPoint));
    }
    if (dist <= r) {
      const normalized = dist / r;
      const falloff = soft <= 0.01 ? 1 : Math.pow(Math.max(0, 1 - normalized), 1 + soft * 2);
      const t = Math.min(1, alphaBase * falloff);
      cur.fromBufferAttribute(col, i);
      cur.lerp(target, t);
      col.setXYZ(i, cur.r, cur.g, cur.b);
    }
  }
  col.needsUpdate = true;
  return g;
}

/**
 * Reaplica a cor sólida em todos os vértices (quando objeto é pintado inteiro após pintura parcial).
 */
export function fillAllVertexColors(geometry: THREE.BufferGeometry, hexColor: string): THREE.BufferGeometry {
  const g = ensureVertexColors(geometry, hexColor);
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const c = new THREE.Color(hexColor);
  for (let i = 0; i < col.count; i++) {
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  return g;
}
