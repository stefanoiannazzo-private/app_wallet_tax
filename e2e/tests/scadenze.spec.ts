import { expect, test } from '@playwright/test';
import { readyUser } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('/accedi');
  await readyUser(page);
});

test('segna una scadenza come pagata e la annulla', async ({ page }) => {
  await page.goto('/scadenze');
  await expect(page.getByRole('heading', { name: 'Scadenzario' })).toBeVisible();
  const first = page.locator('li.deadline').filter({ hasText: 'Da pagare' }).first();
  const label = await first.locator('.spacer > div').nth(1).innerText();
  await first.getByRole('button', { name: 'Segna pagata' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
  const row = page.locator('li.deadline').filter({ hasText: label });
  await expect(row.getByText('Pagata', { exact: true })).toBeVisible();
  await row.getByRole('button', { name: 'Annulla' }).click();
  await expect(row.getByRole('button', { name: 'Segna pagata' })).toBeVisible();
});

test('prospetto F24 con codici tributo e dati del contribuente', async ({ page }) => {
  await page.goto('/scadenze');
  await page.getByRole('link', { name: 'Prospetto F24' }).first().click();
  await expect(page.getByRole('heading', { name: 'Prospetto F24' })).toBeVisible();
  const erario = page.locator('section', {
    has: page.getByRole('heading', { name: 'Sezione Erario' }),
  });
  await expect(erario).toContainText(/179[0-2]/);
  await page.getByRole('button', { name: 'Completa i dati' }).click();
  await page.getByLabel('Codice fiscale').fill('RSSMRA80A01H501U');
  await page.getByLabel('Codice sede INPS').fill('7000');
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('button', { name: 'Modifica' })).toBeVisible();
  await expect(page.getByText('RSSMRA80A01H501U').first()).toBeVisible();
});

test('un evento straordinario entra nello scadenzario', async ({ page }) => {
  await page.goto('/eventi');
  await page.getByRole('button', { name: 'Aggiungi' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Descrizione').fill('Multa divieto di sosta');
  await dialog.getByLabel('Importo').fill('87,50');
  const due = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
  await dialog.getByLabel('Scadenza').fill(due);
  await dialog.getByRole('button', { name: 'Salva e ricalcola il piano' }).click();
  await expect(page.getByText('Multa divieto di sosta')).toBeVisible();
  await page.goto('/scadenze');
  await expect(
    page.locator('li.deadline').filter({ hasText: 'Multa divieto di sosta' }),
  ).toContainText('87,50');
});
