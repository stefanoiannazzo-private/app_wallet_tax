import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { ConsoleMailer } from './lib/mailer.js';
import { runMigrations } from './migrate.js';
import { seedReferenceData } from './services/parameters.js';

const config = loadConfig();
if (!config.DATABASE_URL) {
  console.error('DATABASE_URL mancante: copia apps/api/.env.example in apps/api/.env');
  process.exit(1);
}
const { db, close } = createDb(config.DATABASE_URL);
const app = buildApp(config, { db, mailer: new ConsoleMailer() });

async function start() {
  if (config.RUN_MIGRATIONS) {
    await runMigrations(config.DATABASE_URL!);
    app.log.info('Migrazioni applicate');
  }
  await seedReferenceData(db);
  await app.listen({ port: config.PORT, host: '0.0.0.0' });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    await close();
    process.exit(0);
  });
}

start().catch((err) => {
  app.log.error(err);
  process.exit(1);
});
