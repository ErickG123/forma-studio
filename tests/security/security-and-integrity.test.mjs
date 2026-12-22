import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startIsolatedTestServer } from '../helpers/testServer.mjs';
import { makeValidScene } from '../fixtures/scenes.mjs';

test('QA-23: Segurança — acesso a projetos privados, permissões de anfitrião e validação estrita de votos', async () => {
  const env = await startIsolatedTestServer();
  try {
    const owner = await env.createPlayer('OwnerSec');
    const intruder = await env.createPlayer('IntruderSec');

    // Projeto privado criado por OwnerSec
    const created = await env.req('POST', '/api/projects', {
      token: owner.token,
      body: { title: 'Projeto Secreto', isPublic: false, scene: makeValidScene() },
    });
    assert.equal(created.status, 201);
    const projId = created.data.project.id;

    // Intruso não pode ler, editar ou excluir projeto privado de outro jogador
    assert.equal((await env.req('GET', `/api/projects/${projId}`, { token: intruder.token })).status, 403);
    assert.equal(
      (await env.req('PATCH', `/api/projects/${projId}`, { token: intruder.token, body: { title: 'Hacked' } })).status,
      403
    );
    assert.equal((await env.req('DELETE', `/api/projects/${projId}`, { token: intruder.token })).status, 403);

    // Sala privada + ações exclusivas do anfitrião
    const roomRes = await env.req('POST', '/api/rooms', {
      token: owner.token,
      body: { name: 'Sala Privada Sec', type: 'private', maxParticipants: 4 },
    });
    const roomId = roomRes.data.room.id;

    assert.equal((await env.req('POST', `/api/rooms/${roomId}/start`, { token: intruder.token })).status, 403);
    assert.equal((await env.req('POST', `/api/rooms/${roomId}/rotate-code`, { token: intruder.token })).status, 403);
    assert.equal((await env.req('POST', `/api/rooms/${roomId}/close`, { token: intruder.token })).status, 403);

    // Competição: não-anfitrião não pode avançar fase; votos inválidos (negativo, decimal, string, fora de fase) são rejeitados
    const comp = await env.req('POST', '/api/competitions', {
      token: owner.token,
      body: {
        roomId,
        title: 'Sec Comp',
        theme: 'Segurança',
        category: 'livre',
        mode: 'free',
        votingMode: 'single',
        ranked: true,
        maxParticipants: 4,
        creationDurationMin: 10,
        votingDurationMin: 5,
        blindVoting: true,
        lockAfterSubmit: true,
      },
    });
    const compId = comp.data.competition.id;
    assert.equal((await env.req('POST', `/api/competitions/${compId}/advance`, { token: intruder.token })).status, 403);

    const sub = await env.req('POST', `/api/competitions/${compId}/submit`, {
      token: owner.token,
      body: { title: 'Obra', description: '', scene: makeValidScene(), acceptedRules: true },
    });
    // Voto fora de fase (ainda em criação)
    assert.equal(
      (
        await env.req('POST', `/api/competitions/${compId}/vote`, {
          token: intruder.token,
          body: { submissionId: sub.data.submission.id, score: 5 },
        })
      ).status,
      400
    );

    await env.req('POST', `/api/competitions/${compId}/advance`, { token: owner.token });
    for (const invalidScore of [0, 6, -2, 3.5, 'cinco', null]) {
      const r = await env.req('POST', `/api/competitions/${compId}/vote`, {
        token: intruder.token,
        body: { submissionId: sub.data.submission.id, score: invalidScore },
      });
      assert.equal(r.status, 400, `Nota inválida ${String(invalidScore)} deve retornar 400`);
    }
  } finally {
    await env.close();
  }
});

test('QA-03: Build de produção não expõe __FORMA_TEST_HARNESS__ em dist/', () => {
  const distAssets = path.resolve('dist/assets');
  if (!fs.existsSync(distAssets)) {
    // Se dist/ ainda não foi gerado, este teste avisa para rodar npm run build antes
    assert.fail('dist/assets não encontrado. Execute npm run build antes da suíte de segurança.');
  }
  const files = fs.readdirSync(distAssets).filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 0, 'Deve existir ao menos um bundle JS em dist/assets');
  for (const file of files) {
    const content = fs.readFileSync(path.join(distAssets, file), 'utf-8');
    assert.equal(
      content.includes('__FORMA_TEST_HARNESS__'),
      false,
      `Bundle de produção ${file} não pode expor __FORMA_TEST_HARNESS__`
    );
  }
});
