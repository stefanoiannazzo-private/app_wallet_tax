import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { ConsoleMailer } from './lib/mailer.js';
import { seedReferenceData } from './services/parameters.js';

const config = loadConfig();
if (!config.DATABASE_URL) {
  console.error('DATABASE_URL mancante: copia apps/api/.env.example in apps/api/.env');
  process.exit(1);
}

async function start() {
  const handle = await createDb(config.DATABASE_URL!);
  const app = buildApp(config, { db: handle.db, mailer: new ConsoleMailer() });
  if (config.RUN_MIGRATIONS) {
    await handle.migrate();
    app.log.info('Migrazioni applicate');
  }
  await seedReferenceData(handle.db);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, async () => {
      await app.close();
      await handle.close();
      process.exit(0);
    });
  }
  await app.listen({ port: config.PORT, host: '0.0.0.0' });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
