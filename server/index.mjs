import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import {
  Store,
  uid,
  roomCode,
  sanitizeText,
  validateScene,
  GUIDED_THEMES,
  MAX_PAYLOAD_BYTES,
} from './store.mjs';
import {
  computeCompetitionResults,
  computePlayerProgression,
  computeRankings,
  parseStrictScore,
  SCORING_RULE_VERSION,
} from './scoring.mjs';
import { createConfiguredStore } from './db/createStore.mjs';

const PORT = Number(process.env.PORT || 3001);

export function createFormaServer({ storeFile, port = PORT, store: externalStore } = {}) {
  const store = externalStore || new Store(storeFile);
  if (!store.driver) store.driver = 'json';

  // Presença em tempo real (memória do servidor)
  // roomId -> Map<userId, { userId, displayName, avatarColor, initials, status, lastSeen, ws, lastChatAt, lastChatText }>
  const roomPresence = new Map();
  // Presença no Lobby 3D caminhável
  // userId -> { userId, displayName, avatarColor, initials, x, z, rotY, ws }
  const lobbyPresence = new Map();
  const chatCooldownMs = 1200;

  function broadcastLobby(payload) {
    const raw = JSON.stringify(payload);
    for (const entry of lobbyPresence.values()) {
      if (entry.ws && entry.ws.readyState === 1) {
        entry.ws.send(raw);
      }
    }
  }

  function getLobbyPlayers() {
    return Array.from(lobbyPresence.values()).map((p) => ({
      userId: p.userId,
      displayName: p.displayName,
      avatarColor: p.avatarColor,
      initials: p.initials,
      x: p.x,
      z: p.z,
      rotY: p.rotY,
    }));
  }

  function getOrCreateUserFromReq(req) {
    const token = req.headers['x-session-token'];
    if (typeof token === 'string' && token.length > 0) {
      const user = store.state.users.find((u) => u.token === token && !u.isSample);
      if (user) return user;
    }
    return null;
  }

  function publicUserView(user) {
    if (!user) return { displayName: 'Desconhecido', initials: '?', avatarColor: '#64748b', isSample: false };
    if (user.privacy?.showProfile === false) {
      return { id: user.id, displayName: 'Criador Privado', initials: 'CP', avatarColor: '#475569', isSample: Boolean(user.isSample) };
    }
    return {
      id: user.id,
      displayName: user.displayName,
      initials: user.initials,
      avatarColor: user.avatarColor,
      bio: user.bio || '',
      achievements: user.achievements || [],
      isSample: Boolean(user.isSample),
    };
  }

  function advanceCompetitionPhases(nowMs = Date.now()) {
    let changed = false;
    for (const comp of store.state.competitions) {
      if (comp.phase === 'criacao' && comp.creationEndsAt && nowMs >= new Date(comp.creationEndsAt).getTime()) {
        if ((comp.submissions || []).length === 0) {
          comp.phase = 'encerrada';
          comp.endedAt = new Date(nowMs).toISOString();
          comp.results = [];
        } else {
          comp.phase = 'votacao';
          comp.votingEndsAt = new Date(nowMs + (comp.votingDurationMin || 5) * 60000).toISOString();
        }
        changed = true;
        broadcastRoom(comp.roomId, { type: 'competition_updated', competition: formatCompetition(comp, null) });
      } else if (comp.phase === 'votacao' && comp.votingEndsAt && nowMs >= new Date(comp.votingEndsAt).getTime()) {
        comp.phase = 'encerrada';
        comp.endedAt = new Date(nowMs).toISOString();
        comp.results = computeCompetitionResults(comp, store.state.votes);
        changed = true;
        awardAchievements(comp);
        broadcastRoom(comp.roomId, { type: 'competition_updated', competition: formatCompetition(comp, null) });
      }
    }
    if (changed) store.save();
  }

  function awardAchievements(comp) {
    for (const r of comp.results || []) {
      const user = store.state.users.find((u) => u.id === r.authorId);
      if (!user) continue;
      user.achievements = user.achievements || [];
      if (!user.achievements.includes('first_competition')) user.achievements.push('first_competition');
      if (r.voteCount > 0 && r.rank <= 3 && !user.achievements.includes('podium_finish')) {
        user.achievements.push('podium_finish');
      }
      if (r.voteCount > 0 && r.rank === 1 && !user.achievements.includes('winner')) {
        user.achievements.push('winner');
      }
    }
  }

  function formatCompetition(comp, viewerId) {
    const isVoting = comp.phase === 'votacao';
    const isEnded = comp.phase === 'encerrada';
    const hideAuthors = isVoting && comp.blindVoting;

    const submissions = (comp.submissions || []).map((s, idx) => {
      const myVote = viewerId
        ? store.state.votes.find((v) => v.competitionId === comp.id && v.submissionId === s.id && v.voterId === viewerId)
        : null;
      const voteCount = store.state.votes.filter((v) => v.competitionId === comp.id && v.submissionId === s.id).length;
      return {
        id: s.id,
        title: s.title,
        description: s.description,
        thumbnail: s.thumbnail || null,
        scene: s.scene,
        submittedAt: s.submittedAt,
        authorId: hideAuthors ? `hidden-${idx}` : s.authorId,
        authorName: hideAuthors ? `Participante #${idx + 1}` : s.authorName,
        isOwn: viewerId ? s.authorId === viewerId : false,
        hasVoted: Boolean(myVote),
        // Quantidade de votos visível sem revelar notas individuais antes do encerramento
        voteCount,
      };
    });

    return {
      id: comp.id,
      roomId: comp.roomId,
      title: comp.title,
      theme: comp.theme,
      description: comp.description,
      category: comp.category,
      mode: comp.mode,
      votingMode: comp.votingMode || 'single',
      ranked: Boolean(comp.ranked),
      isAsync: Boolean(comp.isAsync),
      rules: comp.rules,
      ruleSnapshot: comp.ruleSnapshot || null,
      maxParticipants: comp.maxParticipants,
      minVotes: Math.max(1, Number(comp.minVotes) || 1),
      blindVoting: comp.blindVoting,
      lockAfterSubmit: comp.lockAfterSubmit,
      phase: comp.phase,
      hostId: comp.hostId,
      isSample: Boolean(comp.isSample),
      creationDurationMin: comp.creationDurationMin,
      votingDurationMin: comp.votingDurationMin,
      createdAt: comp.createdAt,
      creationEndsAt: comp.creationEndsAt || null,
      votingEndsAt: comp.votingEndsAt || null,
      endedAt: comp.endedAt || null,
      submissions,
      // Resultados só são exibidos após o encerramento da fase de votação
      results: isEnded ? comp.results || [] : null,
      totalVotes: isEnded
        ? store.state.votes.filter((v) => v.competitionId === comp.id).length
        : undefined,
    };
  }

  function formatRoomSummary(room) {
    const participants = getPresenceList(room.id);
    const activeComp = store.state.competitions.find((c) => c.roomId === room.id && c.phase !== 'encerrada');
    return {
      id: room.id,
      name: room.name,
      description: room.description,
      type: room.type,
      gameMode: room.gameMode || (room.type === 'competition' ? 'talent_show' : 'free_social'),
      status: room.status || 'waiting',
      hasCode: room.type === 'private',
      hostId: room.hostId,
      maxParticipants: room.maxParticipants,
      onlineCount: participants.length,
      chatLocked: Boolean(room.chatLocked),
      allowSnapshots: Boolean(room.allowSnapshots),
      isSample: Boolean(room.isSample),
      activeCompetitionId: activeComp ? activeComp.id : null,
      activeCompetitionPhase: activeComp ? activeComp.phase : null,
      createdAt: room.createdAt,
    };
  }

  function getPresenceList(roomId) {
    const map = roomPresence.get(roomId);
    if (!map) return [];
    return Array.from(map.values()).map((p) => ({
      userId: p.userId,
      displayName: p.displayName,
      avatarColor: p.avatarColor,
      initials: p.initials,
      status: p.status,
      snapshot: p.snapshot || null,
      avatarScene: p.avatarScene || null,
      avatarVersion: p.avatarVersion || 0,
      x: p.x ?? 0,
      y: p.y ?? 0,
      z: p.z ?? 7,
      rotY: p.rotY ?? 0,
      muted: Boolean(p.muted),
    }));
  }

  function broadcastRoom(roomId, payload) {
    const map = roomPresence.get(roomId);
    if (!map) return;
    const raw = JSON.stringify(payload);
    for (const entry of map.values()) {
      if (entry.ws && entry.ws.readyState === 1) {
        entry.ws.send(raw);
      }
    }
  }

  // Atualizador periódico das fases das competições
  const phaseTimer = setInterval(() => advanceCompetitionPhases(), 3000);
  phaseTimer.unref?.();

  function sendJson(res, status, data) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Session-Token',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    });
    res.end(JSON.stringify(data));
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_PAYLOAD_BYTES) {
          reject(Object.assign(new Error('Arquivo ou payload excede o limite de 12 MB.'), { status: 413 }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (chunks.length === 0) return resolve({});
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
        } catch {
          reject(Object.assign(new Error('JSON inválido na requisição.'), { status: 400 }));
        }
      });
      req.on('error', reject);
    });
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        return sendJson(res, 204, {});
      }

      advanceCompetitionPhases();

      const url = new URL(req.url || '/', `http://localhost:${port}`);
      const pathname = url.pathname;

      // Health
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, serverTime: new Date().toISOString() });
      }

      // Sessão / Perfil
      if (pathname === '/api/session' && req.method === 'POST') {
        const body = await readBody(req);
        let user = getOrCreateUserFromReq(req);
        if (!user) {
          const displayName = sanitizeText(body.displayName || '', 28) || `Artista_${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
          const colors = ['#38bdf8', '#f59e0b', '#a855f7', '#22c55e', '#f97316', '#ec4899', '#14b8a6'];
          user = {
            id: uid('usr'),
            token: crypto.randomBytes(18).toString('hex'),
            displayName,
            initials: displayName.slice(0, 2).toUpperCase(),
            avatarColor: colors[Math.floor(Math.random() * colors.length)],
            bio: '',
            privacy: { showProfile: true, showHistory: true },
            achievements: [],
            createdAt: new Date().toISOString(),
            isSample: false,
          };
          store.state.users.push(user);
          store.save();
        }
        return sendJson(res, 200, { user, token: user.token });
      }

      if (pathname === '/api/profile' && req.method === 'GET') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const history = store.state.competitions
          .filter((c) => c.phase === 'encerrada' && (c.results || []).some((r) => r.authorId === user.id))
          .map((c) => {
            const r = c.results.find((item) => item.authorId === user.id);
            return {
              competitionId: c.id,
              title: c.title,
              category: c.category,
              endedAt: c.endedAt,
              rank: r.rank,
              finalScore: r.finalScore,
              pointsAwarded: r.pointsAwarded,
              voteCount: r.voteCount,
            };
          });
        const progression = computePlayerProgression(user, store.state);
        return sendJson(res, 200, { user, history, progression });
      }

      if (pathname === '/api/profile' && req.method === 'PATCH') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const body = await readBody(req);
        if (typeof body.displayName === 'string') {
          const clean = sanitizeText(body.displayName, 28);
          if (clean.length < 2) return sendJson(res, 400, { error: 'O nome deve ter pelo menos 2 caracteres.' });
          user.displayName = clean;
          user.initials = clean.slice(0, 2).toUpperCase();
        }
        if (typeof body.bio === 'string') user.bio = sanitizeText(body.bio, 180);
        if (typeof body.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.avatarColor)) {
          user.avatarColor = body.avatarColor;
        }
        if (body.privacy && typeof body.privacy === 'object') {
          user.privacy = {
            showProfile: Boolean(body.privacy.showProfile),
            showHistory: Boolean(body.privacy.showHistory),
          };
        }
        if (body.avatarScene !== undefined) {
          if (body.avatarScene === null) {
            user.avatarScene = null;
          } else {
            const check = validateScene(body.avatarScene);
            if (!check.ok) return sendJson(res, 400, { error: check.error });
            user.avatarScene = body.avatarScene;
          }
        }
        store.save();
        return sendJson(res, 200, { user });
      }

      // Temas guiados (originais / IP-safe)
      if (pathname === '/api/themes/random' && req.method === 'GET') {
        const category = url.searchParams.get('category') || 'all';
        const pool = category === 'all' ? GUIDED_THEMES : GUIDED_THEMES.filter((t) => t.category === category);
        const pick = pool[Math.floor(Math.random() * pool.length)] || GUIDED_THEMES[0];
        return sendJson(res, 200, { theme: pick });
      }

      // Projetos (Modo Livre)
      if (pathname === '/api/projects' && req.method === 'GET') {
        const user = getOrCreateUserFromReq(req);
        const scope = url.searchParams.get('scope') || 'mine';
        if (scope === 'mine') {
          if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
          const mine = store.state.projects
            .filter((p) => p.ownerId === user.id)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          return sendJson(res, 200, { projects: mine });
        }
        // Galeria pública
        const q = (url.searchParams.get('q') || '').toLowerCase().trim();
        const category = url.searchParams.get('category') || 'all';
        const sort = url.searchParams.get('sort') || 'recent';
        let list = store.state.projects.filter((p) => p.isPublic);
        if (category !== 'all') list = list.filter((p) => p.category === category);
        if (q) {
          list = list.filter(
            (p) =>
              p.title.toLowerCase().includes(q) ||
              (p.description || '').toLowerCase().includes(q) ||
              (p.tags || []).some((t) => t.toLowerCase().includes(q))
          );
        }
        if (sort === 'popular') {
          list.sort((a, b) => (b.likes?.length || 0) - (a.likes?.length || 0));
        } else {
          list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        }
        const formatted = list.map((p) => {
          const owner = store.state.users.find((u) => u.id === p.ownerId);
          return {
            ...p,
            author: publicUserView(owner),
            likeCount: p.likes?.length || 0,
            likedByMe: user ? (p.likes || []).includes(user.id) : false,
            commentCount: p.comments?.length || 0,
            versions: undefined,
          };
        });
        return sendJson(res, 200, { projects: formatted });
      }

      if (pathname === '/api/projects' && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const body = await readBody(req);
        const title = sanitizeText(body.title || 'Projeto sem título', 60);
        const check = validateScene(body.scene);
        if (!check.ok) return sendJson(res, 400, { error: check.error });

        const now = new Date().toISOString();
        const project = {
          id: uid('prj'),
          ownerId: user.id,
          title,
          description: sanitizeText(body.description || '', 300),
          category: sanitizeText(body.category || 'livre', 24) || 'livre',
          tags: Array.isArray(body.tags) ? body.tags.map((t) => sanitizeText(t, 20)).filter(Boolean).slice(0, 6) : [],
          isPublic: Boolean(body.isPublic),
          isSample: false,
          thumbnail: typeof body.thumbnail === 'string' && body.thumbnail.startsWith('data:image/') ? body.thumbnail : null,
          likes: [],
          comments: [],
          reports: [],
          versions: [
            {
              id: uid('ver'),
              label: 'Versão inicial',
              createdAt: now,
              scene: body.scene,
            },
          ],
          scene: body.scene,
          createdAt: now,
          updatedAt: now,
        };
        store.state.projects.push(project);
        if (!user.achievements.includes('first_creation')) user.achievements.push('first_creation');
        store.save();
        return sendJson(res, 201, { project });
      }

      const projMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
      if (projMatch) {
        const projId = projMatch[1];
        const project = store.state.projects.find((p) => p.id === projId);
        if (!project) return sendJson(res, 404, { error: 'Projeto não encontrado.' });
        const user = getOrCreateUserFromReq(req);

        if (req.method === 'GET') {
          if (!project.isPublic && (!user || project.ownerId !== user.id)) {
            return sendJson(res, 403, { error: 'Este projeto é privado.' });
          }
          const owner = store.state.users.find((u) => u.id === project.ownerId);
          return sendJson(res, 200, {
            project: {
              ...project,
              author: publicUserView(owner),
              likeCount: project.likes?.length || 0,
              likedByMe: user ? (project.likes || []).includes(user.id) : false,
            },
          });
        }

        if (req.method === 'PUT' || req.method === 'PATCH') {
          if (!user || project.ownerId !== user.id) {
            return sendJson(res, 403, { error: 'Você não tem permissão para editar este projeto.' });
          }
          const body = await readBody(req);
          if (typeof body.title === 'string') project.title = sanitizeText(body.title, 60) || project.title;
          if (typeof body.description === 'string') project.description = sanitizeText(body.description, 300);
          if (typeof body.category === 'string') project.category = sanitizeText(body.category, 24) || project.category;
          if (typeof body.isPublic === 'boolean') project.isPublic = body.isPublic;
          if (typeof body.thumbnail === 'string' && body.thumbnail.startsWith('data:image/')) {
            project.thumbnail = body.thumbnail;
          }
          if (body.scene) {
            const check = validateScene(body.scene);
            if (!check.ok) return sendJson(res, 400, { error: check.error });
            project.scene = body.scene;
            if (body.saveVersion) {
              project.versions = project.versions || [];
              project.versions.unshift({
                id: uid('ver'),
                label: sanitizeText(body.versionLabel || `Versão ${project.versions.length + 1}`, 40),
                createdAt: new Date().toISOString(),
                scene: body.scene,
              });
              project.versions = project.versions.slice(0, 12);
            }
          }
          project.updatedAt = new Date().toISOString();
          store.save();
          return sendJson(res, 200, { project });
        }

        if (req.method === 'DELETE') {
          if (!user || project.ownerId !== user.id) {
            return sendJson(res, 403, { error: 'Você não tem permissão para excluir este projeto.' });
          }
          store.state.projects = store.state.projects.filter((p) => p.id !== projId);
          store.save();
          return sendJson(res, 200, { ok: true });
        }
      }

      const projLikeMatch = pathname.match(/^\/api\/projects\/([^/]+)\/like$/);
      if (projLikeMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const project = store.state.projects.find((p) => p.id === projLikeMatch[1] && p.isPublic);
        if (!project) return sendJson(res, 404, { error: 'Criação não encontrada.' });
        project.likes = project.likes || [];
        const idx = project.likes.indexOf(user.id);
        if (idx >= 0) project.likes.splice(idx, 1);
        else project.likes.push(user.id);
        store.save();
        return sendJson(res, 200, { likeCount: project.likes.length, likedByMe: idx < 0 });
      }

      const projCommentMatch = pathname.match(/^\/api\/projects\/([^/]+)\/comments$/);
      if (projCommentMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const project = store.state.projects.find((p) => p.id === projCommentMatch[1] && p.isPublic);
        if (!project) return sendJson(res, 404, { error: 'Criação não encontrada.' });
        const body = await readBody(req);
        const text = sanitizeText(body.text, 240);
        if (text.length < 2) return sendJson(res, 400, { error: 'Comentário muito curto.' });
        project.comments = project.comments || [];
        const comment = {
          id: uid('cmt'),
          authorId: user.id,
          authorName: user.privacy?.showProfile === false ? 'Criador Privado' : user.displayName,
          text,
          createdAt: new Date().toISOString(),
        };
        project.comments.push(comment);
        store.save();
        return sendJson(res, 201, { comment });
      }

      const projDupMatch = pathname.match(/^\/api\/projects\/([^/]+)\/duplicate$/);
      if (projDupMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const src = store.state.projects.find((p) => p.id === projDupMatch[1]);
        if (!src || (!src.isPublic && src.ownerId !== user.id)) {
          return sendJson(res, 404, { error: 'Projeto não encontrado.' });
        }
        const now = new Date().toISOString();
        const copy = {
          ...JSON.parse(JSON.stringify(src)),
          id: uid('prj'),
          ownerId: user.id,
          title: `${src.title} (Cópia)`.slice(0, 60),
          isPublic: false,
          isSample: false,
          likes: [],
          comments: [],
          reports: [],
          versions: [{ id: uid('ver'), label: 'Cópia inicial', createdAt: now, scene: JSON.parse(JSON.stringify(src.scene)) }],
          createdAt: now,
          updatedAt: now,
        };
        store.state.projects.push(copy);
        store.save();
        return sendJson(res, 201, { project: copy });
      }

      // Salas multiplayer
      if (pathname === '/api/rooms' && req.method === 'GET') {
        return sendJson(res, 200, { rooms: store.state.rooms.map(formatRoomSummary) });
      }

      if (pathname === '/api/rooms' && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const body = await readBody(req);
        const type = ['public', 'private', 'competition'].includes(body.type) ? body.type : 'public';
        const gameMode = ['free_social', 'speed_challenge', 'talent_show'].includes(body.gameMode)
          ? body.gameMode
          : type === 'competition'
            ? 'talent_show'
            : 'free_social';
        const maxParticipants = Math.min(32, Math.max(2, Number(body.maxParticipants) || 12));
        const room = {
          id: uid('room'),
          name: sanitizeText(body.name || 'Nova Sala', 50),
          description: sanitizeText(body.description || '', 180),
          type,
          gameMode,
          status: 'waiting',
          code: type === 'private' ? roomCode() : null,
          hostId: user.id,
          maxParticipants,
          chatLocked: false,
          allowSnapshots: body.allowSnapshots !== false,
          isSample: false,
          messages: [
            {
              id: uid('msg'),
              senderId: 'system',
              senderName: 'Sistema',
              text: `Sala criada por ${user.displayName}.`,
              createdAt: new Date().toISOString(),
              kind: 'system',
            },
          ],
          reactions: [],
          bannedIds: [],
          createdAt: new Date().toISOString(),
        };
        store.state.rooms.unshift(room);
        store.save();
        return sendJson(res, 201, { room: { ...formatRoomSummary(room), code: room.code } });
      }

      const roomStartMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/start$/);
      if (roomStartMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const room = store.state.rooms.find((r) => r.id === roomStartMatch[1]);
        if (!room) return sendJson(res, 404, { error: 'Sala não encontrada.' });
        if (room.hostId !== user.id) return sendJson(res, 403, { error: 'Apenas o anfitrião pode iniciar a partida.' });
        if (room.status === 'closed') return sendJson(res, 400, { error: 'Esta sala já está encerrada.' });
        room.status = 'in_progress';
        store.save();
        broadcastRoom(room.id, { type: 'room_flags', chatLocked: Boolean(room.chatLocked), status: room.status });
        return sendJson(res, 200, { room: formatRoomSummary(room) });
      }

      const roomRotateMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/rotate-code$/);
      if (roomRotateMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const room = store.state.rooms.find((r) => r.id === roomRotateMatch[1]);
        if (!room) return sendJson(res, 404, { error: 'Sala não encontrada.' });
        if (room.hostId !== user.id) return sendJson(res, 403, { error: 'Apenas o anfitrião pode revogar o código.' });
        if (room.type !== 'private') return sendJson(res, 400, { error: 'Apenas salas privadas usam código de convite.' });
        room.code = roomCode();
        store.save();
        return sendJson(res, 200, { code: room.code });
      }

      const roomAvatarMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/avatar$/);
      if (roomAvatarMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const room = store.state.rooms.find((r) => r.id === roomAvatarMatch[1]);
        if (!room) return sendJson(res, 404, { error: 'Sala não encontrada.' });
        if ((room.bannedIds || []).includes(user.id)) {
          return sendJson(res, 403, { error: 'Você foi removido desta sala.' });
        }
        const body = await readBody(req);
        let validatedScene = null;
        if (body.scene !== null && body.scene !== undefined) {
          const check = validateScene(body.scene);
          if (!check.ok) return sendJson(res, 400, { error: check.error });
          validatedScene = body.scene;
        }
        if (body.saveToProfile) {
          user.avatarScene = validatedScene;
          store.save();
        }
        let map = roomPresence.get(room.id);
        if (!map) {
          map = new Map();
          roomPresence.set(room.id, map);
        }
        const existing = map.get(user.id);
        const nextVersion = (existing?.avatarVersion || 0) + 1;
        if (existing) {
          existing.avatarScene = validatedScene;
          existing.avatarVersion = nextVersion;
        } else {
          map.set(user.id, {
            userId: user.id,
            displayName: user.displayName,
            avatarColor: user.avatarColor,
            initials: user.initials,
            status: 'online',
            snapshot: null,
            avatarScene: validatedScene,
            avatarVersion: nextVersion,
            x: 0,
            y: 0,
            z: 7,
            rotY: 0,
            ws: null,
            lastChatAt: 0,
            lastChatText: '',
          });
        }
        broadcastRoom(room.id, { type: 'presence', participants: getPresenceList(room.id) });
        return sendJson(res, 200, {
          ok: true,
          avatarVersion: nextVersion,
          avatarScene: validatedScene,
          savedToProfile: Boolean(body.saveToProfile),
        });
      }

      const roomCloseMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/close$/);
      if (roomCloseMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const room = store.state.rooms.find((r) => r.id === roomCloseMatch[1]);
        if (!room) return sendJson(res, 404, { error: 'Sala não encontrada.' });
        if (room.hostId !== user.id) return sendJson(res, 403, { error: 'Apenas o anfitrião pode encerrar a sala.' });
        room.status = 'closed';
        store.save();
        broadcastRoom(room.id, { type: 'room_flags', chatLocked: true, status: 'closed' });
        return sendJson(res, 200, { room: formatRoomSummary(room) });
      }

      const roomMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
      if (roomMatch && req.method === 'GET') {
        const room = store.state.rooms.find((r) => r.id === roomMatch[1]);
        if (!room) return sendJson(res, 404, { error: 'Sala não encontrada.' });
        const user = getOrCreateUserFromReq(req);
        const providedCode = url.searchParams.get('code') || '';
        if (room.type === 'private' && (!user || room.hostId !== user.id) && providedCode.toUpperCase() !== room.code) {
          return sendJson(res, 403, { error: 'Código de convite inválido para esta sala privada.' });
        }
        const currentParticipants = getPresenceList(room.id);
        const alreadyIn = user && currentParticipants.some((p) => p.userId === user.id);
        if (room.status === 'closed' && (!user || room.hostId !== user.id)) {
          return sendJson(res, 410, { error: 'Esta sala foi encerrada pelo anfitrião.' });
        }
        if (!alreadyIn && currentParticipants.length >= room.maxParticipants) {
          return sendJson(res, 409, { error: 'Esta sala atingiu o limite máximo de participantes.' });
        }
        const competitions = store.state.competitions
          .filter((c) => c.roomId === room.id)
          .map((c) => formatCompetition(c, user?.id || null));
        return sendJson(res, 200, {
          room: {
            ...formatRoomSummary(room),
            code: user && room.hostId === user.id ? room.code : undefined,
            messages: room.messages.slice(-80),
            participants: currentParticipants,
            competitions,
          },
        });
      }

      // Competições
      if (pathname === '/api/competitions' && req.method === 'GET') {
        const user = getOrCreateUserFromReq(req);
        const list = store.state.competitions
          .map((c) => formatCompetition(c, user?.id || null))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return sendJson(res, 200, { competitions: list });
      }

      if (pathname === '/api/competitions' && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const body = await readBody(req);
        let room = store.state.rooms.find((r) => r.id === body.roomId);
        if (!room) {
          room = {
            id: uid('room'),
            name: sanitizeText(body.title || 'Arena de Competição', 50),
            description: 'Sala criada automaticamente para desafio.',
            type: 'competition',
            code: null,
            hostId: user.id,
            maxParticipants: Math.min(32, Math.max(2, Number(body.maxParticipants) || 12)),
            chatLocked: false,
            allowSnapshots: false,
            isSample: false,
            messages: [],
            reactions: [],
            bannedIds: [],
            createdAt: new Date().toISOString(),
          };
          store.state.rooms.unshift(room);
        }

        const creationDurationMin = Math.min(10080, Math.max(1, Number(body.creationDurationMin) || 15));
        const votingDurationMin = Math.min(10080, Math.max(1, Number(body.votingDurationMin) || 10));
        const votingMode = body.votingMode === 'criteria' ? 'criteria' : 'single';
        const isAsync = Boolean(body.isAsync);
        const ranked = Boolean(body.ranked);
        const minVotes = Math.min(10, Math.max(1, Number(body.minVotes) || 1));
        const now = Date.now();
        const startImmediately = body.startImmediately !== false;

        const ruleSnapshot = {
          ruleVersion: SCORING_RULE_VERSION,
          votingMode,
          ranked,
          isAsync,
          minVotes,
          blindVoting: body.blindVoting !== false,
          lockAfterSubmit: body.lockAfterSubmit !== false,
          tieBreak: 'Média aritmética exata -> maior proporção de notas 5 -> posição compartilhada (1º, 1º, 3º)',
          seasonPoints: ranked ? '100 / 60 / 30 pts (Top 3 qualificado)' : 'Casual (0 pts de temporada)',
        };

        const comp = {
          id: uid('cmp'),
          roomId: room.id,
          title: sanitizeText(body.title || 'Novo Desafio 3D', 60),
          theme: sanitizeText(body.theme || 'Tema livre criativo', 100),
          description: sanitizeText(body.description || '', 300),
          category: sanitizeText(body.category || 'livre', 24),
          mode: body.mode === 'free' ? 'free' : 'guided',
          votingMode,
          ranked,
          isAsync,
          minVotes,
          rules: sanitizeText(
            body.rules || 'Apenas obras originais feitas no editor. Proibido votar na própria criação.',
            300
          ),
          ruleSnapshot,
          maxParticipants: Math.min(32, Math.max(2, Number(body.maxParticipants) || 12)),
          blindVoting: body.blindVoting !== false,
          lockAfterSubmit: body.lockAfterSubmit !== false,
          phase: startImmediately ? 'criacao' : 'aguardando',
          hostId: user.id,
          isSample: false,
          creationDurationMin,
          votingDurationMin,
          createdAt: new Date(now).toISOString(),
          creationEndsAt: startImmediately ? new Date(now + creationDurationMin * 60000).toISOString() : null,
          votingEndsAt: null,
          endedAt: null,
          submissions: [],
          results: null,
        };
        store.state.competitions.unshift(comp);
        store.save();
        broadcastRoom(room.id, { type: 'competition_updated', competition: formatCompetition(comp, null) });
        return sendJson(res, 201, { competition: formatCompetition(comp, user.id), room: formatRoomSummary(room) });
      }

      const compAdvanceMatch = pathname.match(/^\/api\/competitions\/([^/]+)\/advance$/);
      if (compAdvanceMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const comp = store.state.competitions.find((c) => c.id === compAdvanceMatch[1]);
        if (!comp) return sendJson(res, 404, { error: 'Competição não encontrada.' });
        if (comp.hostId !== user.id) {
          return sendJson(res, 403, { error: 'Apenas o anfitrião pode avançar a fase oficialmente.' });
        }
        const now = Date.now();
        if (comp.phase === 'aguardando') {
          comp.phase = 'criacao';
          comp.creationEndsAt = new Date(now + comp.creationDurationMin * 60000).toISOString();
        } else if (comp.phase === 'criacao') {
          comp.phase = comp.submissions.length > 0 ? 'votacao' : 'encerrada';
          if (comp.phase === 'votacao') {
            comp.votingEndsAt = new Date(now + comp.votingDurationMin * 60000).toISOString();
          } else {
            comp.endedAt = new Date(now).toISOString();
            comp.results = [];
          }
        } else if (comp.phase === 'votacao') {
          comp.phase = 'encerrada';
          comp.endedAt = new Date(now).toISOString();
          comp.results = computeCompetitionResults(comp, store.state.votes);
          awardAchievements(comp);
        }
        store.save();
        broadcastRoom(comp.roomId, { type: 'competition_updated', competition: formatCompetition(comp, null) });
        return sendJson(res, 200, { competition: formatCompetition(comp, user.id) });
      }

      const compSubmitMatch = pathname.match(/^\/api\/competitions\/([^/]+)\/submit$/);
      if (compSubmitMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const comp = store.state.competitions.find((c) => c.id === compSubmitMatch[1]);
        if (!comp) return sendJson(res, 404, { error: 'Competição não encontrada.' });
        if (comp.phase !== 'criacao') {
          return sendJson(res, 400, { error: 'O envio só é permitido durante a fase de criação.' });
        }
        const body = await readBody(req);
        if (!body.acceptedRules) {
          return sendJson(res, 400, { error: 'Confirme que leu as regras antes de enviar.' });
        }
        const existingIdx = comp.submissions.findIndex((s) => s.authorId === user.id);
        if (existingIdx >= 0 && comp.lockAfterSubmit) {
          return sendJson(res, 409, { error: 'Envio final já realizado e bloqueado pelo regulamento desta competição.' });
        }
        const check = validateScene(body.scene);
        if (!check.ok) return sendJson(res, 400, { error: check.error });

        const submission = {
          id: uid('sub'),
          authorId: user.id,
          authorName: user.displayName,
          projectId: sanitizeText(body.projectId || '', 40) || null,
          title: sanitizeText(body.title || 'Criação sem título', 60),
          description: sanitizeText(body.description || '', 260),
          thumbnail: typeof body.thumbnail === 'string' && body.thumbnail.startsWith('data:image/') ? body.thumbnail : null,
          scene: body.scene,
          submittedAt: new Date().toISOString(),
        };
        if (existingIdx >= 0) comp.submissions[existingIdx] = submission;
        else comp.submissions.push(submission);
        store.save();
        broadcastRoom(comp.roomId, { type: 'competition_updated', competition: formatCompetition(comp, null) });
        return sendJson(res, 201, { submission, competition: formatCompetition(comp, user.id) });
      }

      const compVoteMatch = pathname.match(/^\/api\/competitions\/([^/]+)\/vote$/);
      if (compVoteMatch && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const comp = store.state.competitions.find((c) => c.id === compVoteMatch[1]);
        if (!comp) return sendJson(res, 404, { error: 'Competição não encontrada.' });
        if (comp.phase !== 'votacao') {
          return sendJson(res, 400, { error: 'A votação só está aberta durante a fase de votação.' });
        }
        const body = await readBody(req);
        const submission = comp.submissions.find((s) => s.id === body.submissionId);
        if (!submission) return sendJson(res, 404, { error: 'Criação enviada não encontrada.' });
        if (submission.authorId === user.id) {
          return sendJson(res, 403, { error: 'Você não pode votar na própria criação.' });
        }
        const duplicate = store.state.votes.find(
          (v) => v.competitionId === comp.id && v.submissionId === submission.id && v.voterId === user.id
        );
        if (duplicate) {
          return sendJson(res, 409, { error: 'Você já votou nesta criação.' });
        }
        const votingMode = comp.votingMode || 'single';
        let vote;
        if (votingMode === 'criteria') {
          const c = parseStrictScore(body.creativity);
          const t = parseStrictScore(body.theme);
          const f = parseStrictScore(body.craft);
          if (!c.ok || !t.ok || !f.ok) {
            return sendJson(res, 400, { error: 'Cada critério (Criatividade, Tema e Acabamento) deve ser um inteiro entre 1 e 5.' });
          }
          vote = {
            id: uid('vot'),
            competitionId: comp.id,
            submissionId: submission.id,
            voterId: user.id,
            creativity: c.value,
            theme: t.value,
            craft: f.value,
            createdAt: new Date().toISOString(),
          };
        } else {
          const rawScore = body.score !== undefined && body.score !== null ? body.score : body.creativity;
          const parsed = parseStrictScore(rawScore);
          if (!parsed.ok) {
            return sendJson(res, 400, { error: parsed.error });
          }
          vote = {
            id: uid('vot'),
            competitionId: comp.id,
            submissionId: submission.id,
            voterId: user.id,
            score: parsed.value,
            creativity: parsed.value,
            theme: parsed.value,
            craft: parsed.value,
            createdAt: new Date().toISOString(),
          };
        }
        store.state.votes.push(vote);
        store.save();
        return sendJson(res, 201, { ok: true, voteId: vote.id, competition: formatCompetition(comp, user.id) });
      }

      // Denúncias (conteúdo ou jogador)
      if (pathname === '/api/reports' && req.method === 'POST') {
        const user = getOrCreateUserFromReq(req);
        if (!user) return sendJson(res, 401, { error: 'Sessão não iniciada.' });
        const body = await readBody(req);
        const report = {
          id: uid('rep'),
          reporterId: user.id,
          targetType: ['project', 'user', 'room_message'].includes(body.targetType) ? body.targetType : 'project',
          targetId: sanitizeText(body.targetId || '', 60),
          reason: sanitizeText(body.reason || 'Conteúdo inadequado', 240),
          createdAt: new Date().toISOString(),
        };
        store.state.reports.push(report);
        store.save();
        return sendJson(res, 201, { ok: true, reportId: report.id });
      }

      // Rankings
      if (pathname === '/api/rankings' && req.method === 'GET') {
        const period = url.searchParams.get('period') || 'all';
        const category = url.searchParams.get('category') || 'all';
        const scope = url.searchParams.get('scope') || 'all';
        const rows = computeRankings(store.state, { period, category, scope });
        return sendJson(res, 200, { rankings: rows, period, category, scope });
      }

      return sendJson(res, 404, { error: 'Rota não encontrada.' });
    } catch (err) {
      const status = err.status || 500;
      return sendJson(res, status, { error: err.message || 'Erro interno do servidor.' });
    }
  });

  // WebSocket Server (salas, presença, chat, reações e moderação)
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let joinedRoomId = null;
    let joinedUserId = null;
    let lobbyUserId = null;

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === 'join_lobby') {
        const user = store.state.users.find((u) => u.token === msg.token);
        if (!user) return;
        lobbyUserId = user.id;
        lobbyPresence.set(user.id, {
          userId: user.id,
          displayName: user.displayName,
          avatarColor: user.avatarColor,
          initials: user.initials,
          x: Number(msg.x) || 0,
          z: Number(msg.z) || 5,
          rotY: Number(msg.rotY) || 0,
          ws,
        });
        broadcastLobby({ type: 'lobby_presence', players: getLobbyPlayers() });
        return;
      }

      if (msg.type === 'lobby_move' && lobbyUserId) {
        const entry = lobbyPresence.get(lobbyUserId);
        if (!entry) return;
        entry.x = Math.max(-18, Math.min(18, Number(msg.x) || 0));
        entry.z = Math.max(-18, Math.min(18, Number(msg.z) || 0));
        entry.rotY = Number(msg.rotY) || 0;
        broadcastLobby({ type: 'lobby_presence', players: getLobbyPlayers() });
        return;
      }

      if (msg.type === 'join') {
        const room = store.state.rooms.find((r) => r.id === msg.roomId);
        const user = store.state.users.find((u) => u.token === msg.token);
        if (!room || !user) {
          return ws.send(JSON.stringify({ type: 'error', error: 'Sala ou sessão inválida.' }));
        }
        if (room.status === 'closed' && room.hostId !== user.id) {
          return ws.send(JSON.stringify({ type: 'error', error: 'Esta sala já foi encerrada.' }));
        }
        if ((room.bannedIds || []).includes(user.id)) {
          return ws.send(JSON.stringify({ type: 'error', error: 'Você foi removido desta sala pelo anfitrião.' }));
        }
        if (room.type === 'private' && room.hostId !== user.id && String(msg.code || '').toUpperCase() !== room.code) {
          return ws.send(JSON.stringify({ type: 'error', error: 'Código de convite inválido.' }));
        }
        let map = roomPresence.get(room.id);
        if (!map) {
          map = new Map();
          roomPresence.set(room.id, map);
        }
        if (!map.has(user.id) && map.size >= room.maxParticipants) {
          return ws.send(JSON.stringify({ type: 'error', error: 'Esta sala atingiu o limite máximo de participantes.' }));
        }
        const prev = map.get(user.id);
        joinedRoomId = room.id;
        joinedUserId = user.id;
        map.set(user.id, {
          userId: user.id,
          displayName: user.displayName,
          avatarColor: user.avatarColor,
          initials: user.initials,
          status: prev?.status || 'online',
          snapshot: prev?.snapshot || null,
          avatarScene: prev?.avatarScene !== undefined ? prev.avatarScene : user.avatarScene || null,
          avatarVersion: prev?.avatarVersion || (user.avatarScene ? 1 : 0),
          x: prev?.x ?? (Math.random() - 0.5) * 4,
          y: prev?.y ?? 0,
          z: prev?.z ?? 7,
          rotY: prev?.rotY ?? 0,
          ws,
          lastChatAt: 0,
          lastChatText: '',
        });
        ws.send(JSON.stringify({ type: 'joined', roomId: room.id, participants: getPresenceList(room.id) }));
        broadcastRoom(room.id, { type: 'presence', participants: getPresenceList(room.id) });
        return;
      }

      if (!joinedRoomId || !joinedUserId) return;
      const room = store.state.rooms.find((r) => r.id === joinedRoomId);
      const map = roomPresence.get(joinedRoomId);
      const me = map?.get(joinedUserId);
      if (!room || !me) return;

      if (msg.type === 'status') {
        if (['online', 'modelando', 'pronto'].includes(msg.status)) {
          me.status = msg.status;
          broadcastRoom(room.id, { type: 'presence', participants: getPresenceList(room.id) });
        }
      } else if (msg.type === 'room_move') {
        me.x = Math.max(-14, Math.min(14, Number(msg.x) || 0));
        me.y = Math.max(0, Math.min(4, Number(msg.y) || 0));
        me.z = Math.max(-14, Math.min(14, Number(msg.z) || 0));
        me.rotY = Number(msg.rotY) || 0;
        broadcastRoom(room.id, { type: 'presence', participants: getPresenceList(room.id) });
      } else if (msg.type === 'snapshot') {
        if (room.allowSnapshots && typeof msg.thumbnail === 'string' && msg.thumbnail.startsWith('data:image/') && msg.thumbnail.length < 400000) {
          me.snapshot = msg.thumbnail;
          broadcastRoom(room.id, { type: 'presence', participants: getPresenceList(room.id) });
        }
      } else if (msg.type === 'chat') {
        if (room.chatLocked && room.hostId !== me.userId) {
          return ws.send(JSON.stringify({ type: 'error', error: 'O chat está bloqueado pelo anfitrião.' }));
        }
        const now = Date.now();
        const text = sanitizeText(msg.text, 240);
        if (!text) return;
        if (now - me.lastChatAt < chatCooldownMs) {
          return ws.send(JSON.stringify({ type: 'error', error: 'Aguarde um instante antes de enviar outra mensagem.' }));
        }
        if (text.toLowerCase() === me.lastChatText.toLowerCase()) {
          return ws.send(JSON.stringify({ type: 'error', error: 'Evite enviar mensagens duplicadas.' }));
        }
        me.lastChatAt = now;
        me.lastChatText = text;
        const entry = {
          id: uid('msg'),
          senderId: me.userId,
          senderName: me.displayName,
          text,
          createdAt: new Date(now).toISOString(),
          kind: 'user',
        };
        room.messages.push(entry);
        room.messages = room.messages.slice(-120);
        store.save();
        broadcastRoom(room.id, { type: 'chat', message: entry });
      } else if (msg.type === 'reaction') {
        const allowed = ['🔥', '👏', '✨', '❤️', '🎨', '🚀'];
        if (!allowed.includes(msg.emoji)) return;
        const reaction = {
          id: uid('rx'),
          senderId: me.userId,
          senderName: me.displayName,
          emoji: msg.emoji,
          createdAt: new Date().toISOString(),
        };
        broadcastRoom(room.id, { type: 'reaction', reaction });
      } else if (msg.type === 'mod_lock_chat') {
        if (room.hostId !== me.userId) return;
        room.chatLocked = Boolean(msg.locked);
        store.save();
        broadcastRoom(room.id, { type: 'room_flags', chatLocked: room.chatLocked });
      } else if (msg.type === 'mod_kick') {
        if (room.hostId !== me.userId) return;
        const targetId = String(msg.targetUserId || '');
        if (!targetId || targetId === me.userId) return;
        room.bannedIds = room.bannedIds || [];
        if (!room.bannedIds.includes(targetId)) room.bannedIds.push(targetId);
        store.save();
        const target = map.get(targetId);
        if (target?.ws) {
          target.ws.send(JSON.stringify({ type: 'kicked', reason: 'Você foi removido da sala pelo anfitrião.' }));
          target.ws.close();
        }
        map.delete(targetId);
        broadcastRoom(room.id, { type: 'presence', participants: getPresenceList(room.id) });
      }
    });

    ws.on('close', () => {
      if (lobbyUserId) {
        lobbyPresence.delete(lobbyUserId);
        broadcastLobby({ type: 'lobby_presence', players: getLobbyPlayers() });
      }
      if (!joinedRoomId || !joinedUserId) return;
      const map = roomPresence.get(joinedRoomId);
      if (map) {
        map.delete(joinedUserId);
        broadcastRoom(joinedRoomId, { type: 'presence', participants: getPresenceList(joinedRoomId) });
      }
    });
  });

  function start() {
    return new Promise((resolve) => {
      server.listen(port, () => {
        console.log(`[forma-server] API e WebSocket ativos em http://localhost:${port}`);
        resolve(server);
      });
    });
  }

  function stop() {
    clearInterval(phaseTimer);
    return new Promise((resolve) => {
      wss.close(() => {
        server.close(async () => {
          if (typeof store.close === 'function') {
            await store.close();
          }
          resolve();
        });
      });
    });
  }

  return { server, wss, store, start, stop };
}

// Execução direta via CLI
const isMain = process.argv[1] && process.argv[1].endsWith('index.mjs');
if (isMain) {
  createConfiguredStore()
    .then((store) => {
      console.log(`[forma-server] Storage driver ativo: ${store.driver}`);
      return createFormaServer({ store }).start();
    })
    .catch((err) => {
      console.error('[forma-server] Falha fatal ao inicializar storage:', err.message);
      process.exit(1);
    });
}
