import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type {
  AxisConstraint,
  CameraMode,
  CustomGeometryData,
  EditorMode,
  LightingPreset,
  MeshSelectMode,
  PaintTarget,
  SceneData,
  SceneObjectData,
  SculptSettings,
  TransformMode,
  TransformSpace,
  Vec3,
  ViewPreset,
} from '@shared/types';
import { DEFAULT_SCULPT_SETTINGS } from '@shared/types';
import {
  createPrimitiveGeometry,
  dataToGeometry,
  geometryToData,
  getCoincidentElementIndices,
  getElementLocalCenter,
  paintBrushAtPoint,
  paintFaceColor,
  translateVertices,
} from '../geometry/meshOps';
import {
  applyGrabOffset,
  applySculptBrush,
  captureGrabSnapshot,
  type GrabSnapshot,
} from '../sculpt/sculptOps';
import { applyModifierStack } from '../geometry/csgOps';
import {
  buildSkinnedMeshFromRig,
  updateSkinnedMeshAnimation,
  validateRigData,
} from '../rigging/rigOps';
import {
  buildCanvasTextureFromDocument,
  deserializeUVPaintData,
  ensureGeometryUVs,
} from '../painting/uvPaintLayers';

export interface PaintBrushSettings {
  target: PaintTarget;
  color: string;
  radius: number;
  strength: number;
  softness: number;
  mirrorX?: boolean;
  eraser?: boolean;
}

export interface EngineCallbacks {
  onSelectObject?: (id: string | null) => void;
  onTransformChange?: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onTransformEnd?: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onEditElementSelect?: (element: { mode: MeshSelectMode; index: number } | null) => void;
  onElementGeometryCommit?: (id: string, geomData: CustomGeometryData, enableVertexColors?: boolean) => void;
  onTransformActivity?: (info: { active: boolean; delta: Vec3; label: string } | null) => void;
}

export class ViewportEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private perspCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.Camera;
  private cameraMode: CameraMode = 'perspective';
  private orbit: OrbitControls;
  private transform: TransformControls;
  private grid: THREE.GridHelper;
  private axes: THREE.AxesHelper;
  private lightGroup: THREE.Group;
  private objectsGroup: THREE.Group;
  private highlightGroup: THREE.Group;
  private brushCursor: THREE.Mesh;
  private mirrorBrushCursor: THREE.Mesh;
  private editProxy = new THREE.Object3D();
  private meshMap = new Map<string, THREE.Object3D>();
  private sceneObjectsRef: SceneObjectData[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private rafId = 0;
  private resizeObserver: ResizeObserver;
  private readOnly: boolean;
  private wireframe = false;
  private editorMode: EditorMode = 'object';
  private meshSelectMode: MeshSelectMode = 'face';
  private transformSpace: TransformSpace = 'world';
  private axisConstraint: AxisConstraint = 'XYZ';
  private paintSettings: PaintBrushSettings = {
    target: 'object',
    color: '#38bdf8',
    radius: 0.4,
    strength: 0.65,
    softness: 0.5,
  };
  private sculptSettings: SculptSettings = { ...DEFAULT_SCULPT_SETTINGS };
  private selectedId: string | null = null;
  private selectedElement: { mode: MeshSelectMode; index: number } | null = null;
  private callbacks: EngineCallbacks;
  private isDraggingGizmo = false;
  private isPaintingBrush = false;
  private paintDirty = false;
  private isSculpting = false;
  private sculptDirty = false;
  private sculptStartGeom: THREE.BufferGeometry | null = null;
  private sculptLastLocalPt: THREE.Vector3 | null = null;
  private grabSnapshot: GrabSnapshot | null = null;
  private grabPlane = new THREE.Plane();
  private grabStartWorld = new THREE.Vector3();
  private pointerDownPos = { x: 0, y: 0 };

  // Estado para cancelamento de transformação e edição de elemento
  private dragStartObjectTransform: { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3 } | null = null;
  private dragStartProxyLocal: THREE.Vector3 | null = null;
  private dragStartElementGeom: THREE.BufferGeometry | null = null;
  private dragElementIndices: number[] = [];

  constructor(container: HTMLElement, options: { readOnly?: boolean; callbacks?: EngineCallbacks } = {}) {
    this.container = container;
    this.readOnly = Boolean(options.readOnly);
    this.callbacks = options.callbacks || {};

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0f172a');

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.perspCamera = new THREE.PerspectiveCamera(45, w / h, 0.1, 200);
    this.perspCamera.position.set(4.8, 3.6, 5.2);

    const aspect = w / h;
    const frustum = 6;
    this.orthoCamera = new THREE.OrthographicCamera(
      (-frustum * aspect) / 2,
      (frustum * aspect) / 2,
      frustum / 2,
      -frustum / 2,
      0.1,
      200
    );
    this.orthoCamera.position.copy(this.perspCamera.position);
    this.activeCamera = this.perspCamera;

    this.orbit = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.target.set(0, 0.8, 0);
    this.orbit.update();

    this.grid = new THREE.GridHelper(20, 20, '#334155', '#1e293b');
    this.scene.add(this.grid);

    this.axes = new THREE.AxesHelper(2.8);
    this.axes.position.y = 0.005;
    this.scene.add(this.axes);

    this.lightGroup = new THREE.Group();
    this.scene.add(this.lightGroup);
    this.setLightingPreset('studio');

    this.objectsGroup = new THREE.Group();
    this.scene.add(this.objectsGroup);

    this.highlightGroup = new THREE.Group();
    this.scene.add(this.highlightGroup);

    this.scene.add(this.editProxy);

    this.brushCursor = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.85 })
    );
    this.brushCursor.visible = false;
    this.scene.add(this.brushCursor);

    this.mirrorBrushCursor = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.65 })
    );
    this.mirrorBrushCursor.visible = false;
    this.scene.add(this.mirrorBrushCursor);

    this.transform = new TransformControls(this.activeCamera, this.renderer.domElement);
    this.transform.setSize(0.8);
    if (!this.readOnly) {
      this.scene.add(this.transform.getHelper());
    }

    this.transform.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean(event.value);
      this.isDraggingGizmo = dragging;
      this.orbit.enabled = !dragging;

      if (dragging) {
        this.beginGizmoDrag();
      } else {
        this.finishGizmoDrag();
      }
    });

    this.transform.addEventListener('objectChange', () => {
      if (!this.isDraggingGizmo || !this.selectedId) return;

      if (this.editorMode === 'edit' && this.transform.object === this.editProxy) {
        const mesh = this.meshMap.get(this.selectedId);
        if (mesh instanceof THREE.Mesh && this.dragStartElementGeom && this.dragStartProxyLocal) {
          const curLocal = mesh.worldToLocal(this.editProxy.position.clone());
          const delta = curLocal.sub(this.dragStartProxyLocal);
          const next = translateVertices(this.dragStartElementGeom, this.dragElementIndices, delta);
          mesh.geometry.dispose();
          mesh.geometry = next;
          this.renderEditHighlight();
          this.callbacks.onTransformActivity?.({
            active: true,
            delta: [r3(delta.x), r3(delta.y), r3(delta.z)],
            label: `${this.meshSelectMode} (${this.axisConstraint})`,
          });
        }
        return;
      }

      const obj = this.meshMap.get(this.selectedId);
      if (obj) {
        const delta: Vec3 = this.dragStartObjectTransform
          ? [
              r3(obj.position.x - this.dragStartObjectTransform.pos.x),
              r3(obj.position.y - this.dragStartObjectTransform.pos.y),
              r3(obj.position.z - this.dragStartObjectTransform.pos.z),
            ]
          : [0, 0, 0];
        this.callbacks.onTransformActivity?.({
          active: true,
          delta,
          label: `objeto (${this.transformSpace === 'local' ? 'local' : 'global'} · ${this.axisConstraint})`,
        });
        this.callbacks.onTransformChange?.(
          this.selectedId,
          [r3(obj.position.x), r3(obj.position.y), r3(obj.position.z)],
          [r3(obj.rotation.x), r3(obj.rotation.y), r3(obj.rotation.z)],
          [r3(obj.scale.x), r3(obj.scale.y), r3(obj.scale.z)]
        );
      }
    });

    if (!this.readOnly) {
      const dom = this.renderer.domElement;
      dom.addEventListener('pointerdown', this.handlePointerDown);
      dom.addEventListener('pointermove', this.handlePointerMove);
      dom.addEventListener('pointerup', this.handlePointerUp);
      dom.addEventListener('pointercancel', this.handlePointerCancel);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    const animate = (now = performance.now()) => {
      this.rafId = requestAnimationFrame(animate);
      for (const obj of this.meshMap.values()) {
        if (obj instanceof THREE.SkinnedMesh && obj.userData?.formaRig) {
          const rig = obj.userData.formaRig.rig;
          if (!rig.activePoseId && rig.activeClip && rig.activeClip !== 'rest') {
            updateSkinnedMeshAnimation(obj, rig.activeClip, now * 0.001);
          }
        }
      }
      this.orbit.update();
      this.renderer.render(this.scene, this.activeCamera);
    };
    animate();
  }

  private beginGizmoDrag() {
    if (!this.selectedId) return;
    if (this.editorMode === 'edit' && this.transform.object === this.editProxy) {
      const mesh = this.meshMap.get(this.selectedId);
      if (mesh instanceof THREE.Mesh && this.selectedElement) {
        this.dragStartElementGeom = mesh.geometry.clone();
        this.dragElementIndices = getCoincidentElementIndices(
          mesh.geometry,
          this.selectedElement.mode,
          this.selectedElement.index
        );
        this.dragStartProxyLocal = mesh.worldToLocal(this.editProxy.position.clone());
      }
      return;
    }

    const obj = this.meshMap.get(this.selectedId);
    if (obj) {
      this.dragStartObjectTransform = {
        pos: obj.position.clone(),
        rot: obj.rotation.clone(),
        scale: obj.scale.clone(),
      };
    }
  }

  private finishGizmoDrag() {
    if (!this.selectedId) {
      this.callbacks.onTransformActivity?.(null);
      return;
    }
    if (this.editorMode === 'edit' && this.dragStartElementGeom) {
      const mesh = this.meshMap.get(this.selectedId);
      if (mesh instanceof THREE.Mesh) {
        this.callbacks.onElementGeometryCommit?.(this.selectedId, geometryToData(mesh.geometry));
      }
      this.dragStartElementGeom.dispose();
      this.dragStartElementGeom = null;
      this.dragStartProxyLocal = null;
      this.dragElementIndices = [];
      this.attachEditProxy();
      this.callbacks.onTransformActivity?.(null);
      return;
    }

    const obj = this.meshMap.get(this.selectedId);
    if (obj && this.dragStartObjectTransform) {
      this.callbacks.onTransformEnd?.(
        this.selectedId,
        [r3(obj.position.x), r3(obj.position.y), r3(obj.position.z)],
        [r3(obj.rotation.x), r3(obj.rotation.y), r3(obj.rotation.z)],
        [r3(obj.scale.x), r3(obj.scale.y), r3(obj.scale.z)]
      );
    }
    this.dragStartObjectTransform = null;
    this.callbacks.onTransformActivity?.(null);
  }

  public cancelActiveTransform(): boolean {
    if (!this.selectedId) return false;
    let cancelled = false;
    if (this.isSculpting && this.sculptStartGeom) {
      const mesh = this.getSelectedMesh();
      if (mesh) {
        mesh.geometry.dispose();
        mesh.geometry = this.sculptStartGeom.clone();
      }
      this.sculptStartGeom.dispose();
      this.sculptStartGeom = null;
      this.isSculpting = false;
      this.sculptDirty = false;
      this.grabSnapshot = null;
      this.sculptLastLocalPt = null;
      this.orbit.enabled = true;
      return true;
    }
    if (this.editorMode === 'edit' && this.dragStartElementGeom) {
      const mesh = this.meshMap.get(this.selectedId);
      if (mesh instanceof THREE.Mesh) {
        mesh.geometry.dispose();
        mesh.geometry = this.dragStartElementGeom.clone();
        this.renderEditHighlight();
      }
      this.dragStartElementGeom.dispose();
      this.dragStartElementGeom = null;
      this.dragStartProxyLocal = null;
      this.dragElementIndices = [];
      this.attachEditProxy();
      cancelled = true;
    } else if (this.dragStartObjectTransform) {
      const obj = this.meshMap.get(this.selectedId);
      if (obj) {
        obj.position.copy(this.dragStartObjectTransform.pos);
        obj.rotation.copy(this.dragStartObjectTransform.rot);
        obj.scale.copy(this.dragStartObjectTransform.scale);
        this.callbacks.onTransformChange?.(
          this.selectedId,
          [r3(obj.position.x), r3(obj.position.y), r3(obj.position.z)],
          [r3(obj.rotation.x), r3(obj.rotation.y), r3(obj.rotation.z)],
          [r3(obj.scale.x), r3(obj.scale.y), r3(obj.scale.z)]
        );
      }
      this.dragStartObjectTransform = null;
      cancelled = true;
    }
    this.isDraggingGizmo = false;
    this.orbit.enabled = true;
    this.callbacks.onTransformActivity?.(null);
    return cancelled;
  }

  private updateRay(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.activeCamera);
  }

  private getSelectedMesh(): THREE.Mesh | null {
    if (!this.selectedId) return null;
    const obj = this.meshMap.get(this.selectedId);
    return obj instanceof THREE.Mesh ? obj : null;
  }

  private getSelectedBaseHex(): string {
    const d = this.sceneObjectsRef.find((o) => o.id === this.selectedId);
    return d?.material.color || '#94a3b8';
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    if (this.editorMode === 'sculpt' && e.button === 0) {
      const mesh = this.getSelectedMesh();
      if (!mesh) return;
      this.updateRay(e);
      const hits = this.raycaster.intersectObject(mesh, false);
      if (hits.length > 0 && hits[0].face) {
        const hit = hits[0];
        this.isSculpting = true;
        this.sculptDirty = false;
        this.orbit.enabled = false;
        this.sculptStartGeom = mesh.geometry.clone();
        try {
          this.renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture error
        }

        const localPt = mesh.worldToLocal(hit.point.clone());
        const avgScale = (Math.abs(mesh.scale.x) + Math.abs(mesh.scale.y) + Math.abs(mesh.scale.z)) / 3 || 1;
        const localSettings: SculptSettings = {
          ...this.sculptSettings,
          radius: this.sculptSettings.radius / avgScale,
          invert: this.sculptSettings.invert !== e.altKey,
        };

        if (this.sculptSettings.brush === 'grab' && !e.shiftKey) {
          this.grabSnapshot = captureGrabSnapshot(mesh.geometry, localPt, localSettings);
          this.grabStartWorld.copy(hit.point);
          const camDir = new THREE.Vector3();
          this.activeCamera.getWorldDirection(camDir);
          this.grabPlane.setFromNormalAndCoplanarPoint(camDir.negate(), hit.point);
          this.sculptDirty = true;
        } else {
          this.sculptLastLocalPt = localPt.clone();
          this.applySculptAtHit(mesh, hit.point, hit.face!.normal, e);
        }
      }
      return;
    }

    if (this.editorMode === 'paint' && this.paintSettings.target === 'brush' && e.button === 0) {
      const mesh = this.getSelectedMesh();
      if (!mesh) return;
      this.updateRay(e);
      const hits = this.raycaster.intersectObject(mesh, false);
      if (hits.length > 0) {
        this.isPaintingBrush = true;
        this.paintDirty = true;
        this.orbit.enabled = false;
        this.applyBrushStroke(mesh, hits[0].point);
      }
    }
  };

  private applySculptAtHit(
    mesh: THREE.Mesh,
    worldPoint: THREE.Vector3,
    localFaceNormal: THREE.Vector3,
    e: PointerEvent
  ) {
    const localPt = mesh.worldToLocal(worldPoint.clone());
    const avgScale = (Math.abs(mesh.scale.x) + Math.abs(mesh.scale.y) + Math.abs(mesh.scale.z)) / 3 || 1;
    const localRadius = Math.max(0.05, this.sculptSettings.radius / avgScale);
    const localSettings: SculptSettings = {
      ...this.sculptSettings,
      radius: localRadius,
      invert: this.sculptSettings.invert !== e.altKey,
    };

    const camLocal = mesh.worldToLocal(this.activeCamera.position.clone());
    const cameraDir = camLocal.sub(localPt).normalize();
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1;

    // Interpolação de amostras por espaçamento para evitar lacunas em movimentos rápidos
    const stepDist = Math.max(0.02, localRadius * Math.max(0.08, this.sculptSettings.spacing));
    const startPt = this.sculptLastLocalPt ? this.sculptLastLocalPt.clone() : localPt.clone();
    const totalDist = startPt.distanceTo(localPt);
    const steps = Math.min(12, Math.max(1, Math.ceil(totalDist / stepDist)));

    for (let s = 1; s <= steps; s++) {
      const interp = startPt.clone().lerp(localPt, s / steps);
      const res = applySculptBrush(
        mesh.geometry,
        {
          point: interp,
          normal: localFaceNormal,
          cameraDir,
          pressure,
          temporarySmooth: e.shiftKey,
        },
        localSettings
      );
      if (res.modified) this.sculptDirty = true;
    }

    this.sculptLastLocalPt = localPt.clone();
    this.renderEditHighlight();
  }

  private handlePointerCancel = () => {
    if (this.isSculpting) {
      this.cancelActiveTransform();
    }
    this.isPaintingBrush = false;
    this.orbit.enabled = true;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.editorMode === 'sculpt') {
      const mesh = this.getSelectedMesh();
      if (!mesh) {
        this.brushCursor.visible = false;
        this.mirrorBrushCursor.visible = false;
        return;
      }

      this.updateRay(e);

      // Pincel Grab ativo: arrasta no plano da câmera
      if (this.isSculpting && this.grabSnapshot) {
        const hitPlane = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.grabPlane, hitPlane)) {
          const startLocal = mesh.worldToLocal(this.grabStartWorld.clone());
          const curLocal = mesh.worldToLocal(hitPlane.clone());
          const localDelta = curLocal.sub(startLocal);
          applyGrabOffset(mesh.geometry, this.grabSnapshot, localDelta);
          this.sculptDirty = true;
        }
        return;
      }

      const hits = this.raycaster.intersectObject(mesh, false);
      if (hits.length > 0 && hits[0].face) {
        const hit = hits[0];
        const face = hit.face!;
        const worldNormal = face.normal.clone().transformDirection(mesh.matrixWorld).normalize();
        const isSub = (this.sculptSettings.brush === 'subtract') !== (this.sculptSettings.invert !== e.altKey);
        const cursorColor =
          this.sculptSettings.brush === 'mask'
            ? '#a855f7'
            : e.shiftKey || this.sculptSettings.brush === 'smooth'
              ? '#22c55e'
              : isSub
                ? '#f97316'
                : '#38bdf8';

        this.brushCursor.visible = true;
        this.brushCursor.position.copy(hit.point).addScaledVector(worldNormal, 0.015);
        this.brushCursor.lookAt(this.brushCursor.position.clone().add(worldNormal));
        this.brushCursor.scale.setScalar(Math.max(0.05, this.sculptSettings.radius));
        (this.brushCursor.material as THREE.MeshBasicMaterial).color.set(cursorColor);

        // Cursor espelhado secundário (mostra simetria ativa no espaço local)
        const sym = this.sculptSettings.symmetry;
        if (sym.x || sym.y || sym.z) {
          const localPt = mesh.worldToLocal(hit.point.clone());
          const mirroredLocal = new THREE.Vector3(
            sym.x ? -localPt.x : localPt.x,
            sym.y ? -localPt.y : localPt.y,
            sym.z ? -localPt.z : localPt.z
          );
          const mirroredWorld = mesh.localToWorld(mirroredLocal);
          const mNormLocal = new THREE.Vector3(
            sym.x ? -face.normal.x : face.normal.x,
            sym.y ? -face.normal.y : face.normal.y,
            sym.z ? -face.normal.z : face.normal.z
          );
          const mNormWorld = mNormLocal.transformDirection(mesh.matrixWorld).normalize();
          this.mirrorBrushCursor.visible = true;
          this.mirrorBrushCursor.position.copy(mirroredWorld).addScaledVector(mNormWorld, 0.015);
          this.mirrorBrushCursor.lookAt(this.mirrorBrushCursor.position.clone().add(mNormWorld));
          this.mirrorBrushCursor.scale.setScalar(Math.max(0.05, this.sculptSettings.radius));
        } else {
          this.mirrorBrushCursor.visible = false;
        }

        if (this.isSculpting) {
          this.applySculptAtHit(mesh, hit.point, face.normal, e);
        }
      } else {
        this.brushCursor.visible = false;
        this.mirrorBrushCursor.visible = false;
      }
      return;
    }

    this.mirrorBrushCursor.visible = false;
    if (this.editorMode !== 'paint' || this.paintSettings.target !== 'brush') {
      this.brushCursor.visible = false;
      return;
    }
    const mesh = this.getSelectedMesh();
    if (!mesh) {
      this.brushCursor.visible = false;
      return;
    }
    this.updateRay(e);
    const hits = this.raycaster.intersectObject(mesh, false);
    if (hits.length > 0 && hits[0].face) {
      const hit = hits[0];
      const face = hit.face!;
      const worldNormal = face.normal.clone().transformDirection(mesh.matrixWorld).normalize();
      this.brushCursor.visible = true;
      this.brushCursor.position.copy(hit.point).addScaledVector(worldNormal, 0.015);
      this.brushCursor.lookAt(this.brushCursor.position.clone().add(worldNormal));
      this.brushCursor.scale.setScalar(Math.max(0.05, this.paintSettings.radius));
      (this.brushCursor.material as THREE.MeshBasicMaterial).color.set(this.paintSettings.color);

      if (this.isPaintingBrush) {
        this.applyBrushStroke(mesh, hit.point);
      }
    } else {
      this.brushCursor.visible = false;
    }
  };

  private applyBrushStroke(mesh: THREE.Mesh, worldPoint: THREE.Vector3) {
    const localPt = mesh.worldToLocal(worldPoint.clone());
    const avgScale = (Math.abs(mesh.scale.x) + Math.abs(mesh.scale.y) + Math.abs(mesh.scale.z)) / 3 || 1;
    const localRadius = this.paintSettings.radius / avgScale;
    const next = paintBrushAtPoint(
      mesh.geometry,
      localPt,
      localRadius,
      this.paintSettings.strength,
      this.paintSettings.softness,
      this.paintSettings.color,
      this.getSelectedBaseHex(),
      { mirrorX: Boolean(this.paintSettings.mirrorX), eraser: Boolean(this.paintSettings.eraser) }
    );
    mesh.geometry.dispose();
    mesh.geometry = next;
    if (mesh.material instanceof THREE.MeshStandardMaterial) {
      mesh.material.vertexColors = true;
      mesh.material.color.set('#ffffff');
      mesh.material.needsUpdate = true;
    }
  }

  private handlePointerUp = (e: PointerEvent) => {
    if (this.isSculpting) {
      this.isSculpting = false;
      this.orbit.enabled = true;
      this.grabSnapshot = null;
      this.sculptLastLocalPt = null;
      if (this.sculptStartGeom) {
        this.sculptStartGeom.dispose();
        this.sculptStartGeom = null;
      }
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (this.sculptDirty && this.selectedId) {
        this.sculptDirty = false;
        const mesh = this.getSelectedMesh();
        if (mesh) {
          this.callbacks.onElementGeometryCommit?.(this.selectedId, geometryToData(mesh.geometry));
        }
      }
      return;
    }

    if (this.isPaintingBrush) {
      this.isPaintingBrush = false;
      this.orbit.enabled = true;
      if (this.paintDirty && this.selectedId) {
        this.paintDirty = false;
        const mesh = this.getSelectedMesh();
        if (mesh) {
          this.callbacks.onElementGeometryCommit?.(this.selectedId, geometryToData(mesh.geometry), true);
        }
      }
      return;
    }

    if (this.isDraggingGizmo) return;
    const dx = Math.abs(e.clientX - this.pointerDownPos.x);
    const dy = Math.abs(e.clientY - this.pointerDownPos.y);
    if (dx > 5 || dy > 5) return;

    this.updateRay(e);

    if (this.editorMode === 'paint' && this.paintSettings.target === 'face') {
      const mesh = this.getSelectedMesh();
      if (mesh) {
        const hits = this.raycaster.intersectObject(mesh, false);
        if (hits.length > 0 && typeof hits[0].faceIndex === 'number' && this.selectedId) {
          const next = paintFaceColor(
            mesh.geometry,
            hits[0].faceIndex,
            this.paintSettings.color,
            this.getSelectedBaseHex()
          );
          mesh.geometry.dispose();
          mesh.geometry = next;
          if (mesh.material instanceof THREE.MeshStandardMaterial) {
            mesh.material.vertexColors = true;
            mesh.material.color.set('#ffffff');
            mesh.material.needsUpdate = true;
          }
          this.callbacks.onElementGeometryCommit?.(this.selectedId, geometryToData(mesh.geometry), true);
          return;
        }
      }
    }

    if (this.editorMode === 'edit' && this.selectedId) {
      const target = this.getSelectedMesh();
      if (target) {
        const hits = this.raycaster.intersectObject(target, false);
        if (hits.length > 0 && hits[0].faceIndex !== undefined) {
          const hit = hits[0];
          const faceIdx = hit.faceIndex ?? 0;
          if (this.meshSelectMode === 'face') {
            this.selectedElement = { mode: 'face', index: faceIdx };
          } else if (this.meshSelectMode === 'vertex') {
            const g = target.geometry;
            const pos = g.getAttribute('position');
            const idx = g.getIndex();
            const vIds = idx
              ? [idx.getX(faceIdx * 3), idx.getX(faceIdx * 3 + 1), idx.getX(faceIdx * 3 + 2)]
              : [faceIdx * 3, faceIdx * 3 + 1, faceIdx * 3 + 2];
            const localPt = target.worldToLocal(hit.point.clone());
            let bestV = vIds[0];
            let bestD = Infinity;
            for (const vi of vIds) {
              const v = new THREE.Vector3().fromBufferAttribute(pos, vi);
              const d = v.distanceTo(localPt);
              if (d < bestD) {
                bestD = d;
                bestV = vi;
              }
            }
            this.selectedElement = { mode: 'vertex', index: bestV };
          } else {
            this.selectedElement = { mode: 'edge', index: faceIdx * 3 };
          }
          this.renderEditHighlight();
          this.attachEditProxy();
          this.callbacks.onEditElementSelect?.(this.selectedElement);
          return;
        }
      }
      this.selectedElement = null;
      this.transform.detach();
      this.renderEditHighlight();
      this.callbacks.onEditElementSelect?.(null);
      return;
    }

    const meshes = Array.from(this.meshMap.values()).filter((o) => o instanceof THREE.Mesh && o.visible);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.objectId as string | undefined;
      if (id) {
        this.callbacks.onSelectObject?.(id);
        return;
      }
    }
    this.callbacks.onSelectObject?.(null);
  };

  private attachEditProxy() {
    if (this.readOnly || this.editorMode !== 'edit' || !this.selectedElement) {
      if (this.transform.object === this.editProxy) this.transform.detach();
      return;
    }
    const mesh = this.getSelectedMesh();
    if (!mesh) return;
    const centerLocal = getElementLocalCenter(mesh.geometry, this.selectedElement.mode, this.selectedElement.index);
    if (!centerLocal) return;
    const worldCenter = centerLocal.applyMatrix4(mesh.matrixWorld);
    this.editProxy.position.copy(worldCenter);
    this.editProxy.rotation.copy(mesh.rotation);
    this.transform.setMode('translate');
    this.transform.attach(this.editProxy);
  }

  private handleResize() {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.renderer.setSize(w, h);
    this.perspCamera.aspect = w / h;
    this.perspCamera.updateProjectionMatrix();
    const aspect = w / h;
    const frustum = 6;
    this.orthoCamera.left = (-frustum * aspect) / 2;
    this.orthoCamera.right = (frustum * aspect) / 2;
    this.orthoCamera.top = frustum / 2;
    this.orthoCamera.bottom = -frustum / 2;
    this.orthoCamera.updateProjectionMatrix();
  }

  public syncScene(sceneData: SceneData, selectedId: string | null) {
    this.scene.background = new THREE.Color(sceneData.backgroundColor || '#0f172a');
    this.selectedId = selectedId;
    this.sceneObjectsRef = sceneData.objects;

    const currentIds = new Set(sceneData.objects.map((o) => o.id));
    for (const [id, obj3d] of this.meshMap.entries()) {
      if (!currentIds.has(id)) {
        if (this.transform.object === obj3d) this.transform.detach();
        this.objectsGroup.remove(obj3d);
        this.disposeObject(obj3d);
        this.meshMap.delete(id);
      }
    }

    for (const data of sceneData.objects) {
      let obj3d = this.meshMap.get(data.id);
      const geomSig = getGeomSignature(data);
      const needsRebuild =
        !obj3d ||
        obj3d.userData.type !== data.type ||
        obj3d.userData.customGeomSig !== geomSig;

      if (needsRebuild) {
        if (obj3d) {
          if (this.transform.object === obj3d) this.transform.detach();
          this.objectsGroup.remove(obj3d);
          this.disposeObject(obj3d);
        }
        if (data.type === 'group') {
          obj3d = new THREE.Group();
        } else {
          const baseGeom = data.customGeometry ? dataToGeometry(data.customGeometry) : createPrimitiveGeometry(data.type);
          const geom = data.modifiers?.some((m) => m.enabled)
            ? applyModifierStack(baseGeom, data.modifiers)
            : baseGeom;
          if (geom !== baseGeom) baseGeom.dispose();
          ensureGeometryUVs(geom);
          const hasVC = Boolean(data.material.useVertexColors && geom.getAttribute('color'));
          const mat = new THREE.MeshStandardMaterial({
            color: hasVC || data.uvPaint ? '#ffffff' : data.material.color,
            vertexColors: hasVC,
            roughness: data.material.roughness,
            metalness: data.material.metalness,
            opacity: data.material.opacity,
            transparent: data.material.opacity < 1,
            emissive: data.material.emissive || '#000000',
            flatShading: Boolean(data.material.flatShading),
            wireframe: this.wireframe,
          });
          let mesh: THREE.Mesh;
          if (data.rig && validateRigData(data.rig).ok) {
            mesh = buildSkinnedMeshFromRig(geom, mat, data.rig);
            geom.dispose();
          } else {
            mesh = new THREE.Mesh(geom, mat);
          }
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          obj3d = mesh;
        }
        obj3d.userData.objectId = data.id;
        obj3d.userData.type = data.type;
        obj3d.userData.customGeomSig = geomSig;
        this.objectsGroup.add(obj3d);
        this.meshMap.set(data.id, obj3d);
      }

      if (obj3d) {
        obj3d.name = data.name;
        obj3d.visible = data.visible;
        if (!this.isDraggingGizmo) {
          obj3d.position.set(...data.position);
          obj3d.rotation.set(...data.rotation);
          obj3d.scale.set(...data.scale);
        }
        if (obj3d instanceof THREE.Mesh && obj3d.material instanceof THREE.MeshStandardMaterial) {
          const hasVC = Boolean(data.material.useVertexColors && obj3d.geometry.getAttribute('color'));
          if (obj3d.material.vertexColors !== hasVC) {
            obj3d.material.vertexColors = hasVC;
            obj3d.material.needsUpdate = true;
          }
          const uvSig = data.uvPaint
            ? `${data.material.color}|${data.uvPaint.layers.map((l) => `${l.id}:${l.visible}:${l.opacity}:${l.dataUrl.length}`).join(',')}`
            : '';
          if (obj3d.userData.uvPaintSig !== uvSig) {
            obj3d.userData.uvPaintSig = uvSig;
            if (data.uvPaint) {
              const targetMesh = obj3d;
              const baseCol = data.material.color;
              void deserializeUVPaintData(data.uvPaint).then((doc) => {
                if (targetMesh.userData.uvPaintSig !== uvSig) return;
                const tex = buildCanvasTextureFromDocument(doc, baseCol);
                if (tex && targetMesh.material instanceof THREE.MeshStandardMaterial) {
                  targetMesh.material.map?.dispose();
                  targetMesh.material.map = tex;
                  targetMesh.material.color.set('#ffffff');
                  targetMesh.material.needsUpdate = true;
                }
              });
            } else if (obj3d.material.map) {
              obj3d.material.map.dispose();
              obj3d.material.map = null;
              obj3d.material.needsUpdate = true;
            }
          }
          obj3d.material.color.set(hasVC || data.uvPaint ? '#ffffff' : data.material.color);
          obj3d.material.roughness = data.material.roughness;
          obj3d.material.metalness = data.material.metalness;
          obj3d.material.opacity = data.material.opacity;
          obj3d.material.transparent = data.material.opacity < 1;
          obj3d.material.emissive.set(data.material.emissive || '#000000');
          if (obj3d.material.flatShading !== Boolean(data.material.flatShading)) {
            obj3d.material.flatShading = Boolean(data.material.flatShading);
            obj3d.material.needsUpdate = true;
          }
          obj3d.material.wireframe = this.wireframe;
        }
      }
    }

    if (!this.readOnly && this.editorMode === 'object' && selectedId) {
      const target = this.meshMap.get(selectedId);
      const data = sceneData.objects.find((o) => o.id === selectedId);
      if (target && data && !data.locked && data.visible) {
        this.transform.attach(target);
      } else {
        this.transform.detach();
      }
    } else if (!this.readOnly && this.editorMode === 'edit' && this.selectedElement) {
      this.attachEditProxy();
    } else {
      this.transform.detach();
    }

    this.renderEditHighlight();
  }

  public getObjectGeometry(id: string): THREE.BufferGeometry | null {
    const obj = this.meshMap.get(id);
    if (obj instanceof THREE.Mesh) {
      return obj.geometry.clone();
    }
    return null;
  }

  public getObjectWorldMatrix(id: string): THREE.Matrix4 | null {
    const obj = this.meshMap.get(id);
    if (!obj) return null;
    obj.updateMatrixWorld(true);
    return obj.matrixWorld.clone();
  }

  public serializeGeometry(geom: THREE.BufferGeometry) {
    return geometryToData(geom);
  }

  public getSceneStats(): { vertices: number; triangles: number } {
    let vertices = 0;
    let triangles = 0;
    for (const obj of this.meshMap.values()) {
      if (obj instanceof THREE.Mesh && obj.visible) {
        const pos = obj.geometry.getAttribute('position');
        const idx = obj.geometry.getIndex();
        if (pos) vertices += pos.count;
        if (idx) triangles += Math.floor(idx.count / 3);
        else if (pos) triangles += Math.floor(pos.count / 3);
      }
    }
    return { vertices, triangles };
  }

  public setLightingPreset(preset: LightingPreset) {
    while (this.lightGroup.children.length > 0) {
      this.lightGroup.remove(this.lightGroup.children[0]);
    }
    if (preset === 'warm') {
      this.lightGroup.add(new THREE.HemisphereLight('#fde68a', '#3b2f2f', 0.85));
      const key = new THREE.DirectionalLight('#fed7aa', 1.6);
      key.position.set(5, 7, 4);
      key.castShadow = true;
      this.lightGroup.add(key);
      const fill = new THREE.DirectionalLight('#fb923c', 0.5);
      fill.position.set(-4, 2, -4);
      this.lightGroup.add(fill);
    } else if (preset === 'cool') {
      this.lightGroup.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.9));
      const key = new THREE.DirectionalLight('#e0f2fe', 1.5);
      key.position.set(-4, 6, 5);
      key.castShadow = true;
      this.lightGroup.add(key);
      const rim = new THREE.DirectionalLight('#38bdf8', 0.7);
      rim.position.set(5, 3, -4);
      this.lightGroup.add(rim);
    } else if (preset === 'dramatic') {
      this.lightGroup.add(new THREE.AmbientLight('#1e293b', 0.45));
      const spot = new THREE.DirectionalLight('#ffffff', 2.2);
      spot.position.set(4, 8, 2);
      spot.castShadow = true;
      this.lightGroup.add(spot);
      const rim = new THREE.DirectionalLight('#f97316', 1.1);
      rim.position.set(-5, 3, -5);
      this.lightGroup.add(rim);
    } else {
      this.lightGroup.add(new THREE.HemisphereLight('#e2e8f0', '#1e293b', 0.95));
      const key = new THREE.DirectionalLight('#ffffff', 1.35);
      key.position.set(5, 8, 6);
      key.castShadow = true;
      this.lightGroup.add(key);
      const fill = new THREE.DirectionalLight('#93c5fd', 0.55);
      fill.position.set(-5, 3, -4);
      this.lightGroup.add(fill);
    }
  }

  public setGridVisible(visible: boolean) {
    this.grid.visible = visible;
  }

  public setAxesVisible(visible: boolean) {
    this.axes.visible = visible;
  }

  public setWireframe(enabled: boolean) {
    this.wireframe = enabled;
    for (const obj of this.meshMap.values()) {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.wireframe = enabled;
      }
    }
  }

  public setTransformMode(mode: TransformMode) {
    if (this.editorMode === 'object') {
      this.transform.setMode(mode);
    }
  }

  public setTransformSpace(space: TransformSpace) {
    this.transformSpace = space;
    this.transform.setSpace(space);
  }

  public setAxisConstraint(axis: AxisConstraint) {
    this.axisConstraint = axis;
    this.transform.showX = axis.includes('X');
    this.transform.showY = axis.includes('Y');
    this.transform.showZ = axis.includes('Z');
  }

  public setSnap(gridSnap: boolean, angleSnap: boolean, moveStep = 0.25) {
    this.transform.setTranslationSnap(gridSnap ? moveStep : null);
    this.transform.setRotationSnap(angleSnap ? THREE.MathUtils.degToRad(15) : null);
    this.transform.setScaleSnap(gridSnap ? Math.min(0.25, moveStep) : null);
  }

  public setPaintSettings(settings: PaintBrushSettings) {
    this.paintSettings = settings;
    if (this.editorMode !== 'paint' || settings.target !== 'brush') {
      this.brushCursor.visible = false;
    }
  }

  public setSculptSettings(settings: SculptSettings) {
    this.sculptSettings = settings;
    if (this.editorMode !== 'sculpt') {
      this.brushCursor.visible = false;
      this.mirrorBrushCursor.visible = false;
    }
  }

  public setEditorMode(mode: EditorMode, selectMode: MeshSelectMode) {
    this.editorMode = mode;
    this.meshSelectMode = selectMode;
    this.selectedElement = null;
    this.brushCursor.visible = false;
    this.mirrorBrushCursor.visible = false;

    if (mode === 'edit' || mode === 'paint' || mode === 'sculpt') {
      this.transform.detach();
    } else if (this.selectedId) {
      const target = this.meshMap.get(this.selectedId);
      if (target && !this.readOnly) this.transform.attach(target);
    }
    this.renderEditHighlight();
  }

  public setCameraMode(mode: CameraMode) {
    if (this.cameraMode === mode) return;
    const prevPos = this.activeCamera.position.clone();
    this.cameraMode = mode;
    this.activeCamera = mode === 'perspective' ? this.perspCamera : this.orthoCamera;
    this.activeCamera.position.copy(prevPos);
    this.activeCamera.lookAt(this.orbit.target);
    this.orbit.object = this.activeCamera;
    this.transform.camera = this.activeCamera;
    this.orbit.update();
  }

  public setViewPreset(preset: ViewPreset) {
    const t = this.orbit.target.clone();
    const dist = 6.5;
    if (preset === 'front') this.activeCamera.position.set(t.x, t.y, t.z + dist);
    else if (preset === 'side') this.activeCamera.position.set(t.x + dist, t.y, t.z);
    else if (preset === 'top') this.activeCamera.position.set(t.x, t.y + dist, t.z + 0.01);
    else this.activeCamera.position.set(t.x + 4.8, t.y + 3.4, t.z + 4.8);
    this.activeCamera.lookAt(t);
    this.orbit.update();
  }

  public frameSelected(id: string | null) {
    const targetObj = id ? this.meshMap.get(id) : this.objectsGroup;
    if (!targetObj) return;
    const box = new THREE.Box3().setFromObject(targetObj);
    if (box.isEmpty()) return;
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 1);
    this.orbit.target.copy(center);
    const dir = this.activeCamera.position.clone().sub(center).normalize();
    if (dir.lengthSq() < 0.001) dir.set(1, 0.8, 1).normalize();
    this.activeCamera.position.copy(center.clone().add(dir.multiplyScalar(maxDim * 2.6)));
    this.orbit.update();
  }

  public captureSnapshot(maxWidth = 640): string {
    this.renderer.render(this.scene, this.activeCamera);
    const src = this.renderer.domElement;
    const scale = Math.min(1, maxWidth / Math.max(src.width, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(src.width * scale);
    canvas.height = Math.round(src.height * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    }
    return canvas.toDataURL('image/png', 0.85);
  }

  private renderEditHighlight() {
    while (this.highlightGroup.children.length > 0) {
      const child = this.highlightGroup.children[0];
      this.highlightGroup.remove(child);
      this.disposeObject(child);
    }
    if (this.editorMode === 'sculpt' && this.selectedId) {
      const obj = this.meshMap.get(this.selectedId);
      if (obj instanceof THREE.Mesh) {
        const msk = obj.geometry.getAttribute('mask');
        const pos = obj.geometry.getAttribute('position');
        if (msk && pos) {
          const maskedPts: number[] = [];
          for (let i = 0; i < msk.count; i++) {
            if (msk.getX(i) > 0.2) {
              maskedPts.push(pos.getX(i), pos.getY(i), pos.getZ(i));
            }
          }
          if (maskedPts.length > 0) {
            const pg = new THREE.BufferGeometry();
            pg.setAttribute('position', new THREE.Float32BufferAttribute(maskedPts, 3));
            const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#a855f7', size: 0.065 }));
            pts.position.copy(obj.position);
            pts.rotation.copy(obj.rotation);
            pts.scale.copy(obj.scale);
            this.highlightGroup.add(pts);
          }
        }
      }
      return;
    }

    if (this.editorMode !== 'edit' || !this.selectedId) return;
    const obj = this.meshMap.get(this.selectedId);
    if (!(obj instanceof THREE.Mesh)) return;

    const wf = new THREE.LineSegments(
      new THREE.WireframeGeometry(obj.geometry),
      new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.4 })
    );
    wf.position.copy(obj.position);
    wf.rotation.copy(obj.rotation);
    wf.scale.copy(obj.scale);
    this.highlightGroup.add(wf);

    if (this.meshSelectMode === 'vertex') {
      const pts = new THREE.Points(
        obj.geometry.clone(),
        new THREE.PointsMaterial({ color: '#f59e0b', size: 0.08 })
      );
      pts.position.copy(obj.position);
      pts.rotation.copy(obj.rotation);
      pts.scale.copy(obj.scale);
      this.highlightGroup.add(pts);
    }

    if (this.selectedElement) {
      const g = obj.geometry;
      const pos = g.getAttribute('position');
      const idx = g.getIndex();
      const getV = (vi: number) => {
        const real = idx ? idx.getX(vi) : vi;
        return new THREE.Vector3().fromBufferAttribute(pos, real).applyMatrix4(obj.matrixWorld);
      };

      if (this.selectedElement.mode === 'face') {
        const f = this.selectedElement.index;
        if (f * 3 + 2 < (idx ? idx.count : pos.count)) {
          const triG = new THREE.BufferGeometry().setFromPoints([getV(f * 3), getV(f * 3 + 1), getV(f * 3 + 2)]);
          triG.computeVertexNormals();
          const mesh = new THREE.Mesh(
            triG,
            new THREE.MeshBasicMaterial({
              color: '#f59e0b',
              transparent: true,
              opacity: 0.5,
              side: THREE.DoubleSide,
              depthTest: false,
            })
          );
          this.highlightGroup.add(mesh);
        }
      } else if (this.selectedElement.mode === 'vertex') {
        const v = new THREE.Vector3().fromBufferAttribute(pos, this.selectedElement.index).applyMatrix4(obj.matrixWorld);
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 10, 10),
          new THREE.MeshBasicMaterial({ color: '#22d3ee', depthTest: false })
        );
        dot.position.copy(v);
        this.highlightGroup.add(dot);
      } else if (this.selectedElement.mode === 'edge') {
        const i = this.selectedElement.index;
        if (i + 1 < (idx ? idx.count : pos.count)) {
          const lg = new THREE.BufferGeometry().setFromPoints([getV(i), getV(i + 1)]);
          const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#22d3ee', depthTest: false }));
          this.highlightGroup.add(line);
        }
      }
    }
  }

  private disposeObject(obj: THREE.Object3D) {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  }

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerCancel);
    this.orbit.dispose();
    this.transform.dispose();
    this.disposeObject(this.objectsGroup);
    this.disposeObject(this.highlightGroup);
    this.renderer.dispose();
    dom.remove();
  }
}

function getGeomSignature(data: SceneObjectData): string {
  const modSig = data.modifiers?.map((m) => `${m.id}:${m.type}:${m.enabled}:${m.axis ?? ''}:${m.levels ?? ''}`).join('|') ?? '';
  const rigSig = data.rig ? `rig:${data.rig.preset}:${data.rig.bones.length}:${data.rig.activeClip ?? ''}:${data.rig.activePoseId ?? ''}` : '';
  if (!data.customGeometry) return `prim:${data.type}|${modSig}|${rigSig}`;
  const g = data.customGeometry;
  return `custom:${g.positions.length}:${g.positions[0] ?? 0}:${g.positions[1] ?? 0}:${g.positions[2] ?? 0}:${g.indices?.length ?? 0}:${g.colors?.length ?? 0}:${g.colors?.[0] ?? 0}:${g.colors?.[1] ?? 0}:${g.colors?.[2] ?? 0}|${modSig}|${rigSig}`;
}

function r3(n: number) {
  return Math.round(n * 1000) / 1000;
}
