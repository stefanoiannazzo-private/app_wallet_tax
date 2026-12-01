import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OUTBOX = fileURLToPath(new URL('../test-results-outbox.jsonl', import.meta.url));

/** Ultima email ricevuta da un indirizzo (dal file scritto dall'API). */
export async function lastEmail(to: string): Promise<{ subject: string; text: string }> {
  let found: { to: string; subject: string; text: string } | undefined;
  await expect
    .poll(async () => {
      const lines = (await readFile(OUTBOX, 'utf8').catch(() => '')).trim().split('\n');
      found = lines
        .filter(Boolean)
        .map((l) => JSON.parse(l))
        .reverse()
        .find((e) => e.to === to);
      return !!found;
    })
    .toBe(true);
  return found!;
}

/** Conferma l'email seguendo il link ricevuto. */
export async function verifyEmail(page: Page, email: string) {
  const mail = await lastEmail(email);
  const token = mail.text.match(/token=([A-Za-z0-9_-]+)/)?.[1];
  expect(token).toBeTruthy();
  await api(page, 'POST', '/auth/verify-email', { token });
}

export const PASSWORD = 'password-sicura-123';

export function uniqueEmail(prefix = 'utente') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
}

/** Chiamata all'API con i cookie della pagina (stessa sessione del browser). */
export async function api(page: Page, method: string, path: string, data?: unknown) {
  const res = await page.request.fetch(`/api${path}`, {
    method,
    ...(data !== undefined ? { data } : {}),
  });
  expect(res.status(), `${method} ${path}: ${await res.text()}`).toBeLessThan(400);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/**
 * Utente pronto all'uso, creato via API per non ripetere l'onboarding in ogni test:
 * Gestione Separata, una attività, ricavi dell'anno chiuso inseriti a mano.
 */
export async function readyUser(page: Page, revenueEuro = 40_000) {
  const email = uniqueEmail();
  await api(page, 'POST', '/auth/register', { email, password: PASSWORD, acceptTerms: true });
  await api(page, 'PUT', '/profile', {
    vatOpenedOn: '2020-02-01',
    scheme: 'gestione_separata',
    activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
  });
  const missing = await api(page, 'GET', '/overview');
  await api(page, 'PUT', `/years/${missing.previousYear}/closed`, {
    revenueCents: revenueEuro * 100,
  });
  return { email, previousYear: missing.previousYear as number };
}
