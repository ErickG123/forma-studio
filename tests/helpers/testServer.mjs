import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFormaServer } from '../../server/index.mjs';

/**
 * Inicializa uma instância isolada do servidor Forma Studio em porta efêmera (`port: 0`)
 * com armazenamento temporário dedicado e limpeza garantida ao encerrar.
 */
export async function startIsolatedTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forma-qa-'));
  const storeFile = path.join(tmpDir, 'store.json');
  const app = createFormaServer({ storeFile, port: 0 });
  const srv = await app.start();
  const { port } = srv.address();
  const baseUrl = `http://localhost:${port}`;
  const wsUrl = `ws://localhost:${port}/ws`;

  const req = async (method, urlPath, { token, body } = {}) => {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-Session-Token': token } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    return { status: res.status, data };
  };

  const createPlayer = async (displayName) => {
    const r = await req('POST', '/api/session', { body: { displayName } });
    return { user: r.data.user, token: r.data.token };
  };

  const close = async () => {
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return { baseUrl, wsUrl, req, createPlayer, close };
}
