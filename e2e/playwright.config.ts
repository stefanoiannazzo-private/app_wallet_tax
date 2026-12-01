import { defineConfig, devices } from '@playwright/test';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Le email dell'API finiscono qui, per leggere i link di verifica. */
export const OUTBOX = fileURLToPath(new URL('./test-results-outbox.jsonl', import.meta.url));
rmSync(OUTBOX, { force: true });

const API_PORT = 3100;
const WEB_PORT = 4173;
const WEB = `http://localhost:${WEB_PORT}`;

/**
 * Test end-to-end (F1-15): PWA compilata (vite preview) + API con database in memoria.
 * Prima di lanciarli: `pnpm build`.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'node dist/server.js',
      cwd: '../apps/api',
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'development',
        PORT: String(API_PORT),
        DATABASE_URL: 'pglite:',
        RUN_MIGRATIONS: 'true',
        APP_URL: WEB,
        CORS_ORIGIN: WEB,
        SUPERADMIN_EMAIL: 'admin@e2e.test',
        REMINDERS_ENABLED: 'false',
        RATE_LIMIT_ENABLED: 'false',
        MAIL_OUTBOX: OUTBOX,
      },
    },
    {
      command: `pnpm exec vite preview --port ${WEB_PORT} --strictPort`,
      cwd: '../apps/web',
      url: WEB,
      reuseExistingServer: false,
      env: { API_PROXY: `http://localhost:${API_PORT}` },
    },
  ],
});
