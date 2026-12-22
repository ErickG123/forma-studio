import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applySculptBrush,
  captureGrabSnapshot,
  applyGrabOffset,
  clearGeometryMask,
  invertGeometryMask,
  simplifyGeometry,
  diagnoseGeometry,
} from '../src/engine/sculpt/sculptOps.ts';

function baseSettings(overrides = {}) {
  return {
    brush: 'draw',
    radius: 0.35,
    strength: 0.5,
    falloff: 'smooth',
    spacing: 0.2,
    invert: false,
    frontFacesOnly: false,
    usePressure: false,
    symmetry: { x: false, y: false, z: false },
    ...overrides,
  };
}

function measureMovedVertices(before, after) {
  let count = 0;
  let maxDisp = 0;
  for (let i = 0; i < before.length; i += 3) {
    const d = Math.hypot(after[i] - before[i], after[i + 1] - before[i + 1], after[i + 2] - before[i + 2]);
    if (d > 1e-5) {
      count += 1;
      if (d > maxDisp) maxDisp = d;
    }
  }
  return { count, maxDisp };
}

test('Escultura: Draw adiciona volume local, Subtract remove, e vértices distantes permanecem intactos', () => {
  const geom = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  geom.computeVertexNormals();
  const initial = new Float32Array(geom.getAttribute('position').array);

  const hitPoint = new THREE.Vector3(0, 0, 1);
  const hitNormal = new THREE.Vector3(0, 0, 1);

  applySculptBrush(geom, { point: hitPoint, normal: hitNormal }, baseSettings({ brush: 'draw', radius: 0.4, strength: 0.6 }));
  const afterDraw = new Float32Array(geom.getAttribute('position').array);

  // Ponto próximo (+Z) cresceu para fora; ponto oposto (-Z) não mexeu
  let maxZBefore = -Infinity;
  let maxZAfter = -Infinity;
  let minZBefore = Infinity;
  let minZAfter = Infinity;
  for (let i = 0; i < initial.length; i += 3) {
    if (initial[i + 2] > maxZBefore) maxZBefore = initial[i + 2];
    if (afterDraw[i + 2] > maxZAfter) maxZAfter = afterDraw[i + 2];
    if (initial[i + 2] < minZBefore) minZBefore = initial[i + 2];
    if (afterDraw[i + 2] < minZAfter) minZAfter = afterDraw[i + 2];
  }
  assert.ok(maxZAfter > maxZBefore + 0.01, 'Draw deve aumentar volume em +Z');
  assert.equal(minZAfter, minZBefore, 'Vértices distantes em -Z não devem ser alterados');

  // Subtract na mesma região reduz o volume
  applySculptBrush(geom, { point: hitPoint, normal: hitNormal }, baseSettings({ brush: 'subtract', radius: 0.4, strength: 0.6 }));
  const afterSub = new Float32Array(geom.getAttribute('position').array);
  let maxZSub = -Infinity;
  for (let i = 0; i < afterSub.length; i += 3) {
    if (afterSub[i + 2] > maxZSub) maxZSub = afterSub[i + 2];
  }
  assert.ok(maxZSub < maxZAfter - 0.01, 'Subtract deve reduzir volume localmente');
});

test('Escultura: Raio controla quantidade de vértices afetados e Força controla deslocamento', () => {
  const gSmallR = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  const gLargeR = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  const init = new Float32Array(gSmallR.getAttribute('position').array);

  applySculptBrush(gSmallR, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, baseSettings({ radius: 0.25, strength: 0.5 }));
  applySculptBrush(gLargeR, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, baseSettings({ radius: 0.75, strength: 0.5 }));

  const mSmall = measureMovedVertices(init, gSmallR.getAttribute('position').array);
  const mLarge = measureMovedVertices(init, gLargeR.getAttribute('position').array);
  assert.ok(mLarge.count > mSmall.count, 'Raio maior deve afetar mais vértices');

  const gLowF = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  const gHighF = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  applySculptBrush(gLowF, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, baseSettings({ radius: 0.4, strength: 0.2 }));
  applySculptBrush(gHighF, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, baseSettings({ radius: 0.4, strength: 0.85 }));

  const mLow = measureMovedVertices(init, gLowF.getAttribute('position').array);
  const mHigh = measureMovedVertices(init, gHighF.getAttribute('position').array);
  assert.ok(mHigh.maxDisp > mLow.maxDisp * 2, 'Força maior deve deslocar mais com o mesmo raio');
});

test('Escultura: Simetria X espelha bochecha esquerda e direita e preserva costura central', () => {
  const geom = new THREE.SphereGeometry(1, 24, 18).toNonIndexed();
  geom.computeVertexNormals();
  const init = new Float32Array(geom.getAttribute('position').array);

  // Esculpe no lado direito (+X) com simetria X ligada
  const hit = new THREE.Vector3(0.7, 0, 0.7).normalize();
  applySculptBrush(
    geom,
    { point: hit, normal: hit.clone() },
    baseSettings({ brush: 'draw', radius: 0.4, strength: 0.6, symmetry: { x: true, y: false, z: false } })
  );

  const after = geom.getAttribute('position').array;
  let movedPosX = 0;
  let movedNegX = 0;
  for (let i = 0; i < init.length; i += 3) {
    const d = Math.hypot(after[i] - init[i], after[i + 1] - init[i + 1], after[i + 2] - init[i + 2]);
    if (d > 1e-4) {
      if (init[i] > 0.1) movedPosX += 1;
      if (init[i] < -0.1) movedNegX += 1;
    }
    // Costura X=0 não deve sair do plano X=0
    if (Math.abs(init[i]) < 1e-4) {
      assert.ok(Math.abs(after[i]) < 1e-4, 'Vértice da costura central deve permanecer em X=0');
    }
  }
  assert.ok(movedPosX > 0 && movedNegX > 0, 'Ambos os lados (+X e -X) devem ser esculpidos simetricamente');
});

test('Escultura: Mask protege vértices, Grab reflete deslocamento, Simplificação e Diagnóstico funcionam', () => {
  const geom = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  geom.computeVertexNormals();

  // Pinta máscara na frente (+Z)
  applySculptBrush(geom, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, baseSettings({ brush: 'mask', radius: 0.8, strength: 1 }));
  // Pinta novamente para saturar máscara no centro
  applySculptBrush(geom, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, baseSettings({ brush: 'mask', radius: 0.8, strength: 1 }));
  const beforeMaskedDraw = new Float32Array(geom.getAttribute('position').array);

  applySculptBrush(geom, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, baseSettings({ brush: 'draw', radius: 0.3, strength: 0.8 }));
  const afterMaskedDraw = geom.getAttribute('position').array;
  const maskedMoved = measureMovedVertices(beforeMaskedDraw, afterMaskedDraw);
  assert.ok(maskedMoved.maxDisp < 0.005, 'Máscara deve proteger vértices no centro contra Draw');

  // Inverter e limpar máscara
  const inverted = invertGeometryMask(geom);
  const cleared = clearGeometryMask(inverted);
  assert.equal(cleared.getAttribute('mask').getX(0), 0);

  // Grab com simetria X
  const gGrab = new THREE.SphereGeometry(1, 16, 12).toNonIndexed();
  const snap = captureGrabSnapshot(gGrab, new THREE.Vector3(0.8, 0, 0.5), baseSettings({ brush: 'grab', radius: 0.5, symmetry: { x: true, y: false, z: false } }));
  applyGrabOffset(gGrab, snap, new THREE.Vector3(0.2, 0.1, 0));
  const diag = diagnoseGeometry(gGrab);
  assert.equal(diag.hasInvalidValues, false);
  assert.ok(diag.triangles > 0);

  // Simplificação reduz triângulos mantendo geometria válida
  const simplified = simplifyGeometry(gGrab, 0.25);
  const diagSimp = diagnoseGeometry(simplified);
  assert.ok(diagSimp.triangles < diag.triangles, 'Simplificar deve reduzir contagem de triângulos');
  assert.equal(diagSimp.hasInvalidValues, false);
});
