import { expect, test } from '@playwright/test';
import { readyUser } from './helpers';

test('domande frequenti e messaggio al supporto', async ({ page }) => {
  await page.goto('/accedi');
  await readyUser(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Aiuto' }).click();
  await expect(page.getByRole('heading', { name: 'Aiuto' })).toBeVisible();
  await page.getByText('L’app paga le tasse al posto mio?').click();
  await expect(page.getByText('Wallet Tax è un simulatore')).toBeVisible();
  await page.getByLabel('Argomento').selectOption('calcoli');
  await page
    .getByLabel('Messaggio')
    .fill('Il saldo di giugno non torna con il mio commercialista.');
  await page.getByRole('button', { name: 'Invia', exact: true }).click();
  await expect(page.getByText('Messaggio inviato')).toBeVisible();
});
