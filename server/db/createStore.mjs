import { Store, STORE_FILE } from '../store.mjs';
import { PgStore } from './pgStore.mjs';

/**
 * Resolve o driver de persistência sem fallback silencioso em produção.
 */
export function resolveStorageConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const driver = (env.STORAGE_DRIVER || (nodeEnv === 'production' ? 'postgres' : 'json')).toLowerCase();
  const databaseUrl = env.DATABASE_URL || '';

  if (driver === 'postgres') {
    if (!databaseUrl) {
      throw new Error(
        'STORAGE_DRIVER=postgres exige DATABASE_URL configurado. Fallback silencioso para store.json foi bloqueado.'
      );
    }
    return { driver: 'postgres', databaseUrl };
  }

  if (nodeEnv === 'production' && env.ALLOW_JSON_STORE_IN_PROD !== 'true') {
    throw new Error(
      'NODE_ENV=production exige STORAGE_DRIVER=postgres com DATABASE_URL válido (store.json bloqueado em produção).'
    );
  }

  if (driver !== 'json') {
    throw new Error(`STORAGE_DRIVER inválido: "${driver}". Use "json" ou "postgres".`);
  }

  return { driver: 'json', storeFile: env.STORE_FILE || STORE_FILE };
}

export async function createConfiguredStore(options = {}) {
  const cfg = resolveStorageConfig({
    ...process.env,
    ...(options.storeFile ? { STORE_FILE: options.storeFile } : {}),
    ...(options.storageDriver ? { STORAGE_DRIVER: options.storageDriver } : {}),
    ...(options.databaseUrl ? { DATABASE_URL: options.databaseUrl } : {}),
  });

  if (cfg.driver === 'postgres') {
    const pgStore = new PgStore(cfg.databaseUrl);
    await pgStore.init();
    return pgStore;
  }

  const jsonStore = new Store(cfg.storeFile);
  jsonStore.driver = 'json';
  return jsonStore;
}
