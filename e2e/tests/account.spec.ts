import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PASSWORD, readyUser } from './helpers';

test('riepilogo per il commercialista in CSV', async ({ page }) => {
  await page.goto('/accedi');
  const { previousYear } = await readyUser(page, 40_000);
  await page.goto('/riepilogo');
  await expect(page.getByRole('heading', { name: `Riepilogo ${previousYear}` })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Scarica CSV' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`riepilogo-${previousYear}.csv`);
  const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('Ricavi;40000,00');
});

test('promemoria: cambia i giorni di anticipo', async ({ page }) => {
  await page.goto('/accedi');
  await readyUser(page);
  await page.goto('/profilo');
  await page.getByLabel('Giorni di anticipo').selectOption('14');
  await expect
    .poll(async () => (await page.request.get('/api/notifications')).json())
    .toMatchObject({ daysBefore: 14 });
});

test("eliminazione dell'account", async ({ page }) => {
  await page.goto('/accedi');
  const { email } = await readyUser(page);
  await page.goto('/profilo');
  await page.getByRole('button', { name: 'Elimina account' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Conferma con la password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Elimina definitivamente' }).click();
  await expect(page).toHaveURL(/\/accedi/);
  // Le credenziali non funzionano più.
  const res = await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } });
  expect(res.status()).toBe(401);
});
