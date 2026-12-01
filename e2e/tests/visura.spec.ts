import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { PASSWORD, uniqueEmail } from './helpers';

const VISURA = fileURLToPath(new URL('../fixtures/visura-esempio.pdf', import.meta.url));

test('onboarding compilato dalla visura camerale', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/documents')) uploads.push(r.url());
  });
  await page.goto('/registrati');
  await page.getByLabel('Email').fill(uniqueEmail('visura'));
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Registrati' }).click();

  await expect(page.getByText('Passo 1 di 3')).toBeVisible();
  await page.getByLabel('Carica la visura').setInputFiles(VISURA);
  await expect(page.getByText('Ecco cosa ho trovato:')).toBeVisible();
  await expect(page.getByText(/gestione INPS Artigiani/)).toBeVisible();
  await expect(
    page.getByText('installazione di impianti elettrici in edifici (prevalente)'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Usa questi dati' }).click();

  await expect(page.locator('input[type=date]')).toHaveValue('2020-02-01');
  await expect(page.locator('input[aria-label^="Percentuale ricavi 43"]')).toHaveValue('50');
  await page.locator('input[aria-label^="Percentuale ricavi 43"]').fill('80');
  await page.locator('input[aria-label^="Percentuale ricavi 33"]').fill('20');
  await page.getByRole('button', { name: 'Avanti' }).click();

  await expect(page.getByText('Passo 2 di 3')).toBeVisible();
  await expect(page.getByRole('radio', { name: /Artigiani/ })).toBeChecked();
  // Il PDF è stato letto nel browser: nessun caricamento verso il server.
  expect(uploads).toEqual([]);
});
