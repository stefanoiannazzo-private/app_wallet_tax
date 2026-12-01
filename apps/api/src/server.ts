import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { createMailer } from './lib/mailer.js';
import { createPushSender } from './lib/push.js';
import { scheduleReminders } from './services/reminders.js';
import { EncryptedDiskStorage } from './lib/storage.js';
import { createStripe } from './lib/stripe.js';
import { seedPlans } from './services/billing.js';
import { seedReferenceData } from './services/parameters.js';

const config = loadConfig();
if (!config.DATABASE_URL) {
  console.error('DATABASE_URL mancante: copia apps/api/.env.example in apps/api/.env');
  process.exit(1);
}

async function start() {
  const handle = await createDb(config.DATABASE_URL!);
  if (!config.STORAGE_SECRET)
    console.warn('STORAGE_SECRET non impostato: uso una chiave di sviluppo');
  const storage = new EncryptedDiskStorage(
    config.STORAGE_DIR,
    config.STORAGE_SECRET ?? 'chiave-di-sviluppo-non-sicura',
  );
  const stripe = createStripe(config.STRIPE_SECRET_KEY);
  const mailer = createMailer(config);
  const push = createPushSender(config);
  const app = buildApp(config, { db: handle.db, mailer, storage, stripe, push });
  if (config.RUN_MIGRATIONS) {
    await handle.migrate();
    app.log.info('Migrazioni applicate');
  }
  await seedReferenceData(handle.db);
  await seedPlans(handle.db);
  const stopReminders = config.REMINDERS_ENABLED
    ? scheduleReminders({ db: handle.db, mailer, push, appUrl: config.APP_URL }, app.log)
    : () => {};
  process.on('unhandledRejection', (err) =>
    app.log.error({ err }, 'Promise rifiutata non gestita'),
  );
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, async () => {
      stopReminders();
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
