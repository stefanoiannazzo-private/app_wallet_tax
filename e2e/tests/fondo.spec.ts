import { expect, test } from '@playwright/test';
import { readyUser } from './helpers';

test('fondo dei 5 anni: attivazione, versamento e prelievo', async ({ page }) => {
  await page.goto('/accedi');
  await readyUser(page);
  await page.goto('/fondo');
  await page.getByRole('button', { name: 'Attiva il fondo' }).click();
  await expect(page.getByText('mese 1 di 60')).toBeVisible();

  await page.getByRole('button', { name: 'Registra versamento' }).click();
  await page.getByRole('dialog').getByLabel('Importo').fill('300');
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByText('300,00 €').first()).toBeVisible();

  await page.getByRole('button', { name: 'Prelievo' }).click();
  await page.getByRole('dialog').getByLabel('Importo').fill('500');
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByText('Il prelievo supera quanto hai nel fondo')).toBeVisible();
  await page.getByRole('dialog').getByLabel('Importo').fill('100');
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click();
  await expect(page.locator('.hero .stat-value.big')).toHaveText('200,00 €');
});
