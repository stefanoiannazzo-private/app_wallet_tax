import { expect, test } from '@playwright/test';
import { PASSWORD } from './helpers';

test('il superadmin gestisce le funzioni dei piani', async ({ page }) => {
  await page.goto('/accedi');
  // Lo stesso database serve tutti i progetti: registra o accede.
  const email = 'admin@e2e.test';
  const reg = await page.request.post('/api/auth/register', {
    data: { email, password: PASSWORD, acceptTerms: true },
  });
  if (reg.status() !== 201) {
    const login = await page.request.post('/api/auth/login', {
      data: { email, password: PASSWORD },
    });
    expect(login.status()).toBe(200);
  }
  await page.goto('/admin');
  await expect(page.getByText('Funzioni per piano')).toBeVisible();
  await expect(page.getByText('Prospetto per compilare').first()).toBeVisible();
});
