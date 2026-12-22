import * as THREE from 'three';
import type { UVPaintData, UVPaintLayerData } from '@shared/types';

export interface UVLayerBuffer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  width: number;
  height: number;
  pixels: Uint8ClampedArray; // RGBA
}

export interface UVPaintDocument {
  resolution: number;
  activeLayerId: string;
  layers: UVLayerBuffer[];
}

/**
 * Garante que a BufferGeometry possua atributo `uv` válido em [0..1].
 * Caso esteja ausente ou com tamanho incorreto, gera projeção box/triplanar automática
 * baseada na normal dominante de cada triângulo.
 */
export function ensureGeometryUVs(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const existing = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (existing && existing.count === pos.count) {
    let valid = true;
    for (let i = 0; i < existing.count; i++) {
      if (!Number.isFinite(existing.getX(i)) || !Number.isFinite(existing.getY(i))) {
        valid = false;
        break;
      }
    }
    if (valid) return geometry;
  }

  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
  const size = new THREE.Vector3();
  box.getSize(size);
  const sx = Math.max(size.x, 1e-4);
  const sy = Math.max(size.y, 1e-4);
  const sz = Math.max(size.z, 1e-4);

  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  const norm = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = (pos.getX(i) - box.min.x) / sx;
    const y = (pos.getY(i) - box.min.y) / sy;
    const z = (pos.getZ(i) - box.min.z) / sz;
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u: number;
    let v: number;
    if (nx >= ny && nx >= nz) {
      u = z;
      v = y;
    } else if (ny >= nx && ny >= nz) {
      u = x;
      v = z;
    } else {
      u = x;
      v = y;
    }
    uvs[i * 2] = Math.max(0, Math.min(1, u));
    uvs[i * 2 + 1] = Math.max(0, Math.min(1, v));
  }

  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

export function createUVLayer(id: string, name: string, resolution = 256): UVLayerBuffer {
  return {
    id,
    name,
    visible: true,
    opacity: 1,
    width: resolution,
    height: resolution,
    pixels: new Uint8ClampedArray(resolution * resolution * 4),
  };
}

export function createUVPaintDocument(resolution = 256): UVPaintDocument {
  const base = createUVLayer('layer-base', 'Camada Base', resolution);
  return {
    resolution,
    activeLayerId: base.id,
    layers: [base],
  };
}

export function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [255, 255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

/**
 * Aplica uma pincelada circular suave (ou borracha) em uma camada UV na coordenada (u, v) ∈ [0..1].
 */
export function paintStrokeOnLayer(
  layer: UVLayerBuffer,
  u: number,
  v: number,
  options: {
    colorHex: string;
    radiusPx: number;
    strength?: number; // 0..1
    softness?: number; // 0..1
    erase?: boolean;
  }
): boolean {
  const cx = Math.max(0, Math.min(layer.width - 1, u * (layer.width - 1)));
  const cy = Math.max(0, Math.min(layer.height - 1, (1 - v) * (layer.height - 1)));
  const r = Math.max(1, options.radiusPx);
  const strength = Math.max(0.05, Math.min(1, options.strength ?? 0.85));
  const softness = Math.max(0, Math.min(1, options.softness ?? 0.45));
  const [sr, sg, sb] = hexToRgba(options.colorHex);

  const minX = Math.max(0, Math.floor(cx - r));
  const maxX = Math.min(layer.width - 1, Math.ceil(cx + r));
  const minY = Math.max(0, Math.floor(cy - r));
  const maxY = Math.min(layer.height - 1, Math.ceil(cy + r));

  let changed = false;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > r) continue;

      const normDist = dist / r;
      const edgeStart = Math.max(0, 1 - softness);
      const falloff =
        normDist <= edgeStart
          ? 1
          : Math.max(0, 1 - (normDist - edgeStart) / Math.max(1e-4, 1 - edgeStart));
      const alpha = falloff * strength;
      if (alpha <= 1e-4) continue;

      const idx = (y * layer.width + x) * 4;
      if (options.erase) {
        const prevA = layer.pixels[idx + 3];
        const nextA = Math.max(0, Math.round(prevA * (1 - alpha)));
        if (nextA !== prevA) {
          layer.pixels[idx + 3] = nextA;
          changed = true;
        }
      } else {
        const dstA = layer.pixels[idx + 3] / 255;
        const outA = alpha + dstA * (1 - alpha);
        if (outA > 1e-4) {
          layer.pixels[idx] = Math.round((sr * alpha + layer.pixels[idx] * dstA * (1 - alpha)) / outA);
          layer.pixels[idx + 1] = Math.round((sg * alpha + layer.pixels[idx + 1] * dstA * (1 - alpha)) / outA);
          layer.pixels[idx + 2] = Math.round((sb * alpha + layer.pixels[idx + 2] * dstA * (1 - alpha)) / outA);
          layer.pixels[idx + 3] = Math.min(255, Math.round(outA * 255));
          changed = true;
        }
      }
    }
  }
  return changed;
}

/**
 * Preenche uma camada com gradiente vertical entre duas cores.
 */
export function fillLayerGradient(layer: UVLayerBuffer, topHex: string, bottomHex: string): void {
  const [r1, g1, b1] = hexToRgba(topHex);
  const [r2, g2, b2] = hexToRgba(bottomHex);
  for (let y = 0; y < layer.height; y++) {
    const t = layer.height > 1 ? y / (layer.height - 1) : 0;
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    for (let x = 0; x < layer.width; x++) {
      const idx = (y * layer.width + x) * 4;
      layer.pixels[idx] = r;
      layer.pixels[idx + 1] = g;
      layer.pixels[idx + 2] = b;
      layer.pixels[idx + 3] = 255;
    }
  }
}

/**
 * Compõe todas as camadas visíveis (de baixo para cima) sobre a cor base do material.
 */
export function compositeLayersToRGBA(doc: UVPaintDocument, baseColorHex = '#ffffff'): Uint8ClampedArray {
  const len = doc.resolution * doc.resolution * 4;
  const out = new Uint8ClampedArray(len);
  const [br, bg, bb] = hexToRgba(baseColorHex);
  for (let i = 0; i < len; i += 4) {
    out[i] = br;
    out[i + 1] = bg;
    out[i + 2] = bb;
    out[i + 3] = 255;
  }

  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const layerOpacity = Math.max(0, Math.min(1, layer.opacity));
    const px = layer.pixels;
    for (let i = 0; i < len; i += 4) {
      const sa = (px[i + 3] / 255) * layerOpacity;
      if (sa <= 1e-4) continue;
      const invA = 1 - sa;
      out[i] = Math.round(px[i] * sa + out[i] * invA);
      out[i + 1] = Math.round(px[i + 1] * sa + out[i + 1] * invA);
      out[i + 2] = Math.round(px[i + 2] * sa + out[i + 2] * invA);
      out[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Mescla a camada no índice `index` com a camada imediatamente abaixo (`index - 1`).
 */
export function mergeLayerDown(doc: UVPaintDocument, index: number): UVPaintDocument {
  if (index <= 0 || index >= doc.layers.length) return doc;
  const upper = doc.layers[index];
  const lower = doc.layers[index - 1];
  const merged = new Uint8ClampedArray(lower.pixels);
  const op = Math.max(0, Math.min(1, upper.opacity));

  if (upper.visible && op > 0) {
    for (let i = 0; i < merged.length; i += 4) {
      const sa = (upper.pixels[i + 3] / 255) * op;
      if (sa <= 1e-4) continue;
      const da = merged[i + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA > 1e-4) {
        merged[i] = Math.round((upper.pixels[i] * sa + merged[i] * da * (1 - sa)) / outA);
        merged[i + 1] = Math.round((upper.pixels[i + 1] * sa + merged[i + 1] * da * (1 - sa)) / outA);
        merged[i + 2] = Math.round((upper.pixels[i + 2] * sa + merged[i + 2] * da * (1 - sa)) / outA);
        merged[i + 3] = Math.min(255, Math.round(outA * 255));
      }
    }
  }

  const nextLayers = doc.layers.slice();
  nextLayers[index - 1] = { ...lower, pixels: merged };
  nextLayers.splice(index, 1);
  return {
    ...doc,
    activeLayerId: nextLayers[index - 1].id,
    layers: nextLayers,
  };
}

/**
 * Reordena camadas movendo `fromIndex` para `toIndex`.
 */
export function reorderLayers(doc: UVPaintDocument, fromIndex: number, toIndex: number): UVPaintDocument {
  if (
    fromIndex < 0 ||
    fromIndex >= doc.layers.length ||
    toIndex < 0 ||
    toIndex >= doc.layers.length ||
    fromIndex === toIndex
  ) {
    return doc;
  }
  const next = doc.layers.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return { ...doc, layers: next };
}

/**
 * Serializa um UVPaintDocument (navegador) para UVPaintData com PNG data URLs por camada.
 */
export function serializeUVPaintDocument(doc: UVPaintDocument): UVPaintData {
  const layers: UVPaintLayerData[] = doc.layers.map((l) => {
    let dataUrl = '';
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = l.width;
      canvas.height = l.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imgData = new ImageData(new Uint8ClampedArray(l.pixels), l.width, l.height);
        ctx.putImageData(imgData, 0, 0);
        dataUrl = canvas.toDataURL('image/png');
      }
    }
    return {
      id: l.id,
      name: l.name,
      visible: l.visible,
      opacity: l.opacity,
      dataUrl,
    };
  });
  return {
    version: 1,
    resolution: doc.resolution,
    activeLayerId: doc.activeLayerId,
    layers,
  };
}

/**
 * Desserializa UVPaintData (PNG data URLs) de volta para UVPaintDocument editável no navegador.
 */
export async function deserializeUVPaintData(data: UVPaintData): Promise<UVPaintDocument> {
  const res = data.resolution || 256;
  const layers: UVLayerBuffer[] = [];

  for (const item of data.layers) {
    const buf = createUVLayer(item.id, item.name, res);
    buf.visible = item.visible;
    buf.opacity = item.opacity;
    if (item.dataUrl && typeof document !== 'undefined' && typeof Image !== 'undefined') {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = res;
          canvas.height = res;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, res, res);
            buf.pixels = new Uint8ClampedArray(ctx.getImageData(0, 0, res, res).data);
          }
          resolve();
        };
        img.onerror = () => resolve();
        img.src = item.dataUrl;
      });
    }
    layers.push(buf);
  }

  return {
    resolution: res,
    activeLayerId: data.activeLayerId || layers[0]?.id || 'layer-base',
    layers: layers.length > 0 ? layers : [createUVLayer('layer-base', 'Camada Base', res)],
  };
}

/**
 * Constrói (ou atualiza) um THREE.CanvasTexture a partir do UVPaintDocument composto.
 */
export function buildCanvasTextureFromDocument(
  doc: UVPaintDocument,
  baseColorHex = '#ffffff'
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const rgba = compositeLayersToRGBA(doc, baseColorHex);
  const canvas = document.createElement('canvas');
  canvas.width = doc.resolution;
  canvas.height = doc.resolution;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), doc.resolution, doc.resolution), 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
