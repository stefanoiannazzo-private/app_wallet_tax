import { expect, test } from '@playwright/test';
import { PASSWORD, uniqueEmail } from './helpers';

test('registrazione, onboarding con due attività e primo piano', async ({ page }) => {
  await page.goto('/accedi');
  await expect(page.getByRole('heading', { name: 'Accedi' })).toBeVisible();
  await page.getByRole('link', { name: 'Registrati' }).click();

  await page.getByLabel('Email').fill(uniqueEmail('onboarding'));
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Registrati' }).click();

  // Passo 1: attività.
  await expect(page.getByText('Passo 1 di 3')).toBeVisible();
  await page.locator('input[type=date]').fill('2020-02-01');
  await page.locator('#ateco-search').fill('disegnatori');
  await page.locator('.picker-item', { hasText: '74.10.21' }).click();
  await page.locator('#ateco-search').fill('47.91');
  await page.locator('.picker-item', { hasText: '47.91.10' }).click();
  await page.locator('input[aria-label^="Percentuale ricavi 74"]').fill('70');
  await page.locator('input[aria-label^="Percentuale ricavi 47"]').fill('30');
  await page.getByRole('button', { name: 'Avanti' }).click();

  // Passo 2: previdenza (Gestione Separata predefinita).
  await expect(page.getByText('Passo 2 di 3')).toBeVisible();
  await page.getByRole('button', { name: 'Avanti' }).click();

  // Passo 3: dati della dichiarazione.
  await expect(page.getByText('Passo 3 di 3')).toBeVisible();
  await page.getByLabel(/^Totale ricavi incassati nel/).fill('48.000');
  await page.getByLabel('Contributi previdenziali dedotti').fill('9.800');
  await page.getByLabel('Imposta sostitutiva dovuta').fill('3.950,40');
  await page.getByLabel("Acconti d'imposta versati").fill('3.200');
  await page.getByLabel('Acconti di contributi versati').fill('7.900');
  await page.getByRole('button', { name: 'Calcola il mio piano' }).click();

  await expect(page.getByRole('heading', { name: /^Panoramica \d{4}$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Registra accantonamento' })).toBeVisible();
  // Senza errori JavaScript nella pagina.
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.reload();
  await expect(page.getByRole('heading', { name: /^Panoramica/ })).toBeVisible();
  expect(errors).toEqual([]);
});
