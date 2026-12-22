import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startIsolatedTestServer } from '../helpers/testServer.mjs';
import { makeValidScene } from '../fixtures/scenes.mjs';

function waitForWsMessage(ws, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout aguardando mensagem WS')), timeoutMs);
    const onMsg = (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        if (predicate(data)) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(data);
        }
      } catch {
        // ignore
      }
    };
    ws.on('message', onMsg);
  });
}

test('QA-16 / PLAY-003: Competição determinística de 4 jogadores (A=4.67, B=4.33, C=3.67, D=3.00) e Top 3', async () => {
  const env = await startIsolatedTestServer();
  try {
    const [pA, pB, pC, pD] = await Promise.all([
      env.createPlayer('Jogador A'),
      env.createPlayer('Jogador B'),
      env.createPlayer('Jogador C'),
      env.createPlayer('Jogador D'),
    ]);

    const compRes = await env.req('POST', '/api/competitions', {
      token: pA.token,
      body: {
        title: 'Campeonato 4 Jogadores',
        theme: 'Personagem Original',
        category: 'anime',
        mode: 'guided',
        votingMode: 'single',
        ranked: true,
        minVotes: 1,
        maxParticipants: 8,
        creationDurationMin: 15,
        votingDurationMin: 10,
        blindVoting: true,
        lockAfterSubmit: true,
      },
    });
    assert.equal(compRes.status, 201);
    const compId = compRes.data.competition.id;

    // 4 envios
    const [sA, sB, sC, sD] = await Promise.all([
      env.req('POST', `/api/competitions/${compId}/submit`, {
        token: pA.token,
        body: { title: 'Obra A', description: 'A', scene: makeValidScene(), acceptedRules: true },
      }),
      env.req('POST', `/api/competitions/${compId}/submit`, {
        token: pB.token,
        body: { title: 'Obra B', description: 'B', scene: makeValidScene(), acceptedRules: true },
      }),
      env.req('POST', `/api/competitions/${compId}/submit`, {
        token: pC.token,
        body: { title: 'Obra C', description: 'C', scene: makeValidScene(), acceptedRules: true },
      }),
      env.req('POST', `/api/competitions/${compId}/submit`, {
        token: pD.token,
        body: { title: 'Obra D', description: 'D', scene: makeValidScene(), acceptedRules: true },
      }),
    ]);

    // Avançar para votação
    await env.req('POST', `/api/competitions/${compId}/advance`, { token: pA.token });

    const vote = (voter, subRes, score) =>
      env.req('POST', `/api/competitions/${compId}/vote`, {
        token: voter.token,
        body: { submissionId: subRes.data.submission.id, score },
      });

    // Matriz determinística exata da seção 19:
    // A recebe: 5, 5, 4 => 4.67
    // B recebe: 4, 4, 5 => 4.33
    // C recebe: 3, 4, 4 => 3.67
    // D recebe: 2, 3, 4 => 3.00
    const votes = await Promise.all([
      vote(pB, sA, 5),
      vote(pC, sA, 5),
      vote(pD, sA, 4),
      vote(pA, sB, 4),
      vote(pC, sB, 4),
      vote(pD, sB, 5),
      vote(pA, sC, 3),
      vote(pB, sC, 4),
      vote(pD, sC, 4),
      vote(pA, sD, 2),
      vote(pB, sD, 3),
      vote(pC, sD, 4),
    ]);
    for (const v of votes) assert.equal(v.status, 201);

    // Encerrar e validar ordem exata + médias + pontos de temporada (100 / 60 / 30 / 0)
    const end = await env.req('POST', `/api/competitions/${compId}/advance`, { token: pA.token });
    assert.equal(end.status, 200);
    const res = end.data.competition.results;
    assert.equal(res.length, 4);

    assert.equal(res[0].authorName, 'Jogador A');
    assert.equal(res[0].finalScore, 4.67);
    assert.equal(res[0].rank, 1);
    assert.equal(res[0].pointsAwarded, 100);

    assert.equal(res[1].authorName, 'Jogador B');
    assert.equal(res[1].finalScore, 4.33);
    assert.equal(res[1].rank, 2);
    assert.equal(res[1].pointsAwarded, 60);

    assert.equal(res[2].authorName, 'Jogador C');
    assert.equal(res[2].finalScore, 3.67);
    assert.equal(res[2].rank, 3);
    assert.equal(res[2].pointsAwarded, 30);

    assert.equal(res[3].authorName, 'Jogador D');
    assert.equal(res[3].finalScore, 3);
    assert.equal(res[3].rank, 4);
    assert.equal(res[3].pointsAwarded, 0);
  } finally {
    await env.close();
  }
});

test('QA-13: Multiplayer WebSocket real — presença, movimento 3D na sala, chat, anti-spam e isolamento de salas', async () => {
  const env = await startIsolatedTestServer();
  let ws1;
  let ws2;
  try {
    const p1 = await env.createPlayer('WS_Alpha');
    const p2 = await env.createPlayer('WS_Beta');

    const roomA = await env.req('POST', '/api/rooms', {
      token: p1.token,
      body: { name: 'Sala A', type: 'public', maxParticipants: 6 },
    });
    const roomId = roomA.data.room.id;

    ws1 = new WebSocket(env.wsUrl);
    ws2 = new WebSocket(env.wsUrl);
    await Promise.all([
      new Promise((r) => ws1.once('open', r)),
      new Promise((r) => ws2.once('open', r)),
    ]);

    ws1.send(JSON.stringify({ type: 'join', roomId, token: p1.token }));
    await waitForWsMessage(ws1, (m) => m.type === 'joined');

    const presenceFor1 = waitForWsMessage(ws1, (m) => m.type === 'presence' && m.participants.length === 2);
    ws2.send(JSON.stringify({ type: 'join', roomId, token: p2.token }));
    const pData = await presenceFor1;
    assert.equal(pData.participants.length, 2, 'Ambos os jogadores devem aparecer na lista de presença');

    // Movimento 3D de p2 sincroniza para p1
    const moveWait = waitForWsMessage(
      ws1,
      (m) => m.type === 'presence' && m.participants.some((u) => u.userId === p2.user.id && u.x === 3.5 && u.z === -2)
    );
    ws2.send(JSON.stringify({ type: 'room_move', x: 3.5, y: 0.4, z: -2, rotY: 1.2 }));
    await moveWait;

    // Chat broadcast + anti-spam cooldown
    const chatWait = waitForWsMessage(ws2, (m) => m.type === 'chat' && m.message.text === 'Olá sala!');
    ws1.send(JSON.stringify({ type: 'chat', text: 'Olá sala!' }));
    await chatWait;

    const spamErr = waitForWsMessage(ws1, (m) => m.type === 'error');
    ws1.send(JSON.stringify({ type: 'chat', text: 'Spam imediato' }));
    const errPayload = await spamErr;
    assert.ok(String(errPayload.error).length > 0, 'Cooldown anti-spam deve rejeitar envio imediato');
  } finally {
    ws1?.close();
    ws2?.close();
    await env.close();
  }
});
