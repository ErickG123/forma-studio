import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createRigPreset,
  validateRigData,
  computeAutoSkinWeights,
  buildSkinnedMeshFromRig,
  applyRigPose,
  resetRigToRestPose,
  updateSkinnedMeshAnimation,
  evaluateSkinnedVertexPosition,
} from '../../src/engine/rigging/rigOps.ts';

test('REL-02: Presets humanoid e quadruped geram hierarquias válidas e pesos normalizados', () => {
  const geo = new THREE.CapsuleGeometry(0.45, 1.1, 8, 16);
  const humanoid = createRigPreset('humanoid', geo);
  const quad = createRigPreset('quadruped', geo);

  assert.ok(humanoid.bones.length >= 10);
  assert.ok(quad.bones.length >= 8);
  assert.equal(validateRigData(humanoid, geo.getAttribute('position').count).ok, true);
  assert.equal(validateRigData(quad, geo.getAttribute('position').count).ok, true);

  // Soma dos pesos de cada vértice == 1
  for (let i = 0; i < humanoid.skinWeights.length; i += 4) {
    const sum =
      humanoid.skinWeights[i] +
      humanoid.skinWeights[i + 1] +
      humanoid.skinWeights[i + 2] +
      humanoid.skinWeights[i + 3];
    assert.ok(Math.abs(sum - 1) < 1e-4, `Soma dos pesos deve ser 1, recebido ${sum}`);
  }
});

test('REL-02: validateRigData rejeita ciclos, índices fora da faixa e pesos não normalizados', () => {
  const cyclic = {
    version: 1,
    preset: 'humanoid',
    bones: [
      { id: 'a', name: 'A', parentId: 'b', position: [0, 0, 0], rotation: [0, 0, 0] },
      { id: 'b', name: 'B', parentId: 'a', position: [0, 1, 0], rotation: [0, 0, 0] },
    ],
  };
  assert.equal(validateRigData(cyclic).ok, false);

  const badWeights = {
    version: 1,
    preset: 'humanoid',
    bones: [{ id: 'hips', name: 'Hips', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0] }],
    skinIndices: [5, 0, 0, 0],
    skinWeights: [0.3, 0, 0, 0],
  };
  assert.equal(validateRigData(badWeights, 1).ok, false);
});

test('REL-02: SkinnedMesh deforma vértices de verdade em pose e animações (idle, walk, run, wave)', () => {
  const geo = new THREE.CapsuleGeometry(0.4, 1.2, 8, 16);
  const rig = createRigPreset('humanoid', geo);
  const mat = new THREE.MeshStandardMaterial({ color: '#38bdf8' });
  const skinned = buildSkinnedMeshFromRig(geo, mat, rig);

  const posAttr = skinned.geometry.getAttribute('position');
  // Pega um vértice alto (cabeça/ombro) para medir deformação
  let topVertexIdx = 0;
  let maxY = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    if (posAttr.getY(i) > maxY) {
      maxY = posAttr.getY(i);
      topVertexIdx = i;
    }
  }

  resetRigToRestPose(skinned);
  const restPos = evaluateSkinnedVertexPosition(skinned, topVertexIdx);

  // Aplica pose inclinando coluna e cabeça
  applyRigPose(skinned, { spine: [0.45, 0, 0], chest: [0.35, 0, 0], head: [0.25, 0, 0] });
  const posedPos = evaluateSkinnedVertexPosition(skinned, topVertexIdx);
  assert.ok(restPos.distanceTo(posedPos) > 0.15, 'Pose deve deformar efetivamente o vértice do SkinnedMesh');

  // Restaura rest pose e verifica retorno
  resetRigToRestPose(skinned);
  const restoredPos = evaluateSkinnedVertexPosition(skinned, topVertexIdx);
  assert.ok(restPos.distanceTo(restoredPos) < 1e-4, 'Rest pose deve restaurar posição original');

  // Animação walk em dois instantes produz deformações distintas na perna esquerda (x < -0.2, y < -0.2)
  let legVertexIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const score = -posAttr.getX(i) * 2 - posAttr.getY(i);
    if (score > bestScore) {
      bestScore = score;
      legVertexIdx = i;
    }
  }
  updateSkinnedMeshAnimation(skinned, 'walk', 0.25);
  const walkA = evaluateSkinnedVertexPosition(skinned, legVertexIdx);
  updateSkinnedMeshAnimation(skinned, 'walk', 0.65);
  const walkB = evaluateSkinnedVertexPosition(skinned, legVertexIdx);
  assert.ok(walkA.distanceTo(walkB) > 0.03, `Animação walk deve mover membros ao longo do tempo (dist=${walkA.distanceTo(walkB)})`);
});

test('REL-02: Todos os clipes (idle, walk, run, wave, celebrate, rest) executam sem NaN e recompute de pesos funciona', () => {
  const geo = new THREE.CapsuleGeometry(0.4, 1.2, 6, 12);
  const rig = createRigPreset('quadruped', geo);
  const mat = new THREE.MeshStandardMaterial({ color: '#38bdf8' });
  const skinned = buildSkinnedMeshFromRig(geo, mat, rig);

  for (const clip of ['idle', 'walk', 'run', 'wave', 'celebrate', 'rest']) {
    updateSkinnedMeshAnimation(skinned, clip, 0.45);
    const v = evaluateSkinnedVertexPosition(skinned, 0);
    assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `Clip ${clip} gerou NaN`);
  }

  const weights = computeAutoSkinWeights(geo, rig.bones);
  assert.equal(weights.skinIndices.length, geo.getAttribute('position').count * 4);
});
