import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BLOB_DIR = path.resolve(__dirname, '../data/blobs');

function sanitizeKey(key) {
  if (typeof key !== 'string' || !key.trim()) {
    throw new Error('Chave de blob inválida.');
  }
  if (key.includes('..') || key.includes('/') || key.includes('\\') || !/^[a-zA-Z0-9._-]+$/.test(key)) {
    throw new Error(`Chave de blob insegura rejeitada: ${key}`);
  }
  return key;
}

/**
 * Abstração de Object Storage com adaptador em disco local (compatível com futura troca para S3/GCS).
 */
export class LocalBlobStore {
  constructor(baseDir = process.env.BLOB_STORAGE_DIR || DEFAULT_BLOB_DIR) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  put(key, buffer, mimeType = 'application/octet-stream') {
    const safe = sanitizeKey(key);
    const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    const sha256 = crypto.createHash('sha256').update(data).digest('hex');
    const filePath = path.join(this.baseDir, safe);
    fs.writeFileSync(filePath, data);
    return {
      id: safe,
      mimeType,
      sizeBytes: data.length,
      sha256,
      storagePath: filePath,
    };
  }

  get(key) {
    const safe = sanitizeKey(key);
    const filePath = path.join(this.baseDir, safe);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  }

  delete(key) {
    const safe = sanitizeKey(key);
    const filePath = path.join(this.baseDir, safe);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
    return false;
  }
}
