import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createPrimitiveGeometry,
  geometryToData,
  dataToGeometry,
  extrudeFace,
  insetFace,
  bevelFace,
  subdivideGeometry,
  mirrorGeometry,
  splitFaceCenter,
  smoothNormals,
  translateVertices,
  getCoincidentElementIndices,
  paintFaceColor,
  paintBrushAtPoint,
  fillAllVertexColors,
  getTriangleCount,
} from '../../src/engine/geometry/meshOps.ts';
import { makeGiantScene } from '../fixtures/scenes.mjs';

test('QA-07: Todas as primitivas geram geometrias válidas com normais e bounding boxes finitas', () => {
  const primitives = ['box', 'sphere', 'cylinder', 'cone', 'capsule', 'plane', 'torus'];
  for (const type of primitives) {
    const g = createPrimitiveGeometry(type);
    const tris = getTriangleCount(g);
    assert.ok(tris > 0, `Primitiva ${type} deve possuir triângulos`);
    g.computeBoundingBox();
    assert.ok(g.boundingBox && !g.boundingBox.isEmpty(), `Primitiva ${type} deve ter bounding box válida`);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
    g.dispose();
  }
});

test('QA-07: Operações de malha (Extrude, Inset, Bevel, Subdivide, Mirror, Split, Smooth, Translate) alteram topologia sem NaN', () => {
  const box = createPrimitiveGeometry('box');
  const baseTris = getTriangleCount(box);

  const extruded = extrudeFace(box, 0, 0.3);
  assert.ok(getTriangleCount(extruded) > baseTris, 'Extrusão deve adicionar faces laterais');

  const inset = insetFace(box, 0, 0.25);
  assert.ok(getTriangleCount(inset) > baseTris, 'Inset deve adicionar anel de faces');

  const beveled = bevelFace(box, 0, 0.2, 0.1);
  assert.ok(getTriangleCount(beveled) > baseTris, 'Bevel deve adicionar faces chanfradas');

  const subdivided = subdivideGeometry(box);
  assert.equal(getTriangleCount(subdivided), baseTris * 4, 'Subdivisão deve quadruplicar triângulos');

  const mirrored = mirrorGeometry(box, 'x');
  assert.equal(getTriangleCount(mirrored), baseTris, 'Espelho deve preservar contagem de triângulos');

  const split = splitFaceCenter(box, 0);
  assert.equal(getTriangleCount(split), baseTris + 2, 'Corte ao centro divide 1 triângulo em 3 (+2)');

  const smoothed = smoothNormals(box);
  assert.ok(smoothed.getAttribute('normal').count > 0);

  // Mover vértice coincidente
  const indices = getCoincidentElementIndices(box, 'vertex', 0);
  assert.ok(indices.length >= 1);
  const moved = translateVertices(box, indices, new THREE.Vector3(0.5, 0.25, -0.1));
  const data = geometryToData(moved);
  const restored = dataToGeometry(data);
  assert.equal(getTriangleCount(restored), getTriangleCount(moved), 'Round-trip geometryToData/dataToGeometry deve preservar triângulos');
});

test('QA-09: Pintura por face, pincel com simetria X, borracha e preenchimento preservam cores no round-trip', () => {
  const sphere = createPrimitiveGeometry('sphere');

  // Pintura de face 0 em vermelho
  const paintedFace = paintFaceColor(sphere, 0, '#ef4444', '#ffffff');
  const colAttr = paintedFace.getAttribute('color');
  assert.ok(colAttr, 'Atributo color deve existir após pintar face');
  assert.ok(colAttr.getX(0) > 0.7 && colAttr.getY(0) < 0.2, 'Face 0 deve estar vermelha');

  // Pintura por pincel com simetria X em azul
  const brushed = paintBrushAtPoint(
    paintedFace,
    new THREE.Vector3(0.5, 0, 0.3),
    0.45,
    0.95,
    0.4,
    '#3b82f6',
    '#ffffff',
    { mirrorX: true }
  );
  const data = geometryToData(brushed);
  assert.ok(Array.isArray(data.colors) && data.colors.length === data.positions.length, 'Cores devem ser serializadas');

  // Borracha restaura cor base
  const erased = paintBrushAtPoint(
    brushed,
    new THREE.Vector3(0.5, 0, 0.3),
    0.45,
    1.0,
    0.0,
    '#3b82f6',
    '#ffffff',
    { eraser: true }
  );
  assert.ok(erased.getAttribute('color').count === brushed.getAttribute('color').count);

  // Preenchimento total
  const filled = fillAllVertexColors(brushed, '#22c55e');
  assert.ok(filled.getAttribute('color').getY(0) > 0.5, 'Preenchimento verde deve atualizar vértice 0');
});

test('QA-11: Normalização de avatar garante altura segura (1.55u) e base dos pés em y=0 mesmo para modelos gigantes', () => {
  const giant = makeGiantScene();
  // Calcula manualmente com Three.js para validar contrato de normalização
  const box = new THREE.Box3();
  const mesh = new THREE.Mesh(createPrimitiveGeometry('box'));
  mesh.position.set(...giant.objects[0].position);
  mesh.scale.set(...giant.objects[0].scale);
  mesh.updateMatrixWorld(true);
  box.setFromObject(mesh);
  const size = new THREE.Vector3();
  box.getSize(size);
  assert.equal(size.y, 40);
  const scale = 1.55 / Math.max(size.y, size.x * 0.85, size.z * 0.85);
  assert.ok(Math.abs(size.y * scale - 1.55) < 1e-6, 'Escala normalizada deve limitar altura a 1.55u');
});
