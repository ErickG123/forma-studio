import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Sparkles, Zap, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, DoorOpen, RotateCcw } from 'lucide-react';
import type { LobbyPlayer, LobbyRoomSlot } from '../model/lobby.model';
import { getStoredToken } from '@shared/lib/http/httpClient';
import { useApp } from '@app/providers/AppProvider';

interface LobbyPortal {
  id: string;
  label: string;
  sublabel: string;
  x: number;
  z: number;
  color: string;
  kind: 'create' | 'gallery' | 'room';
  roomId?: string;
}

interface Lobby3DProps {
  rooms: LobbyRoomSlot[];
  onEnterRoom: (roomId: string) => void;
  onCreateRoom: () => void;
  onOpenGallery: () => void;
}

const ARENA_LIMIT = 13.5;

// Obstáculos AABB simples para colisão (centro x,z e meias-larguras hx, hz)
const OBSTACLES = [
  { x: 0, z: 0, hx: 1.5, hz: 1.5 }, // Pedestal central
  { x: -8, z: -8, hx: 0.7, hz: 0.7 },
  { x: 8, z: -8, hx: 0.7, hz: 0.7 },
  { x: -8, z: 8, hx: 0.7, hz: 0.7 },
  { x: 8, z: 8, hx: 0.7, hz: 0.7 },
];

function createAvatarMesh(colorHex: string, nameLabel?: string): THREE.Group {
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

  if (nameLabel) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(11, 15, 23, 0.78)';
      ctx.fillRect(16, 12, 224, 40);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameLabel.slice(0, 18), 128, 32);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.position.y = 1.65;
    sprite.scale.set(2.0, 0.5, 1);
    g.add(sprite);
  }

  return g;
}

export const Lobby3D: React.FC<Lobby3DProps> = ({ rooms, onEnterRoom, onCreateRoom, onOpenGallery }) => {
  const { user } = useApp();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [lowQuality, setLowQuality] = useState(false);
  const [nearbyPortal, setNearbyPortal] = useState<LobbyPortal | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<number>(1);

  const keysRef = useRef<Set<string>>(new Set());
  const touchDirRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const respawnRef = useRef<(() => void) | null>(null);
  const portalsRef = useRef<LobbyPortal[]>([]);
  const remotePlayersRef = useRef<LobbyPlayer[]>([]);

  // Monta lista de portais interativos no cenário
  const portals: LobbyPortal[] = [
    { id: 'create', label: 'Criar Sala', sublabel: 'Novo espaço', x: -6, z: -10, color: '#f59e0b', kind: 'create' },
    { id: 'gallery', label: 'Galeria 3D', sublabel: 'Ver criações', x: 6, z: -10, color: '#a855f7', kind: 'gallery' },
    ...rooms.slice(0, 4).map((r, i) => {
      const positions = [
        { x: -10.5, z: -2.5 },
        { x: 10.5, z: -2.5 },
        { x: -10.5, z: 4.5 },
        { x: 10.5, z: 4.5 },
      ];
      return {
        id: r.id,
        label: r.name,
        sublabel: `${r.onlineCount}/${r.maxParticipants} • ${r.status === 'in_progress' ? 'Em jogo' : r.status === 'closed' ? 'Encerrada' : 'Aguardando'}`,
        x: positions[i].x,
        z: positions[i].z,
        color: r.type === 'private' ? '#c084fc' : r.type === 'competition' ? '#38bdf8' : '#22c55e',
        kind: 'room' as const,
        roomId: r.id,
      };
    }),
  ];
  portalsRef.current = portals;

  const activatePortal = (p: LobbyPortal) => {
    if (p.kind === 'create') onCreateRoom();
    else if (p.kind === 'gallery') onOpenGallery();
    else if (p.roomId) onEnterRoom(p.roomId);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1220');
    scene.fog = new THREE.Fog('#0c1220', 22, 48);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: !lowQuality });
    renderer.setPixelRatio(lowQuality ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !lowQuality;
    container.appendChild(renderer.domElement);

    // Iluminação
    scene.add(new THREE.HemisphereLight('#bae6fd', '#1e293b', 0.95));
    const dirLight = new THREE.DirectionalLight('#ffffff', lowQuality ? 0.9 : 1.3);
    dirLight.position.set(10, 18, 12);
    if (!lowQuality) {
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.set(1024, 1024);
    }
    scene.add(dirLight);

    // Piso da praça
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: '#141c2f', roughness: 0.85, metalness: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    scene.add(new THREE.GridHelper(30, 30, '#27344d', '#1b263b'));

    // Paredes de perímetro (baixas para manter boa visão em 3ª pessoa)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
    const walls = [
      { x: 0, z: -15, w: 30, d: 0.8 },
      { x: 0, z: 15, w: 30, d: 0.8 },
      { x: -15, z: 0, w: 0.8, d: 30 },
      { x: 15, z: 0, w: 0.8, d: 30 },
    ];
    for (const wl of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wl.w, 1.4, wl.d), wallMat);
      m.position.set(wl.x, 0.7, wl.z);
      m.receiveShadow = true;
      scene.add(m);
    }

    // Monumento central
    const centerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.6, 0.5, 16),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.3 })
    );
    centerBase.position.y = 0.25;
    scene.add(centerBase);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.9, 0),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0369a1',
        emissiveIntensity: 0.5,
        roughness: 0.15,
        metalness: 0.4,
      })
    );
    crystal.position.y = 2.0;
    scene.add(crystal);

    // Pilares decorativos
    if (!lowQuality) {
      for (const obs of OBSTACLES.slice(1)) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.55, 3.2, 12),
          new THREE.MeshStandardMaterial({ color: '#263248', roughness: 0.7 })
        );
        pillar.position.set(obs.x, 1.6, obs.z);
        pillar.castShadow = true;
        scene.add(pillar);
      }
    }

    // Portais interativos
    const portalGroup = new THREE.Group();
    scene.add(portalGroup);
    const rebuildPortals = () => {
      while (portalGroup.children.length > 0) {
        portalGroup.remove(portalGroup.children[0]);
      }
      for (const p of portalsRef.current) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.15, 0.1, 10, 28),
          new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.65 })
        );
        ring.position.set(p.x, 1.25, p.z);
        ring.rotation.y = Math.abs(p.x) > 8 ? Math.PI / 2 : 0;
        portalGroup.add(ring);

        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.3, 1.35, 0.08, 24),
          new THREE.MeshStandardMaterial({ color: p.color, transparent: true, opacity: 0.25 })
        );
        pad.position.set(p.x, 0.04, p.z);
        portalGroup.add(pad);
      }
    };
    rebuildPortals();

    // Avatar do jogador local
    const myAvatar = createAvatarMesh(user?.avatarColor || '#38bdf8', user?.displayName || 'Você');
    myAvatar.position.set(0, 0, 6);
    scene.add(myAvatar);
    respawnRef.current = () => {
      myAvatar.position.set(0, 0, 6);
      myAvatar.rotation.y = 0;
    };

    // Avatares remotos
    const remoteMeshes = new Map<string, THREE.Group>();
    const syncRemoteAvatars = () => {
      const seen = new Set<string>();
      for (const p of remotePlayersRef.current) {
        if (user && p.userId === user.id) continue;
        seen.add(p.userId);
        let m = remoteMeshes.get(p.userId);
        if (!m) {
          m = createAvatarMesh(p.avatarColor, p.displayName);
          scene.add(m);
          remoteMeshes.set(p.userId, m);
        }
        m.position.lerp(new THREE.Vector3(p.x, 0, p.z), 0.25);
        m.rotation.y = p.rotY;
      }
      for (const [id, m] of remoteMeshes.entries()) {
        if (!seen.has(id)) {
          scene.remove(m);
          remoteMeshes.delete(id);
        }
      }
    };

    // WebSocket do Lobby
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join_lobby',
          token: getStoredToken(),
          x: myAvatar.position.x,
          z: myAvatar.position.z,
          rotY: myAvatar.rotation.y,
        })
      );
    };
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data));
        if (data.type === 'lobby_presence' && Array.isArray(data.players)) {
          remotePlayersRef.current = data.players;
          setOnlinePlayers(data.players.length || 1);
        }
      } catch {
        // ignore
      }
    };

    // Controles de câmera em 3ª pessoa (mouse drag + wheel)
    let yaw = 0;
    let pitch = 0.42;
    let dist = 7.5;
    let draggingCam = false;
    let lastMouse = { x: 0, y: 0 };

    const onDown = (e: PointerEvent) => {
      draggingCam = true;
      lastMouse = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      if (!draggingCam) return;
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      lastMouse = { x: e.clientX, y: e.clientY };
      yaw -= dx * 0.006;
      pitch = Math.max(0.15, Math.min(1.15, pitch + dy * 0.005));
    };
    const onUp = () => {
      draggingCam = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = Math.max(4, Math.min(15, dist + e.deltaY * 0.005));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement | null)?.tagName || '')) return;
      const k = e.key.toLowerCase();
      keysRef.current.add(k);
      if (k === 'e' || k === 'enter') {
        const near = portalsRef.current.find(
          (p) => Math.hypot(myAvatar.position.x - p.x, myAvatar.position.z - p.z) < 2.2
        );
        if (near) activatePortal(near);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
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
    let lastSend = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Movimento relativo à câmera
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
        const speed = isRunning ? 8.2 : 5.5;
        const moveX = (inX * Math.cos(yaw) + inZ * Math.sin(yaw)) * speed * dt;
        const moveZ = (-inX * Math.sin(yaw) + inZ * Math.cos(yaw)) * speed * dt;

        let nx = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, myAvatar.position.x + moveX));
        let nz = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, myAvatar.position.z + moveZ));

        // Colisão simples com obstáculos
        const radius = 0.55;
        for (const obs of OBSTACLES) {
          if (Math.abs(nx - obs.x) < obs.hx + radius && Math.abs(nz - obs.z) < obs.hz + radius) {
            if (Math.abs(myAvatar.position.x - obs.x) >= obs.hx + radius) nx = myAvatar.position.x;
            else nz = myAvatar.position.z;
          }
        }
        myAvatar.position.x = nx;
        myAvatar.position.z = nz;
        myAvatar.position.y = Math.abs(Math.sin(now * (isRunning ? 0.016 : 0.011))) * 0.14;
        myAvatar.rotation.y = Math.atan2(moveX, moveZ);

        if (ws.readyState === WebSocket.OPEN && now - lastSend > 80) {
          lastSend = now;
          ws.send(
            JSON.stringify({
              type: 'lobby_move',
              x: Math.round(nx * 100) / 100,
              z: Math.round(nz * 100) / 100,
              rotY: Math.round(myAvatar.rotation.y * 100) / 100,
            })
          );
        }
      } else {
        myAvatar.position.y = THREE.MathUtils.lerp(myAvatar.position.y, 0, 0.2);
      }

      crystal.rotation.y += dt * 0.6;
      crystal.position.y = 2.0 + Math.sin(now * 0.002) * 0.12;

      syncRemoteAvatars();

      // Verifica proximidade com portais
      const near =
        portalsRef.current.find(
          (p) => Math.hypot(myAvatar.position.x - p.x, myAvatar.position.z - p.z) < 2.3
        ) || null;
      setNearbyPortal((prev) => (prev?.id === near?.id ? prev : near));

      // Câmera em 3ª pessoa
      const target = new THREE.Vector3(myAvatar.position.x, 1.3, myAvatar.position.z);
      const camX = target.x + Math.sin(yaw) * Math.cos(pitch) * dist;
      const camY = target.y + Math.sin(pitch) * dist;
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
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      ws.close();
      renderer.dispose();
      dom.remove();
    };
  }, [lowQuality, user?.id, user?.avatarColor, user?.displayName]);

  const setTouch = (x: number, z: number) => {
    touchDirRef.current = { x, z };
  };

  return (
    <div className="lobby3d-wrap">
      <div className="lobby3d-canvas" ref={mountRef} />

      <div className="lobby3d-hud-top">
        <div className="hud-pill">
          <Sparkles size={13} className="text-accent" />
          <span className="muted-xs">
            <strong>Praça 3D</strong> • {onlinePlayers} online • Use <kbd>WASD</kbd>/Setas e arraste o mouse
          </span>
        </div>
        <div className="row-gap-xs">
          <button
            className="hud-btn hud-pill"
            onClick={() => respawnRef.current?.()}
            title="Voltar ao ponto de entrada seguro"
          >
            <RotateCcw size={13} /> Entrada
          </button>
          <button
            className={`hud-btn hud-pill ${lowQuality ? 'active' : ''}`}
            onClick={() => setLowQuality((v) => !v)}
            title="Reduzir sombras e detalhes para computadores mais leves"
          >
            <Zap size={13} /> {lowQuality ? 'Modo Leve Ativo' : 'Modo Leve'}
          </button>
        </div>
      </div>

      {nearbyPortal && (
        <div className="lobby3d-prompt">
          <div>
            <strong>{nearbyPortal.label}</strong>
            <div className="muted-xs">{nearbyPortal.sublabel}</div>
          </div>
          <button className="btn btn-primary btn-xs" onClick={() => activatePortal(nearbyPortal)}>
            <DoorOpen size={14} /> Entrar (E)
          </button>
        </div>
      )}

      {/* Controles de toque (mobile/tablet) */}
      <div className="lobby3d-dpad" aria-label="Controles direcionais de toque">
        <button
          className="dpad-btn dpad-up"
          onPointerDown={() => setTouch(0, -1)}
          onPointerUp={() => setTouch(0, 0)}
          onPointerLeave={() => setTouch(0, 0)}
          aria-label="Andar para frente"
        >
          <ArrowUp size={16} />
        </button>
        <button
          className="dpad-btn dpad-left"
          onPointerDown={() => setTouch(-1, 0)}
          onPointerUp={() => setTouch(0, 0)}
          onPointerLeave={() => setTouch(0, 0)}
          aria-label="Andar para esquerda"
        >
          <ArrowLeft size={16} />
        </button>
        <button
          className="dpad-btn dpad-down"
          onPointerDown={() => setTouch(0, 1)}
          onPointerUp={() => setTouch(0, 0)}
          onPointerLeave={() => setTouch(0, 0)}
          aria-label="Andar para trás"
        >
          <ArrowDown size={16} />
        </button>
        <button
          className="dpad-btn dpad-right"
          onPointerDown={() => setTouch(1, 0)}
          onPointerUp={() => setTouch(0, 0)}
          onPointerLeave={() => setTouch(0, 0)}
          aria-label="Andar para direita"
        >
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
