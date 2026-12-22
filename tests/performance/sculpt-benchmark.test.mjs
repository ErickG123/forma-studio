import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { performance } from 'node:perf_hooks';
import { applySculptBrush, simplifyGeometry, diagnoseGeometry } from '../../src/engine/sculpt/sculptOps.ts';
import { subdivideGeometry } from '../../src/engine/geometry/meshOps.ts';

test('QA11-11: Benchmark progressivo de escultura (600 a 38.400 triângulos / ~115k vértices renderizados)', () => {
  const settings = {
    brush: 'draw',
    radius: 0.4,
    strength: 0.45,
    falloff: 'smooth',
    spacing: 0.2,
    invert: false,
    frontFacesOnly: false,
    usePressure: false,
    symmetry: { x: true, y: false, z: false },
  };

  let g = new THREE.SphereGeometry(1, 20, 16).toNonIndexed();
  g.computeVertexNormals();

  const results = [];
  for (let level = 0; level < 4; level++) {
    if (level > 0) g = subdivideGeometry(g, 50000);
    const diag = diagnoseGeometry(g);

    // Warmup do cache de topologia (como ocorre na 1ª amostra do stroke)
    applySculptBrush(
      g,
      { point: new THREE.Vector3(0.4, 0.1, 0.85).normalize(), normal: new THREE.Vector3(0, 0, 1) },
      settings
    );

    const t0 = performance.now();
    for (let s = 0; s < 5; s++) {
      applySculptBrush(
        g,
        { point: new THREE.Vector3(0.4 + s * 0.04, 0.1, 0.85).normalize(), normal: new THREE.Vector3(0, 0, 1) },
        settings
      );
    }
    const avgDrawMs = (performance.now() - t0) / 5;

    const tSmooth0 = performance.now();
    for (let s = 0; s < 3; s++) {
      applySculptBrush(
        g,
        { point: new THREE.Vector3(0.4, 0.1, 0.85).normalize(), normal: new THREE.Vector3(0, 0, 1) },
        { ...settings, brush: 'smooth' }
      );
    }
    const avgSmoothMs = (performance.now() - tSmooth0) / 3;

    results.push({
      level,
      triangles: diag.triangles,
      uniqueVertices: diag.uniqueVertices,
      renderedVertices: diag.vertices,
      avgDrawMs: Math.round(avgDrawMs * 100) / 100,
      avgSmoothMs: Math.round(avgSmoothMs * 100) / 100,
    });

    assert.ok(avgDrawMs < 250, `Draw em ${diag.triangles} tri demorou ${avgDrawMs.toFixed(1)}ms`);
  }

  const tSimp0 = performance.now();
  const simp = simplifyGeometry(g, 0.16);
  const simpMs = Math.round((performance.now() - tSimp0) * 100) / 100;
  assert.ok(diagnoseGeometry(simp).triangles < diagnoseGeometry(g).triangles);

  console.log('[QA11-11 Benchmark Otimizado]', JSON.stringify({ results, simplifyMs: simpMs }));
});
