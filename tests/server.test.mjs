import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFormaServer } from '../server/index.mjs';
import { computeCompetitionResults, parseStrictScore } from '../server/scoring.mjs';

test('Unidade: validação estrita de notas, média 4.20, desempate por notas 5 e empates 1º/1º/3º', () => {
  assert.equal(parseStrictScore(0).ok, false);
  assert.equal(parseStrictScore(6).ok, false);
  assert.equal(parseStrictScore(3.5).ok, false);
  assert.equal(parseStrictScore(5).ok, true);

  // Exemplo oficial do Prompt Mestre: 5, 4, 5, 3, 4 => soma 21 / 5 = 4.20
  const compMean = {
    id: 'c-mean',
    votingMode: 'single',
    ranked: true,
    minVotes: 1,
    submissions: [
      { id: 'sub-a', authorId: 'u1', authorName: 'Ana', title: 'A' },
      { id: 'sub-b', authorId: 'u2', authorName: 'Bia', title: 'B' },
    ],
  };
  const votesMean = [5, 4, 5, 3, 4].map((score, i) => ({
    competitionId: 'c-mean',
    submissionId: 'sub-a',
    voterId: `v${i}`,
    score,
  }));
  const resMean = computeCompetitionResults(compMean, votesMean);
  assert.equal(resMean[0].finalScore, 4.2);
  assert.equal(resMean[0].rank, 1);
  assert.equal(resMean[0].pointsAwarded, 100);
  // Sem votos -> finalScore null (jamais 0) e qualified false
  assert.equal(resMean[1].finalScore, null);
  assert.equal(resMean[1].qualified, false);

  // Empate exato (1º, 1º, 3º) + desempate por proporção de notas 5
  const compTie = {
    id: 'c-tie',
    votingMode: 'single',
    ranked: true,
    minVotes: 1,
    submissions: [
      { id: 's1', authorId: 'u1', authorName: 'P1', title: 'Obra 1' },
      { id: 's2', authorId: 'u2', authorName: 'P2', title: 'Obra 2' },
      { id: 's3', authorId: 'u3', authorName: 'P3', title: 'Obra 3' },
      { id: 's4', authorId: 'u4', authorName: 'P4', title: 'Obra 4' },
    ],
  };
  const votesTie = [
    // s1 e s2 têm média 4.00 com 1 nota 5 cada (5, 3) => empate real 1º, 1º
    { competitionId: 'c-tie', submissionId: 's1', voterId: 'a', score: 5 },
    { competitionId: 'c-tie', submissionId: 's1', voterId: 'b', score: 3 },
    { competitionId: 'c-tie', submissionId: 's2', voterId: 'a', score: 5 },
    { competitionId: 'c-tie', submissionId: 's2', voterId: 'b', score: 3 },
    // s3 tem média 4.00 mas 0 notas 5 (4, 4) => perde no desempate e fica em 3º!
    { competitionId: 'c-tie', submissionId: 's3', voterId: 'a', score: 4 },
    { competitionId: 'c-tie', submissionId: 's3', voterId: 'b', score: 4 },
    // s4 tem média 3.00 => 4º lugar (0 pontos de pódio)
    { competitionId: 'c-tie', submissionId: 's4', voterId: 'a', score: 3 },
  ];
  const resTie = computeCompetitionResults(compTie, votesTie);
  assert.equal(resTie[0].rank, 1);
  assert.equal(resTie[0].tied, true);
  assert.equal(resTie[0].pointsAwarded, 100);
  assert.equal(resTie[1].rank, 1);
  assert.equal(resTie[1].tied, true);
  assert.equal(resTie[1].pointsAwarded, 100);
  assert.equal(resTie[2].submissionId, 's3');
  assert.equal(resTie[2].rank, 3);
  assert.equal(resTie[2].pointsAwarded, 30);
  assert.equal(resTie[3].rank, 4);
  assert.equal(resTie[3].pointsAwarded, 0);
});

test('Integração: fluxo autoritativo de sessão, competição ranqueada, notas inválidas, convites e revogação', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forma-test-'));
  const storeFile = path.join(tmpDir, 'store.json');
  const app = createFormaServer({ storeFile, port: 0 });
  const srv = await app.start();
  const { port } = srv.address();
  const base = `http://localhost:${port}`;

  const req = async (method, urlPath, { token, body } = {}) => {
    const res = await fetch(`${base}${urlPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-Session-Token': token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json() };
  };

  try {
    const health = await req('GET', '/api/health');
    assert.equal(health.status, 200);

    const p1 = await req('POST', '/api/session', { body: { displayName: 'Alice' } });
    const p2 = await req('POST', '/api/session', { body: { displayName: 'Bruno' } });

    const sampleScene = {
      version: 1,
      backgroundColor: '#0f172a',
      lightingPreset: 'studio',
      objects: [
        {
          id: 'o1',
          name: 'Cápsula',
          type: 'capsule',
          position: [0, 0.5, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          material: { color: '#38bdf8', roughness: 0.4, metalness: 0.1, opacity: 1, emissive: '#000000' },
        },
      ],
    };

    // Criar competição ranqueada
    const compRes = await req('POST', '/api/competitions', {
      token: p1.data.token,
      body: {
        title: 'Desafio Ranqueado',
        theme: 'Mascote original',
        category: 'fantasia',
        mode: 'guided',
        votingMode: 'single',
        ranked: true,
        maxParticipants: 8,
        creationDurationMin: 10,
        votingDurationMin: 5,
        blindVoting: true,
        lockAfterSubmit: true,
      },
    });
    assert.equal(compRes.status, 201);
    const compId = compRes.data.competition.id;

    // Envio sem aceitar regras falha
    const badSubmit = await req('POST', `/api/competitions/${compId}/submit`, {
      token: p1.data.token,
      body: { title: 'Obra Alice', description: '', scene: sampleScene, acceptedRules: false },
    });
    assert.equal(badSubmit.status, 400);

    const s1 = await req('POST', `/api/competitions/${compId}/submit`, {
      token: p1.data.token,
      body: { title: 'Obra Alice', description: 'Teste 1', scene: sampleScene, acceptedRules: true },
    });
    const s2 = await req('POST', `/api/competitions/${compId}/submit`, {
      token: p2.data.token,
      body: { title: 'Obra Bruno', description: 'Teste 2', scene: sampleScene, acceptedRules: true },
    });
    assert.equal(s1.status, 201);
    assert.equal(s2.status, 201);

    // Reenvio bloqueado
    const locked = await req('POST', `/api/competitions/${compId}/submit`, {
      token: p1.data.token,
      body: { title: 'Obra Alice 2', description: '', scene: sampleScene, acceptedRules: true },
    });
    assert.equal(locked.status, 409);

    // Avançar para votação
    const adv = await req('POST', `/api/competitions/${compId}/advance`, { token: p1.data.token });
    assert.equal(adv.status, 200);
    assert.equal(adv.data.competition.phase, 'votacao');
    assert.equal(adv.data.competition.results, null);

    // Notas inválidas (0 e 6) rejeitadas com 400
    const bad0 = await req('POST', `/api/competitions/${compId}/vote`, {
      token: p1.data.token,
      body: { submissionId: s2.data.submission.id, score: 0 },
    });
    const bad6 = await req('POST', `/api/competitions/${compId}/vote`, {
      token: p1.data.token,
      body: { submissionId: s2.data.submission.id, score: 6 },
    });
    assert.equal(bad0.status, 400);
    assert.equal(bad6.status, 400);

    // Autoavaliação bloqueada
    const selfVote = await req('POST', `/api/competitions/${compId}/vote`, {
      token: p1.data.token,
      body: { submissionId: s1.data.submission.id, score: 5 },
    });
    assert.equal(selfVote.status, 403);

    // Voto válido
    const v1 = await req('POST', `/api/competitions/${compId}/vote`, {
      token: p1.data.token,
      body: { submissionId: s2.data.submission.id, score: 5 },
    });
    assert.equal(v1.status, 201);

    // Voto duplicado bloqueado
    const dupVote = await req('POST', `/api/competitions/${compId}/vote`, {
      token: p1.data.token,
      body: { submissionId: s2.data.submission.id, score: 4 },
    });
    assert.equal(dupVote.status, 409);

    // Encerrar e conferir 100 pts de temporada para Bruno
    const end = await req('POST', `/api/competitions/${compId}/advance`, { token: p1.data.token });
    assert.equal(end.status, 200);
    assert.equal(end.data.competition.results[0].authorName, 'Bruno');
    assert.equal(end.data.competition.results[0].pointsAwarded, 100);

    // Ranking ranqueado inclui Bruno
    const rank = await req('GET', '/api/rankings?period=weekly&category=fantasia&scope=ranked');
    assert.equal(rank.status, 200);
    assert.ok(rank.data.rankings.some((r) => r.displayName === 'Bruno' && r.points === 100));

    // Sala privada, convite, revogação de código, iniciar e encerrar
    const priv = await req('POST', '/api/rooms', {
      token: p1.data.token,
      body: { name: 'Sala VIP', type: 'private', gameMode: 'talent_show', maxParticipants: 4 },
    });
    const oldCode = priv.data.room.code;
    assert.ok(oldCode);

    const rot = await req('POST', `/api/rooms/${priv.data.room.id}/rotate-code`, { token: p1.data.token });
    assert.equal(rot.status, 200);
    assert.notEqual(rot.data.code, oldCode);

    // Código antigo revogado falha
    const deniedOld = await req('GET', `/api/rooms/${priv.data.room.id}?code=${oldCode}`, { token: p2.data.token });
    assert.equal(deniedOld.status, 403);

    // Novo código funciona
    const allowedNew = await req('GET', `/api/rooms/${priv.data.room.id}?code=${rot.data.code}`, { token: p2.data.token });
    assert.equal(allowedNew.status, 200);

    // Lobby de preparação: aplicar avatar 3D validado na sala e salvar no perfil
    const avOk = await req('POST', `/api/rooms/${priv.data.room.id}/avatar`, {
      token: p1.data.token,
      body: { scene: sampleScene, saveToProfile: true },
    });
    assert.equal(avOk.status, 200);
    assert.equal(avOk.data.avatarVersion, 1);
    assert.equal(avOk.data.savedToProfile, true);

    // Avatar inválido é rejeitado pelo servidor (400)
    const avBad = await req('POST', `/api/rooms/${priv.data.room.id}/avatar`, {
      token: p2.data.token,
      body: { scene: { objects: [{ id: 'bad', type: 'invalid_type', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }] } },
    });
    assert.equal(avBad.status, 400);

    // Restaurar avatar padrão (scene: null)
    const avReset = await req('POST', `/api/rooms/${priv.data.room.id}/avatar`, {
      token: p1.data.token,
      body: { scene: null, saveToProfile: false },
    });
    assert.equal(avReset.status, 200);
    assert.equal(avReset.data.avatarScene, null);
    assert.equal(avReset.data.avatarVersion, 2);

    // Iniciar e encerrar
    const started = await req('POST', `/api/rooms/${priv.data.room.id}/start`, { token: p1.data.token });
    assert.equal(started.data.room.status, 'in_progress');
    const closed = await req('POST', `/api/rooms/${priv.data.room.id}/close`, { token: p1.data.token });
    assert.equal(closed.data.room.status, 'closed');
    const afterClose = await req('GET', `/api/rooms/${priv.data.room.id}?code=${rot.data.code}`, { token: p2.data.token });
    assert.equal(afterClose.status, 410);
  } finally {
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
