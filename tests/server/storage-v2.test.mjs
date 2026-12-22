import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalBlobStore } from '../../server/storage/blobStore.mjs';
import { resolveStorageConfig } from '../../server/db/createStore.mjs';
import { createInitialState } from '../../server/store.mjs';
import { migrateJsonToPostgres } from '../../scripts/migrate-json-to-pg.mjs';
import { PgStore, MIGRATIONS_DIR } from '../../server/db/pgStore.mjs';

test('REL-05: LocalBlobStore grava, lê, remove e bloqueia path traversal', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forma-blob-'));
  try {
    const blobs = new LocalBlobStore(tmpDir);
    const meta = blobs.put('thumb-01.png', Buffer.from([137, 80, 78, 71]), 'image/png');
    assert.equal(meta.sizeBytes, 4);
    assert.equal(meta.sha256.length, 64);

    const read = blobs.get('thumb-01.png');
    assert.deepEqual(Array.from(read), [137, 80, 78, 71]);
    assert.equal(blobs.delete('thumb-01.png'), true);
    assert.equal(blobs.get('thumb-01.png'), null);

    assert.throws(() => blobs.put('../escape.txt', 'bad'), /insegura/i);
    assert.throws(() => blobs.get('..\\secret.env'), /insegura/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('REL-05: Configuração de produção/postgres bloqueia fallback silencioso para store.json', () => {
  assert.throws(
    () => resolveStorageConfig({ STORAGE_DRIVER: 'postgres', DATABASE_URL: '' }),
    /DATABASE_URL/i
  );
  assert.throws(
    () => resolveStorageConfig({ NODE_ENV: 'production', STORAGE_DRIVER: 'json' }),
    /bloqueado em produção/i
  );
  assert.throws(
    () => resolveStorageConfig({ NODE_ENV: 'production' }),
    /DATABASE_URL/i
  );

  const devCfg = resolveStorageConfig({ NODE_ENV: 'development' });
  assert.equal(devCfg.driver, 'json');

  const pgCfg = resolveStorageConfig({
    NODE_ENV: 'production',
    STORAGE_DRIVER: 'postgres',
    DATABASE_URL: 'postgres://forma:pass@localhost:5432/forma_studio',
  });
  assert.equal(pgCfg.driver, 'postgres');
});

test('REL-05: Migração SQL 001_init.sql define tabelas principais e constraint UNIQUE de votos', () => {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, '001_init.sql'), 'utf-8');
  for (const table of ['schema_migrations', 'users', 'projects', 'rooms', 'competitions', 'votes', 'reports', 'blobs']) {
    assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `Tabela ${table} ausente na migração`);
  }
  assert.ok(
    sql.includes('UNIQUE (competition_id, submission_id, voter_id)'),
    'Constraint anti-duplicação de votos ausente'
  );
});

test('REL-05: Script migrate-json-to-pg.mjs --dry-run valida e sumariza estado JSON sem alterar banco', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forma-mig-'));
  const file = path.join(tmpDir, 'store.json');
  try {
    fs.writeFileSync(file, JSON.stringify(createInitialState(), null, 2), 'utf-8');
    const res = await migrateJsonToPostgres({ sourceFile: file, dryRun: true });
    assert.equal(res.mode, 'dry-run');
    assert.ok(res.summary.users >= 2);
    assert.ok(res.summary.projects >= 3);
    assert.ok(res.summary.rooms >= 1);
    assert.ok(res.summary.competitions >= 1);
    assert.ok(res.summary.votes >= 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('REL-05 (Live PostgreSQL): integração real quando DATABASE_URL está configurado', async (t) => {
  const url = process.env.TEST_DATABASE_URL || (process.env.STORAGE_DRIVER === 'postgres' ? process.env.DATABASE_URL : '');
  if (!url) {
    t.skip('Sem PostgreSQL ativo no ambiente (defina TEST_DATABASE_URL para executar integração viva).');
    return;
  }
  const pgStore = new PgStore(url);
  try {
    await pgStore.init();
    assert.equal(await pgStore.healthCheck(), true);
    assert.ok(pgStore.state.users.length >= 2);
  } finally {
    await pgStore.close();
  }
});
