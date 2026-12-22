import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createInitialState } from '../store.mjs';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

/**
 * Adaptador de persistência PostgreSQL real para o Forma Studio.
 * Mantém compatibilidade com a interface síncrona em memória do servidor via
 * cache hidratado no boot + persistência transacional serializada no PostgreSQL.
 */
export class PgStore {
  constructor(connectionString) {
    if (!connectionString || typeof connectionString !== 'string') {
      throw new Error(
        '[PgStore] DATABASE_URL ausente. Em modo PostgreSQL não é permitido fallback silencioso para JSON.'
      );
    }
    this.connectionString = connectionString;
    this.pool = new Pool({ connectionString });
    this.state = null;
    this._saveQueue = Promise.resolve();
    this.driver = 'postgres';
  }

  async runMigrations() {
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const client = await this.pool.connect();
    try {
      for (const file of files) {
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf-8');
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('COMMIT');
      }
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async healthCheck() {
    const res = await this.pool.query('SELECT 1 AS ok');
    return res.rows[0]?.ok === 1;
  }

  async init() {
    await this.runMigrations();
    await this.loadFromDb();
    return this;
  }

  async loadFromDb() {
    const [usersRes, projectsRes, roomsRes, compsRes, votesRes, reportsRes] = await Promise.all([
      this.pool.query('SELECT payload FROM users ORDER BY created_at ASC'),
      this.pool.query('SELECT payload FROM projects ORDER BY updated_at DESC'),
      this.pool.query('SELECT payload FROM rooms ORDER BY created_at DESC'),
      this.pool.query('SELECT payload FROM competitions ORDER BY created_at DESC'),
      this.pool.query('SELECT payload FROM votes ORDER BY created_at ASC'),
      this.pool.query('SELECT payload FROM reports ORDER BY created_at DESC'),
    ]);

    if (usersRes.rows.length === 0) {
      this.state = createInitialState();
      await this.flushToDb(this.state);
      return;
    }

    this.state = {
      schemaVersion: 1,
      users: usersRes.rows.map((r) => r.payload),
      projects: projectsRes.rows.map((r) => r.payload),
      rooms: roomsRes.rows.map((r) => r.payload),
      competitions: compsRes.rows.map((r) => r.payload),
      votes: votesRes.rows.map((r) => r.payload),
      reports: reportsRes.rows.map((r) => r.payload),
    };
  }

  /**
   * Agenda persistência transacional atômica no PostgreSQL.
   */
  save() {
    const snapshot = JSON.parse(JSON.stringify(this.state));
    this._saveQueue = this._saveQueue
      .then(() => this.flushToDb(snapshot))
      .catch((err) => {
        console.error('[PgStore] Erro ao persistir estado no PostgreSQL:', err.message);
      });
    return this._saveQueue;
  }

  async flush() {
    await this._saveQueue;
  }

  async flushToDb(state) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      for (const u of state.users || []) {
        await client.query(
          `INSERT INTO users (id, token, display_name, is_sample, payload, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, COALESCE($6::timestamptz, NOW()), NOW())
           ON CONFLICT (id) DO UPDATE SET
             token = EXCLUDED.token,
             display_name = EXCLUDED.display_name,
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [u.id, u.token, u.displayName || 'Jogador', Boolean(u.isSample), JSON.stringify(u), u.createdAt || null]
        );
      }

      for (const p of state.projects || []) {
        await client.query(
          `INSERT INTO projects (id, owner_id, title, category, is_public, is_sample, payload, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, COALESCE($8::timestamptz, NOW()), COALESCE($9::timestamptz, NOW()))
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             category = EXCLUDED.category,
             is_public = EXCLUDED.is_public,
             payload = EXCLUDED.payload,
             updated_at = EXCLUDED.updated_at`,
          [
            p.id,
            p.ownerId,
            p.title || 'Sem título',
            p.category || 'livre',
            Boolean(p.isPublic),
            Boolean(p.isSample),
            JSON.stringify(p),
            p.createdAt || null,
            p.updatedAt || null,
          ]
        );
      }

      for (const r of state.rooms || []) {
        await client.query(
          `INSERT INTO rooms (id, host_id, name, type, code, status, payload, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, COALESCE($8::timestamptz, NOW()), NOW())
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             type = EXCLUDED.type,
             code = EXCLUDED.code,
             status = EXCLUDED.status,
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [
            r.id,
            r.hostId,
            r.name || 'Sala',
            r.type || 'public',
            r.code || null,
            r.status || 'waiting',
            JSON.stringify(r),
            r.createdAt || null,
          ]
        );
      }

      for (const c of state.competitions || []) {
        await client.query(
          `INSERT INTO competitions (id, room_id, host_id, title, category, phase, payload, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, COALESCE($8::timestamptz, NOW()), NOW())
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             phase = EXCLUDED.phase,
             payload = EXCLUDED.payload,
             updated_at = NOW()`,
          [
            c.id,
            c.roomId || null,
            c.hostId,
            c.title || 'Competição',
            c.category || 'livre',
            c.phase || 'criacao',
            JSON.stringify(c),
            c.createdAt || null,
          ]
        );
      }

      for (const v of state.votes || []) {
        await client.query(
          `INSERT INTO votes (id, competition_id, submission_id, voter_id, score, payload, created_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, COALESCE($7::timestamptz, NOW()))
           ON CONFLICT (competition_id, submission_id, voter_id) DO UPDATE SET
             score = EXCLUDED.score,
             payload = EXCLUDED.payload`,
          [
            v.id,
            v.competitionId,
            v.submissionId,
            v.voterId,
            Number.isInteger(v.score) ? v.score : null,
            JSON.stringify(v),
            v.createdAt || null,
          ]
        );
      }

      for (const rep of state.reports || []) {
        await client.query(
          `INSERT INTO reports (id, reporter_id, target_type, target_id, payload, created_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, COALESCE($6::timestamptz, NOW()))
           ON CONFLICT (id) DO NOTHING`,
          [
            rep.id,
            rep.reporterId || null,
            rep.targetType || 'unknown',
            rep.targetId || 'unknown',
            JSON.stringify(rep),
            rep.createdAt || null,
          ]
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.flush();
    await this.pool.end();
  }
}
