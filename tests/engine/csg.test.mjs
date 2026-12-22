import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  performCsgBoolean,
  computeMeshSignedVolume,
  applyModifierStack,
} from '../../src/engine/geometry/csgOps.ts';

test('REL-03: Booleanas CSG (Union, Difference, Intersection) produzem volumes exatos e geometrias válidas', () => {
  const boxA = new THREE.BoxGeometry(1, 1, 1);
  const boxB = new THREE.BoxGeometry(1, 1, 1);
  const matA = new THREE.Matrix4().makeTranslation(0, 0, 0);
  const matB = new THREE.Matrix4().makeTranslation(0.5, 0, 0); // sobreposição de 0.5 x 1 x 1 = 0.5

  const volA = computeMeshSignedVolume(boxA);
  const volB = computeMeshSignedVolume(boxB);
  assert.ok(Math.abs(volA - 1.0) < 1e-3, `Volume A esperado 1.0, obtido ${volA}`);
  assert.ok(Math.abs(volB - 1.0) < 1e-3, `Volume B esperado 1.0, obtido ${volB}`);

  // União: volume esperado 1.5
  const unionGeo = performCsgBoolean(boxA, matA, boxB, matB, 'union');
  const volUnion = computeMeshSignedVolume(unionGeo);
  assert.ok(Math.abs(volUnion - 1.5) < 0.05, `União esperada ~1.5, obtida ${volUnion}`);

  // Diferença (A - B): volume esperado 0.5
  const diffGeo = performCsgBoolean(boxA, matA, boxB, matB, 'difference');
  const volDiff = computeMeshSignedVolume(diffGeo);
  assert.ok(Math.abs(volDiff - 0.5) < 0.05, `Diferença esperada ~0.5, obtida ${volDiff}`);

  // Interseção (A ∩ B): volume esperado 0.5
  const interGeo = performCsgBoolean(boxA, matA, boxB, matB, 'intersection');
  const volInter = computeMeshSignedVolume(interGeo);
  assert.ok(Math.abs(volInter - 0.5) < 0.05, `Interseção esperada ~0.5, obtida ${volInter}`);

  // Sem NaN em nenhuma geometria resultante
  for (const g of [unionGeo, diffGeo, interGeo]) {
    const pos = g.getAttribute('position');
    assert.ok(pos.count >= 12);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }
});

test('REL-03: Interseção de objetos disjuntos falha de forma segura sem crashar', () => {
  const boxA = new THREE.BoxGeometry(1, 1, 1);
  const boxB = new THREE.BoxGeometry(1, 1, 1);
  const matA = new THREE.Matrix4().makeTranslation(0, 0, 0);
  const matB = new THREE.Matrix4().makeTranslation(5, 0, 0);

  assert.throws(
    () => performCsgBoolean(boxA, matA, boxB, matB, 'intersection'),
    /geometria vazia/i
  );
});

test('REL-03: Pilha de modificadores não-destrutivos (mirror + subdivide) respeita toggle enabled', () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const baseTris = box.index.count / 3;

  const mods = [
    { id: 'm1', type: 'mirror', enabled: true, axis: 'x' },
    { id: 'm2', type: 'subdivide', enabled: true, levels: 1 },
  ];
  const applied = applyModifierStack(box, mods);
  const appliedTris = applied.getAttribute('position').count / 3;
  assert.equal(appliedTris, baseTris * 4, 'Mirror + Subdivide (1 nível) deve gerar 4x triângulos');

  const disabled = applyModifierStack(box, mods.map((m) => ({ ...m, enabled: false })));
  const disabledTris = disabled.index ? disabled.index.count / 3 : disabled.getAttribute('position').count / 3;
  assert.equal(disabledTris, baseTris, 'Modificadores desativados devem preservar geometria original');
});
