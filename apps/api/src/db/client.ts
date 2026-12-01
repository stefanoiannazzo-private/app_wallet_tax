import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import * as schema from './schema.js';

/** Database usato dall'app: postgres-js in esecuzione, PGlite nei test e in sviluppo. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DbHandle {
  db: Db;
  close: () => Promise<void>;
  /** Applica le migrazioni (usato all'avvio). */
  migrate: () => Promise<void>;
}

/** Cartella `drizzle/` dell'API: accanto a dist/ (bundle) o due livelli sopra src/db/. */
const migrationsFolder = () => {
  for (const rel of ['../drizzle', '../../drizzle']) {
    const dir = fileURLToPath(new URL(rel, import.meta.url));
    if (existsSync(`${dir}/meta/_journal.json`)) return dir;
  }
  throw new Error('Cartella delle migrazioni non trovata');
};

/**
 * `postgres://…` per PostgreSQL; `pglite:./percorso` per un Postgres embedded
 * su file, comodo in sviluppo senza Docker (richiede le dipendenze di sviluppo).
 */
export async function createDb(databaseUrl: string): Promise<DbHandle> {
  if (databaseUrl.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle: drizzleLite } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    const dir = databaseUrl.slice('pglite:'.length);
    if (dir) mkdirSync(dir, { recursive: true });
    const client = new PGlite(dir || undefined);
    const db = drizzleLite(client, { schema });
    return {
      db: db as unknown as Db,
      close: () => client.close(),
      migrate: () => migrate(db, { migrationsFolder: migrationsFolder() }),
    };
  }
  const sql = postgres(databaseUrl, { max: 10 });
  const db = drizzle(sql, { schema });
  return {
    db: db as unknown as Db,
    close: () => sql.end(),
    migrate: async () => {
      const { migrate } = await import('drizzle-orm/postgres-js/migrator');
      await migrate(db, { migrationsFolder: migrationsFolder() });
    },
  };
}
