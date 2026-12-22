import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Move,
  RotateCw,
  Maximize2,
  Undo2,
  Redo2,
  Save,
  Download,
  Upload,
  Camera,
  Grid,
  Compass,
  Focus,
  Sparkles,
  Send,
  History,
  Check,
  AlertTriangle,
  Scissors,
  FlipHorizontal,
  Paintbrush,
  Globe,
  Crosshair,
  XCircle,
  Eraser,
  Pipette,
  RotateCcw,
  BookOpen,
  Timer,
  Film,
} from 'lucide-react';
import * as THREE from 'three';
import type {
  AxisConstraint,
  AnimationClipName,
  CameraMode,
  CsgOperation,
  EditorMode,
  LightingPreset,
  MaterialFinish,
  MeshSelectMode,
  ObjectModifier,
  PaintTarget,
  PrimitiveType,
  RigPresetType,
  SceneData,
  SceneObjectData,
  SculptSettings,
  TransformMode,
  TransformSpace,
  Vec3,
} from '@shared/types';
import {
  CATEGORIES,
  DEFAULT_MATERIAL,
  DEFAULT_SCULPT_SETTINGS,
  MATERIAL_FINISHES,
  MAX_SCENE_TRIANGLES_WARNING,
  PAINT_PALETTE,
} from '@shared/types';
import {
  ViewportEngine,
  bevelFace,
  clearGeometryMask,
  diagnoseGeometry,
  extrudeFace,
  fillAllVertexColors,
  getCoincidentElementIndices,
  getTriangleCount,
  insetFace,
  invertGeometryMask,
  mirrorGeometry,
  simplifyGeometry,
  smoothGeometryMask,
  smoothNormals,
  splitFaceCenter,
  subdivideGeometry,
  translateVertices,
  DEFAULT_SCENE,
  exportSceneAsGLTF,
  exportSceneAsJSON,
  importSceneFromFile,
  createRigPreset,
  performCsgBoolean,
  applyModifierStack,
  createUVPaintDocument,
  createUVLayer,
  deserializeUVPaintData,
  serializeUVPaintDocument,
  paintStrokeOnLayer,
  fillLayerGradient,
  mergeLayerDown,
  reorderLayers,
  type MeshDiagnostics,
} from '@engine';
import { projectsApi, type ProjectData } from '@features/projects';
import { competitionsApi } from '@features/competitions';
import { useApp } from '@app/providers/AppProvider';
import { createCharacterPreset } from '../presets/characterParts';
import { EditorLeftPanel } from '../components/EditorLeftPanel';
import { VersionsModal, SnapshotModal, SubmitCompetitionModal } from '../components/EditorModals';
import { SculptPanel } from '../components/SculptPanel';
import { ReplayModal } from '../components/ReplayModal';
import { AdvancedStudioPanel } from '../components/AdvancedStudioPanel';
import { publishEditorSceneToHarness } from '../../../testing/harness/gameTestHarness';

const cloneScene = (s: SceneData): SceneData => JSON.parse(JSON.stringify(s));
const degToRad = (d: number) => (d * Math.PI) / 180;
const radToDeg = (r: number) => Math.round(((r * 180) / Math.PI) * 10) / 10;

export interface EditorPreparationProps {
  initialScene: SceneData;
  label: string;
  isTrainingStation?: boolean;
  onResetTraining?: () => SceneData;
  onTestInLobby: (scene: SceneData) => void;
  onApplyAsAvatar: (scene: SceneData, saveToProfile: boolean) => void;
  onBackToLobby: (draftScene: SceneData) => void;
}

export const EditorPage: React.FC<{ preparation?: EditorPreparationProps }> = ({ preparation }) => {
  const {
    activeProject,
    openProjectInEditor,
    editorInitialScene,
    clearEditorInitialScene,
    pendingCompetitionId,
    setPendingCompetitionId,
    autosaveEnabled,
    serverOnline,
    notify,
  } = useApp();

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViewportEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [scene, setScene] = useState<SceneData>(() =>
    cloneScene(preparation?.initialScene || editorInitialScene || DEFAULT_SCENE)
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => scene.objects[0]?.id || null);
  const [history, setHistory] = useState<SceneData[]>([]);
  const [future, setFuture] = useState<SceneData[]>([]);

  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [transformSpace, setTransformSpace] = useState<TransformSpace>('world');
  const [axisConstraint, setAxisConstraint] = useState<AxisConstraint>('XYZ');
  const [moveStep, setMoveStep] = useState<number>(0.25);
  const [transformActivity, setTransformActivity] = useState<{
    active: boolean;
    delta: Vec3;
    label: string;
  } | null>(null);

  const [editorMode, setEditorMode] = useState<EditorMode>('object');
  const [meshSelectMode, setMeshSelectMode] = useState<MeshSelectMode>('face');
  const [selectedElement, setSelectedElement] = useState<{ mode: MeshSelectMode; index: number } | null>(null);

  // Estado de Escultura Digital & Replay
  const [sculptSettings, setSculptSettings] = useState<SculptSettings>(() => ({ ...DEFAULT_SCULPT_SETTINGS }));
  const [meshDiagnostics, setMeshDiagnostics] = useState<MeshDiagnostics | null>(null);
  const [replayFrames, setReplayFrames] = useState<SceneData[]>(() => [cloneScene(editorInitialScene || DEFAULT_SCENE)]);
  const [showReplay, setShowReplay] = useState(false);

  // Estado de Pintura & Materiais
  const [paintTarget, setPaintTarget] = useState<PaintTarget>('object');
  const [paintColor, setPaintColor] = useState('#38bdf8');
  const [recentColors, setRecentColors] = useState<string[]>(['#38bdf8', '#f59e0b', '#22c55e', '#ef4444']);
  const [brushRadius, setBrushRadius] = useState(0.42);
  const [brushStrength, setBrushStrength] = useState(0.7);
  const [brushSoftness, setBrushSoftness] = useState(0.5);
  const [brushMirrorX, setBrushMirrorX] = useState(false);
  const [brushEraser, setBrushEraser] = useState(false);
  const [materialFinish, setMaterialFinish] = useState<MaterialFinish>('basic');
  const [previewRoughness, setPreviewRoughness] = useState(MATERIAL_FINISHES.basic.roughness);
  const [previewMetalness, setPreviewMetalness] = useState(MATERIAL_FINISHES.basic.metalness);

  // Estatísticas, Tutorial Interativo e Desafio Solo
  const [meshStats, setMeshStats] = useState<{ vertices: number; triangles: number }>({ vertices: 0, triangles: 0 });
  const [showTutorial, setShowTutorial] = useState(false);
  const [tutDone, setTutDone] = useState({
    created: false,
    moved: false,
    edited: false,
    painted: false,
    undid: false,
    saved: false,
  });
  const [soloChallenge, setSoloChallenge] = useState<{ theme: string; endsAt: number } | null>(null);
  const [soloNow, setSoloNow] = useState(Date.now());

  const [cameraMode, setCameraMode] = useState<CameraMode>('perspective');
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [gridSnap, setGridSnap] = useState(false);
  const [angleSnap, setAngleSnap] = useState(false);

  const [projectTitle, setProjectTitle] = useState(activeProject?.title || 'Novo Projeto 3D');
  const [projectCategory, setProjectCategory] = useState(activeProject?.category || 'livre');
  const [isPublic, setIsPublic] = useState(Boolean(activeProject?.isPublic));
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const [triCountWarning, setTriCountWarning] = useState<string | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitTitle, setSubmitTitle] = useState('');
  const [submitDesc, setSubmitDesc] = useState('');
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(null);

  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  useEffect(() => {
    if (editorInitialScene) {
      setScene(cloneScene(editorInitialScene));
      setSelectedId(editorInitialScene.objects[0]?.id || null);
      setProjectTitle(activeProject?.title || 'Novo Projeto 3D');
      setProjectCategory(activeProject?.category || 'livre');
      setIsPublic(Boolean(activeProject?.isPublic));
      setHistory([]);
      setFuture([]);
      setSaveState('saved');
      clearEditorInitialScene();
    }
  }, [editorInitialScene, activeProject, clearEditorInitialScene]);

  const commitScene = useCallback((next: SceneData, recordHistory = true) => {
    if (recordHistory) {
      setHistory((prev) => [...prev.slice(-29), cloneScene(sceneRef.current)]);
      setFuture([]);
      setReplayFrames((prev) => [...prev.slice(-49), cloneScene(next)]);
    }
    setScene(next);
    setSaveState('dirty');
  }, []);

  // Inicializa o motor Three.js uma única vez
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new ViewportEngine(mountRef.current, {
      callbacks: {
        onSelectObject: (id) => setSelectedId(id),
        onTransformChange: (id, pos, rot, scale) => {
          setScene((prev) => ({
            ...prev,
            objects: prev.objects.map((o) => (o.id === id ? { ...o, position: pos, rotation: rot, scale } : o)),
          }));
          setSaveState('dirty');
        },
        onTransformEnd: (id, pos, rot, scale) => {
          setHistory((prev) => [...prev.slice(-29), cloneScene(sceneRef.current)]);
          setFuture([]);
          setScene((prev) => ({
            ...prev,
            objects: prev.objects.map((o) => (o.id === id ? { ...o, position: pos, rotation: rot, scale } : o)),
          }));
          setSaveState('dirty');
        },
        onEditElementSelect: (el) => setSelectedElement(el),
        onElementGeometryCommit: (id, geomData, enableVertexColors) => {
          setHistory((prev) => [...prev.slice(-29), cloneScene(sceneRef.current)]);
          setFuture([]);
          setScene((prev) => ({
            ...prev,
            objects: prev.objects.map((o) =>
              o.id === id
                ? {
                    ...o,
                    type: 'custom',
                    customGeometry: geomData,
                    material: enableVertexColors ? { ...o.material, useVertexColors: true } : o.material,
                  }
                : o
            ),
          }));
          setSaveState('dirty');
        },
        onTransformActivity: (info) => setTransformActivity(info),
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.syncScene(scene, selectedId);
    const stats = engineRef.current?.getSceneStats();
    if (stats) {
      setMeshStats(stats);
      publishEditorSceneToHarness(scene, {
        editorMode,
        selectedObjectId: selectedId,
        meshStats: stats,
        sculptSettings,
        undoDepth: history.length,
        redoDepth: future.length,
      });
    }
  }, [scene, selectedId, editorMode, sculptSettings, history.length, future.length]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveState === 'dirty') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saveState]);

  useEffect(() => {
    if (!soloChallenge) return;
    const t = window.setInterval(() => setSoloNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [soloChallenge]);

  useEffect(() => {
    engineRef.current?.setLightingPreset(scene.lightingPreset);
  }, [scene.lightingPreset]);

  useEffect(() => {
    engineRef.current?.setGridVisible(showGrid);
  }, [showGrid]);

  useEffect(() => {
    engineRef.current?.setAxesVisible(showAxes);
  }, [showAxes]);

  useEffect(() => {
    engineRef.current?.setWireframe(wireframe);
  }, [wireframe]);

  useEffect(() => {
    engineRef.current?.setTransformMode(transformMode);
  }, [transformMode]);

  useEffect(() => {
    engineRef.current?.setTransformSpace(transformSpace);
  }, [transformSpace]);

  useEffect(() => {
    engineRef.current?.setAxisConstraint(axisConstraint);
  }, [axisConstraint]);

  useEffect(() => {
    engineRef.current?.setSnap(gridSnap, angleSnap, moveStep);
  }, [gridSnap, angleSnap, moveStep]);

  useEffect(() => {
    engineRef.current?.setPaintSettings({
      target: paintTarget,
      color: paintColor,
      radius: brushRadius,
      strength: brushStrength,
      softness: brushSoftness,
      mirrorX: brushMirrorX,
      eraser: brushEraser,
    });
  }, [paintTarget, paintColor, brushRadius, brushStrength, brushSoftness, brushMirrorX, brushEraser]);

  useEffect(() => {
    engineRef.current?.setSculptSettings(sculptSettings);
  }, [sculptSettings]);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    engineRef.current?.setEditorMode(editorMode, meshSelectMode);
  }, [editorMode, meshSelectMode]);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [cloneScene(sceneRef.current), ...f.slice(0, 29)]);
      setScene(previous);
      setSaveState('dirty');
      setTutDone((t) => ({ ...t, undid: true }));
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistory((h) => [...h.slice(-29), cloneScene(sceneRef.current)]);
      setScene(next);
      setSaveState('dirty');
      return prev.slice(1);
    });
  }, []);

  const addPrimitive = (type: PrimitiveType) => {
    const names: Record<PrimitiveType, string> = {
      box: 'Cubo',
      sphere: 'Esfera',
      cylinder: 'Cilindro',
      cone: 'Cone',
      capsule: 'Cápsula',
      plane: 'Plano',
      torus: 'Torus',
      group: 'Grupo',
      custom: 'Malha',
    };
    const count = scene.objects.filter((o) => o.type === type).length + 1;
    const newObj: SceneObjectData = {
      id: `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: `${names[type]} ${count}`,
      type,
      position: [type === 'group' ? 0 : (Math.random() - 0.5) * 1.6, type === 'plane' ? 0.02 : 0.6, (Math.random() - 0.5) * 1.6],
      rotation: type === 'plane' ? [-Math.PI / 2, 0, 0] : [0, 0, 0],
      scale: [1, 1, 1],
      visible: true,
      locked: false,
      material: { ...DEFAULT_MATERIAL },
    };
    commitScene({ ...scene, objects: [...scene.objects, newObj] });
    setSelectedId(newObj.id);
    setTutDone((t) => ({ ...t, created: true }));
    notify(`${newObj.name} adicionado.`, 'success');
  };

  const addCharacterPart = (preset: Parameters<typeof createCharacterPreset>[0]) => {
    const parts = createCharacterPreset(preset);
    commitScene({ ...scene, objects: [...scene.objects, ...parts] });
    setSelectedId(parts[0]?.id || null);
    setTutDone((t) => ({ ...t, created: true }));
    notify(`${parts.length} peça(s) de personagem adicionada(s).`, 'success');
  };

  const startSoloPractice = async () => {
    try {
      const res = await competitionsApi.getRandomTheme('all');
      setSoloChallenge({ theme: res.theme.title, endsAt: Date.now() + 10 * 60000 });
      notify(`Desafio Solo iniciado: "${res.theme.title}" (10 min, sem ranking).`, 'info');
    } catch {
      setSoloChallenge({ theme: 'Personagem original estilizado', endsAt: Date.now() + 10 * 60000 });
    }
  };

  const selectedObj = scene.objects.find((o) => o.id === selectedId) || null;

  const updateSelected = (patch: Partial<SceneObjectData>, record = true) => {
    if (!selectedId) return;
    commitScene(
      {
        ...scene,
        objects: scene.objects.map((o) => (o.id === selectedId ? { ...o, ...patch } : o)),
      },
      record
    );
  };

  const duplicateSelected = useCallback(() => {
    if (!selectedObj) return;
    const copy: SceneObjectData = {
      ...JSON.parse(JSON.stringify(selectedObj)),
      id: `obj-${Date.now().toString(36)}`,
      name: `${selectedObj.name} (Cópia)`,
      position: [selectedObj.position[0] + 0.5, selectedObj.position[1], selectedObj.position[2] + 0.5],
    };
    commitScene({ ...scene, objects: [...scene.objects, copy] });
    setSelectedId(copy.id);
    notify('Objeto duplicado.', 'info');
  }, [selectedObj, scene, commitScene, notify]);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    commitScene({ ...scene, objects: scene.objects.filter((o) => o.id !== selectedId) });
    setSelectedId(null);
    notify('Objeto removido.', 'info');
  }, [selectedId, scene, commitScene, notify]);

  const saveProject = useCallback(
    async (withVersion = false) => {
      if (!serverOnline) {
        setSaveState('error');
        notify('Servidor offline. Exporte em JSON para não perder seu trabalho.', 'warning');
        return;
      }
      setSaveState('saving');
      try {
        const thumb = engineRef.current?.captureSnapshot(480) || null;
        let saved: ProjectData;
        if (activeProject && !activeProject.isSample) {
          const res = await projectsApi.update(activeProject.id, {
            title: projectTitle.trim() || 'Projeto sem título',
            category: projectCategory,
            isPublic,
            thumbnail: thumb,
            scene: sceneRef.current,
            saveVersion: withVersion,
          });
          saved = res.project;
        } else {
          const res = await projectsApi.create({
            title: projectTitle.trim() || 'Projeto sem título',
            category: projectCategory,
            isPublic,
            thumbnail: thumb,
            scene: sceneRef.current,
          });
          saved = res.project;
          openProjectInEditor(saved);
        }
        setSaveState('saved');
        setTutDone((t) => ({ ...t, saved: true }));
        notify(withVersion ? 'Nova versão salva!' : 'Projeto salvo com sucesso.', 'success');
      } catch (err) {
        setSaveState('error');
        notify(err instanceof Error ? err.message : 'Erro ao salvar projeto.', 'error');
      }
    },
    [serverOnline, activeProject, projectTitle, projectCategory, isPublic, notify, openProjectInEditor]
  );

  // Salvamento automático (debounced)
  useEffect(() => {
    if (!autosaveEnabled || saveState !== 'dirty' || !activeProject || activeProject.isSample || !serverOnline) return;
    const t = window.setTimeout(() => {
      void saveProject(false);
    }, 3500);
    return () => clearTimeout(t);
  }, [autosaveEnabled, saveState, activeProject, serverOnline, saveProject]);

  // Atalhos de teclado
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveProject(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelected();
      } else if (e.key === 'Escape') {
        if (engineRef.current?.cancelActiveTransform()) {
          notify('Transformação cancelada.', 'info');
        } else if (axisConstraint !== 'XYZ') {
          setAxisConstraint('XYZ');
          notify('Restrição de eixo removida (Livre).', 'info');
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (editorMode === 'object' && selectedId) deleteSelected();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setEditorMode((m) => (m === 'object' ? 'edit' : m === 'edit' ? 'sculpt' : m === 'sculpt' ? 'paint' : 'object'));
      } else if (e.key.toLowerCase() === 'g' || e.key.toLowerCase() === 'w') {
        setTransformMode('translate');
      } else if (e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'e') {
        setTransformMode('rotate');
      } else if (e.key.toLowerCase() === 's') {
        setTransformMode('scale');
      } else if (e.key.toLowerCase() === 'x') {
        setAxisConstraint((cur) => (e.shiftKey ? 'YZ' : cur === 'X' ? 'XYZ' : 'X'));
      } else if (e.key.toLowerCase() === 'y') {
        setAxisConstraint((cur) => (e.shiftKey ? 'XZ' : cur === 'Y' ? 'XYZ' : 'Y'));
      } else if (e.key.toLowerCase() === 'z') {
        setAxisConstraint((cur) => (e.shiftKey ? 'XY' : cur === 'Z' ? 'XYZ' : 'Z'));
      } else if (e.key.toLowerCase() === 'f') {
        engineRef.current?.frameSelected(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, saveProject, duplicateSelected, deleteSelected, editorMode, selectedId, axisConstraint, notify]);

  // Operações reais de edição de malha
  const applyMeshOp = (
    label: string,
    op: (geom: THREE.BufferGeometry) => THREE.BufferGeometry
  ) => {
    if (!selectedObj || selectedObj.type === 'group') {
      notify('Selecione uma malha válida primeiro.', 'warning');
      return;
    }
    const engine = engineRef.current;
    if (!engine) return;
    const base = engine.getObjectGeometry(selectedObj.id);
    if (!base) return;
    try {
      const next = op(base);
      const tris = getTriangleCount(next);
      if (tris > MAX_SCENE_TRIANGLES_WARNING) {
        setTriCountWarning(`Esta malha está com ${tris.toLocaleString('pt-BR')} triângulos. Operações adicionais podem ficar lentas.`);
      } else {
        setTriCountWarning(null);
      }
      const data = engine.serializeGeometry(next);
      base.dispose();
      next.dispose();
      commitScene({
        ...scene,
        objects: scene.objects.map((o) =>
          o.id === selectedObj.id ? { ...o, type: 'custom', customGeometry: data } : o
        ),
      });
      setTutDone((t) => ({ ...t, edited: true }));
      notify(`${label} aplicada (${tris} triângulos).`, 'success');
    } catch (err) {
      base.dispose();
      notify(err instanceof Error ? err.message : `Falha ao aplicar ${label}.`, 'error');
    }
  };

  // CHARACTER V2: Rigging & Animações
  const handleCreateRig = (preset: RigPresetType) => {
    if (!selectedObj || selectedObj.type === 'group') return;
    const geom = engineRef.current?.getObjectGeometry(selectedObj.id);
    if (!geom) return;
    const rig = createRigPreset(preset, geom);
    geom.dispose();
    updateSelected({ rig });
    notify(`Rig ${preset === 'humanoid' ? 'Humanoide' : 'Quadrúpede'} criado (${rig.bones.length} ossos).`, 'success');
  };

  const handleRemoveRig = () => {
    if (!selectedObj) return;
    updateSelected({ rig: undefined });
    notify('Rig removido do objeto.', 'info');
  };

  const handleSetRigClip = (clip: AnimationClipName) => {
    if (!selectedObj?.rig) return;
    updateSelected({ rig: { ...selectedObj.rig, activeClip: clip, activePoseId: null } });
  };

  const handleSetRigPose = (poseId: string | null) => {
    if (!selectedObj?.rig) return;
    updateSelected({ rig: { ...selectedObj.rig, activePoseId: poseId } });
  };

  // MODELING V3: Booleanas CSG reais e Modificadores
  const handleRunCsg = (targetBId: string, op: CsgOperation) => {
    if (!selectedObj || selectedObj.type === 'group') return;
    const engine = engineRef.current;
    if (!engine) return;
    const geomA = engine.getObjectGeometry(selectedObj.id);
    const geomB = engine.getObjectGeometry(targetBId);
    const matA = engine.getObjectWorldMatrix(selectedObj.id);
    const matB = engine.getObjectWorldMatrix(targetBId);
    if (!geomA || !geomB || !matA || !matB) {
      geomA?.dispose();
      geomB?.dispose();
      notify('Selecione dois objetos válidos para a operação booleana CSG.', 'warning');
      return;
    }
    try {
      const result = performCsgBoolean(geomA, matA, geomB, matB, op);
      const tris = getTriangleCount(result);
      const data = engine.serializeGeometry(result);
      geomA.dispose();
      geomB.dispose();
      result.dispose();
      commitScene({
        ...scene,
        objects: scene.objects
          .filter((o) => o.id !== targetBId)
          .map((o) => (o.id === selectedObj.id ? { ...o, type: 'custom', customGeometry: data, modifiers: undefined } : o)),
      });
      const opLabel = op === 'union' ? 'União' : op === 'difference' ? 'Diferença' : 'Interseção';
      notify(`CSG ${opLabel} aplicada (${tris} triângulos).`, 'success');
    } catch (err) {
      geomA.dispose();
      geomB.dispose();
      notify(err instanceof Error ? err.message : 'Falha na operação booleana CSG.', 'error');
    }
  };

  const handleAddModifier = (mod: ObjectModifier) => {
    if (!selectedObj) return;
    updateSelected({ modifiers: [...(selectedObj.modifiers || []), mod] });
    notify(`Modificador ${mod.type} adicionado.`, 'info');
  };

  const handleToggleModifier = (modId: string) => {
    if (!selectedObj?.modifiers) return;
    updateSelected({
      modifiers: selectedObj.modifiers.map((m) => (m.id === modId ? { ...m, enabled: !m.enabled } : m)),
    });
  };

  const handleRemoveModifier = (modId: string) => {
    if (!selectedObj?.modifiers) return;
    updateSelected({
      modifiers: selectedObj.modifiers.filter((m) => m.id !== modId),
    });
  };

  const handleApplyModifiers = () => {
    if (!selectedObj || !selectedObj.modifiers?.length) return;
    const engine = engineRef.current;
    if (!engine) return;
    const geom = engine.getObjectGeometry(selectedObj.id);
    if (!geom) return;
    const baked = applyModifierStack(geom, undefined); // geom já está avaliada no engine com a pilha
    const data = engine.serializeGeometry(baked);
    geom.dispose();
    baked.dispose();
    updateSelected({ type: 'custom', customGeometry: data, modifiers: undefined });
    notify('Modificadores aplicados definitivamente à malha.', 'success');
  };

  // PAINTING V2: Pintura UV com Camadas
  const handleInitUVPaint = () => {
    if (!selectedObj) return;
    const doc = createUVPaintDocument(256);
    updateSelected({ uvPaint: serializeUVPaintDocument(doc) });
    notify('Textura UV com camadas ativada (256×256).', 'success');
  };

  const mutateUVDoc = async (mutator: (doc: ReturnType<typeof createUVPaintDocument>) => ReturnType<typeof createUVPaintDocument>) => {
    if (!selectedObj?.uvPaint) return;
    const doc = await deserializeUVPaintData(selectedObj.uvPaint);
    const next = mutator(doc);
    updateSelected({ uvPaint: serializeUVPaintDocument(next) });
  };

  const handleAddUVLayer = () => {
    void mutateUVDoc((doc) => {
      const layer = createUVLayer(`layer-${Date.now().toString(36)}`, `Camada ${doc.layers.length + 1}`, doc.resolution);
      return { ...doc, activeLayerId: layer.id, layers: [...doc.layers, layer] };
    });
  };

  const handleSelectUVLayer = (layerId: string) => {
    if (!selectedObj?.uvPaint) return;
    updateSelected({ uvPaint: { ...selectedObj.uvPaint, activeLayerId: layerId } }, false);
  };

  const handleToggleUVLayer = (layerId: string) => {
    if (!selectedObj?.uvPaint) return;
    updateSelected({
      uvPaint: {
        ...selectedObj.uvPaint,
        layers: selectedObj.uvPaint.layers.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l)),
      },
    });
  };

  const handleOpacityUVLayer = (layerId: string, opacity: number) => {
    if (!selectedObj?.uvPaint) return;
    updateSelected({
      uvPaint: {
        ...selectedObj.uvPaint,
        layers: selectedObj.uvPaint.layers.map((l) => (l.id === layerId ? { ...l, opacity } : l)),
      },
    });
  };

  const handleReorderUVLayer = (fromIdx: number, toIdx: number) => {
    void mutateUVDoc((doc) => reorderLayers(doc, fromIdx, toIdx));
  };

  const handleMergeUVLayerDown = (idx: number) => {
    void mutateUVDoc((doc) => mergeLayerDown(doc, idx));
    notify('Camada mesclada para baixo.', 'info');
  };

  const handleDeleteUVLayer = (layerId: string) => {
    if (!selectedObj?.uvPaint || selectedObj.uvPaint.layers.length <= 1) return;
    const remaining = selectedObj.uvPaint.layers.filter((l) => l.id !== layerId);
    updateSelected({
      uvPaint: {
        ...selectedObj.uvPaint,
        activeLayerId: remaining[remaining.length - 1].id,
        layers: remaining,
      },
    });
  };

  const handleStampUVBrush = () => {
    void mutateUVDoc((doc) => {
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) || doc.layers[doc.layers.length - 1];
      if (layer) {
        paintStrokeOnLayer(layer, 0.5, 0.5, {
          colorHex: paintColor,
          radiusPx: Math.max(8, Math.round(brushRadius * 70)),
          strength: brushStrength,
          softness: brushSoftness,
          erase: brushEraser,
        });
      }
      return doc;
    });
    notify('Pincelada UV aplicada na camada ativa.', 'success');
  };

  const handleFillUVGradient = () => {
    void mutateUVDoc((doc) => {
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) || doc.layers[doc.layers.length - 1];
      if (layer) {
        fillLayerGradient(layer, paintColor, '#0f172a');
      }
      return doc;
    });
    notify('Gradiente aplicado na camada UV ativa.', 'success');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await importSceneFromFile(file);
      if (res.scene) {
        commitScene(res.scene);
        setSelectedId(res.scene.objects[0]?.id || null);
      } else {
        commitScene({ ...scene, objects: [...scene.objects, ...res.objects] });
        setSelectedId(res.objects[0]?.id || null);
      }
      notify(`Importado com sucesso: ${res.objects.length} objeto(s).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao importar arquivo.', 'error');
    }
  };

  const handleCapture = () => {
    const dataUrl = engineRef.current?.captureSnapshot(960);
    if (dataUrl) setSnapshotPreview(dataUrl);
  };

  const handleSubmitCompetition = async () => {
    if (!pendingCompetitionId) return;
    try {
      const thumb = engineRef.current?.captureSnapshot(480) || null;
      await competitionsApi.submit(pendingCompetitionId, {
        title: submitTitle.trim() || projectTitle,
        description: submitDesc.trim(),
        projectId: activeProject?.id || null,
        thumbnail: thumb,
        scene,
        acceptedRules,
      });
      notify('Criação enviada oficialmente para avaliação!', 'success');
      setShowSubmitModal(false);
      setPendingCompetitionId(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível enviar a criação.', 'error');
    }
  };

  const applyMaterialToSelected = () => {
    if (!selectedObj || selectedObj.type === 'group') {
      notify('Selecione uma malha para aplicar o material.', 'warning');
      return;
    }
    const engine = engineRef.current;
    // Se já houver cores por vértice e usuário aplicou "Objeto inteiro", preenche todos os vértices com a nova cor
    if (paintTarget === 'object' && selectedObj.material.useVertexColors && engine) {
      const base = engine.getObjectGeometry(selectedObj.id);
      if (base) {
        const next = fillAllVertexColors(base, paintColor);
        const geomData = engine.serializeGeometry(next);
        base.dispose();
        next.dispose();
        commitScene({
          ...scene,
          objects: scene.objects.map((o) =>
            o.id === selectedObj.id
              ? {
                  ...o,
                  type: 'custom',
                  customGeometry: geomData,
                  material: {
                    ...o.material,
                    color: paintColor,
                    roughness: previewRoughness,
                    metalness: previewMetalness,
                    finish: materialFinish,
                    useVertexColors: false,
                  },
                }
              : o
          ),
        });
        notify(`Material ${MATERIAL_FINISHES[materialFinish].label} aplicado ao objeto inteiro.`, 'success');
        return;
      }
    }

    const rememberColor = (hex: string) => {
      setRecentColors((prev) => [hex, ...prev.filter((c) => c.toLowerCase() !== hex.toLowerCase())].slice(0, 8));
    };
    rememberColor(paintColor);
    setTutDone((t) => ({ ...t, painted: true }));

    const preset = MATERIAL_FINISHES[materialFinish];
    updateSelected({
      material: {
        ...selectedObj.material,
        color: paintTarget === 'object' ? paintColor : selectedObj.material.color,
        roughness: previewRoughness,
        metalness: previewMetalness,
        opacity: preset.opacity ?? 1,
        emissive: preset.emissiveBoost ? paintColor : '#000000',
        finish: materialFinish,
        useVertexColors: paintTarget === 'object' ? false : selectedObj.material.useVertexColors,
      },
    });
    notify(`Acabamento ${MATERIAL_FINISHES[materialFinish].label} aplicado.`, 'success');
  };

  const nudgeSelectedElement = (delta: THREE.Vector3) => {
    if (!selectedElement) return;
    applyMeshOp('Deslocamento', (g) => {
      const indices = getCoincidentElementIndices(g, selectedElement.mode, selectedElement.index);
      return translateVertices(g, indices, delta);
    });
  };

  const setNumVec = (field: 'position' | 'rotation' | 'scale', axis: 0 | 1 | 2, value: number) => {
    if (!selectedObj || !Number.isFinite(value)) return;
    const vec: Vec3 = [...selectedObj[field]] as Vec3;
    vec[axis] = field === 'rotation' ? degToRad(value) : value;
    updateSelected({ [field]: vec }, true);
  };

  return (
    <div className="editor-layout">
      {/* Barra superior do editor */}
      <div className="editor-topbar">
        <div className="row-gap-sm">
          <input
            className="title-input"
            value={projectTitle}
            onChange={(e) => {
              setProjectTitle(e.target.value);
              setSaveState('dirty');
            }}
            aria-label="Nome do projeto"
          />
          <select
            className="select-compact"
            value={projectCategory}
            onChange={(e) => {
              setProjectCategory(e.target.value);
              setSaveState('dirty');
            }}
            aria-label="Categoria do projeto"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <span className={`save-badge save-${saveState}`}>
            {saveState === 'saving' && 'Salvando...'}
            {saveState === 'saved' && (
              <>
                <Check size={12} /> Salvo
              </>
            )}
            {saveState === 'dirty' && 'Alterações não salvas'}
            {saveState === 'error' && 'Erro ao salvar'}
          </span>
        </div>

        <div className="row-gap-xs">
          <button
            className={`tool-btn ${editorMode === 'object' ? 'active' : ''}`}
            onClick={() => setEditorMode('object')}
            title="Modo Objeto (Tab)"
          >
            Objeto
          </button>
          <button
            className={`tool-btn ${editorMode === 'edit' ? 'active' : ''}`}
            onClick={() => setEditorMode('edit')}
            title="Modo Edição de Malha (Tab)"
            disabled={!selectedObj || selectedObj.type === 'group'}
          >
            Edição
          </button>
          <button
            className={`tool-btn ${editorMode === 'sculpt' ? 'active' : ''}`}
            onClick={() => setEditorMode('sculpt')}
            title="Modo Escultura Digital à Mão Livre (Tab)"
            disabled={!selectedObj || selectedObj.type === 'group'}
          >
            <Sparkles size={13} /> Escultura
          </button>
          <button
            className={`tool-btn ${editorMode === 'paint' ? 'active' : ''}`}
            onClick={() => setEditorMode('paint')}
            title="Modo Pintura e Materiais (Tab)"
            disabled={!selectedObj || selectedObj.type === 'group'}
          >
            <Paintbrush size={13} /> Pintura
          </button>
          <span className="toolbar-divider" />
          <button className="icon-btn" onClick={handleUndo} disabled={history.length === 0} title="Desfazer (Ctrl+Z)">
            <Undo2 size={16} />
          </button>
          <button className="icon-btn" onClick={handleRedo} disabled={future.length === 0} title="Refazer (Ctrl+Y)">
            <Redo2 size={16} />
          </button>
          <span className="toolbar-divider" />
          <button
            className={`icon-btn ${showTutorial ? 'text-accent' : ''}`}
            onClick={() => setShowTutorial((v) => !v)}
            title="Tutorial interativo"
          >
            <BookOpen size={16} />
          </button>
          {!pendingCompetitionId && (
            <button
              className={`icon-btn ${soloChallenge ? 'text-accent' : ''}`}
              onClick={() => (soloChallenge ? setSoloChallenge(null) : void startSoloPractice())}
              title={soloChallenge ? 'Encerrar Desafio Solo' : 'Praticar Desafio Solo (sem ranking)'}
            >
              <Timer size={16} />
            </button>
          )}
          <button
            className="icon-btn"
            onClick={() => setShowReplay(true)}
            disabled={replayFrames.length < 2}
            title="Replay / Timelapse da sessão"
          >
            <Film size={16} />
          </button>
          <button className="icon-btn" onClick={() => setShowVersions((v) => !v)} title="Versões do projeto">
            <History size={16} />
          </button>
          <button className="icon-btn" onClick={handleCapture} title="Capturar imagem da viewport">
            <Camera size={16} />
          </button>
          <button className="icon-btn" onClick={() => fileInputRef.current?.click()} title="Importar GLB/glTF/JSON">
            <Upload size={16} />
          </button>
          <input ref={fileInputRef} type="file" accept=".glb,.gltf,.json" hidden onChange={handleImport} />

          <div className="dropdown-wrap">
            <button className="btn btn-ghost btn-sm" onClick={() => setExportMenuOpen((o) => !o)}>
              <Download size={14} /> Exportar
            </button>
            {exportMenuOpen && (
              <div className="dropdown-menu">
                <button
                  onClick={() => {
                    setExportMenuOpen(false);
                    void exportSceneAsGLTF(scene, true, projectTitle || 'modelo').then(
                      () => notify('Exportado em GLB.', 'success'),
                      (e) => notify(String(e), 'error')
                    );
                  }}
                >
                  GLB (binário recomendado)
                </button>
                <button
                  onClick={() => {
                    setExportMenuOpen(false);
                    void exportSceneAsGLTF(scene, false, projectTitle || 'modelo').then(
                      () => notify('Exportado em glTF.', 'success'),
                      (e) => notify(String(e), 'error')
                    );
                  }}
                >
                  glTF (JSON)
                </button>
                <button
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportSceneAsJSON(scene, `${projectTitle || 'projeto'}.json`);
                    notify('Exportado em JSON do Forma Studio.', 'success');
                  }}
                >
                  JSON (Forma Studio)
                </button>
              </div>
            )}
          </div>

          {preparation ? (
            <>
              {preparation.isTrainingStation && preparation.onResetTraining && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    commitScene(cloneScene(preparation.onResetTraining!()));
                    notify('Objeto de treinamento restaurado.', 'info');
                  }}
                >
                  <RotateCcw size={13} /> Reiniciar Teste
                </button>
              )}
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => preparation.onTestInLobby(cloneScene(sceneRef.current))}
              >
                Testar Personagem
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => preparation.onApplyAsAvatar(cloneScene(sceneRef.current), false)}
              >
                <Check size={14} /> Usar como Avatar
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => preparation.onBackToLobby(cloneScene(sceneRef.current))}
              >
                Voltar ao Lobby
              </button>
            </>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => void saveProject(false)} title="Salvar (Ctrl+S)">
              <Save size={14} /> Salvar
            </button>
          )}

          {!preparation && pendingCompetitionId && (
            <button
              className="btn btn-accent btn-sm"
              onClick={() => {
                setSubmitTitle(projectTitle);
                setShowSubmitModal(true);
              }}
            >
              <Send size={14} /> Enviar Desafio
            </button>
          )}
        </div>
      </div>

      {/* Área principal de trabalho */}
      <div className="editor-workspace">
        {/* Painel Esquerdo: Primitivas, Peças e Hierarquia */}
        <EditorLeftPanel
          objects={scene.objects}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onAddPrimitive={addPrimitive}
          onAddCharacterPart={addCharacterPart}
          onRenameObject={(id, name) =>
            setScene((prev) => ({
              ...prev,
              objects: prev.objects.map((o) => (o.id === id ? { ...o, name } : o)),
            }))
          }
          onToggleVisible={(id) =>
            commitScene({
              ...scene,
              objects: scene.objects.map((o) => (o.id === id ? { ...o, visible: !o.visible } : o)),
            })
          }
          onToggleLocked={(id) =>
            commitScene({
              ...scene,
              objects: scene.objects.map((o) => (o.id === id ? { ...o, locked: !o.locked } : o)),
            })
          }
          onDuplicateSelected={duplicateSelected}
          onDeleteSelected={deleteSelected}
        />

        {/* Viewport 3D Central */}
        <section className="editor-viewport-wrap">
          <div className="viewport-hud-top">
            <div className="hud-pill" style={{ flexWrap: 'wrap' }}>
              <button
                className={`hud-btn ${transformMode === 'translate' ? 'active' : ''}`}
                onClick={() => setTransformMode('translate')}
                title="Mover (G)"
              >
                <Move size={14} /> Mover <kbd>G</kbd>
              </button>
              <button
                className={`hud-btn ${transformMode === 'rotate' ? 'active' : ''}`}
                onClick={() => setTransformMode('rotate')}
                title="Rotacionar (R)"
              >
                <RotateCw size={14} /> Girar <kbd>R</kbd>
              </button>
              <button
                className={`hud-btn ${transformMode === 'scale' ? 'active' : ''}`}
                onClick={() => setTransformMode('scale')}
                title="Escalar (S)"
              >
                <Maximize2 size={14} /> Escalar <kbd>S</kbd>
              </button>
              <span className="toolbar-divider" />
              <button
                className={`hud-btn ${transformSpace === 'local' ? 'active' : ''}`}
                onClick={() => setTransformSpace((s) => (s === 'world' ? 'local' : 'world'))}
                title="Alternar coordenadas Globais / Locais"
              >
                {transformSpace === 'world' ? <Globe size={13} /> : <Crosshair size={13} />}
                {transformSpace === 'world' ? 'Global' : 'Local'}
              </button>
            </div>

            <div className="hud-pill" style={{ flexWrap: 'wrap' }}>
              {(['XYZ', 'X', 'Y', 'Z', 'XY', 'XZ', 'YZ'] as AxisConstraint[]).map((ax) => (
                <button
                  key={ax}
                  className={`hud-btn axis-lock-btn axis-lock-${ax.toLowerCase()} ${axisConstraint === ax ? 'active' : ''}`}
                  onClick={() => setAxisConstraint(ax)}
                  title={ax === 'XYZ' ? 'Movimento livre nos 3 eixos' : `Restringir a ${ax}`}
                >
                  {ax === 'XYZ' ? 'Livre' : ax}
                </button>
              ))}
            </div>

            <div className="hud-pill">
              <button className="hud-btn" onClick={() => engineRef.current?.setViewPreset('front')}>
                Frontal
              </button>
              <button className="hud-btn" onClick={() => engineRef.current?.setViewPreset('side')}>
                Lateral
              </button>
              <button className="hud-btn" onClick={() => engineRef.current?.setViewPreset('top')}>
                Superior
              </button>
              <button className="hud-btn" onClick={() => engineRef.current?.setViewPreset('iso')}>
                Iso
              </button>
              <button
                className="hud-btn"
                onClick={() => engineRef.current?.frameSelected(selectedId)}
                title="Enquadrar (F)"
              >
                <Focus size={14} /> <kbd>F</kbd>
              </button>
              <button
                className={`hud-btn ${cameraMode === 'orthographic' ? 'active' : ''}`}
                onClick={() => setCameraMode((m) => (m === 'perspective' ? 'orthographic' : 'perspective'))}
              >
                {cameraMode === 'perspective' ? 'Persp' : 'Orto'}
              </button>
            </div>
          </div>

          <div className="viewport-canvas" ref={mountRef} />

          {transformActivity?.active && (
            <div className="transform-feedback">
              <span>
                Movendo <strong>{transformActivity.label}</strong>:
                {' '}ΔX <span className="axis-x">{transformActivity.delta[0].toFixed(2)}</span>
                {' '}ΔY <span className="axis-y">{transformActivity.delta[1].toFixed(2)}</span>
                {' '}ΔZ <span className="axis-z">{transformActivity.delta[2].toFixed(2)}</span>
              </span>
              <button
                className="btn btn-danger-ghost btn-xs"
                onClick={() => {
                  engineRef.current?.cancelActiveTransform();
                  notify('Transformação cancelada.', 'info');
                }}
              >
                <XCircle size={13} /> Cancelar (Esc)
              </button>
            </div>
          )}

          <div className="viewport-hud-bottom">
            <div className="hud-pill" style={{ flexWrap: 'wrap' }}>
              <button className={`hud-btn ${showGrid ? 'active' : ''}`} onClick={() => setShowGrid((v) => !v)}>
                <Grid size={13} /> Grade
              </button>
              <button className={`hud-btn ${showAxes ? 'active' : ''}`} onClick={() => setShowAxes((v) => !v)}>
                <Compass size={13} /> Eixos
              </button>
              <button className={`hud-btn ${wireframe ? 'active' : ''}`} onClick={() => setWireframe((v) => !v)}>
                Wireframe
              </button>
              <button className={`hud-btn ${gridSnap ? 'active' : ''}`} onClick={() => setGridSnap((v) => !v)}>
                Snap Grade
              </button>
              <button className={`hud-btn ${angleSnap ? 'active' : ''}`} onClick={() => setAngleSnap((v) => !v)}>
                Snap 15°
              </button>
              <select
                className="select-compact"
                aria-label="Precisão do movimento"
                value={moveStep}
                onChange={(e) => setMoveStep(Number(e.target.value))}
                style={{ marginLeft: 4 }}
              >
                <option value={0.1}>Passo 0.1</option>
                <option value={0.25}>Passo 0.25</option>
                <option value={0.5}>Passo 0.5</option>
                <option value={1}>Passo 1.0</option>
              </select>
              <span className="muted-xs" style={{ padding: '0 8px' }}>
                {meshStats.vertices.toLocaleString('pt-BR')} v · {meshStats.triangles.toLocaleString('pt-BR')} tri
              </span>
            </div>
          </div>

          {soloChallenge && (
            <div className="solo-banner">
              <Timer size={14} />
              <span>
                <strong>Desafio Solo:</strong> {soloChallenge.theme} ·{' '}
                {(() => {
                  const sec = Math.max(0, Math.floor((soloChallenge.endsAt - soloNow) / 1000));
                  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
                })()}
              </span>
              <button className="btn btn-ghost btn-xs" onClick={() => setSoloChallenge(null)}>
                Encerrar
              </button>
            </div>
          )}

          {showTutorial && (
            <div className="tutorial-card">
              <div className="row-between" style={{ marginBottom: 6 }}>
                <strong>Tutorial Rápido</strong>
                <button className="btn btn-ghost btn-xs" onClick={() => setShowTutorial(false)}>
                  Pular
                </button>
              </div>
              <ul className="tutorial-list">
                <li className={tutDone.created ? 'done' : ''}>1. Adicionar uma forma ou peça</li>
                <li className={tutDone.moved || history.length > 0 ? 'done' : ''}>2. Mover/transformar nos eixos</li>
                <li className={tutDone.edited ? 'done' : ''}>3. Editar malha (Extrusão/Subdivisão)</li>
                <li className={tutDone.painted ? 'done' : ''}>4. Pintar ou aplicar material PBR</li>
                <li className={tutDone.undid ? 'done' : ''}>5. Desfazer uma ação (Ctrl+Z)</li>
                <li className={tutDone.saved ? 'done' : ''}>6. Salvar o projeto</li>
              </ul>
            </div>
          )}

          {triCountWarning && (
            <div className="viewport-warning">
              <AlertTriangle size={14} /> {triCountWarning}
            </div>
          )}
        </section>

        {/* Painel Direito: Propriedades / Edição / Escultura / Pintura */}
        <aside className="editor-panel editor-right">
          {editorMode === 'sculpt' && selectedObj && selectedObj.type !== 'group' ? (
            <SculptPanel
              objectName={selectedObj.name}
              settings={sculptSettings}
              diagnostics={meshDiagnostics}
              onChange={setSculptSettings}
              onSubdivide={() => applyMeshOp('Subdivisão', (g) => subdivideGeometry(g))}
              onSimplify={() => applyMeshOp('Simplificação', (g) => simplifyGeometry(g, 0.09))}
              onClearMask={() => applyMeshOp('Limpar Máscara', (g) => clearGeometryMask(g))}
              onInvertMask={() => applyMeshOp('Inverter Máscara', (g) => invertGeometryMask(g))}
              onSmoothMask={() => applyMeshOp('Suavizar Máscara', (g) => smoothGeometryMask(g))}
              onRunDiagnostics={() => {
                const g = engineRef.current?.getObjectGeometry(selectedObj.id);
                if (!g) return;
                setMeshDiagnostics(diagnoseGeometry(g));
                g.dispose();
              }}
            />
          ) : editorMode === 'paint' && selectedObj && selectedObj.type !== 'group' ? (
            <div className="panel-section">
              <div className="panel-title">
                <Paintbrush size={14} /> Pintura & Materiais
              </div>
              <p className="muted-xs" style={{ marginBottom: 10 }}>
                Objeto: <strong>{selectedObj.name}</strong>. Alterações podem ser desfeitas com Ctrl+Z.
              </p>

              {/* Prévia do Material */}
              <div className="material-preview-box">
                <div
                  className="material-preview-sphere"
                  style={{
                    background:
                      materialFinish === 'metallic'
                        ? `radial-gradient(circle at 30% 28%, #ffffff 0%, ${paintColor} 32%, #0b0f17 100%)`
                        : materialFinish === 'glossy'
                          ? `radial-gradient(circle at 30% 28%, rgba(255,255,255,0.92) 0%, ${paintColor} 24%, #0f172a 95%)`
                          : `radial-gradient(circle at 35% 30%, ${paintColor} 0%, ${paintColor} 55%, #0f172a 100%)`,
                    boxShadow: `0 0 ${Math.round((1 - previewRoughness) * 18)}px ${paintColor}33`,
                  }}
                />
                <div>
                  <strong>{MATERIAL_FINISHES[materialFinish].label}</strong>
                  <div className="muted-xs">{MATERIAL_FINISHES[materialFinish].description}</div>
                  <div className="muted-xs">
                    Rug. {previewRoughness.toFixed(2)} · Met. {previewMetalness.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Onde pintar */}
              <div className="muted-xs" style={{ marginTop: 10, marginBottom: 4 }}>
                Aplicar cor em:
              </div>
              <div className="segmented" style={{ marginBottom: 10 }}>
                <button className={paintTarget === 'object' ? 'active' : ''} onClick={() => setPaintTarget('object')}>
                  Objeto
                </button>
                <button className={paintTarget === 'face' ? 'active' : ''} onClick={() => setPaintTarget('face')}>
                  Face
                </button>
                <button className={paintTarget === 'brush' ? 'active' : ''} onClick={() => setPaintTarget('brush')}>
                  Pincel
                </button>
              </div>

              {paintTarget === 'face' && (
                <div className="info-box" style={{ marginBottom: 10 }}>
                  Clique diretamente sobre qualquer face do modelo para pintá-la com a cor selecionada.
                </div>
              )}

              {paintTarget === 'brush' && (
                <div className="stack-xs" style={{ marginBottom: 10 }}>
                  <div className="info-box">
                    Arraste sobre a superfície para pintar. Para traços mais suaves, use <strong>Subdividir Malha</strong> no modo Edição.
                  </div>
                  <label className="slider-field">
                    <div className="field-row">
                      <span>Tamanho do pincel</span>
                      <span>{brushRadius.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1.2}
                      step={0.05}
                      value={brushRadius}
                      onChange={(e) => setBrushRadius(Number(e.target.value))}
                    />
                  </label>
                  <label className="slider-field">
                    <div className="field-row">
                      <span>Intensidade</span>
                      <span>{Math.round(brushStrength * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={brushStrength}
                      onChange={(e) => setBrushStrength(Number(e.target.value))}
                    />
                  </label>
                  <label className="slider-field">
                    <div className="field-row">
                      <span>Suavidade</span>
                      <span>{Math.round(brushSoftness * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={brushSoftness}
                      onChange={(e) => setBrushSoftness(Number(e.target.value))}
                    />
                  </label>
                  <div className="row-gap-xs">
                    <button
                      className={`btn btn-xs flex-1 ${brushMirrorX ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setBrushMirrorX((v) => !v)}
                    >
                      <FlipHorizontal size={12} /> Simetria X
                    </button>
                    <button
                      className={`btn btn-xs flex-1 ${brushEraser ? 'btn-accent' : 'btn-secondary'}`}
                      onClick={() => setBrushEraser((v) => !v)}
                    >
                      <Eraser size={12} /> Borracha
                    </button>
                  </div>
                </div>
              )}

              {/* Paleta + cor personalizada + conta-gotas */}
              <div className="field-row">
                <span>Cor personalizada</span>
                <div className="row-gap-xs">
                  <button
                    className="btn btn-ghost btn-xs"
                    title="Conta-gotas: copiar cor do objeto selecionado"
                    onClick={() => {
                      setPaintColor(selectedObj.material.color);
                      notify(`Cor ${selectedObj.material.color} copiada.`, 'info');
                    }}
                  >
                    <Pipette size={13} />
                  </button>
                  <input type="color" value={paintColor} onChange={(e) => setPaintColor(e.target.value)} />
                </div>
              </div>
              {recentColors.length > 0 && (
                <div className="row-gap-xs" style={{ marginBottom: 8 }}>
                  <span className="muted-xs">Recentes:</span>
                  {recentColors.map((hex) => (
                    <button
                      key={hex}
                      className="color-swatch"
                      style={{ background: hex, width: 18, height: 18 }}
                      onClick={() => setPaintColor(hex)}
                      aria-label={`Cor recente ${hex}`}
                    />
                  ))}
                </div>
              )}
              <div className="palette-grid" style={{ marginBottom: 12 }}>
                {PAINT_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    className={`palette-swatch ${paintColor.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
                    style={{ background: hex }}
                    onClick={() => setPaintColor(hex)}
                    aria-label={`Selecionar cor ${hex}`}
                  />
                ))}
              </div>

              {/* Tipo de material */}
              <div className="muted-xs" style={{ marginBottom: 4 }}>
                Acabamento do material (PBR)
              </div>
              <div className="sculpt-brush-grid" style={{ marginBottom: 10 }}>
                {(Object.keys(MATERIAL_FINISHES) as MaterialFinish[]).map((fin) => (
                  <button
                    key={fin}
                    className={`prim-btn ${materialFinish === fin ? 'active-prim' : ''}`}
                    onClick={() => {
                      const preset = MATERIAL_FINISHES[fin];
                      setMaterialFinish(fin);
                      setPreviewRoughness(preset.roughness);
                      setPreviewMetalness(preset.metalness);
                      if (preset.defaultColor) setPaintColor(preset.defaultColor);
                    }}
                  >
                    {MATERIAL_FINISHES[fin].label}
                  </button>
                ))}
              </div>

              <label className="slider-field">
                <div className="field-row">
                  <span>Rugosidade (fosco ↔ liso)</span>
                  <span>{previewRoughness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={previewRoughness}
                  onChange={(e) => setPreviewRoughness(Number(e.target.value))}
                />
              </label>
              <label className="slider-field">
                <div className="field-row">
                  <span>Intensidade metálica</span>
                  <span>{previewMetalness.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={previewMetalness}
                  onChange={(e) => setPreviewMetalness(Number(e.target.value))}
                />
              </label>

              <button className="btn btn-primary btn-sm" style={{ width: '100%', marginTop: 6 }} onClick={applyMaterialToSelected}>
                Aplicar Material {paintTarget === 'object' ? 'ao Objeto' : '(Acabamento)'}
              </button>
            </div>
          ) : editorMode === 'edit' && selectedObj && selectedObj.type !== 'group' ? (
            <div className="panel-section">
              <div className="panel-title">
                <Sparkles size={14} /> Edição de Malha
              </div>
              <p className="muted-xs" style={{ marginBottom: 8 }}>
                Objeto: <strong>{selectedObj.name}</strong>. Clique na malha para selecionar elementos.
              </p>
              <div className="segmented" style={{ marginBottom: 12 }}>
                <button
                  className={meshSelectMode === 'vertex' ? 'active' : ''}
                  onClick={() => setMeshSelectMode('vertex')}
                >
                  Vértice
                </button>
                <button
                  className={meshSelectMode === 'edge' ? 'active' : ''}
                  onClick={() => setMeshSelectMode('edge')}
                >
                  Aresta
                </button>
                <button
                  className={meshSelectMode === 'face' ? 'active' : ''}
                  onClick={() => setMeshSelectMode('face')}
                >
                  Face
                </button>
              </div>

              <div className="info-box" style={{ marginBottom: 12 }}>
                {selectedElement
                  ? `Selecionado: ${selectedElement.mode} #${selectedElement.index}`
                  : 'Nenhum elemento selecionado. Clique diretamente sobre a geometria.'}
              </div>

              <div className="stack-xs">
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={selectedElement?.mode !== 'face'}
                  onClick={() =>
                    applyMeshOp('Extrusão', (g) => extrudeFace(g, selectedElement?.index ?? 0, 0.25))
                  }
                >
                  Extrusão da Face
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={selectedElement?.mode !== 'face'}
                  onClick={() => applyMeshOp('Inset', (g) => insetFace(g, selectedElement?.index ?? 0, 0.28))}
                >
                  Inset da Face
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={selectedElement?.mode !== 'face'}
                  onClick={() =>
                    applyMeshOp('Bevel', (g) => bevelFace(g, selectedElement?.index ?? 0, 0.22, 0.12))
                  }
                >
                  Bevel (Chanfro)
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={selectedElement?.mode !== 'face'}
                  onClick={() => applyMeshOp('Corte', (g) => splitFaceCenter(g, selectedElement?.index ?? 0))}
                >
                  <Scissors size={13} /> Cortar Face ao Centro
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => applyMeshOp('Subdivisão', (g) => subdivideGeometry(g))}
                >
                  Subdividir Malha
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => applyMeshOp('Suavização de Normais', (g) => smoothNormals(g))}
                >
                  Suavizar Normais
                </button>

                <div className="row-gap-xs" style={{ marginTop: 4 }}>
                  <button
                    className="btn btn-ghost btn-xs flex-1"
                    onClick={() => applyMeshOp('Espelho X', (g) => mirrorGeometry(g, 'x'))}
                  >
                    <FlipHorizontal size={12} /> X
                  </button>
                  <button
                    className="btn btn-ghost btn-xs flex-1"
                    onClick={() => applyMeshOp('Espelho Y', (g) => mirrorGeometry(g, 'y'))}
                  >
                    Y
                  </button>
                  <button
                    className="btn btn-ghost btn-xs flex-1"
                    onClick={() => applyMeshOp('Espelho Z', (g) => mirrorGeometry(g, 'z'))}
                  >
                    Z
                  </button>
                </div>

                {selectedElement && (
                  <div style={{ marginTop: 8 }}>
                    <div className="muted-xs" style={{ marginBottom: 4 }}>
                      Mover {selectedElement.mode} (precisão: {moveStep})
                    </div>
                    <div className="nudge-grid">
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => nudgeSelectedElement(new THREE.Vector3(-moveStep, 0, 0))}
                      >
                        <span className="axis-x">-X</span>
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => nudgeSelectedElement(new THREE.Vector3(moveStep, 0, 0))}
                      >
                        <span className="axis-x">+X</span>
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => nudgeSelectedElement(new THREE.Vector3(0, -moveStep, 0))}
                      >
                        <span className="axis-y">-Y</span>
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => nudgeSelectedElement(new THREE.Vector3(0, moveStep, 0))}
                      >
                        <span className="axis-y">+Y</span>
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => nudgeSelectedElement(new THREE.Vector3(0, 0, -moveStep))}
                      >
                        <span className="axis-z">-Z</span>
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => nudgeSelectedElement(new THREE.Vector3(0, 0, moveStep))}
                      >
                        <span className="axis-z">+Z</span>
                      </button>
                    </div>
                    <div className="muted-xs" style={{ marginTop: 4 }}>
                      Dica: arraste as setas coloridas direto na viewport ou use os botões acima em telas sensíveis ao toque.
                    </div>
                  </div>
                )}
              </div>
              <p className="muted-xs" style={{ marginTop: 10 }}>
                Todas as operações atualizam a geometria real e podem ser desfeitas com Ctrl+Z (até 30 estados em memória).
              </p>
            </div>
          ) : selectedObj ? (
            <>
              <div className="panel-section">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <div className="panel-title" style={{ marginBottom: 0 }}>
                    Transformação
                  </div>
                  <button
                    className="btn btn-ghost btn-xs"
                    title="Redefinir posição, rotação e escala"
                    onClick={() => updateSelected({ position: [0, 0.5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] })}
                  >
                    <RotateCcw size={12} /> Resetar
                  </button>
                </div>
                {(['position', 'rotation', 'scale'] as const).map((field) => (
                  <div className="transform-group" key={field}>
                    <label className="field-label">
                      {field === 'position' ? 'Posição' : field === 'rotation' ? 'Rotação (°)' : 'Escala'}
                    </label>
                    <div className="vec3-inputs">
                      {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                        <label key={axis} className="vec-field">
                          <span className={`axis-${axis.toLowerCase()}`}>{axis}</span>
                          <input
                            type="number"
                            step={field === 'rotation' ? 5 : 0.1}
                            value={
                              field === 'rotation'
                                ? radToDeg(selectedObj.rotation[idx])
                                : selectedObj[field][idx]
                            }
                            onChange={(e) => setNumVec(field, idx as 0 | 1 | 2, Number(e.target.value))}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {selectedObj.type !== 'group' && (
                <div className="panel-section">
                  <div className="panel-title">Material</div>
                  <div className="field-row">
                    <span>Cor base</span>
                    <input
                      type="color"
                      value={selectedObj.material.color}
                      onChange={(e) =>
                        updateSelected({ material: { ...selectedObj.material, color: e.target.value } })
                      }
                    />
                  </div>
                  <div className="field-row">
                    <span>Emissão</span>
                    <input
                      type="color"
                      value={selectedObj.material.emissive || '#000000'}
                      onChange={(e) =>
                        updateSelected({ material: { ...selectedObj.material, emissive: e.target.value } })
                      }
                    />
                  </div>
                  <label className="slider-field">
                    <div className="field-row">
                      <span>Rugosidade</span>
                      <span>{selectedObj.material.roughness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={selectedObj.material.roughness}
                      onChange={(e) =>
                        updateSelected({
                          material: { ...selectedObj.material, roughness: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="slider-field">
                    <div className="field-row">
                      <span>Metalicidade</span>
                      <span>{selectedObj.material.metalness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={selectedObj.material.metalness}
                      onChange={(e) =>
                        updateSelected({
                          material: { ...selectedObj.material, metalness: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="slider-field">
                    <div className="field-row">
                      <span>Opacidade</span>
                      <span>{selectedObj.material.opacity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.02}
                      value={selectedObj.material.opacity}
                      onChange={(e) =>
                        updateSelected({
                          material: { ...selectedObj.material, opacity: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedObj.material.flatShading)}
                      onChange={(e) =>
                        updateSelected({
                          material: { ...selectedObj.material, flatShading: e.target.checked },
                        })
                      }
                    />
                    Sombreamento facetado (Flat)
                  </label>
                </div>
              )}

              {selectedObj.type !== 'group' && (
                <AdvancedStudioPanel
                  selectedObj={selectedObj}
                  allObjects={scene.objects}
                  paintColor={paintColor}
                  onCreateRig={handleCreateRig}
                  onRemoveRig={handleRemoveRig}
                  onSetRigClip={handleSetRigClip}
                  onSetRigPose={handleSetRigPose}
                  onRunCsg={handleRunCsg}
                  onAddModifier={handleAddModifier}
                  onToggleModifier={handleToggleModifier}
                  onRemoveModifier={handleRemoveModifier}
                  onApplyModifiers={handleApplyModifiers}
                  onInitUVPaint={handleInitUVPaint}
                  onAddUVLayer={handleAddUVLayer}
                  onSelectUVLayer={handleSelectUVLayer}
                  onToggleUVLayer={handleToggleUVLayer}
                  onOpacityUVLayer={handleOpacityUVLayer}
                  onReorderUVLayer={handleReorderUVLayer}
                  onMergeUVLayerDown={handleMergeUVLayerDown}
                  onDeleteUVLayer={handleDeleteUVLayer}
                  onStampUVBrush={handleStampUVBrush}
                  onFillUVGradient={handleFillUVGradient}
                />
              )}
            </>
          ) : (
            <div className="panel-section">
              <div className="panel-title">Inspetor</div>
              <div className="empty-mini">Selecione um objeto na cena ou na lista para editar suas propriedades.</div>
            </div>
          )}

          <div className="panel-section">
            <div className="panel-title">Apresentação & Visibilidade</div>
            <label className="field-row">
              <span>Iluminação</span>
              <select
                className="select-compact"
                value={scene.lightingPreset}
                onChange={(e) =>
                  commitScene({ ...scene, lightingPreset: e.target.value as LightingPreset })
                }
              >
                <option value="studio">Estúdio</option>
                <option value="warm">Quente</option>
                <option value="cool">Fria</option>
                <option value="dramatic">Dramática</option>
              </select>
            </label>
            <div className="field-row">
              <span>Cor do fundo</span>
              <input
                type="color"
                value={scene.backgroundColor}
                onChange={(e) => commitScene({ ...scene, backgroundColor: e.target.value })}
              />
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => {
                  setIsPublic(e.target.checked);
                  setSaveState('dirty');
                }}
              />
              Publicar na galeria ao salvar
            </label>
          </div>
        </aside>
      </div>

      {showVersions && (
        <VersionsModal
          versions={activeProject?.versions || []}
          onSaveVersion={() => void saveProject(true)}
          onRestore={(s, label) => {
            commitScene(cloneScene(s));
            setShowVersions(false);
            notify(`Versão "${label}" restaurada.`, 'info');
          }}
          onClose={() => setShowVersions(false)}
        />
      )}

      {snapshotPreview && (
        <SnapshotModal
          dataUrl={snapshotPreview}
          projectTitle={projectTitle}
          onClose={() => setSnapshotPreview(null)}
        />
      )}

      {showReplay && <ReplayModal frames={replayFrames} onClose={() => setShowReplay(false)} />}

      {showSubmitModal && (
        <SubmitCompetitionModal
          title={submitTitle}
          description={submitDesc}
          acceptedRules={acceptedRules}
          onTitleChange={setSubmitTitle}
          onDescriptionChange={setSubmitDesc}
          onAcceptedRulesChange={setAcceptedRules}
          onConfirm={() => void handleSubmitCompetition()}
          onClose={() => setShowSubmitModal(false)}
        />
      )}
    </div>
  );
};
