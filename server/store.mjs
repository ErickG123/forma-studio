import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, 'data');
export const STORE_FILE = path.join(DATA_DIR, 'store.json');

export const MAX_OBJECTS_PER_SCENE = 200;
export const MAX_PAYLOAD_BYTES = 12 * 1024 * 1024; // 12 MB

export const GUIDED_THEMES = [
  {
    category: 'anime',
    title: 'Herói original de anime',
    description: 'Crie um protagonista original estilizado, com silhueta marcante, capa ou acessório icônico.',
  },
  {
    category: 'anime',
    title: 'Mecha compacto de patrulha',
    description: 'Modele um robô original de pequeno porte inspirado em animações de ficção científica.',
  },
  {
    category: 'fantasia',
    title: 'Mascote de fantasia',
    description: 'Desenvolva uma criatura amigável original com chifres, asas ou cajado mágico.',
  },
  {
    category: 'fantasia',
    title: 'Lanterna arcana',
    description: 'Modele um artefato iluminado com cristais flutuantes e detalhes metálicos.',
  },
  {
    category: 'ficcao',
    title: 'Drone explorador orbital',
    description: 'Construa uma sonda compacta com antenas, sensores e propulsores geométricos.',
  },
  {
    category: 'objetos',
    title: 'Câmera retrô estilizada',
    description: 'Combine formas primitivas para criar uma câmera clássica com lente e botões.',
  },
  {
    category: 'criaturas',
    title: 'Dragão bebê low-poly',
    description: 'Modele um pequeno dragão original com formas limpas e cores contrastantes.',
  },
  {
    category: 'cenarios',
    title: 'Ilha flutuante minimalista',
    description: 'Monte um pequeno diorama com rocha suspensa, árvore estilizada e plataforma.',
  },
];

function createSampleSceneTotem() {
  return {
    version: 1,
    backgroundColor: '#111622',
    lightingPreset: 'studio',
    objects: [
      {
        id: 'obj-base',
        name: 'Pedestal',
        type: 'cylinder',
        position: [0, 0.25, 0],
        rotation: [0, 0, 0],
        scale: [1.6, 0.5, 1.6],
        visible: true,
        locked: false,
        material: { color: '#334155', roughness: 0.65, metalness: 0.25, opacity: 1, emissive: '#000000' },
      },
      {
        id: 'obj-crystal',
        name: 'Cristal Central',
        type: 'cone',
        position: [0, 1.45, 0],
        rotation: [0, 0.4, 0],
        scale: [0.65, 1.6, 0.65],
        visible: true,
        locked: false,
        material: { color: '#38bdf8', roughness: 0.18, metalness: 0.15, opacity: 0.92, emissive: '#0c4a6e' },
      },
      {
        id: 'obj-ring',
        name: 'Anel Orbital',
        type: 'torus',
        position: [0, 1.35, 0],
        rotation: [0.55, 0.3, 0.2],
        scale: [1.1, 1.1, 1.1],
        visible: true,
        locked: false,
        material: { color: '#f59e0b', roughness: 0.3, metalness: 0.85, opacity: 1, emissive: '#000000' },
      },
    ],
  };
}

function createSampleSceneRobot() {
  return {
    version: 1,
    backgroundColor: '#0f172a',
    lightingPreset: 'dramatic',
    objects: [
      {
        id: 'rob-body',
        name: 'Tronco',
        type: 'box',
        position: [0, 1.1, 0],
        rotation: [0, 0, 0],
        scale: [1.2, 1.3, 0.85],
        visible: true,
        locked: false,
        material: { color: '#e2e8f0', roughness: 0.35, metalness: 0.55, opacity: 1, emissive: '#000000' },
      },
      {
        id: 'rob-head',
        name: 'Cabeça',
        type: 'sphere',
        position: [0, 2.2, 0],
        rotation: [0, 0, 0],
        scale: [0.58, 0.52, 0.58],
        visible: true,
        locked: false,
        material: { color: '#f97316', roughness: 0.3, metalness: 0.4, opacity: 1, emissive: '#000000' },
      },
      {
        id: 'rob-visor',
        name: 'Visor',
        type: 'box',
        position: [0, 2.22, 0.48],
        rotation: [0, 0, 0],
        scale: [0.68, 0.22, 0.22],
        visible: true,
        locked: false,
        material: { color: '#22d3ee', roughness: 0.1, metalness: 0.2, opacity: 1, emissive: '#0891b2' },
      },
      {
        id: 'rob-base',
        name: 'Base',
        type: 'cylinder',
        position: [0, 0.18, 0],
        rotation: [0, 0, 0],
        scale: [1.4, 0.35, 1.4],
        visible: true,
        locked: false,
        material: { color: '#1e293b', roughness: 0.7, metalness: 0.3, opacity: 1, emissive: '#000000' },
      },
    ],
  };
}

function createSampleSceneIsland() {
  return {
    version: 1,
    backgroundColor: '#131b2e',
    lightingPreset: 'warm',
    objects: [
      {
        id: 'isl-rock',
        name: 'Rocha Suspensa',
        type: 'cone',
        position: [0, 0.6, 0],
        rotation: [Math.PI, 0, 0],
        scale: [1.9, 1.4, 1.9],
        visible: true,
        locked: false,
        material: { color: '#78716c', roughness: 0.9, metalness: 0.05, opacity: 1, emissive: '#000000' },
      },
      {
        id: 'isl-grass',
        name: 'Topo Gramado',
        type: 'cylinder',
        position: [0, 1.32, 0],
        rotation: [0, 0, 0],
        scale: [1.95, 0.22, 1.95],
        visible: true,
        locked: false,
        material: { color: '#22c55e', roughness: 0.85, metalness: 0, opacity: 1, emissive: '#000000' },
      },
      {
        id: 'isl-trunk',
        name: 'Tronco',
        type: 'cylinder',
        position: [-0.55, 1.9, -0.2],
        rotation: [0, 0, 0.08],
        scale: [0.18, 0.95, 0.18],
        visible: true,
        locked: false,
        material: { color: '#92400e', roughness: 0.9, metalness: 0, opacity: 1, emissive: '#000000' },
      },
      {
        id: 'isl-foliage',
        name: 'Copa',
        type: 'sphere',
        position: [-0.62, 2.55, -0.2],
        rotation: [0, 0, 0],
        scale: [0.65, 0.58, 0.65],
        visible: true,
        locked: false,
        material: { color: '#4ade80', roughness: 0.75, metalness: 0, opacity: 1, emissive: '#000000' },
      },
    ],
  };
}

export function createInitialState() {
  const now = Date.now();
  const sampleUsers = [
    {
      id: 'sample-user-1',
      token: 'sample-token-1',
      displayName: 'LumaCraft (Exemplo)',
      initials: 'LC',
      avatarColor: '#38bdf8',
      bio: 'Perfil de exemplo focado em arte estilizada e mascotes.',
      privacy: { showProfile: true, showHistory: true },
      achievements: ['first_creation', 'podium_finish'],
      createdAt: new Date(now - 10 * 86400000).toISOString(),
      isSample: true,
    },
    {
      id: 'sample-user-2',
      token: 'sample-token-2',
      displayName: 'KaelMesh (Exemplo)',
      initials: 'KM',
      avatarColor: '#f97316',
      bio: 'Perfil de exemplo focado em robótica e hard-surface.',
      privacy: { showProfile: true, showHistory: true },
      achievements: ['first_creation', 'theme_master'],
      createdAt: new Date(now - 8 * 86400000).toISOString(),
      isSample: true,
    },
  ];

  const sampleProjects = [
    {
      id: 'sample-proj-1',
      ownerId: 'sample-user-1',
      title: 'Lanterna Arcana Orbital',
      description: 'Modelo de exemplo demonstrando cristal translúcido, anel metálico e pedestal.',
      category: 'fantasia',
      tags: ['exemplo', 'fantasia', 'cristal'],
      isPublic: true,
      isSample: true,
      thumbnail: null,
      likes: ['sample-user-2'],
      comments: [],
      reports: [],
      versions: [],
      scene: createSampleSceneTotem(),
      createdAt: new Date(now - 5 * 86400000).toISOString(),
      updatedAt: new Date(now - 5 * 86400000).toISOString(),
    },
    {
      id: 'sample-proj-2',
      ownerId: 'sample-user-2',
      title: 'Mecha Compacto Mk-01',
      description: 'Modelo de exemplo de robô original montado com primitivas e materiais metálicos.',
      category: 'anime',
      tags: ['exemplo', 'anime', 'mecha'],
      isPublic: true,
      isSample: true,
      thumbnail: null,
      likes: ['sample-user-1'],
      comments: [],
      reports: [],
      versions: [],
      scene: createSampleSceneRobot(),
      createdAt: new Date(now - 3 * 86400000).toISOString(),
      updatedAt: new Date(now - 3 * 86400000).toISOString(),
    },
    {
      id: 'sample-proj-3',
      ownerId: 'sample-user-1',
      title: 'Ilha Flutuante Serena',
      description: 'Diorama simples de exemplo ideal para iniciantes testarem iluminação quente.',
      category: 'cenarios',
      tags: ['exemplo', 'diorama', 'low-poly'],
      isPublic: true,
      isSample: true,
      thumbnail: null,
      likes: [],
      comments: [],
      reports: [],
      versions: [],
      scene: createSampleSceneIsland(),
      createdAt: new Date(now - 1 * 86400000).toISOString(),
      updatedAt: new Date(now - 1 * 86400000).toISOString(),
    },
  ];

  const sampleRooms = [
    {
      id: 'room-public-hub',
      name: 'Praça da Modelagem (Exemplo)',
      description: 'Sala pública aberta para conversar, testar ideias e compartilhar criações.',
      type: 'public',
      code: null,
      hostId: 'sample-user-1',
      gameMode: 'free_social',
      status: 'waiting',
      maxParticipants: 16,
      chatLocked: false,
      allowSnapshots: true,
      isSample: true,
      messages: [
        {
          id: 'msg-welcome',
          senderId: 'system',
          senderName: 'Sistema',
          text: 'Bem-vindo à sala pública! Seja gentil, evite spam e compartilhe suas criações.',
          createdAt: new Date(now - 3600000).toISOString(),
          kind: 'system',
        },
      ],
      reactions: [],
      bannedIds: [],
      createdAt: new Date(now - 2 * 86400000).toISOString(),
    },
  ];

  const sampleEndedComp = {
    id: 'comp-sample-ended',
    roomId: 'room-public-hub',
    title: 'Desafio de Mascote & Artefato (Exemplo)',
    theme: 'Crie um artefato ou robô compacto original',
    description: 'Competição demonstrativa já encerrada para ilustrar o funcionamento de votos e rankings.',
    category: 'fantasia',
    mode: 'guided',
    rules: 'Apenas criações originais feitas no editor. Proibido votar em si mesmo.',
    maxParticipants: 12,
    blindVoting: true,
    lockAfterSubmit: true,
    phase: 'encerrada',
    hostId: 'sample-user-1',
    isSample: true,
    creationDurationMin: 20,
    votingDurationMin: 10,
    createdAt: new Date(now - 4 * 86400000).toISOString(),
    creationEndsAt: new Date(now - 3 * 86400000).toISOString(),
    votingEndsAt: new Date(now - 2 * 86400000).toISOString(),
    endedAt: new Date(now - 2 * 86400000).toISOString(),
    submissions: [
      {
        id: 'sub-sample-1',
        authorId: 'sample-user-1',
        authorName: 'LumaCraft (Exemplo)',
        projectId: 'sample-proj-1',
        title: 'Lanterna Arcana Orbital',
        description: 'Cristal flutuante com anel metálico.',
        thumbnail: null,
        scene: createSampleSceneTotem(),
        submittedAt: new Date(now - 3.5 * 86400000).toISOString(),
      },
      {
        id: 'sub-sample-2',
        authorId: 'sample-user-2',
        authorName: 'KaelMesh (Exemplo)',
        projectId: 'sample-proj-2',
        title: 'Mecha Compacto Mk-01',
        description: 'Robô original de patrulha.',
        thumbnail: null,
        scene: createSampleSceneRobot(),
        submittedAt: new Date(now - 3.4 * 86400000).toISOString(),
      },
    ],
    results: [
      {
        submissionId: 'sub-sample-1',
        authorId: 'sample-user-1',
        authorName: 'LumaCraft (Exemplo)',
        title: 'Lanterna Arcana Orbital',
        thumbnail: null,
        voteCount: 1,
        avgCreativity: 5,
        avgTheme: 4,
        avgCraft: 5,
        finalScore: 4.65,
        rank: 1,
        pointsAwarded: 133,
      },
      {
        submissionId: 'sub-sample-2',
        authorId: 'sample-user-2',
        authorName: 'KaelMesh (Exemplo)',
        title: 'Mecha Compacto Mk-01',
        thumbnail: null,
        voteCount: 1,
        avgCreativity: 4,
        avgTheme: 5,
        avgCraft: 4,
        finalScore: 4.35,
        rank: 2,
        pointsAwarded: 117,
      },
    ],
  };

  return {
    schemaVersion: 1,
    users: sampleUsers,
    projects: sampleProjects,
    rooms: sampleRooms,
    competitions: [sampleEndedComp],
    votes: [
      {
        id: 'vote-sample-1',
        competitionId: 'comp-sample-ended',
        submissionId: 'sub-sample-1',
        voterId: 'sample-user-2',
        creativity: 5,
        theme: 4,
        craft: 5,
        createdAt: new Date(now - 2.5 * 86400000).toISOString(),
      },
      {
        id: 'vote-sample-2',
        competitionId: 'comp-sample-ended',
        submissionId: 'sub-sample-2',
        voterId: 'sample-user-1',
        creativity: 4,
        theme: 5,
        craft: 4,
        createdAt: new Date(now - 2.4 * 86400000).toISOString(),
      },
    ],
    reports: [],
  };
}

export class Store {
  constructor(filePath = STORE_FILE) {
    this.filePath = filePath;
    this.state = null;
    this.load();
  }

  load() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.state = JSON.parse(raw);
        if (!this.state || !Array.isArray(this.state.users)) {
          throw new Error('Estrutura de store inválida');
        }
        return;
      } catch (err) {
        console.warn('[store] Falha ao ler store.json, recriando estado inicial:', err.message);
      }
    }
    this.state = createInitialState();
    this.save();
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }
}

export function uid(prefix = 'id') {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function roomCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

export function sanitizeText(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function validateScene(scene) {
  if (!scene || typeof scene !== 'object') {
    return { ok: false, error: 'Dados da cena ausentes ou inválidos.' };
  }
  if (!Array.isArray(scene.objects)) {
    return { ok: false, error: 'A cena deve conter uma lista de objetos.' };
  }
  if (scene.objects.length > MAX_OBJECTS_PER_SCENE) {
    return { ok: false, error: `Limite excedido: máximo de ${MAX_OBJECTS_PER_SCENE} objetos por cena.` };
  }
  const allowedTypes = new Set(['box', 'sphere', 'cylinder', 'cone', 'capsule', 'plane', 'torus', 'group', 'custom']);
  for (const obj of scene.objects) {
    if (!obj || typeof obj !== 'object' || typeof obj.id !== 'string') {
      return { ok: false, error: 'Objeto inválido na cena.' };
    }
    if (!allowedTypes.has(obj.type)) {
      return { ok: false, error: `Tipo de objeto não suportado: ${String(obj.type)}.` };
    }
    if (!isVec3(obj.position) || !isVec3(obj.rotation) || !isVec3(obj.scale)) {
      return { ok: false, error: `Transformação inválida no objeto "${obj.name || obj.id}".` };
    }
  }
  return { ok: true };
}

function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
