export type PrimitiveType =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'capsule'
  | 'plane'
  | 'torus'
  | 'group'
  | 'custom';

export type LightingPreset = 'studio' | 'warm' | 'cool' | 'dramatic';
export type CameraMode = 'perspective' | 'orthographic';
export type ViewPreset = 'front' | 'side' | 'top' | 'iso';
export type TransformMode = 'translate' | 'rotate' | 'scale';
export type EditorMode = 'object' | 'edit' | 'sculpt' | 'paint' | 'rig';
export type MeshSelectMode = 'vertex' | 'edge' | 'face';
export type RigPresetType = 'humanoid' | 'quadruped';
export type AnimationClipName = 'rest' | 'idle' | 'walk' | 'run' | 'wave' | 'celebrate';
export type CsgOperation = 'union' | 'difference' | 'intersection';

export interface BoneData {
  id: string;
  name: string;
  parentId: string | null;
  position: Vec3;
  rotation: Vec3;
}

export interface RigPoseData {
  id: string;
  name: string;
  rotations: Record<string, Vec3>;
}

export interface RigData {
  version: number;
  preset: RigPresetType;
  bones: BoneData[];
  skinIndices?: number[];
  skinWeights?: number[];
  activeClip?: AnimationClipName;
  activePoseId?: string | null;
  poses?: RigPoseData[];
}

export interface ObjectModifier {
  id: string;
  type: 'mirror' | 'subdivide';
  enabled: boolean;
  axis?: 'x' | 'y' | 'z';
  levels?: number;
}

export interface UVPaintLayerData {
  id: string;
  name: string;
  visible: boolean;
  opacity: number; // 0..1
  dataUrl: string; // PNG data URL (transparente)
}

export interface UVPaintData {
  version: number;
  resolution: number; // ex.: 256 ou 512
  activeLayerId: string;
  layers: UVPaintLayerData[];
}
export type TransformSpace = 'world' | 'local';
export type AxisConstraint = 'XYZ' | 'X' | 'Y' | 'Z' | 'XY' | 'XZ' | 'YZ';
export type MaterialFinish =
  | 'basic'
  | 'metallic'
  | 'glossy'
  | 'crystal'
  | 'emissive'
  | 'wood'
  | 'stone'
  | 'fabric'
  | 'plastic';
export type PaintTarget = 'object' | 'face' | 'brush';

export type SculptBrushType =
  | 'draw'
  | 'subtract'
  | 'smooth'
  | 'inflate'
  | 'grab'
  | 'flatten'
  | 'pinch'
  | 'crease'
  | 'mask';

export type SculptFalloff = 'smooth' | 'linear' | 'sharp';

export interface SculptSymmetry {
  x: boolean;
  y: boolean;
  z: boolean;
}

export interface SculptSettings {
  brush: SculptBrushType;
  radius: number;
  strength: number;
  falloff: SculptFalloff;
  spacing: number;
  invert: boolean;
  frontFacesOnly: boolean;
  usePressure: boolean;
  symmetry: SculptSymmetry;
}

export type Vec3 = [number, number, number];

export interface MaterialData {
  color: string;
  roughness: number;
  metalness: number;
  opacity: number;
  emissive: string;
  flatShading?: boolean;
  finish?: MaterialFinish;
  useVertexColors?: boolean;
}

export interface CustomGeometryData {
  positions: number[];
  normals?: number[];
  indices?: number[];
  colors?: number[];
  mask?: number[];
  uvs?: number[];
}

export interface SceneObjectData {
  id: string;
  name: string;
  type: PrimitiveType;
  parentId?: string | null;
  position: Vec3;
  rotation: Vec3; // radians
  scale: Vec3;
  visible: boolean;
  locked: boolean;
  material: MaterialData;
  customGeometry?: CustomGeometryData;
  rig?: RigData;
  modifiers?: ObjectModifier[];
  uvPaint?: UVPaintData;
}

export interface SceneData {
  version: number;
  backgroundColor: string;
  lightingPreset: LightingPreset;
  objects: SceneObjectData[];
}

export const DEFAULT_MATERIAL: MaterialData = {
  color: '#60a5fa',
  roughness: 0.72,
  metalness: 0.05,
  opacity: 1,
  emissive: '#000000',
  flatShading: false,
  finish: 'basic',
  useVertexColors: false,
};

export const MATERIAL_FINISHES: Record<
  MaterialFinish,
  {
    label: string;
    description: string;
    roughness: number;
    metalness: number;
    opacity?: number;
    emissiveBoost?: boolean;
    defaultColor?: string;
  }
> = {
  basic: { label: 'Básico', description: 'Fosco e uniforme', roughness: 0.78, metalness: 0.02, opacity: 1 },
  metallic: { label: 'Metálico', description: 'Reflexo metálico', roughness: 0.28, metalness: 0.92, opacity: 1 },
  glossy: { label: 'Brilhante', description: 'Polido com reflexos', roughness: 0.12, metalness: 0.08, opacity: 1 },
  crystal: { label: 'Cristal', description: 'Translúcido brilhante', roughness: 0.08, metalness: 0.12, opacity: 0.58 },
  emissive: { label: 'Emissivo', description: 'Brilho próprio', roughness: 0.35, metalness: 0.05, opacity: 1, emissiveBoost: true },
  wood: { label: 'Madeira', description: 'Acabamento orgânico', roughness: 0.84, metalness: 0.0, opacity: 1, defaultColor: '#92400e' },
  stone: { label: 'Pedra', description: 'Superfície mineral', roughness: 0.94, metalness: 0.04, opacity: 1, defaultColor: '#64748b' },
  fabric: { label: 'Tecido', description: 'Macio sem reflexo', roughness: 0.96, metalness: 0.0, opacity: 1 },
  plastic: { label: 'Plástico', description: 'Satinado versátil', roughness: 0.36, metalness: 0.02, opacity: 1 },
};

export const PAINT_PALETTE = [
  '#f8fafc', '#94a3b8', '#334155', '#0f172a',
  '#ef4444', '#f97316', '#f59e0b', '#eab308',
  '#22c55e', '#14b8a6', '#38bdf8', '#3b82f6',
  '#6366f1', '#a855f7', '#ec4899', '#92400e',
];

export const DEFAULT_SCULPT_SETTINGS: SculptSettings = {
  brush: 'draw',
  radius: 0.38,
  strength: 0.35,
  falloff: 'smooth',
  spacing: 0.2,
  invert: false,
  frontFacesOnly: true,
  usePressure: true,
  symmetry: { x: true, y: false, z: false },
};

export const MAX_SCENE_TRIANGLES_WARNING = 40000;
