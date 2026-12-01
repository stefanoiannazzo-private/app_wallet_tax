import { expect, test } from '@playwright/test';
import { PASSWORD, verifyEmail } from './helpers';

test('il superadmin gestisce le funzioni dei piani', async ({ page }) => {
  await page.goto('/accedi');
  // Lo stesso database serve tutti i progetti: registra o accede.
  const email = 'admin@e2e.test';
  const reg = await page.request.post('/api/auth/register', {
    data: { email, password: PASSWORD, acceptTerms: true },
  });
  if (reg.status() === 201) {
    // Il ruolo arriva solo con l'email verificata.
    await page.goto('/admin');
    await expect(page).not.toHaveURL(/\/admin$/);
    await verifyEmail(page, email);
  } else {
    const login = await page.request.post('/api/auth/login', {
      data: { email, password: PASSWORD },
    });
    expect(login.status()).toBe(200);
    // L'altro progetto potrebbe non aver ancora verificato l'email.
    await expect
      .poll(async () => (await (await page.request.get('/api/auth/me')).json()).role)
      .toBe('superadmin');
  }
  await page.goto('/admin');
  await expect(page.getByText('Funzioni per piano')).toBeVisible();
  await expect(page.getByText('Prospetto per compilare').first()).toBeVisible();
});
