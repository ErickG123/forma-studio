#!/usr/bin/env node
/**
 * Forma Studio — Migração Idempotente JSON -> PostgreSQL
 * Uso:
 *   node scripts/migrate-json-to-pg.mjs --dry-run [--source server/data/store.json]
 *   DATABASE_URL=postgres://... node scripts/migrate-json-to-pg.mjs [--source server/data/store.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { STORE_FILE } from '../server/store.mjs';
import { PgStore } from '../server/db/pgStore.mjs';

export function summarizeJsonState(state) {
  return {
    users: Array.isArray(state?.users) ? state.users.length : 0,
    projects: Array.isArray(state?.projects) ? state.projects.length : 0,
    rooms: Array.isArray(state?.rooms) ? state.rooms.length : 0,
    competitions: Array.isArray(state?.competitions) ? state.competitions.length : 0,
    votes: Array.isArray(state?.votes) ? state.votes.length : 0,
    reports: Array.isArray(state?.reports) ? state.reports.length : 0,
  };
}

export async function migrateJsonToPostgres({
  sourceFile = STORE_FILE,
  databaseUrl = process.env.DATABASE_URL,
  dryRun = false,
} = {}) {
  const resolved = path.resolve(sourceFile);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Arquivo JSON de origem não encontrado: ${resolved}`);
  }
  const raw = fs.readFileSync(resolved, 'utf-8');
  const state = JSON.parse(raw);
  if (!state || !Array.isArray(state.users)) {
    throw new Error('Estrutura de JSON inválida para migração.');
  }

  const summary = summarizeJsonState(state);
  if (dryRun) {
    return { mode: 'dry-run', sourceFile: resolved, summary };
  }

  if (!databaseUrl) {
    throw new Error('DATABASE_URL é obrigatório para executar a migração real (use --dry-run para simular).');
  }

  const pgStore = new PgStore(databaseUrl);
  try {
    await pgStore.runMigrations();
    await pgStore.flushToDb(state);
    await pgStore.loadFromDb();
    const afterSummary = summarizeJsonState(pgStore.state);
    return { mode: 'applied', sourceFile: resolved, before: summary, after: afterSummary };
  } finally {
    await pgStore.close();
  }
}

// Execução direta via CLI
const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isCli) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const srcIdx = args.indexOf('--source');
  const sourceFile = srcIdx >= 0 && args[srcIdx + 1] ? args[srcIdx + 1] : STORE_FILE;

  migrateJsonToPostgres({ sourceFile, dryRun })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((err) => {
      console.error('[migrate-json-to-pg] Erro:', err.message);
      process.exit(1);
    });
}
