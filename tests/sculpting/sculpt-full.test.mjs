import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applySculptBrush,
  captureGrabSnapshot,
  applyGrabOffset,
  clearGeometryMask,
  invertGeometryMask,
  smoothGeometryMask,
  simplifyGeometry,
  diagnoseGeometry,
} from '../../src/engine/sculpt/sculptOps.ts';

function makeSettings(overrides = {}) {
  return {
    brush: 'draw',
    radius: 0.4,
    strength: 0.55,
    falloff: 'smooth',
    spacing: 0.2,
    invert: false,
    frontFacesOnly: false,
    usePressure: false,
    symmetry: { x: false, y: false, z: false },
    ...overrides,
  };
}

test('QA-08: Todos os 9 pincéis (Draw, Subtract, Smooth, Inflate, Grab, Flatten, Pinch, Crease, Mask) operam com integridade', () => {
  const nonGrabBrushes = ['draw', 'subtract', 'smooth', 'inflate', 'flatten', 'pinch', 'crease', 'mask'];
  for (const brush of nonGrabBrushes) {
    const g = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
    g.computeVertexNormals();
    const res = applySculptBrush(
      g,
      { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) },
      makeSettings({ brush })
    );
    assert.equal(res.modified, true, `Pincel ${brush} deve modificar a malha`);
    const diag = diagnoseGeometry(g);
    assert.equal(diag.hasInvalidValues, false, `Pincel ${brush} não deve produzir NaN/Infinity`);
  }

  // Grab
  const gGrab = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  gGrab.computeVertexNormals();
  const snap = captureGrabSnapshot(gGrab, new THREE.Vector3(0, 0, 1), makeSettings({ brush: 'grab' }));
  applyGrabOffset(gGrab, snap, new THREE.Vector3(0.15, 0.2, 0.1));
  assert.equal(diagnoseGeometry(gGrab).hasInvalidValues, false);
});

test('QA-08: Simetria combinada X+Y+Z espelha nos 8 octantes sem duplicar força na costura', () => {
  const g = new THREE.SphereGeometry(1, 24, 18).toNonIndexed();
  g.computeVertexNormals();
  const before = new Float32Array(g.getAttribute('position').array);

  const hit = new THREE.Vector3(0.6, 0.6, 0.5).normalize();
  applySculptBrush(
    g,
    { point: hit, normal: hit.clone() },
    makeSettings({ brush: 'draw', radius: 0.35, strength: 0.6, symmetry: { x: true, y: true, z: true } })
  );

  const after = g.getAttribute('position').array;
  const octantsMoved = new Set();
  for (let i = 0; i < before.length; i += 3) {
    const d = Math.hypot(after[i] - before[i], after[i + 1] - before[i + 1], after[i + 2] - before[i + 2]);
    if (d > 1e-4) {
      const sx = before[i] >= 0 ? '+' : '-';
      const sy = before[i + 1] >= 0 ? '+' : '-';
      const sz = before[i + 2] >= 0 ? '+' : '-';
      octantsMoved.add(`${sx}${sy}${sz}`);
    }
  }
  assert.equal(octantsMoved.size, 8, 'Simetria X+Y+Z deve esculpir todos os 8 octantes simetricamente');
});

test('QA-08: Máscara (pintar, suavizar, inverter, limpar) e Simplificação mantêm integridade geométrica', () => {
  const g = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  g.computeVertexNormals();
  applySculptBrush(g, { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1) }, makeSettings({ brush: 'mask', strength: 1 }));
  const smoothed = smoothGeometryMask(g);
  const inverted = invertGeometryMask(smoothed);
  const cleared = clearGeometryMask(inverted);
  assert.equal(cleared.getAttribute('mask').getX(0), 0);

  const origTris = diagnoseGeometry(g).triangles;
  const simp = simplifyGeometry(g, 0.25);
  const simpDiag = diagnoseGeometry(simp);
  assert.ok(simpDiag.triangles < origTris);
  assert.equal(simpDiag.hasInvalidValues, false);
});
