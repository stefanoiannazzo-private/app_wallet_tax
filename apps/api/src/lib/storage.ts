import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

/** Archivio dei file caricati dagli utenti (dichiarazioni, avvisi, multe). */
export interface FileStorage {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

/**
 * File su disco cifrati con AES-256-GCM (IV casuale + tag). In produzione si
 * sostituisce con un object storage S3 in UE, mantenendo la cifratura lato app.
 */
export class EncryptedDiskStorage implements FileStorage {
  private key: Buffer;
  constructor(
    private root: string,
    secret: string,
  ) {
    this.key = createHash('sha256').update(secret).digest();
  }

  private path(key: string) {
    if (!/^[a-zA-Z0-9/_-]+$/.test(key)) throw new Error('Chiave di archivio non valida');
    const p = resolve(this.root, key);
    if (!p.startsWith(resolve(this.root))) throw new Error('Percorso non valido');
    return p;
  }

  async put(key: string, data: Buffer) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const enc = Buffer.concat([cipher.update(data), cipher.final()]);
    const p = this.path(key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, Buffer.concat([iv, cipher.getAuthTag(), enc]));
  }

  async get(key: string) {
    const raw = await readFile(this.path(key));
    const decipher = createDecipheriv('aes-256-gcm', this.key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
  }

  async delete(key: string) {
    await rm(this.path(key), { force: true });
  }
}

/** Test: in memoria. */
export class MemoryStorage implements FileStorage {
  files = new Map<string, Buffer>();
  async put(key: string, data: Buffer) {
    this.files.set(key, data);
  }
  async get(key: string) {
    const f = this.files.get(key);
    if (!f) throw new Error('File non trovato');
    return f;
  }
  async delete(key: string) {
    this.files.delete(key);
  }
}

export const storageKey = (userId: string, id: string) => join(userId, id).replace(/\\/g, '/');
