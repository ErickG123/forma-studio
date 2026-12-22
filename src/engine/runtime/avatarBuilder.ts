import * as THREE from 'three';
import type { AnimationClipName, SceneData } from '@shared/types';
import { buildThreeGroupFromScene } from '../io/sceneIO';
import { updateSkinnedMeshAnimation } from '../rigging/rigOps';

export const TARGET_AVATAR_HEIGHT = 1.55;

export function createNameTagSprite(nameLabel: string, statusLabel?: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(11, 15, 23, 0.82)';
    ctx.fillRect(10, 8, 236, 56);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 8, 236, 56);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nameLabel.slice(0, 18), 128, statusLabel ? 26 : 36);

    if (statusLabel) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(statusLabel.slice(0, 22), 128, 48);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.position.y = 2.05;
  sprite.scale.set(2.1, 0.6, 1);
  return sprite;
}

export function buildDefaultAvatarMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.35, 0.55, 6, 12),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.15 })
  );
  body.position.y = 0.65;
  body.castShadow = true;
  g.add(body);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.16, 0.2),
    new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 0.6 })
  );
  visor.position.set(0, 0.92, 0.28);
  g.add(visor);
  return g;
}

/**
 * Converte um snapshot validado de `SceneData` em um avatar jogável normalizado:
 * - Escala uniforme para caber com segurança em TARGET_AVATAR_HEIGHT (1.55u)
 * - Centralizado em X/Z na origem local
 * - Base inferior (pés/apoio) alinhada exatamente em y = 0
 * - Seguro contra modelos vazios, gigantes ou com valores não finitos
 */
export function buildNormalizedAvatarGroup(
  sceneData: SceneData | null | undefined,
  fallbackColor = '#38bdf8',
  targetHeight = TARGET_AVATAR_HEIGHT
): { group: THREE.Group; isCustom: boolean; hasRig: boolean; normalizedScale: number } {
  if (!sceneData || !Array.isArray(sceneData.objects) || sceneData.objects.length === 0) {
    return { group: buildDefaultAvatarMesh(fallbackColor), isCustom: false, hasRig: false, normalizedScale: 1 };
  }

  try {
    const rawGroup = buildThreeGroupFromScene(sceneData);
    rawGroup.updateMatrixWorld(true);
    let hasRig = false;
    rawGroup.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh && child.userData?.formaRig) {
        hasRig = true;
      }
    });

    const box = new THREE.Box3().setFromObject(rawGroup);
    if (box.isEmpty()) {
      disposeThreeGroup(rawGroup);
      return { group: buildDefaultAvatarMesh(fallbackColor), isCustom: false, hasRig: false, normalizedScale: 1 };
    }

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxExtent = Math.max(size.y, size.x * 0.85, size.z * 0.85, 0.05);
    if (!Number.isFinite(maxExtent)) {
      disposeThreeGroup(rawGroup);
      return { group: buildDefaultAvatarMesh(fallbackColor), isCustom: false, hasRig: false, normalizedScale: 1 };
    }

    const scale = targetHeight / maxExtent;
    const wrapper = new THREE.Group();
    wrapper.userData.hasRig = hasRig;
    rawGroup.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    rawGroup.scale.setScalar(scale);
    wrapper.add(rawGroup);

    return { group: wrapper, isCustom: true, hasRig, normalizedScale: Math.round(scale * 1000) / 1000 };
  } catch {
    return { group: buildDefaultAvatarMesh(fallbackColor), isCustom: false, hasRig: false, normalizedScale: 1 };
  }
}

/**
 * Atualiza animações skeletal reais em todos os SkinnedMeshes do avatar.
 * Retorna true se o avatar possui rig articulado ativo; caso contrário mantém fallback rígido seguro.
 */
export function updateAvatarAnimation(
  group: THREE.Object3D,
  clip: AnimationClipName,
  timeSec: number
): boolean {
  let animated = false;
  group.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh && child.userData?.formaRig) {
      updateSkinnedMeshAnimation(child, clip, timeSec);
      animated = true;
    }
  });
  return animated;
}

export function disposeThreeGroup(group: THREE.Object3D) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    } else if (child instanceof THREE.Sprite) {
      child.material.map?.dispose();
      child.material.dispose();
    }
  });
}
