import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { runMigrations } from './migrate.js';

const config = loadConfig();
const app = buildApp(config);

async function start() {
  if (config.RUN_MIGRATIONS && config.DATABASE_URL) {
    await runMigrations(config.DATABASE_URL);
    app.log.info('Migrazioni applicate');
  }
  await app.listen({ port: config.PORT, host: '0.0.0.0' });
}

start().catch((err) => {
  app.log.error(err);
  process.exit(1);
});
