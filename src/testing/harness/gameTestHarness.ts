import type { AppPage, EditorMode, SceneData, SculptSettings } from '@shared/types';

export interface GameHarnessSnapshot {
  page: AppPage;
  serverOnline: boolean;
  userId: string | null;
  userName: string | null;
  editorMode: EditorMode | null;
  selectedObjectId: string | null;
  objectCount: number;
  objects: Array<{
    id: string;
    name: string;
    type: string;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
    color: string;
    roughness: number;
    metalness: number;
  }>;
  meshStats: { vertices: number; triangles: number };
  sculptSettings: SculptSettings | null;
  undoDepth: number;
  redoDepth: number;
  updatedAt: string;
}

const currentState: GameHarnessSnapshot = {
  page: 'home',
  serverOnline: false,
  userId: null,
  userName: null,
  editorMode: null,
  selectedObjectId: null,
  objectCount: 0,
  objects: [],
  meshStats: { vertices: 0, triangles: 0 },
  sculptSettings: null,
  undoDepth: 0,
  redoDepth: 0,
  updatedAt: new Date().toISOString(),
};

declare global {
  interface Window {
    __FORMA_TEST_HARNESS__?: {
      getSnapshot: () => GameHarnessSnapshot;
    };
  }
}

export function publishHarnessState(patch: Partial<GameHarnessSnapshot>) {
  if (!import.meta.env.DEV) return;
  Object.assign(currentState, patch, { updatedAt: new Date().toISOString() });
  if (typeof window !== 'undefined' && !window.__FORMA_TEST_HARNESS__) {
    window.__FORMA_TEST_HARNESS__ = {
      getSnapshot: () => JSON.parse(JSON.stringify(currentState)) as GameHarnessSnapshot,
    };
  }
}

export function publishEditorSceneToHarness(
  scene: SceneData,
  meta: {
    editorMode: EditorMode;
    selectedObjectId: string | null;
    meshStats: { vertices: number; triangles: number };
    sculptSettings: SculptSettings;
    undoDepth: number;
    redoDepth: number;
  }
) {
  if (!import.meta.env.DEV) return;
  publishHarnessState({
    editorMode: meta.editorMode,
    selectedObjectId: meta.selectedObjectId,
    objectCount: scene.objects.length,
    objects: scene.objects.map((o) => ({
      id: o.id,
      name: o.name,
      type: o.type,
      position: [...o.position],
      rotation: [...o.rotation],
      scale: [...o.scale],
      color: o.material.color,
      roughness: o.material.roughness,
      metalness: o.material.metalness,
    })),
    meshStats: { ...meta.meshStats },
    sculptSettings: JSON.parse(JSON.stringify(meta.sculptSettings)) as SculptSettings,
    undoDepth: meta.undoDepth,
    redoDepth: meta.redoDepth,
  });
}
