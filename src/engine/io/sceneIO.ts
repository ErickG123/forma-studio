import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SceneData, SceneObjectData } from '@shared/types';
import { DEFAULT_MATERIAL } from '@shared/types';
import { createPrimitiveGeometry, dataToGeometry, geometryToData } from '../geometry/meshOps';
import { applyModifierStack } from '../geometry/csgOps';
import { buildSkinnedMeshFromRig, validateRigData } from '../rigging/rigOps';
import { ensureGeometryUVs } from '../painting/uvPaintLayers';

export const DEFAULT_SCENE: SceneData = {
  version: 1,
  backgroundColor: '#0f172a',
  lightingPreset: 'studio',
  objects: [
    {
      id: 'obj-welcome-box',
      name: 'Cubo Inicial',
      type: 'box',
      position: [0, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      visible: true,
      locked: false,
      material: { ...DEFAULT_MATERIAL, color: '#38bdf8', roughness: 0.4, metalness: 0.15 },
    },
  ],
};

function makeMaterial(obj: SceneObjectData): THREE.MeshStandardMaterial {
  const hasColors = Boolean(obj.material.useVertexColors && obj.customGeometry?.colors?.length);
  return new THREE.MeshStandardMaterial({
    color: hasColors ? new THREE.Color('#ffffff') : new THREE.Color(obj.material.color || '#94a3b8'),
    vertexColors: hasColors,
    roughness: obj.material.roughness ?? 0.72,
    metalness: obj.material.metalness ?? 0.05,
    transparent: (obj.material.opacity ?? 1) < 1,
    opacity: obj.material.opacity ?? 1,
    emissive: new THREE.Color(obj.material.emissive || '#000000'),
    flatShading: Boolean(obj.material.flatShading),
  });
}

export function buildThreeGroupFromScene(sceneData: SceneData): THREE.Group {
  const root = new THREE.Group();
  root.name = 'FormaSceneRoot';
  for (const obj of sceneData.objects) {
    if (obj.type === 'group') continue;
    const baseGeom = obj.customGeometry ? dataToGeometry(obj.customGeometry) : createPrimitiveGeometry(obj.type);
    const geom = obj.modifiers?.some((m) => m.enabled) ? applyModifierStack(baseGeom, obj.modifiers) : baseGeom;
    if (geom !== baseGeom) baseGeom.dispose();
    ensureGeometryUVs(geom);
    const mat = makeMaterial(obj);
    let mesh: THREE.Mesh;
    if (obj.rig && validateRigData(obj.rig).ok) {
      mesh = buildSkinnedMeshFromRig(geom, mat, obj.rig);
      geom.dispose();
    } else {
      mesh = new THREE.Mesh(geom, mat);
    }
    mesh.name = obj.name;
    mesh.userData.objectId = obj.id;
    mesh.visible = obj.visible;
    mesh.position.set(...obj.position);
    mesh.rotation.set(...obj.rotation);
    mesh.scale.set(...obj.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportSceneAsJSON(sceneData: SceneData, filename = 'projeto-forma.json') {
  const blob = new Blob([JSON.stringify(sceneData, null, 2)], { type: 'application/json' });
  triggerDownload(blob, filename);
}

export async function exportSceneAsGLTF(sceneData: SceneData, binary = true, baseName = 'modelo-forma') {
  const group = buildThreeGroupFromScene(sceneData);
  const exporter = new GLTFExporter();
  return new Promise<void>((resolve, reject) => {
    exporter.parse(
      group,
      (result) => {
        // Libera recursos temporários
        group.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
            else child.material.dispose();
          }
        });
        if (binary && result instanceof ArrayBuffer) {
          triggerDownload(new Blob([result], { type: 'model/gltf-binary' }), `${baseName}.glb`);
        } else {
          triggerDownload(
            new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' }),
            `${baseName}.gltf`
          );
        }
        resolve();
      },
      (err) => reject(err instanceof Error ? err : new Error('Falha ao exportar glTF/GLB.')),
      { binary }
    );
  });
}

export async function importSceneFromFile(file: File): Promise<{ objects: SceneObjectData[]; scene?: SceneData }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('O arquivo excede o limite máximo de 12 MB.');
  }

  if (ext === 'json') {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('O arquivo JSON está corrompido ou malformado.');
    }
    const candidate = parsed as SceneData;
    if (!candidate || !Array.isArray(candidate.objects)) {
      throw new Error('Formato JSON inválido: era esperada uma lista de objetos de cena.');
    }
    return { objects: candidate.objects, scene: candidate };
  }

  if (ext === 'glb' || ext === 'gltf') {
    const buffer = await file.arrayBuffer();
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (gltf) => {
          const imported: SceneObjectData[] = [];
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const pos = new THREE.Vector3();
            const quat = new THREE.Quaternion();
            const scale = new THREE.Vector3();
            child.matrixWorld.decompose(pos, quat, scale);
            const euler = new THREE.Euler().setFromQuaternion(quat);

            const geom = child.geometry.clone();
            const stdMat = child.material instanceof THREE.MeshStandardMaterial ? child.material : null;
            imported.push({
              id: `imp-${Math.random().toString(36).slice(2, 10)}`,
              name: child.name || `Malha ${imported.length + 1}`,
              type: 'custom',
              position: [round4(pos.x), round4(pos.y), round4(pos.z)],
              rotation: [round4(euler.x), round4(euler.y), round4(euler.z)],
              scale: [round4(scale.x), round4(scale.y), round4(scale.z)],
              visible: true,
              locked: false,
              material: {
                color: stdMat ? `#${stdMat.color.getHexString()}` : '#94a3b8',
                roughness: stdMat ? stdMat.roughness : 0.5,
                metalness: stdMat ? stdMat.metalness : 0.1,
                opacity: stdMat ? stdMat.opacity : 1,
                emissive: stdMat ? `#${stdMat.emissive.getHexString()}` : '#000000',
              },
              customGeometry: geometryToData(geom),
            });
            geom.dispose();
          });
          if (imported.length === 0) {
            reject(new Error('Nenhuma malha 3D encontrada dentro do arquivo glTF/GLB.'));
            return;
          }
          resolve({ objects: imported });
        },
        () => {
          reject(new Error('Não foi possível ler o arquivo glTF/GLB. Verifique se ele é válido.'));
        }
      );
    });
  }

  throw new Error(`Formato ".${ext || 'desconhecido'}" não suportado. Use .glb, .gltf ou .json.`);
}

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}
