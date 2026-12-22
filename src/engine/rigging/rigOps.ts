import * as THREE from 'three';
import type { AnimationClipName, BoneData, RigData, RigPresetType, Vec3 } from '@shared/types';

export interface RigValidationResult {
  ok: boolean;
  errors: string[];
}

export interface RuntimeRigHandle {
  rig: RigData;
  bones: THREE.Bone[];
  boneMap: Map<string, THREE.Bone>;
  restRotations: Map<string, THREE.Euler>;
  restPositions: Map<string, THREE.Vector3>;
}

/**
 * Gera um esqueleto proporcional ao bounding box real do objeto (humanoide ou quadrúpede).
 */
export function createRigPreset(preset: RigPresetType, geometry: THREE.BufferGeometry): RigData {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.5, 0.5));
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const h = Math.max(0.4, size.y);
  const w = Math.max(0.3, size.x);
  const d = Math.max(0.3, size.z);
  const minY = box.min.y;

  let bones: BoneData[];
  if (preset === 'quadruped') {
    const hipY = minY + h * 0.52;
    bones = [
      { id: 'hips', name: 'Quadril', parentId: null, position: [center.x, hipY, center.z - d * 0.15], rotation: [0, 0, 0] },
      { id: 'spine', name: 'Coluna', parentId: 'hips', position: [0, h * 0.05, d * 0.22], rotation: [0, 0, 0] },
      { id: 'chest', name: 'Peito', parentId: 'spine', position: [0, h * 0.04, d * 0.2], rotation: [0, 0, 0] },
      { id: 'head', name: 'Cabeça', parentId: 'chest', position: [0, h * 0.18, d * 0.18], rotation: [0, 0, 0] },
      { id: 'tail', name: 'Cauda', parentId: 'hips', position: [0, h * 0.06, -d * 0.25], rotation: [0, 0, 0] },
      { id: 'leg_fl', name: 'Pata Fr. Esq.', parentId: 'chest', position: [-w * 0.24, -h * 0.35, 0], rotation: [0, 0, 0] },
      { id: 'leg_fr', name: 'Pata Fr. Dir.', parentId: 'chest', position: [w * 0.24, -h * 0.35, 0], rotation: [0, 0, 0] },
      { id: 'leg_bl', name: 'Pata Tr. Esq.', parentId: 'hips', position: [-w * 0.24, -h * 0.35, 0], rotation: [0, 0, 0] },
      { id: 'leg_br', name: 'Pata Tr. Dir.', parentId: 'hips', position: [w * 0.24, -h * 0.35, 0], rotation: [0, 0, 0] },
    ];
  } else {
    const hipY = minY + h * 0.48;
    bones = [
      { id: 'hips', name: 'Quadril', parentId: null, position: [center.x, hipY, center.z], rotation: [0, 0, 0] },
      { id: 'spine', name: 'Coluna', parentId: 'hips', position: [0, h * 0.14, 0], rotation: [0, 0, 0] },
      { id: 'chest', name: 'Tórax', parentId: 'spine', position: [0, h * 0.14, 0], rotation: [0, 0, 0] },
      { id: 'head', name: 'Cabeça', parentId: 'chest', position: [0, h * 0.16, 0], rotation: [0, 0, 0] },
      { id: 'arm_l', name: 'Braço Esq.', parentId: 'chest', position: [-w * 0.28, h * 0.04, 0], rotation: [0, 0, 0] },
      { id: 'forearm_l', name: 'Antebraço Esq.', parentId: 'arm_l', position: [-w * 0.16, -h * 0.14, 0], rotation: [0, 0, 0] },
      { id: 'arm_r', name: 'Braço Dir.', parentId: 'chest', position: [w * 0.28, h * 0.04, 0], rotation: [0, 0, 0] },
      { id: 'forearm_r', name: 'Antebraço Dir.', parentId: 'arm_r', position: [w * 0.16, -h * 0.14, 0], rotation: [0, 0, 0] },
      { id: 'leg_l', name: 'Perna Esq.', parentId: 'hips', position: [-w * 0.14, -h * 0.22, 0], rotation: [0, 0, 0] },
      { id: 'shin_l', name: 'Canela Esq.', parentId: 'leg_l', position: [0, -h * 0.22, 0], rotation: [0, 0, 0] },
      { id: 'leg_r', name: 'Perna Dir.', parentId: 'hips', position: [w * 0.14, -h * 0.22, 0], rotation: [0, 0, 0] },
      { id: 'shin_r', name: 'Canela Dir.', parentId: 'leg_r', position: [0, -h * 0.22, 0], rotation: [0, 0, 0] },
    ];
  }

  const { skinIndices, skinWeights } = computeAutoSkinWeights(geometry, bones);

  return {
    version: 1,
    preset,
    bones,
    skinIndices,
    skinWeights,
    activeClip: 'idle',
    activePoseId: null,
    poses: [
      { id: 'pose-rest', name: 'Rest Pose', rotations: {} },
      {
        id: 'pose-hero',
        name: 'Pose Herói',
        rotations:
          preset === 'humanoid'
            ? {
                chest: [0.06, 0.12, 0],
                arm_l: [0.15, 0, -0.45],
                arm_r: [-0.35, 0, 0.55],
                head: [-0.08, -0.1, 0],
              }
            : {
                head: [-0.2, 0.15, 0],
                tail: [0.35, 0, 0],
              },
      },
    ],
  };
}

/**
 * Valida a integridade estrutural de um RigData: IDs únicos, sem ciclos,
 * transformações finitas e pesos de skinning normalizados.
 */
export function validateRigData(rig: RigData | null | undefined, vertexCount?: number): RigValidationResult {
  const errors: string[] = [];
  if (!rig || !Array.isArray(rig.bones) || rig.bones.length === 0) {
    return { ok: false, errors: ['Rig sem ossos definidos.'] };
  }

  const ids = new Set<string>();
  const parentOf = new Map<string, string | null>();
  for (const b of rig.bones) {
    if (!b.id || typeof b.id !== 'string') {
      errors.push('Osso com ID inválido.');
      continue;
    }
    if (ids.has(b.id)) errors.push(`ID de osso duplicado: ${b.id}`);
    ids.add(b.id);
    parentOf.set(b.id, b.parentId ?? null);

    if (!b.position?.every(Number.isFinite) || !b.rotation?.every(Number.isFinite)) {
      errors.push(`Transformação não finita no osso ${b.id}.`);
    }
  }

  // Detecção de ciclos e referências órfãs
  for (const b of rig.bones) {
    const visited = new Set<string>([b.id]);
    let cur = b.parentId;
    while (cur) {
      if (!ids.has(cur)) {
        errors.push(`Osso ${b.id} referencia pai inexistente: ${cur}`);
        break;
      }
      if (visited.has(cur)) {
        errors.push(`Ciclo detectado na hierarquia do osso ${b.id}`);
        break;
      }
      visited.add(cur);
      cur = parentOf.get(cur) ?? null;
    }
  }

  if (rig.skinIndices && rig.skinWeights) {
    if (rig.skinIndices.length !== rig.skinWeights.length || rig.skinIndices.length % 4 !== 0) {
      errors.push('Buffers skinIndices e skinWeights com tamanho incompatível.');
    }
    if (vertexCount !== undefined && rig.skinIndices.length !== vertexCount * 4) {
      errors.push(`Quantidade de pesos (${rig.skinIndices.length / 4}) difere de vértices (${vertexCount}).`);
    }
    const maxBoneIdx = rig.bones.length - 1;
    for (let i = 0; i < rig.skinIndices.length; i += 4) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        const bi = rig.skinIndices[i + k];
        const w = rig.skinWeights[i + k];
        if (!Number.isInteger(bi) || bi < 0 || bi > maxBoneIdx) {
          errors.push(`Índice de osso fora do intervalo no vértice ${i / 4}: ${bi}`);
          break;
        }
        if (!Number.isFinite(w) || w < -1e-5) {
          errors.push(`Peso inválido no vértice ${i / 4}: ${w}`);
          break;
        }
        sum += w;
      }
      if (Math.abs(sum - 1) > 0.02) {
        errors.push(`Soma de pesos não normalizada no vértice ${i / 4}: ${sum.toFixed(4)}`);
        break;
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Calcula pesos automáticos suaves (4 influências normalizadas por vértice)
 * com base na distância de cada vértice aos segmentos dos ossos na bind pose.
 */
export function computeAutoSkinWeights(
  geometry: THREE.BufferGeometry,
  bones: BoneData[]
): { skinIndices: number[]; skinWeights: number[] } {
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const worldPos = computeBoneBindPositions(bones);
  const boneIndexById = new Map(bones.map((b, i) => [b.id, i]));

  // Segmento de cada osso: do pai até o osso (ou ponto do osso para raiz)
  const segments = bones.map((b, i) => {
    const end = worldPos[i];
    const pIdx = b.parentId ? boneIndexById.get(b.parentId) : undefined;
    const start = pIdx !== undefined ? worldPos[pIdx] : end;
    return { start, end };
  });

  const skinIndices = new Array<number>(pos.count * 4).fill(0);
  const skinWeights = new Array<number>(pos.count * 4).fill(0);
  const v = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const av = new THREE.Vector3();
  const closest = new THREE.Vector3();

  for (let vi = 0; vi < pos.count; vi++) {
    v.fromBufferAttribute(pos, vi);
    const influences: Array<{ idx: number; w: number }> = [];

    for (let bi = 0; bi < segments.length; bi++) {
      const { start, end } = segments[bi];
      ab.subVectors(end, start);
      const lenSq = ab.lengthSq();
      let distSq: number;
      if (lenSq < 1e-8) {
        distSq = v.distanceToSquared(end);
      } else {
        av.subVectors(v, start);
        const t = Math.max(0, Math.min(1, av.dot(ab) / lenSq));
        closest.copy(start).addScaledVector(ab, t);
        distSq = v.distanceToSquared(closest);
      }
      const w = 1 / Math.pow(distSq + 0.018, 2.2);
      influences.push({ idx: bi, w });
    }

    influences.sort((a, b) => b.w - a.w);
    const top4 = influences.slice(0, 4);
    let total = 0;
    for (const inf of top4) total += inf.w;
    if (total <= 1e-12) total = 1;

    for (let k = 0; k < 4; k++) {
      const inf = top4[k];
      skinIndices[vi * 4 + k] = inf ? inf.idx : 0;
      skinWeights[vi * 4 + k] = inf ? inf.w / total : 0;
    }
  }

  return { skinIndices, skinWeights };
}

function computeBoneBindPositions(bones: BoneData[]): THREE.Vector3[] {
  const byId = new Map(bones.map((b, i) => [b.id, { b, i }]));
  const memo = new Map<number, THREE.Vector3>();

  const resolve = (idx: number): THREE.Vector3 => {
    const existing = memo.get(idx);
    if (existing) return existing;
    const bone = bones[idx];
    const p = new THREE.Vector3(bone.position[0], bone.position[1], bone.position[2]);
    if (bone.parentId && byId.has(bone.parentId)) {
      p.add(resolve(byId.get(bone.parentId)!.i));
    }
    memo.set(idx, p);
    return p;
  };

  return bones.map((_, i) => resolve(i));
}

/**
 * Constrói um THREE.SkinnedMesh real com Skeleton vinculado e pesos normalizados.
 */
export function buildSkinnedMeshFromRig(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  rig: RigData
): THREE.SkinnedMesh {
  const g = geometry.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;

  let skinIndices = rig.skinIndices;
  let skinWeights = rig.skinWeights;
  if (!skinIndices || !skinWeights || skinIndices.length !== pos.count * 4) {
    const computed = computeAutoSkinWeights(g, rig.bones);
    skinIndices = computed.skinIndices;
    skinWeights = computed.skinWeights;
  }

  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const mesh = new THREE.SkinnedMesh(g, material);
  const bones: THREE.Bone[] = [];
  const boneMap = new Map<string, THREE.Bone>();
  const restRotations = new Map<string, THREE.Euler>();
  const restPositions = new Map<string, THREE.Vector3>();

  for (const bd of rig.bones) {
    const bone = new THREE.Bone();
    bone.name = bd.id;
    bone.position.set(bd.position[0], bd.position[1], bd.position[2]);
    bone.rotation.set(bd.rotation[0], bd.rotation[1], bd.rotation[2]);
    bones.push(bone);
    boneMap.set(bd.id, bone);
    restRotations.set(bd.id, bone.rotation.clone());
    restPositions.set(bd.id, bone.position.clone());
  }

  let rootBone: THREE.Bone | null = null;
  for (const bd of rig.bones) {
    const bone = boneMap.get(bd.id)!;
    if (bd.parentId && boneMap.has(bd.parentId)) {
      boneMap.get(bd.parentId)!.add(bone);
    } else if (!rootBone) {
      rootBone = bone;
    } else {
      rootBone.add(bone);
    }
  }

  if (rootBone) {
    mesh.add(rootBone);
  }
  mesh.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);

  const handle: RuntimeRigHandle = {
    rig,
    bones,
    boneMap,
    restRotations,
    restPositions,
  };
  mesh.userData.formaRig = handle;

  // Se houver pose ativa salva, aplica imediatamente
  if (rig.activePoseId && rig.poses) {
    const pose = rig.poses.find((p) => p.id === rig.activePoseId);
    if (pose) applyRigPose(mesh, pose.rotations);
  }

  return mesh;
}

/**
 * Restaura todos os ossos para a rest pose original.
 */
export function resetRigToRestPose(mesh: THREE.SkinnedMesh): void {
  const handle = mesh.userData?.formaRig as RuntimeRigHandle | undefined;
  if (!handle) return;
  for (const [id, bone] of handle.boneMap.entries()) {
    const restRot = handle.restRotations.get(id);
    const restPos = handle.restPositions.get(id);
    if (restRot) bone.rotation.copy(restRot);
    if (restPos) bone.position.copy(restPos);
  }
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
}

/**
 * Aplica rotações de pose em relação à rest pose e atualiza as matrizes de skinning.
 */
export function applyRigPose(mesh: THREE.SkinnedMesh, rotations: Record<string, Vec3>): void {
  const handle = mesh.userData?.formaRig as RuntimeRigHandle | undefined;
  if (!handle) return;
  resetRigToRestPose(mesh);
  for (const [id, rot] of Object.entries(rotations)) {
    const bone = handle.boneMap.get(id);
    const rest = handle.restRotations.get(id);
    if (!bone || !rest) continue;
    bone.rotation.set(rest.x + rot[0], rest.y + rot[1], rest.z + rot[2]);
  }
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
}

/**
 * Atualiza animação procedural skeletal em tempo real (idle, walk, run, wave, celebrate, rest).
 */
export function updateSkinnedMeshAnimation(
  mesh: THREE.SkinnedMesh,
  clip: AnimationClipName,
  timeSec: number
): void {
  const handle = mesh.userData?.formaRig as RuntimeRigHandle | undefined;
  if (!handle) return;

  resetRigToRestPose(mesh);
  if (clip === 'rest') return;

  const setOffset = (id: string, rx: number, ry: number, rz: number) => {
    const bone = handle.boneMap.get(id);
    const rest = handle.restRotations.get(id);
    if (!bone || !rest) return;
    bone.rotation.set(rest.x + rx, rest.y + ry, rest.z + rz);
  };

  const hips = handle.boneMap.get('hips');
  const hipsRestPos = handle.restPositions.get('hips');

  if (clip === 'idle') {
    const breath = Math.sin(timeSec * 2.2);
    setOffset('spine', breath * 0.03, 0, 0);
    setOffset('chest', breath * 0.04, Math.sin(timeSec * 1.1) * 0.03, 0);
    setOffset('head', -breath * 0.03, Math.sin(timeSec * 0.9) * 0.06, 0);
    setOffset('arm_l', 0, 0, -0.06 - breath * 0.03);
    setOffset('arm_r', 0, 0, 0.06 + breath * 0.03);
    setOffset('tail', 0, Math.sin(timeSec * 3.0) * 0.25, 0);
  } else if (clip === 'walk') {
    const s = Math.sin(timeSec * 6.5);
    const c = Math.cos(timeSec * 6.5);
    if (hips && hipsRestPos) hips.position.y = hipsRestPos.y + Math.abs(c) * 0.03;
    setOffset('hips', 0, s * 0.06, 0);
    setOffset('chest', 0.04, -s * 0.08, 0);
    setOffset('leg_l', s * 0.45, 0, 0);
    setOffset('shin_l', Math.max(0, -c) * 0.35, 0, 0);
    setOffset('leg_r', -s * 0.45, 0, 0);
    setOffset('shin_r', Math.max(0, c) * 0.35, 0, 0);
    setOffset('arm_l', -s * 0.38, 0, -0.05);
    setOffset('arm_r', s * 0.38, 0, 0.05);
    // Quadrúpede
    setOffset('leg_fl', s * 0.4, 0, 0);
    setOffset('leg_br', s * 0.4, 0, 0);
    setOffset('leg_fr', -s * 0.4, 0, 0);
    setOffset('leg_bl', -s * 0.4, 0, 0);
    setOffset('tail', 0, s * 0.3, 0);
  } else if (clip === 'run') {
    const s = Math.sin(timeSec * 10.5);
    const c = Math.cos(timeSec * 10.5);
    if (hips && hipsRestPos) hips.position.y = hipsRestPos.y + Math.abs(c) * 0.06;
    setOffset('spine', 0.14, 0, 0);
    setOffset('chest', 0.1, -s * 0.14, 0);
    setOffset('leg_l', s * 0.72, 0, 0);
    setOffset('shin_l', Math.max(0, -c) * 0.65, 0, 0);
    setOffset('leg_r', -s * 0.72, 0, 0);
    setOffset('shin_r', Math.max(0, c) * 0.65, 0, 0);
    setOffset('arm_l', -s * 0.68, 0, -0.1);
    setOffset('forearm_l', -0.45, 0, 0);
    setOffset('arm_r', s * 0.68, 0, 0.1);
    setOffset('forearm_r', -0.45, 0, 0);
    setOffset('leg_fl', s * 0.65, 0, 0);
    setOffset('leg_fr', s * 0.65, 0, 0);
    setOffset('leg_bl', -s * 0.65, 0, 0);
    setOffset('leg_br', -s * 0.65, 0, 0);
  } else if (clip === 'wave') {
    const w = Math.sin(timeSec * 7.5);
    setOffset('chest', 0, -0.1, 0);
    setOffset('head', 0, 0.1, 0.05);
    setOffset('arm_r', -0.25, 0, 2.2 + w * 0.25);
    setOffset('forearm_r', 0, 0, 0.4 + w * 0.35);
    setOffset('tail', 0, w * 0.45, 0);
  } else if (clip === 'celebrate') {
    const b = Math.abs(Math.sin(timeSec * 6.0));
    if (hips && hipsRestPos) hips.position.y = hipsRestPos.y + b * 0.12;
    setOffset('arm_l', -0.1, 0, -2.4 - b * 0.2);
    setOffset('arm_r', -0.1, 0, 2.4 + b * 0.2);
    setOffset('head', -0.12 * b, 0, 0);
  }

  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
}

/**
 * Avalia a posição deformada real de um vértice pelo SkinnedMesh (para validação/diagnóstico).
 */
export function evaluateSkinnedVertexPosition(mesh: THREE.SkinnedMesh, vertexIndex: number): THREE.Vector3 {
  const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const target = new THREE.Vector3().fromBufferAttribute(pos, vertexIndex);
  mesh.applyBoneTransform(vertexIndex, target);
  return target;
}
