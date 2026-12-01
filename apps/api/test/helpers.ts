import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { FastifyInstance } from 'fastify';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import type { Db } from '../src/db/client.js';
import * as schema from '../src/db/schema.js';
import { MemoryMailer } from '../src/lib/mailer.js';
import { MemoryStorage } from '../src/lib/storage.js';
import { seedReferenceData } from '../src/services/parameters.js';
import { seedPlans } from '../src/services/billing.js';

export async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
  return { db: db as unknown as Db, close: () => client.close() };
}

export async function createTestApp(
  env: Record<string, string> = {},
  clock?: { now: Date },
  extra: {
    stripe?: import('stripe').default | null;
    push?: import('../src/lib/push.js').PushSender;
  } = {},
) {
  const { db, close } = await createTestDb();
  await seedReferenceData(db);
  await seedPlans(db);
  const mailer = new MemoryMailer();
  const storage = new MemoryStorage();
  const app = buildApp(loadConfig({ NODE_ENV: 'test', ...env }), {
    db,
    mailer,
    storage,
    ...extra,
    ...(clock ? { now: () => clock.now } : {}),
  });
  await app.ready();
  return {
    app,
    db,
    mailer,
    storage,
    async close() {
      await app.close();
      await close();
    },
  };
}

/** Client HTTP di test che conserva il cookie di sessione come un browser. */
export class TestClient {
  cookie: string | undefined;
  constructor(private app: FastifyInstance) {}

  async req(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown) {
    const res = await this.app.inject({
      method,
      url,
      ...(body !== undefined ? { payload: body as object } : {}),
      headers: this.cookie ? { cookie: this.cookie } : {},
    });
    const set = res.cookies.find((c) => c.name === 'wt_session');
    if (set) this.cookie = set.value ? `wt_session=${set.value}` : undefined;
    return res;
  }
  get(url: string) {
    return this.req('GET', url);
  }
  post(url: string, body: unknown = {}) {
    return this.req('POST', url, body);
  }
  put(url: string, body: unknown = {}) {
    return this.req('PUT', url, body);
  }
  patch(url: string, body: unknown = {}) {
    return this.req('PATCH', url, body);
  }
  del(url: string) {
    return this.req('DELETE', url);
  }
}

export function tokenFrom(text: string | undefined): string {
  const m = text?.match(/token=([A-Za-z0-9_-]+)/);
  if (!m?.[1]) throw new Error("Token non trovato nell'email");
  return m[1];
}

/** Registra e verifica un utente, restituendo un client già autenticato. */
export async function signedInClient(
  ctx: { app: FastifyInstance; mailer: MemoryMailer },
  email = `utente${Math.random().toString(36).slice(2, 8)}@example.it`,
) {
  const client = new TestClient(ctx.app);
  const res = await client.post('/api/auth/register', {
    email,
    password: 'password-sicura-123',
    acceptTerms: true,
  });
  if (res.statusCode !== 201) throw new Error(res.body);
  await client.post('/api/auth/verify-email', { token: tokenFrom(ctx.mailer.last(email)?.text) });
  return client;
}
