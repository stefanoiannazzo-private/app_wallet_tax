import { expect, test } from '@playwright/test';
import { uniqueEmail } from './helpers';

test("presentazione e iscrizione alla lista d'attesa", async ({ page }) => {
  await page.goto('/?utm_source=e2e');
  await expect(page).toHaveURL(/\/scopri\?utm_source=e2e$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('tasse e contributi');
  const form = page.locator('.landing-form').first();
  await form.getByLabel('La tua email').fill(uniqueEmail('lista'));
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Entra in lista d’attesa' }).click();
  await expect(page.getByText('Grazie!')).toBeVisible();
});
