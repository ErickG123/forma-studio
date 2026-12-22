import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Sparkles,
  Zap,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Paintbrush,
  Check,
  Sun,
  UserCheck,
  FlaskConical,
} from 'lucide-react';
import type { LightingPreset, SceneData } from '@shared/types';
import {
  buildNormalizedAvatarGroup,
  createNameTagSprite,
  disposeThreeGroup,
  updateAvatarAnimation,
} from '@engine';

export interface PrepLobbyParticipant {
  userId: string;
  displayName: string;
  avatarColor: string;
  status: 'online' | 'modelando' | 'pronto';
  avatarScene?: SceneData | null;
  avatarVersion?: number;
  x?: number;
  y?: number;
  z?: number;
  rotY?: number;
}

interface RoomPrepLobby3DProps {
  currentUserId: string;
  currentUserName: string;
  currentUserColor: string;
  participants: PrepLobbyParticipant[];
  localAvatarScene: SceneData | null;
  isTestingDraft: boolean;
  onMove: (x: number, y: number, z: number, rotY: number) => void;
  onOpenAvatarEditor: () => void;
  onOpenTrainingStation: () => void;
  onApplyDraftAsAvatar: (saveToProfile: boolean) => void;
  onRestoreDefaultAvatar: () => void;
}

const ARENA_BOUND = 13.0;
const OBSTACLES = [
  { x: -7.5, z: 3.5, hx: 1.0, hz: 1.0 },
  { x: 7.5, z: 3.5, hx: 1.0, hz: 1.0 },
  { x: -3.2, z: -1.5, hx: 0.7, hz: 0.7 },
  { x: 3.2, z: -1.5, hx: 0.7, hz: 0.7 },
];

const STATIONS = [
  { id: 'editor', label: 'Estação de Modelagem', sublabel: 'Criar ou editar seu avatar 3D', x: -7.5, z: -6.5, color: '#38bdf8' },
  { id: 'train', label: 'Estação de Treinamento', sublabel: 'Testar escultura, simetria e pintura', x: 7.5, z: -6.5, color: '#f59e0b' },
];

/**
 * Calcula a altura do piso na pista de movimentação (rampa suave + plataforma elevada em Z < -5).
 */
function sampleGroundHeight(x: number, z: number): number {
  if (Math.abs(x) <= 2.4) {
    // Rampa sobe de z = -4.5 (y = 0) até z = -8.5 (y = 1.2)
    if (z <= -4.5 && z >= -8.5) {
      return ((-4.5 - z) / 4.0) * 1.2;
    }
    // Plataforma elevada no topo da rampa
    if (z < -8.5 && z >= -12.5) {
      return 1.2;
    }
  }
  return 0;
}

export const RoomPrepLobby3D: React.FC<RoomPrepLobby3DProps> = ({
  currentUserId,
  currentUserName,
  currentUserColor,
  participants,
  localAvatarScene,
  isTestingDraft,
  onMove,
  onOpenAvatarEditor,
  onOpenTrainingStation,
  onApplyDraftAsAvatar,
  onRestoreDefaultAvatar,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [lowQuality, setLowQuality] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('studio');
  const [nearbyStation, setNearbyStation] = useState<(typeof STATIONS)[number] | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const touchDirRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const respawnRef = useRef<(() => void) | null>(null);
  const participantsRef = useRef<PrepLobbyParticipant[]>(participants);
  participantsRef.current = participants;
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const myRootRef = useRef<THREE.Group | null>(null);
  const myVisualRef = useRef<THREE.Group | null>(null);
  const lightGroupRef = useRef<THREE.Group | null>(null);

  // Atualiza a malha do avatar local sempre que localAvatarScene mudar (sem reiniciar a cena!)
  useEffect(() => {
    const root = myRootRef.current;
    if (!root) return;
    if (myVisualRef.current) {
      root.remove(myVisualRef.current);
      disposeThreeGroup(myVisualRef.current);
      myVisualRef.current = null;
    }
    const { group } = buildNormalizedAvatarGroup(localAvatarScene, currentUserColor);
    const label = createNameTagSprite(currentUserName, isTestingDraft ? 'Testando rascunho' : 'Seu avatar');
    group.add(label);
    root.add(group);
    myVisualRef.current = group;
  }, [localAvatarScene, currentUserColor, currentUserName, isTestingDraft]);

  // Atualiza preset de iluminação (Área de Materiais)
  useEffect(() => {
    const lg = lightGroupRef.current;
    if (!lg) return;
    while (lg.children.length > 0) lg.remove(lg.children[0]);
    if (lighting === 'warm') {
      lg.add(new THREE.HemisphereLight('#fde68a', '#3b2f2f', 0.9));
      const key = new THREE.DirectionalLight('#fed7aa', 1.5);
      key.position.set(8, 14, 8);
      lg.add(key);
    } else if (lighting === 'cool') {
      lg.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.95));
      const key = new THREE.DirectionalLight('#e0f2fe', 1.5);
      key.position.set(-8, 14, 8);
      lg.add(key);
    } else if (lighting === 'dramatic') {
      lg.add(new THREE.AmbientLight('#1e293b', 0.5));
      const spot = new THREE.DirectionalLight('#ffffff', 2.0);
      spot.position.set(6, 15, 4);
      lg.add(spot);
      const rim = new THREE.DirectionalLight('#f97316', 1.0);
      rim.position.set(-8, 6, -8);
      lg.add(rim);
    } else {
      lg.add(new THREE.HemisphereLight('#e2e8f0', '#1e293b', 1.0));
      const key = new THREE.DirectionalLight('#ffffff', 1.35);
      key.position.set(8, 16, 10);
      lg.add(key);
    }
  }, [lighting]);

  // Monta cena fixa de treinamento e loop 3D
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1220');
    scene.fog = new THREE.Fog('#0c1220', 22, 46);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: !lowQuality });
    renderer.setPixelRatio(lowQuality ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !lowQuality;
    container.appendChild(renderer.domElement);

    const lg = new THREE.Group();
    scene.add(lg);
    lightGroupRef.current = lg;
    // Iluminação inicial estúdio
    lg.add(new THREE.HemisphereLight('#e2e8f0', '#1e293b', 1.0));
    const initKey = new THREE.DirectionalLight('#ffffff', 1.35);
    initKey.position.set(8, 16, 10);
    lg.add(initKey);

    // Chão com grid e marcações de escala
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28),
      new THREE.MeshStandardMaterial({ color: '#141c2f', roughness: 0.85, metalness: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    scene.add(new THREE.GridHelper(28, 28, '#334155', '#1b263b'));

    // Paredes de perímetro
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
    for (const wl of [
      { x: 0, z: -14, w: 28, d: 0.6 },
      { x: 0, z: 14, w: 28, d: 0.6 },
      { x: -14, z: 0, w: 0.6, d: 28 },
      { x: 14, z: 0, w: 0.6, d: 28 },
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wl.w, 1.2, wl.d), wallMat);
      m.position.set(wl.x, 0.6, wl.z);
      scene.add(m);
    }

    // Pista de movimentação: Rampa suave + Plataforma elevada
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.18, 4.2),
      new THREE.MeshStandardMaterial({ color: '#22304a', roughness: 0.75 })
    );
    ramp.position.set(0, 0.55, -6.5);
    ramp.rotation.x = Math.atan2(1.2, 4.0);
    scene.add(ramp);

    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.2, 4.0),
      new THREE.MeshStandardMaterial({ color: '#263552', roughness: 0.7 })
    );
    platform.position.set(0, 0.6, -10.5);
    scene.add(platform);

    // Obstáculos fixos da pista de colisão
    const obsMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65, metalness: 0.2 });
    for (const obs of OBSTACLES) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(obs.hx * 2, 1.1, obs.hz * 2), obsMat);
      box.position.set(obs.x, 0.55, obs.z);
      scene.add(box);
    }

    // Estações de interação (Modelagem e Treinamento)
    for (const st of STATIONS) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.3, 0.1, 10, 28),
        new THREE.MeshStandardMaterial({ color: st.color, emissive: st.color, emissiveIntensity: 0.65 })
      );
      ring.position.set(st.x, 1.35, st.z);
      scene.add(ring);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.6, 0.12, 24),
        new THREE.MeshStandardMaterial({ color: st.color, transparent: true, opacity: 0.28 })
      );
      pad.position.set(st.x, 0.06, st.z);
      scene.add(pad);
    }

    // Raiz do jogador local (colisão e movimento independentes da malha decorativa)
    const myRoot = new THREE.Group();
    myRoot.position.set(0, 0, 7);
    scene.add(myRoot);
    myRootRef.current = myRoot;

    const { group: initialVisual } = buildNormalizedAvatarGroup(localAvatarScene, currentUserColor);
    initialVisual.add(createNameTagSprite(currentUserName, isTestingDraft ? 'Testando rascunho' : 'Seu avatar'));
    myRoot.add(initialVisual);
    myVisualRef.current = initialVisual;

    respawnRef.current = () => {
      myRoot.position.set(0, 0, 7);
      myRoot.rotation.y = 0;
    };

    // Cache de avatares remotos por (userId, avatarVersion)
    const remoteMap = new Map<string, { root: THREE.Group; version: number; status: string }>();

    const syncRemotePlayers = () => {
      const activeIds = new Set<string>();
      for (const p of participantsRef.current) {
        if (p.userId === currentUserId) continue;
        activeIds.add(p.userId);
        const ver = p.avatarVersion || 0;
        let entry = remoteMap.get(p.userId);
        if (!entry || entry.version !== ver || entry.status !== p.status) {
          if (entry) {
            scene.remove(entry.root);
            disposeThreeGroup(entry.root);
          }
          const root = new THREE.Group();
          const { group } = buildNormalizedAvatarGroup(p.avatarScene, p.avatarColor);
          group.add(createNameTagSprite(p.displayName, p.status));
          root.add(group);
          root.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 7);
          root.rotation.y = p.rotY ?? 0;
          scene.add(root);
          entry = { root, version: ver, status: p.status };
          remoteMap.set(p.userId, entry);
        }
        entry.root.position.lerp(new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 7), 0.22);
        entry.root.rotation.y = p.rotY ?? 0;
      }
      for (const [uid, entry] of remoteMap.entries()) {
        if (!activeIds.has(uid)) {
          scene.remove(entry.root);
          disposeThreeGroup(entry.root);
          remoteMap.delete(uid);
        }
      }
    };

    // Câmera 3ª pessoa
    let yaw = 0;
    let pitch = 0.38;
    let dist = 7.0;
    let draggingCam = false;
    let lastMouse = { x: 0, y: 0 };

    const onDown = (e: PointerEvent) => {
      draggingCam = true;
      lastMouse = { x: e.clientX, y: e.clientY };
    };
    const onMoveMouse = (e: PointerEvent) => {
      if (!draggingCam) return;
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      lastMouse = { x: e.clientX, y: e.clientY };
      yaw -= dx * 0.006;
      pitch = Math.max(0.12, Math.min(1.15, pitch + dy * 0.005));
    };
    const onUp = () => {
      draggingCam = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = Math.max(3.5, Math.min(14, dist + e.deltaY * 0.005));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement | null)?.tagName || '')) return;
      const k = e.key.toLowerCase();
      keysRef.current.add(k);
      if (k === 'e') {
        const near = STATIONS.find((s) => Math.hypot(myRoot.position.x - s.x, myRoot.position.z - s.z) < 2.5);
        if (near?.id === 'editor') onOpenAvatarEditor();
        else if (near?.id === 'train') onOpenTrainingStation();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMoveMouse);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const resizeObs = new ResizeObserver(() => {
      const nw = Math.max(container.clientWidth, 1);
      const nh = Math.max(container.clientHeight, 1);
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    });
    resizeObs.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let lastSend = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let inX = touchDirRef.current.x;
      let inZ = touchDirRef.current.z;
      if (keysRef.current.has('w') || keysRef.current.has('arrowup')) inZ -= 1;
      if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) inZ += 1;
      if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) inX -= 1;
      if (keysRef.current.has('d') || keysRef.current.has('arrowright')) inX += 1;

      const mag = Math.hypot(inX, inZ);
      if (mag > 0.01) {
        inX /= mag;
        inZ /= mag;
        const isRunning = keysRef.current.has('shift');
        const speed = isRunning ? 8.0 : 5.4;
        const moveX = (inX * Math.cos(yaw) + inZ * Math.sin(yaw)) * speed * dt;
        const moveZ = (-inX * Math.sin(yaw) + inZ * Math.cos(yaw)) * speed * dt;

        let nx = Math.max(-ARENA_BOUND, Math.min(ARENA_BOUND, myRoot.position.x + moveX));
        let nz = Math.max(-ARENA_BOUND, Math.min(ARENA_BOUND, myRoot.position.z + moveZ));

        const colRadius = 0.55;
        for (const obs of OBSTACLES) {
          if (Math.abs(nx - obs.x) < obs.hx + colRadius && Math.abs(nz - obs.z) < obs.hz + colRadius) {
            if (Math.abs(myRoot.position.x - obs.x) >= obs.hx + colRadius) nx = myRoot.position.x;
            else nz = myRoot.position.z;
          }
        }
        const groundY = sampleGroundHeight(nx, nz);
        const hasRigAnim = myVisualRef.current
          ? updateAvatarAnimation(myVisualRef.current, isRunning ? 'run' : 'walk', now * 0.001)
          : false;
        const bob = hasRigAnim ? 0 : Math.abs(Math.sin(now * (isRunning ? 0.016 : 0.011))) * 0.12;
        myRoot.position.set(nx, groundY + bob, nz);
        myRoot.rotation.y = Math.atan2(moveX, moveZ);

        if (now - lastSend > 90) {
          lastSend = now;
          onMoveRef.current(
            Math.round(nx * 100) / 100,
            Math.round(groundY * 100) / 100,
            Math.round(nz * 100) / 100,
            Math.round(myRoot.rotation.y * 100) / 100
          );
        }
      } else {
        if (myVisualRef.current) {
          updateAvatarAnimation(myVisualRef.current, 'idle', now * 0.001);
        }
        const groundY = sampleGroundHeight(myRoot.position.x, myRoot.position.z);
        myRoot.position.y = THREE.MathUtils.lerp(myRoot.position.y, groundY, 0.25);
      }

      syncRemotePlayers();

      const near =
        STATIONS.find((s) => Math.hypot(myRoot.position.x - s.x, myRoot.position.z - s.z) < 2.5) || null;
      setNearbyStation((prev) => (prev?.id === near?.id ? prev : near));

      const target = new THREE.Vector3(myRoot.position.x, myRoot.position.y + 1.25, myRoot.position.z);
      const camX = target.x + Math.sin(yaw) * Math.cos(pitch) * dist;
      const camY = Math.max(0.4, target.y + Math.sin(pitch) * dist);
      const camZ = target.z + Math.cos(yaw) * Math.cos(pitch) * dist;
      camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.18);
      camera.lookAt(target);

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMoveMouse);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      for (const entry of remoteMap.values()) disposeThreeGroup(entry.root);
      remoteMap.clear();
      if (myVisualRef.current) disposeThreeGroup(myVisualRef.current);
      myVisualRef.current = null;
      myRootRef.current = null;
      lightGroupRef.current = null;
      renderer.dispose();
      dom.remove();
    };
  }, [lowQuality, currentUserId]);

  const setTouch = (x: number, z: number) => {
    touchDirRef.current = { x, z };
  };

  return (
    <div className="prep-lobby-card">
      <div className="prep-lobby-toolbar">
        <div className="row-gap-xs" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-primary btn-xs" onClick={onOpenAvatarEditor}>
            <Paintbrush size={13} /> {localAvatarScene ? 'Voltar a Editar Avatar' : 'Criar Meu Avatar 3D'}
          </button>
          <button className="btn btn-secondary btn-xs" onClick={onOpenTrainingStation}>
            <FlaskConical size={13} /> Estação de Treinamento
          </button>
          {isTestingDraft && (
            <>
              <button className="btn btn-accent btn-xs" onClick={() => onApplyDraftAsAvatar(false)}>
                <Check size={13} /> Usar como Avatar na Sala
              </button>
              <button className="btn btn-secondary btn-xs" onClick={() => onApplyDraftAsAvatar(true)}>
                <UserCheck size={13} /> Usar + Salvar no Perfil
              </button>
            </>
          )}
          {localAvatarScene && (
            <button className="btn btn-ghost btn-xs" onClick={onRestoreDefaultAvatar}>
              <RotateCcw size={12} /> Restaurar Padrão
            </button>
          )}
        </div>

        <div className="row-gap-xs">
          <Sun size={13} className="muted-xs" />
          <select
            className="select-compact"
            aria-label="Iluminação de teste de materiais"
            value={lighting}
            onChange={(e) => setLighting(e.target.value as LightingPreset)}
          >
            <option value="studio">Luz Estúdio</option>
            <option value="warm">Luz Quente</option>
            <option value="cool">Luz Fria</option>
            <option value="dramatic">Luz Dramática</option>
          </select>
          <button className="btn btn-ghost btn-xs" onClick={() => respawnRef.current?.()} title="Voltar à entrada">
            <RotateCcw size={12} /> Entrada
          </button>
          <button
            className={`btn btn-xs ${lowQuality ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setLowQuality((v) => !v)}
          >
            <Zap size={12} /> Leve
          </button>
        </div>
      </div>

      {isTestingDraft && (
        <div className="info-box" style={{ borderRadius: 0, borderLeft: 'none', borderRight: 'none' }}>
          <Sparkles size={14} className="text-accent" />
          <span>
            <strong>Modo Teste Local:</strong> você está caminhando com seu rascunho (sem rig articulado). Outros jogadores ainda veem seu avatar anterior até você clicar em <strong>Usar como Avatar na Sala</strong>.
          </span>
        </div>
      )}

      <div className="lobby3d-wrap" style={{ height: 340, borderRadius: 0, border: 'none' }}>
        <div className="lobby3d-canvas" ref={mountRef} />

        <div className="lobby3d-hud-top">
          <div className="hud-pill">
            <Sparkles size={13} className="text-accent" />
            <span className="muted-xs">
              <strong>Cenário de Preparação</strong> • <kbd>WASD</kbd> andar · <kbd>Shift</kbd> correr · Arraste p/ girar câmera
            </span>
          </div>
        </div>

        {nearbyStation && (
          <div className="lobby3d-prompt">
            <div>
              <strong>{nearbyStation.label}</strong>
              <div className="muted-xs">{nearbyStation.sublabel}</div>
            </div>
            <button
              className="btn btn-primary btn-xs"
              onClick={() => (nearbyStation.id === 'editor' ? onOpenAvatarEditor() : onOpenTrainingStation())}
            >
              Abrir (E)
            </button>
          </div>
        )}

        <div className="lobby3d-dpad" aria-label="Controles de toque">
          <button
            className="dpad-btn dpad-up"
            onPointerDown={() => setTouch(0, -1)}
            onPointerUp={() => setTouch(0, 0)}
            onPointerLeave={() => setTouch(0, 0)}
          >
            <ArrowUp size={15} />
          </button>
          <button
            className="dpad-btn dpad-left"
            onPointerDown={() => setTouch(-1, 0)}
            onPointerUp={() => setTouch(0, 0)}
            onPointerLeave={() => setTouch(0, 0)}
          >
            <ArrowLeft size={15} />
          </button>
          <button
            className="dpad-btn dpad-down"
            onPointerDown={() => setTouch(0, 1)}
            onPointerUp={() => setTouch(0, 0)}
            onPointerLeave={() => setTouch(0, 0)}
          >
            <ArrowDown size={15} />
          </button>
          <button
            className="dpad-btn dpad-right"
            onPointerDown={() => setTouch(1, 0)}
            onPointerUp={() => setTouch(0, 0)}
            onPointerLeave={() => setTouch(0, 0)}
          >
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
