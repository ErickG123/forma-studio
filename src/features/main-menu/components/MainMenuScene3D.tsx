import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SceneData } from '@shared/types';
import { buildNormalizedAvatarGroup, disposeThreeGroup, updateAvatarAnimation } from '@engine';
import { resolveEffectivePixelRatio, useGameSettings } from '@features/game-settings';

interface MainMenuScene3DProps {
  avatarScene?: SceneData | null;
  avatarColor: string;
  focusIndex: number; // reage suavemente à navegação no menu
}

export const MainMenuScene3D: React.FC<MainMenuScene3DProps> = ({
  avatarScene,
  avatarColor,
  focusIndex,
}) => {
  const { settings } = useGameSettings();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const avatarRootRef = useRef<THREE.Group | null>(null);
  const focusRef = useRef(focusIndex);
  focusRef.current = focusIndex;

  // Atualiza o personagem no pedestal sem recriar o cenário inteiro
  useEffect(() => {
    const root = avatarRootRef.current;
    if (!root) return;
    while (root.children.length > 0) {
      const child = root.children[0];
      root.remove(child);
      disposeThreeGroup(child);
    }
    const { group } = buildNormalizedAvatarGroup(avatarScene, avatarColor, 1.75);
    root.add(group);
  }, [avatarScene, avatarColor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: settings.graphics.antialias && !settings.graphics.powerSaver,
        powerPreference: settings.graphics.powerSaver ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    renderer.setPixelRatio(resolveEffectivePixelRatio(settings));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = settings.graphics.shadows && !settings.graphics.powerSaver;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090e1a');
    scene.fog = new THREE.FogExp2('#090e1a', 0.045);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
    camera.position.set(0.3, 2.25, 6.2);

    // Iluminação estilizada: azul profundo + luz quente de ateliê + rim ciano
    scene.add(new THREE.HemisphereLight('#93c5fd', '#1e1b4b', 0.72));

    const warmKey = new THREE.DirectionalLight('#fed7aa', 1.7);
    warmKey.position.set(5.5, 7.5, 4.5);
    if (renderer.shadowMap.enabled) {
      warmKey.castShadow = true;
      warmKey.shadow.mapSize.set(1024, 1024);
    }
    scene.add(warmKey);

    const cyanRim = new THREE.PointLight('#38bdf8', 3.4, 14);
    cyanRim.position.set(-2.2, 3.2, -2.5);
    scene.add(cyanRim);

    const purpleAccent = new THREE.PointLight('#a855f7', 2.0, 12);
    purpleAccent.position.set(4.5, 2.0, -3.5);
    scene.add(purpleAccent);

    // Piso do ateliê
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78, metalness: 0.15 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(18, 24, '#1e293b', '#131c31');
    grid.position.y = 0.005;
    scene.add(grid);

    // Pedestal principal de apresentação (deslocado à direita para equilibrar o menu à esquerda)
    const stageX = 1.45;
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(stageX, 0, 0);
    scene.add(pedestalGroup);

    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.24, 36),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.35 })
    );
    pedBase.position.y = 0.12;
    pedBase.receiveShadow = true;
    pedestalGroup.add(pedBase);

    const pedTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.25, 0.12, 36),
      new THREE.MeshStandardMaterial({ color: '#27364f', roughness: 0.3, metalness: 0.45 })
    );
    pedTop.position.y = 0.3;
    pedTop.receiveShadow = true;
    pedestalGroup.add(pedTop);

    const pedGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.24, 0.032, 12, 48),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1.4 })
    );
    pedGlowRing.rotation.x = Math.PI / 2;
    pedGlowRing.position.y = 0.36;
    pedestalGroup.add(pedGlowRing);

    // Container do personagem real do jogador
    const avatarRoot = new THREE.Group();
    avatarRoot.position.set(stageX, 0.36, 0);
    scene.add(avatarRoot);
    avatarRootRef.current = avatarRoot;
    const { group: initialAvatar } = buildNormalizedAvatarGroup(avatarScene, avatarColor, 1.75);
    avatarRoot.add(initialAvatar);

    // Bancada de modelagem estilizada ao fundo direito
    const bench = new THREE.Group();
    bench.position.set(4.1, 0, -2.2);
    bench.rotation.y = -0.42;
    scene.add(bench);

    const benchTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.12, 1.0),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78, metalness: 0.05 })
    );
    benchTop.position.y = 0.95;
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    bench.add(benchTop);

    const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.5 });
    for (const [lx, lz] of [[-1.05, -0.38], [1.05, -0.38], [-1.05, 0.38], [1.05, 0.38]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 10), legMat);
      leg.position.set(lx, 0.475, lz);
      bench.add(leg);
    }

    // Esferas de amostras de materiais (fosco, metálico dourado, brilhante ciano, cristal roxo)
    const materialSamples: Array<{ x: number; color: string; r: number; m: number; em?: string }> = [
      { x: -0.75, color: '#ef4444', r: 0.85, m: 0.05 },
      { x: -0.35, color: '#f59e0b', r: 0.22, m: 0.92 },
      { x: 0.05, color: '#38bdf8', r: 0.1, m: 0.12 },
      { x: 0.45, color: '#a855f7', r: 0.12, m: 0.2, em: '#6b21a8' },
    ];
    for (const smp of materialSamples) {
      const s = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 18, 14),
        new THREE.MeshStandardMaterial({
          color: smp.color,
          roughness: smp.r,
          metalness: smp.m,
          emissive: smp.em || '#000000',
        })
      );
      s.position.set(smp.x, 1.15, 0.1);
      s.castShadow = true;
      bench.add(s);
    }

    // Escultura decorativa na prateleira/pedestal secundário (nó toroidal dourado)
    const artStand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.52, 1.15, 20),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.25 })
    );
    artStand.position.set(-0.9, 0.575, -2.9);
    scene.add(artStand);

    const trophyKnot = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.28, 0.085, 48, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.22, metalness: 0.88 })
    );
    trophyKnot.position.set(-0.9, 1.55, -2.9);
    trophyKnot.castShadow = true;
    scene.add(trophyKnot);

    // Planta decorativa estilizada
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.2, 0.45, 14),
      new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.85 })
    );
    pot.position.set(3.4, 0.225, 1.4);
    scene.add(pot);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.65 });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 6), leafMat);
      leaf.position.set(3.4 + Math.cos(ang) * 0.16, 0.72, 1.4 + Math.sin(ang) * 0.16);
      leaf.rotation.z = -Math.cos(ang) * 0.35;
      leaf.rotation.x = Math.sin(ang) * 0.35;
      scene.add(leaf);
    }

    // Partículas ambientais sutis (respeita settings.graphics.particles)
    let particlesMesh: THREE.Points | null = null;
    if (settings.graphics.particles && !settings.graphics.powerSaver) {
      const pCount = 70;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        pPos[i * 3] = (Math.random() - 0.3) * 10;
        pPos[i * 3 + 1] = 0.4 + Math.random() * 4.2;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 8;
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      particlesMesh = new THREE.Points(
        pg,
        new THREE.PointsMaterial({ color: '#7dd3fc', size: 0.045, transparent: true, opacity: 0.55 })
      );
      scene.add(particlesMesh);
    }

    // Parallax discreto do mouse
    const mouse = { x: 0, y: 0 };
    const onMouseMove = (e: MouseEvent) => {
      mouse.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      mouse.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMouseMove);

    const resizeObs = new ResizeObserver(() => {
      const nw = Math.max(container.clientWidth, 1);
      const nh = Math.max(container.clientHeight, 1);
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    });
    resizeObs.observe(container);

    let rafId = 0;
    let paused = document.hidden;
    const onVisibility = () => {
      paused = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    const reducedMotion = settings.accessibility.reducedMotion;
    let lastTime = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (paused) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!reducedMotion) {
        // Animação skeletal real (quando há rig) + idle/reação suave ao item focado no menu
        const hasRigAnim = updateAvatarAnimation(avatarRoot, 'idle', now * 0.001);
        const targetRot = -0.35 + focusRef.current * 0.14 + Math.sin(now * 0.0005) * 0.25;
        avatarRoot.rotation.y = THREE.MathUtils.lerp(avatarRoot.rotation.y, targetRot, 0.05);
        avatarRoot.position.y = hasRigAnim ? 0.36 : 0.36 + Math.sin(now * 0.0022) * 0.035;
        trophyKnot.rotation.y += dt * 0.55;
        trophyKnot.rotation.x += dt * 0.2;
        if (particlesMesh) {
          particlesMesh.rotation.y += dt * 0.03;
        }
        // Movimento suave de câmera
        const targetCamX = 0.25 + mouse.x * 0.35;
        const targetCamY = 2.15 - mouse.y * 0.18;
        camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, 0.04);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, 0.04);
      }

      camera.lookAt(stageX - 0.35, 1.25, 0);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      resizeObs.disconnect();
      disposeThreeGroup(scene);
      avatarRootRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [
    settings.graphics.antialias,
    settings.graphics.shadows,
    settings.graphics.particles,
    settings.graphics.powerSaver,
    settings.graphics.quality,
    settings.graphics.resolutionScale,
    settings.accessibility.reducedMotion,
  ]);

  if (webglFailed) {
    return (
      <div className="menu-webgl-fallback">
        <div className="fallback-orb" />
        <p className="muted-sm">Renderização 3D indisponível neste dispositivo. O menu continua 100% funcional.</p>
      </div>
    );
  }

  return <div className="menu-scene-canvas" ref={mountRef} aria-hidden="true" />;
};
