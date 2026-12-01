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
  /** Commit del deploy, passato dalla pipeline. */
  APP_VERSION: z.string().default('dev'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const config = schema.parse(env);
  if (config.NODE_ENV === 'production' && !config.STORAGE_SECRET) {
    throw new Error('STORAGE_SECRET è obbligatorio in produzione');
  }
  return config;
}
