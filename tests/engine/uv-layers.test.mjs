import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ensureGeometryUVs,
  createUVPaintDocument,
  createUVLayer,
  paintStrokeOnLayer,
  fillLayerGradient,
  compositeLayersToRGBA,
  mergeLayerDown,
  reorderLayers,
} from '../../src/engine/painting/uvPaintLayers.ts';

function readPixel(rgba, res, u, v) {
  const x = Math.round(u * (res - 1));
  const y = Math.round((1 - v) * (res - 1));
  const i = (y * res + x) * 4;
  return [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]];
}

test('REL-04: ensureGeometryUVs gera coordenadas UV válidas [0..1] para geometrias sem UV', () => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.deleteAttribute('uv');
  assert.equal(g.getAttribute('uv'), undefined);

  ensureGeometryUVs(g);
  const uv = g.getAttribute('uv');
  assert.ok(uv);
  assert.equal(uv.count, g.getAttribute('position').count);
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    assert.ok(Number.isFinite(u) && u >= 0 && u <= 1);
    assert.ok(Number.isFinite(v) && v >= 0 && v <= 1);
  }
});

test('REL-04: Pilha de camadas UV — pintar, ocultar, opacidade, reordenar, mesclar, gradiente e borracha', () => {
  let doc = createUVPaintDocument(64);
  const layer1 = doc.layers[0];
  const layer2 = createUVLayer('layer-top', 'Detalhes', 64);
  doc.layers.push(layer2);

  // Pinta vermelho no centro da camada 1
  const painted1 = paintStrokeOnLayer(layer1, 0.5, 0.5, {
    colorHex: '#ff0000',
    radiusPx: 10,
    strength: 1,
    softness: 0,
  });
  assert.equal(painted1, true);

  // Pinta azul no centro da camada 2 (acima da 1)
  paintStrokeOnLayer(layer2, 0.5, 0.5, {
    colorHex: '#0000ff',
    radiusPx: 10,
    strength: 1,
    softness: 0,
  });

  // Composto com ambas visíveis: centro deve ser azul
  let comp = compositeLayersToRGBA(doc, '#ffffff');
  let px = readPixel(comp, 64, 0.5, 0.5);
  assert.ok(px[2] > 240 && px[0] < 15, `Esperado azul no topo, recebido [${px}]`);

  // Ocultar camada superior revela vermelho da camada inferior
  layer2.visible = false;
  comp = compositeLayersToRGBA(doc, '#ffffff');
  px = readPixel(comp, 64, 0.5, 0.5);
  assert.ok(px[0] > 240 && px[2] < 15, `Esperado vermelho com camada 2 oculta, recebido [${px}]`);

  // Reativar camada superior com opacidade 0.5 -> mistura roxa (~128, 0, 128)
  layer2.visible = true;
  layer2.opacity = 0.5;
  comp = compositeLayersToRGBA(doc, '#ffffff');
  px = readPixel(comp, 64, 0.5, 0.5);
  assert.ok(px[0] > 100 && px[2] > 100, `Esperado mistura roxa em opacidade 0.5, recebido [${px}]`);

  // Reordenar (colocar vermelha por cima) -> volta a ser vermelho
  doc = reorderLayers(doc, 0, 1);
  comp = compositeLayersToRGBA(doc, '#ffffff');
  px = readPixel(comp, 64, 0.5, 0.5);
  assert.ok(px[0] > 240 && px[2] < 15, `Esperado vermelho após reordenar para topo, recebido [${px}]`);

  // Mesclar para baixo reduz 2 camadas para 1 preservando aparência
  doc = mergeLayerDown(doc, 1);
  assert.equal(doc.layers.length, 1);
  comp = compositeLayersToRGBA(doc, '#ffffff');
  px = readPixel(comp, 64, 0.5, 0.5);
  assert.ok(px[0] > 240, 'Mesclagem deve preservar cor vermelha no centro');

  // Borracha remove tinta e revela cor base branca
  paintStrokeOnLayer(doc.layers[0], 0.5, 0.5, {
    colorHex: '#000000',
    radiusPx: 10,
    strength: 1,
    softness: 0,
    erase: true,
  });
  comp = compositeLayersToRGBA(doc, '#ffffff');
  px = readPixel(comp, 64, 0.5, 0.5);
  assert.ok(px[0] > 240 && px[1] > 240 && px[2] > 240, `Esperado branco após borracha, recebido [${px}]`);

  // Gradiente preenche topo verde e base azul
  fillLayerGradient(doc.layers[0], '#00ff00', '#0000ff');
  comp = compositeLayersToRGBA(doc, '#ffffff');
  const topPx = readPixel(comp, 64, 0.5, 1.0);
  const botPx = readPixel(comp, 64, 0.5, 0.0);
  assert.ok(topPx[1] > 240 && botPx[2] > 240, 'Gradiente deve transicionar de verde (topo) para azul (base)');
});
