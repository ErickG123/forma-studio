import * as THREE from 'three';
import type { SculptFalloff, SculptSettings, SculptSymmetry } from '@shared/types';

export interface SculptSample {
  point: THREE.Vector3; // espaço local do objeto
  normal: THREE.Vector3; // espaço local do objeto
  cameraDir?: THREE.Vector3; // direção do ponto para a câmera (espaço local)
  pressure?: number; // 0.1 .. 1.0
  temporarySmooth?: boolean;
}

export interface GrabSnapshot {
  basePositions: Float32Array;
  startPoint: THREE.Vector3;
  affected: Array<{
    index: number;
    weight: number;
    sym: [number, number, number];
    seamX: boolean;
    seamY: boolean;
    seamZ: boolean;
  }>;
}

export interface MeshDiagnostics {
  vertices: number;
  uniqueVertices: number;
  triangles: number;
  degenerateTriangles: number;
  hasInvalidValues: boolean;
  densityLevel: 'low' | 'medium' | 'high';
  sculptTip: string;
}

export function computeFalloff(dist: number, radius: number, falloff: SculptFalloff): number {
  if (dist >= radius || radius <= 1e-6) return 0;
  const t = 1 - dist / radius;
  if (falloff === 'linear') return t;
  if (falloff === 'sharp') return t * t * t;
  // smooth (Hermite cúbica suave estilo ZBrush)
  return t * t * (3 - 2 * t);
}

export function generateSymmetrySigns(sym: SculptSymmetry): Array<[number, number, number]> {
  const xs = sym.x ? [1, -1] : [1];
  const ys = sym.y ? [1, -1] : [1];
  const zs = sym.z ? [1, -1] : [1];
  const out: Array<[number, number, number]> = [];
  for (const sx of xs) {
    for (const sy of ys) {
      for (const sz of zs) {
        out.push([sx, sy, sz]);
      }
    }
  }
  return out;
}

export function ensureSculptableGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.getAttribute('position');
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (!g.getAttribute('mask') || g.getAttribute('mask').count !== pos.count) {
    g.setAttribute('mask', new THREE.Float32BufferAttribute(new Float32Array(pos.count), 1));
  }
  return g;
}

function posKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
}

interface WeldedTopology {
  groups: number[][];
  vertexToGroup: Int32Array;
  neighbors: Set<number>[];
}

interface TopologyCacheEntry {
  count: number;
  posArrayRef: THREE.TypedArray;
  indexArrayRef: THREE.TypedArray | null;
  revision: number;
  topo: WeldedTopology;
}

// Cache de topologia soldada por instância de BufferGeometry.
// Blindado contra troca de buffers, alteração de índices ou operações topológicas via topologyRevision.
const topologyCache = new WeakMap<THREE.BufferGeometry, TopologyCacheEntry>();
let topologyCacheRebuilds = 0;

export function bumpTopologyRevision(g: THREE.BufferGeometry): number {
  const next = Number(g.userData?.topologyRevision ?? 0) + 1;
  g.userData = { ...(g.userData || {}), topologyRevision: next };
  topologyCache.delete(g);
  return next;
}

export function invalidateTopologyCache(g: THREE.BufferGeometry): void {
  topologyCache.delete(g);
}

export function getTopologyCacheDiagnostics(g: THREE.BufferGeometry): {
  cached: boolean;
  revision: number;
  totalRebuilds: number;
} {
  return {
    cached: topologyCache.has(g),
    revision: Number(g.userData?.topologyRevision ?? 0),
    totalRebuilds: topologyCacheRebuilds,
  };
}

function getOrBuildWeldedTopology(g: THREE.BufferGeometry, pos: THREE.BufferAttribute): WeldedTopology {
  const revision = Number(g.userData?.topologyRevision ?? 0);
  const indexArrayRef = g.index ? g.index.array : null;
  const cached = topologyCache.get(g);
  if (
    cached &&
    cached.count === pos.count &&
    cached.posArrayRef === pos.array &&
    cached.indexArrayRef === indexArrayRef &&
    cached.revision === revision
  ) {
    return cached.topo;
  }
  const topo = buildWeldedTopology(pos);
  topologyCacheRebuilds += 1;
  topologyCache.set(g, {
    count: pos.count,
    posArrayRef: pos.array,
    indexArrayRef,
    revision,
    topo,
  });
  return topo;
}

/**
 * Constrói grupos de vértices coincidentes e lista de adjacência para suavização Laplaciana sem fendas.
 */
function buildWeldedTopology(pos: THREE.BufferAttribute): WeldedTopology {
  const keyToGroup = new Map<string, number>();
  const groups: number[][] = [];
  const vertexToGroup = new Int32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const k = posKey(pos.getX(i), pos.getY(i), pos.getZ(i));
    let gid = keyToGroup.get(k);
    if (gid === undefined) {
      gid = groups.length;
      keyToGroup.set(k, gid);
      groups.push([]);
    }
    groups[gid].push(i);
    vertexToGroup[i] = gid;
  }

  const neighbors: Set<number>[] = Array.from({ length: groups.length }, () => new Set<number>());
  const triCount = Math.floor(pos.count / 3);
  for (let f = 0; f < triCount; f++) {
    const a = vertexToGroup[f * 3];
    const b = vertexToGroup[f * 3 + 1];
    const c = vertexToGroup[f * 3 + 2];
    if (a !== b) {
      neighbors[a].add(b);
      neighbors[b].add(a);
    }
    if (b !== c) {
      neighbors[b].add(c);
      neighbors[c].add(b);
    }
    if (c !== a) {
      neighbors[c].add(a);
      neighbors[a].add(c);
    }
  }

  return { groups, vertexToGroup, neighbors };
}

/**
 * Aplica uma amostra de escultura real (todos os pincéis exceto Grab contínuo)
 * diretamente na BufferGeometry com simetria XYZ deduplicada e proteção de costura/máscara.
 */
export function applySculptBrush(
  geometry: THREE.BufferGeometry,
  sample: SculptSample,
  settings: SculptSettings
): { modified: boolean } {
  const g = ensureSculptableGeometry(geometry);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const norm = g.getAttribute('normal') as THREE.BufferAttribute;
  const mask = g.getAttribute('mask') as THREE.BufferAttribute;

  const brush = sample.temporarySmooth ? 'smooth' : settings.brush;
  const radius = Math.max(0.05, settings.radius);
  const pressure = settings.usePressure && sample.pressure !== undefined ? Math.max(0.15, sample.pressure) : 1;
  const baseStrength = Math.min(1, Math.max(0.02, settings.strength)) * pressure;
  const dirSign = (brush === 'subtract' ? -1 : 1) * (settings.invert ? -1 : 1);

  const symSigns = generateSymmetrySigns(settings.symmetry);
  const v = new THREE.Vector3();
  const vn = new THREE.Vector3();

  // Deduplicação por índice de vértice: guarda o reflexo de maior peso para cada vértice
  const bestHit = new Map<
    number,
    { weight: number; center: THREE.Vector3; avgNormal: THREE.Vector3; sym: [number, number, number] }
  >();

  for (const sym of symSigns) {
    const center = new THREE.Vector3(sample.point.x * sym[0], sample.point.y * sym[1], sample.point.z * sym[2]);
    const refNormal = new THREE.Vector3(
      sample.normal.x * sym[0],
      sample.normal.y * sym[1],
      sample.normal.z * sym[2]
    ).normalize();

    // Calcula normal média ponderada da vizinhança para Draw/Subtract/Flatten/Crease
    const avgNormal = new THREE.Vector3();
    let weightSum = 0;

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const dist = v.distanceTo(center);
      if (dist >= radius) continue;

      if (settings.frontFacesOnly && sample.cameraDir && sym[0] === 1 && sym[1] === 1 && sym[2] === 1) {
        vn.fromBufferAttribute(norm, i);
        if (vn.dot(sample.cameraDir) < -0.15) continue;
      }

      const w = computeFalloff(dist, radius, settings.falloff);
      if (w <= 0) continue;

      vn.fromBufferAttribute(norm, i);
      avgNormal.addScaledVector(vn, w);
      weightSum += w;
    }

    const finalNormal = weightSum > 1e-5 ? avgNormal.normalize() : refNormal;

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const dist = v.distanceTo(center);
      if (dist >= radius) continue;

      if (settings.frontFacesOnly && sample.cameraDir && sym[0] === 1 && sym[1] === 1 && sym[2] === 1) {
        vn.fromBufferAttribute(norm, i);
        if (vn.dot(sample.cameraDir) < -0.15) continue;
      }

      const w = computeFalloff(dist, radius, settings.falloff);
      if (w <= 0) continue;

      const prev = bestHit.get(i);
      if (!prev || w > prev.weight) {
        bestHit.set(i, { weight: w, center, avgNormal: finalNormal, sym });
      }
    }
  }

  if (bestHit.size === 0) return { modified: false };

  // Pincel Mask atua apenas sobre o atributo `mask`
  if (brush === 'mask') {
    const targetMask = settings.invert ? 0 : 1;
    for (const [i, hit] of bestHit.entries()) {
      const cur = mask.getX(i);
      const next = cur + (targetMask - cur) * Math.min(1, hit.weight * baseStrength * 1.4);
      mask.setX(i, Math.max(0, Math.min(1, next)));
    }
    mask.needsUpdate = true;
    return { modified: true };
  }

  // Pincel Smooth usa topologia soldada em cache (sem reconstruir a cada amostra)
  if (brush === 'smooth') {
    const { groups, vertexToGroup, neighbors } = getOrBuildWeldedTopology(g, pos);
    const affectedGroups = new Set<number>();
    for (const i of bestHit.keys()) affectedGroups.add(vertexToGroup[i]);

    const nextPositions = new Map<number, [number, number, number]>();
    const avg = new THREE.Vector3();
    const orig = new THREE.Vector3();

    for (const gid of affectedGroups) {
      const nSet = neighbors[gid];
      if (nSet.size === 0) continue;
      avg.set(0, 0, 0);
      for (const ng of nSet) {
        const rep = groups[ng][0];
        avg.x += pos.getX(rep);
        avg.y += pos.getY(rep);
        avg.z += pos.getZ(rep);
      }
      avg.divideScalar(nSet.size);

      let maxW = 0;
      let maxMask = 0;
      for (const vi of groups[gid]) {
        const h = bestHit.get(vi);
        if (h && h.weight > maxW) maxW = h.weight;
        const m = mask.getX(vi);
        if (m > maxMask) maxMask = m;
      }
      const factor = Math.min(0.65, maxW * baseStrength * 0.85) * (1 - maxMask);
      if (factor <= 1e-5) continue;

      const rep = groups[gid][0];
      orig.fromBufferAttribute(pos, rep);
      let nx = orig.x + (avg.x - orig.x) * factor;
      let ny = orig.y + (avg.y - orig.y) * factor;
      let nz = orig.z + (avg.z - orig.z) * factor;
      if (settings.symmetry.x && Math.abs(orig.x) < 1e-3) nx = 0;
      if (settings.symmetry.y && Math.abs(orig.y) < 1e-3) ny = 0;
      if (settings.symmetry.z && Math.abs(orig.z) < 1e-3) nz = 0;
      nextPositions.set(gid, [nx, ny, nz]);
    }

    for (const [gid, [nx, ny, nz]] of nextPositions.entries()) {
      for (const vi of groups[gid]) {
        pos.setXYZ(vi, nx, ny, nz);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return { modified: true };
  }

  // Demais pincéis de volume: usa topologia soldada em cache (O(afetados), zero alocação de strings!)
  const { groups, vertexToGroup } = getOrBuildWeldedTopology(g, pos);
  const groupDeltas = new Map<number, { dx: number; dy: number; dz: number; weight: number }>();
  const delta = new THREE.Vector3();
  const toCenter = new THREE.Vector3();
  const dispScale = radius * 0.22 * baseStrength;

  for (const [i, hit] of bestHit.entries()) {
    const mVal = mask.getX(i);
    const unmask = 1 - mVal;
    if (unmask <= 1e-4) continue;

    v.fromBufferAttribute(pos, i);
    const w = hit.weight * unmask;
    delta.set(0, 0, 0);

    if (brush === 'draw' || brush === 'subtract') {
      delta.copy(hit.avgNormal).multiplyScalar(dirSign * dispScale * w);
    } else if (brush === 'inflate') {
      vn.fromBufferAttribute(norm, i).normalize();
      delta.copy(vn).multiplyScalar(dirSign * dispScale * w);
    } else if (brush === 'flatten') {
      const planeDist = v.clone().sub(hit.center).dot(hit.avgNormal);
      delta.copy(hit.avgNormal).multiplyScalar(-planeDist * Math.min(0.85, baseStrength * w));
    } else if (brush === 'pinch') {
      toCenter.subVectors(hit.center, v);
      delta.copy(toCenter).multiplyScalar(dirSign * Math.min(0.45, baseStrength * 0.45) * w);
    } else if (brush === 'crease') {
      toCenter.subVectors(hit.center, v);
      delta.copy(toCenter).multiplyScalar(Math.min(0.35, baseStrength * 0.35) * w);
      delta.addScaledVector(hit.avgNormal, -dirSign * dispScale * 1.15 * w);
    }

    if (settings.symmetry.x && Math.abs(v.x) < 1e-3) delta.x = 0;
    if (settings.symmetry.y && Math.abs(v.y) < 1e-3) delta.y = 0;
    if (settings.symmetry.z && Math.abs(v.z) < 1e-3) delta.z = 0;

    const gid = vertexToGroup[i];
    const prev = groupDeltas.get(gid);
    if (!prev || w > prev.weight) {
      groupDeltas.set(gid, { dx: delta.x, dy: delta.y, dz: delta.z, weight: w });
    }
  }

  for (const [gid, entry] of groupDeltas.entries()) {
    for (const vi of groups[gid]) {
      pos.setXYZ(vi, pos.getX(vi) + entry.dx, pos.getY(vi) + entry.dy, pos.getZ(vi) + entry.dz);
    }
  }

  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return { modified: true };
}

/**
 * Captura os vértices afetados no início de um gesto do pincel Grab.
 */
export function captureGrabSnapshot(
  geometry: THREE.BufferGeometry,
  startPoint: THREE.Vector3,
  settings: SculptSettings
): GrabSnapshot {
  const g = ensureSculptableGeometry(geometry);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const mask = g.getAttribute('mask') as THREE.BufferAttribute;
  const radius = Math.max(0.05, settings.radius);
  const symSigns = generateSymmetrySigns(settings.symmetry);

  const best = new Map<
    number,
    {
      index: number;
      weight: number;
      sym: [number, number, number];
      seamX: boolean;
      seamY: boolean;
      seamZ: boolean;
    }
  >();
  const v = new THREE.Vector3();

  for (const sym of symSigns) {
    const center = new THREE.Vector3(startPoint.x * sym[0], startPoint.y * sym[1], startPoint.z * sym[2]);
    for (let i = 0; i < pos.count; i++) {
      const unmask = 1 - mask.getX(i);
      if (unmask <= 1e-4) continue;
      v.fromBufferAttribute(pos, i);
      const d = v.distanceTo(center);
      if (d >= radius) continue;
      const w = computeFalloff(d, radius, settings.falloff) * unmask * Math.min(1, settings.strength * 1.4);
      const prev = best.get(i);
      if (!prev || w > prev.weight) {
        best.set(i, {
          index: i,
          weight: w,
          sym,
          seamX: settings.symmetry.x && Math.abs(v.x) < 1e-3,
          seamY: settings.symmetry.y && Math.abs(v.y) < 1e-3,
          seamZ: settings.symmetry.z && Math.abs(v.z) < 1e-3,
        });
      }
    }
  }

  return {
    basePositions: new Float32Array(pos.array as Float32Array),
    startPoint: startPoint.clone(),
    affected: Array.from(best.values()),
  };
}

/**
 * Aplica o deslocamento do pincel Grab refletindo o vetor de movimento para cada eixo de simetria.
 */
export function applyGrabOffset(geometry: THREE.BufferGeometry, snapshot: GrabSnapshot, localDelta: THREE.Vector3) {
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const base = snapshot.basePositions;

  for (const item of snapshot.affected) {
    const idx = item.index * 3;
    const dx = item.seamX ? 0 : localDelta.x * item.sym[0] * item.weight;
    const dy = item.seamY ? 0 : localDelta.y * item.sym[1] * item.weight;
    const dz = item.seamZ ? 0 : localDelta.z * item.sym[2] * item.weight;
    pos.setXYZ(item.index, base[idx] + dx, base[idx + 1] + dy, base[idx + 2] + dz);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

export function clearGeometryMask(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = ensureSculptableGeometry(geometry.clone());
  const mask = g.getAttribute('mask') as THREE.BufferAttribute;
  (mask.array as Float32Array).fill(0);
  mask.needsUpdate = true;
  return g;
}

export function invertGeometryMask(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = ensureSculptableGeometry(geometry.clone());
  const mask = g.getAttribute('mask') as THREE.BufferAttribute;
  for (let i = 0; i < mask.count; i++) {
    mask.setX(i, 1 - mask.getX(i));
  }
  mask.needsUpdate = true;
  return g;
}

export function smoothGeometryMask(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = ensureSculptableGeometry(geometry.clone());
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const mask = g.getAttribute('mask') as THREE.BufferAttribute;
  const { groups, neighbors } = buildWeldedTopology(pos);
  const gMask = groups.map((idxs) => mask.getX(idxs[0]));

  for (let gid = 0; gid < groups.length; gid++) {
    const ns = neighbors[gid];
    if (ns.size === 0) continue;
    let sum = gMask[gid];
    for (const ng of ns) sum += gMask[ng];
    const next = sum / (ns.size + 1);
    for (const vi of groups[gid]) mask.setX(vi, next);
  }
  mask.needsUpdate = true;
  return g;
}

/**
 * Simplificação/decimação espacial determinística:
 * Agrupa vértices dentro de células de tamanho `cellSize` e descarta triângulos colapsados.
 */
export function simplifyGeometry(geometry: THREE.BufferGeometry, cellSize = 0.08): THREE.BufferGeometry {
  const g = ensureSculptableGeometry(geometry.clone());
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const col = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  const msk = g.getAttribute('mask') as THREE.BufferAttribute | undefined;
  const step = Math.max(0.01, cellSize);

  const cellAcc = new Map<string, { sum: THREE.Vector3; colSum: THREE.Vector3; maskSum: number; count: number }>();
  const vertCell = new Array<string>(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x / step)},${Math.round(y / step)},${Math.round(z / step)}`;
    vertCell[i] = key;
    let acc = cellAcc.get(key);
    if (!acc) {
      acc = { sum: new THREE.Vector3(), colSum: new THREE.Vector3(), maskSum: 0, count: 0 };
      cellAcc.set(key, acc);
    }
    acc.sum.x += x;
    acc.sum.y += y;
    acc.sum.z += z;
    if (col) {
      acc.colSum.x += col.getX(i);
      acc.colSum.y += col.getY(i);
      acc.colSum.z += col.getZ(i);
    }
    if (msk) acc.maskSum += msk.getX(i);
    acc.count += 1;
  }

  const outPos: number[] = [];
  const outCol: number[] = [];
  const outMsk: number[] = [];
  const triCount = Math.floor(pos.count / 3);

  for (let f = 0; f < triCount; f++) {
    const ka = vertCell[f * 3];
    const kb = vertCell[f * 3 + 1];
    const kc = vertCell[f * 3 + 2];
    if (ka === kb || kb === kc || kc === ka) continue;

    for (const k of [ka, kb, kc]) {
      const acc = cellAcc.get(k)!;
      outPos.push(acc.sum.x / acc.count, acc.sum.y / acc.count, acc.sum.z / acc.count);
      if (col) outCol.push(acc.colSum.x / acc.count, acc.colSum.y / acc.count, acc.colSum.z / acc.count);
      if (msk) outMsk.push(acc.maskSum / acc.count);
    }
  }

  if (outPos.length < 12) {
    throw new Error('Simplificação muito agressiva: a malha ficaria com poucos triângulos. Reduza o nível.');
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
 * Diagnóstico técnico determinístico da geometria (assistente local sem IA externa).
 */
export function diagnoseGeometry(geometry: THREE.BufferGeometry): MeshDiagnostics {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const triCount = Math.floor(pos.count / 3);
  const unique = new Set<string>();
  let degenerateTriangles = 0;
  let hasInvalidValues = false;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      hasInvalidValues = true;
    } else {
      unique.add(posKey(x, y, z));
    }
  }

  for (let f = 0; f < triCount; f++) {
    a.fromBufferAttribute(pos, f * 3);
    b.fromBufferAttribute(pos, f * 3 + 1);
    c.fromBufferAttribute(pos, f * 3 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    if (ab.cross(ac).lengthSq() < 1e-10) degenerateTriangles += 1;
  }

  const densityLevel = triCount < 400 ? 'low' : triCount < 6000 ? 'medium' : 'high';
  const sculptTip =
    densityLevel === 'low'
      ? 'Malha de baixa densidade: use Subdividir 1–2 vezes antes de esculpir detalhes finos.'
      : densityLevel === 'medium'
        ? 'Densidade equilibrada para escultura orgânica e pintura suave.'
        : 'Alta densidade: ótimo para detalhes finos; use Simplificar se o FPS cair.';

  return {
    vertices: pos.count,
    uniqueVertices: unique.size,
    triangles: triCount,
    degenerateTriangles,
    hasInvalidValues,
    densityLevel,
    sculptTip,
  };
}
