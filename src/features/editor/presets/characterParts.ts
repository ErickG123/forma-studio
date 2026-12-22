import type { SceneObjectData } from '@shared/types';
import { DEFAULT_MATERIAL } from '@shared/types';

function makeId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
}

export type CharacterPresetKind =
  | 'base_character'
  | 'chibi'
  | 'mascot'
  | 'quadruped'
  | 'head'
  | 'torso'
  | 'arm'
  | 'leg'
  | 'eyes'
  | 'hair'
  | 'cape';

export function createCharacterPreset(preset: CharacterPresetKind): SceneObjectData[] {
  if (preset === 'chibi') {
    return [
      {
        id: makeId('chibi-head'),
        name: 'Cabeça Chibi',
        type: 'sphere',
        position: [0, 1.75, 0],
        rotation: [0, 0, 0],
        scale: [0.95, 0.9, 0.9],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#fde68a' },
      },
      {
        id: makeId('chibi-torso'),
        name: 'Tronco Chibi',
        type: 'capsule',
        position: [0, 0.95, 0],
        rotation: [0, 0, 0],
        scale: [0.68, 0.58, 0.58],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#ec4899' },
      },
      {
        id: makeId('chibi-leg-l'),
        name: 'Perna Esq.',
        type: 'capsule',
        position: [-0.2, 0.35, 0],
        rotation: [0, 0, 0],
        scale: [0.28, 0.45, 0.28],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#334155' },
      },
      {
        id: makeId('chibi-leg-r'),
        name: 'Perna Dir.',
        type: 'capsule',
        position: [0.2, 0.35, 0],
        rotation: [0, 0, 0],
        scale: [0.28, 0.45, 0.28],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#334155' },
      },
    ];
  }

  if (preset === 'mascot') {
    return [
      {
        id: makeId('masc-body'),
        name: 'Corpo Mascote',
        type: 'sphere',
        position: [0, 0.9, 0],
        rotation: [0, 0, 0],
        scale: [1.1, 1.0, 1.05],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#38bdf8', roughness: 0.5 },
      },
      {
        id: makeId('masc-ear-l'),
        name: 'Orelha Esq.',
        type: 'cone',
        position: [-0.45, 1.65, 0],
        rotation: [0, 0, 0.35],
        scale: [0.35, 0.65, 0.35],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#0284c7' },
      },
      {
        id: makeId('masc-ear-r'),
        name: 'Orelha Dir.',
        type: 'cone',
        position: [0.45, 1.65, 0],
        rotation: [0, 0, -0.35],
        scale: [0.35, 0.65, 0.35],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#0284c7' },
      },
    ];
  }

  if (preset === 'quadruped') {
    return [
      {
        id: makeId('quad-body'),
        name: 'Corpo Quadrúpede',
        type: 'capsule',
        position: [0, 0.95, 0],
        rotation: [Math.PI / 2, 0, 0],
        scale: [0.85, 1.25, 0.78],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#f59e0b' },
      },
      {
        id: makeId('quad-head'),
        name: 'Cabeça',
        type: 'sphere',
        position: [0, 1.35, 0.95],
        rotation: [0, 0, 0],
        scale: [0.6, 0.55, 0.68],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#fbbf24' },
      },
      {
        id: makeId('quad-fl'),
        name: 'Pata Frente Esq.',
        type: 'capsule',
        position: [-0.35, 0.45, 0.55],
        rotation: [0, 0, 0],
        scale: [0.24, 0.72, 0.24],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#b45309' },
      },
      {
        id: makeId('quad-fr'),
        name: 'Pata Frente Dir.',
        type: 'capsule',
        position: [0.35, 0.45, 0.55],
        rotation: [0, 0, 0],
        scale: [0.24, 0.72, 0.24],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#b45309' },
      },
      {
        id: makeId('quad-bl'),
        name: 'Pata Trás Esq.',
        type: 'capsule',
        position: [-0.35, 0.45, -0.55],
        rotation: [0, 0, 0],
        scale: [0.24, 0.72, 0.24],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#b45309' },
      },
      {
        id: makeId('quad-br'),
        name: 'Pata Trás Dir.',
        type: 'capsule',
        position: [0.35, 0.45, -0.55],
        rotation: [0, 0, 0],
        scale: [0.24, 0.72, 0.24],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#b45309' },
      },
    ];
  }

  if (preset === 'base_character') {
    return [
      {
        id: makeId('chr-torso'),
        name: 'Tronco',
        type: 'capsule',
        position: [0, 1.35, 0],
        rotation: [0, 0, 0],
        scale: [0.95, 0.9, 0.72],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#38bdf8', roughness: 0.65, metalness: 0.1 },
      },
      {
        id: makeId('chr-head'),
        name: 'Cabeça',
        type: 'sphere',
        position: [0, 2.3, 0],
        rotation: [0, 0, 0],
        scale: [0.68, 0.7, 0.68],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#fcd34d', roughness: 0.72, metalness: 0.02 },
      },
      {
        id: makeId('chr-arm-l'),
        name: 'Braço Esq.',
        type: 'capsule',
        position: [-0.66, 1.38, 0],
        rotation: [0, 0, 0.18],
        scale: [0.35, 0.78, 0.35],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#60a5fa', roughness: 0.65, metalness: 0.1 },
      },
      {
        id: makeId('chr-arm-r'),
        name: 'Braço Dir.',
        type: 'capsule',
        position: [0.66, 1.38, 0],
        rotation: [0, 0, -0.18],
        scale: [0.35, 0.78, 0.35],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#60a5fa', roughness: 0.65, metalness: 0.1 },
      },
      {
        id: makeId('chr-leg-l'),
        name: 'Perna Esq.',
        type: 'capsule',
        position: [-0.26, 0.5, 0],
        rotation: [0, 0, 0],
        scale: [0.38, 0.85, 0.38],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#334155', roughness: 0.75, metalness: 0.05 },
      },
      {
        id: makeId('chr-leg-r'),
        name: 'Perna Dir.',
        type: 'capsule',
        position: [0.26, 0.5, 0],
        rotation: [0, 0, 0],
        scale: [0.38, 0.85, 0.38],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#334155', roughness: 0.75, metalness: 0.05 },
      },
    ];
  }

  if (preset === 'head') {
    return [
      {
        id: makeId('head'),
        name: 'Cabeça',
        type: 'sphere',
        position: [0, 2.2, 0],
        rotation: [0, 0, 0],
        scale: [0.7, 0.72, 0.7],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#fcd34d' },
      },
    ];
  }

  if (preset === 'torso') {
    return [
      {
        id: makeId('torso'),
        name: 'Tronco',
        type: 'capsule',
        position: [0, 1.3, 0],
        rotation: [0, 0, 0],
        scale: [0.95, 0.9, 0.7],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#38bdf8' },
      },
    ];
  }

  if (preset === 'arm') {
    return [
      {
        id: makeId('arm'),
        name: 'Braço',
        type: 'capsule',
        position: [0.65, 1.35, 0],
        rotation: [0, 0, -0.2],
        scale: [0.35, 0.8, 0.35],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#60a5fa' },
      },
    ];
  }

  if (preset === 'leg') {
    return [
      {
        id: makeId('leg'),
        name: 'Perna',
        type: 'capsule',
        position: [0.25, 0.5, 0],
        rotation: [0, 0, 0],
        scale: [0.38, 0.85, 0.38],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#334155' },
      },
    ];
  }

  if (preset === 'eyes') {
    return [
      {
        id: makeId('eye-l'),
        name: 'Olho Esq.',
        type: 'sphere',
        position: [-0.15, 2.32, 0.36],
        rotation: [0, 0, 0],
        scale: [0.12, 0.14, 0.1],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#0f172a', roughness: 0.12, metalness: 0.1, finish: 'glossy' },
      },
      {
        id: makeId('eye-r'),
        name: 'Olho Dir.',
        type: 'sphere',
        position: [0.15, 2.32, 0.36],
        rotation: [0, 0, 0],
        scale: [0.12, 0.14, 0.1],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#0f172a', roughness: 0.12, metalness: 0.1, finish: 'glossy' },
      },
    ];
  }

  if (preset === 'hair') {
    return [
      {
        id: makeId('hair'),
        name: 'Cabelo Estilizado',
        type: 'cone',
        position: [0, 2.72, -0.05],
        rotation: [-0.25, 0, 0],
        scale: [0.85, 0.65, 0.85],
        visible: true,
        locked: false,
        material: { ...DEFAULT_MATERIAL, color: '#a855f7', roughness: 0.55 },
      },
    ];
  }

  // cape / accessory
  return [
    {
      id: makeId('cape'),
      name: 'Capa Heroica',
      type: 'plane',
      position: [0, 1.35, -0.42],
      rotation: [0.22, 0, 0],
      scale: [0.75, 1.1, 1],
      visible: true,
      locked: false,
      material: { ...DEFAULT_MATERIAL, color: '#ef4444', roughness: 0.8 },
    },
  ];
}
