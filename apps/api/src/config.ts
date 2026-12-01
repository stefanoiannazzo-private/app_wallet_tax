import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().optional(),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  /** Applica le migrazioni all'avvio (attivo negli ambienti deployati). */
  RUN_MIGRATIONS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  /** Nome dell'ambiente mostrato da /health: development, staging, production. */
  APP_ENV: z.string().default('development'),
  /** URL pubblico della PWA, usato nei link delle email. */
  APP_URL: z.string().default('http://localhost:5173'),
  /** Durata della sessione in giorni. */
  SESSION_DAYS: z.coerce.number().int().positive().default(30),
  /** Email del primo superadmin: alla registrazione riceve il ruolo. */
  SUPERADMIN_EMAIL: z.string().optional(),
  /** Cartella dei documenti caricati (cifrati). */
  STORAGE_DIR: z.string().default('./.data/files'),
  /** Segreto per cifrare i documenti. Obbligatorio in produzione. */
  STORAGE_SECRET: z.string().min(16).optional(),
  /** Stripe: senza chiave i pagamenti sono disattivati e tutte le funzioni sbloccate. */
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  /** Email: senza SMTP_URL le email finiscono nel log (sviluppo). */
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Wallet Tax <no-reply@localhost>'),
  /** Solo test end-to-end: le email vengono scritte in questo file invece di essere inviate. */
  MAIL_OUTBOX: z.string().optional(),
  /** Casella che riceve le richieste di supporto (F3-08). */
  SUPPORT_EMAIL: z.string().optional(),
  /** Web Push: chiavi VAPID generate con `pnpm --filter @wallet/api exec web-push generate-vapid-keys`. */
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:supporto@example.it'),
  /** Promemoria automatici ogni ora (F1-13). */
  REMINDERS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  /** Limiti di richieste su accesso e registrazione. Da spegnere solo nei test end-to-end. */
  RATE_LIMIT_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  /** Commit del deploy, passato dalla pipeline. */
  APP_VERSION: z.string().default('dev'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const config = schema.parse(env);
  // In sviluppo l'app parte senza configurazione: database su file locale e migrazioni automatiche.
  if (config.NODE_ENV === 'development' && !config.DATABASE_URL) {
    config.DATABASE_URL = 'pglite:./.data/dev';
    if (env.RUN_MIGRATIONS === undefined) config.RUN_MIGRATIONS = true;
  }
  if (config.NODE_ENV === 'production' && !config.STORAGE_SECRET) {
    throw new Error('STORAGE_SECRET è obbligatorio in produzione');
  }
  return config;
}
