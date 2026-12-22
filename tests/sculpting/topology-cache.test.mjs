import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applySculptBrush,
  bumpTopologyRevision,
  invalidateTopologyCache,
  getTopologyCacheDiagnostics,
  simplifyGeometry,
} from '../../src/engine/sculpt/sculptOps.ts';
import { subdivideGeometry } from '../../src/engine/geometry/meshOps.ts';

const DRAW_SETTINGS = {
  brush: 'draw',
  radius: 0.45,
  strength: 0.4,
  falloff: 'smooth',
  spacing: 0.2,
  invert: false,
  frontFacesOnly: false,
  usePressure: false,
  symmetry: { x: false, y: false, z: false },
};

test('REL-01: Cache de topologia soldada reutiliza entre strokes e invalida em mudança de buffer/revisão/topologia', () => {
  const geo = new THREE.SphereGeometry(0.8, 12, 10).toNonIndexed();
  const sample = { point: new THREE.Vector3(0, 0, 0.8), normal: new THREE.Vector3(0, 0, 1) };

  const before = getTopologyCacheDiagnostics(geo);
  assert.equal(before.cached, false);

  // 1º stroke constrói o cache
  applySculptBrush(geo, sample, DRAW_SETTINGS);
  const afterFirst = getTopologyCacheDiagnostics(geo);
  assert.equal(afterFirst.cached, true);
  const rebuilds1 = afterFirst.totalRebuilds;

  // 2º stroke na mesma geometria DEVE reutilizar cache sem rebuild
  applySculptBrush(geo, sample, DRAW_SETTINGS);
  const afterSecond = getTopologyCacheDiagnostics(geo);
  assert.equal(afterSecond.totalRebuilds, rebuilds1, 'Stroke consecutivo não deve reconstruir topologia');

  // Substituição do array de posições (mesmo count!) DEVE invalidar e reconstruir
  const oldPos = geo.getAttribute('position');
  const clonedArr = new Float32Array(oldPos.array);
  geo.setAttribute('position', new THREE.BufferAttribute(clonedArr, 3));
  applySculptBrush(geo, sample, DRAW_SETTINGS);
  const afterSwap = getTopologyCacheDiagnostics(geo);
  assert.equal(afterSwap.totalRebuilds, rebuilds1 + 1, 'Troca de Float32Array deve invalidar cache mesmo com mesmo count');

  // bumpTopologyRevision DEVE invalidar
  const rev = bumpTopologyRevision(geo);
  assert.equal(rev, 1);
  assert.equal(getTopologyCacheDiagnostics(geo).cached, false);
  applySculptBrush(geo, sample, DRAW_SETTINGS);
  const afterBump = getTopologyCacheDiagnostics(geo);
  assert.equal(afterBump.totalRebuilds, rebuilds1 + 2);

  // invalidateTopologyCache DEVE remover do WeakMap
  invalidateTopologyCache(geo);
  assert.equal(getTopologyCacheDiagnostics(geo).cached, false);

  // Subdivisão e simplificação geram nova instância independente sem herdar cache obsoleto
  const sub = subdivideGeometry(geo);
  assert.equal(getTopologyCacheDiagnostics(sub).cached, false);
  applySculptBrush(sub, sample, DRAW_SETTINGS);
  assert.equal(getTopologyCacheDiagnostics(sub).cached, true);

  const simp = simplifyGeometry(sub, 0.12);
  assert.equal(getTopologyCacheDiagnostics(simp).cached, false);
  applySculptBrush(simp, sample, DRAW_SETTINGS);
  assert.equal(getTopologyCacheDiagnostics(simp).cached, true);
});
