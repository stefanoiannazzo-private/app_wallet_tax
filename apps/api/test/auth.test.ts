import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, TestClient, tokenFrom } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp({ SUPERADMIN_EMAIL: 'admin@example.it' });
});
afterAll(() => ctx.close());

const password = 'password-sicura-123';

describe('autenticazione', () => {
  it('registra, invia la verifica e apre la sessione', async () => {
    const c = new TestClient(ctx.app);
    const res = await c.post('/api/auth/register', {
      email: ' Anna@Example.it ',
      password,
      acceptTerms: true,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      email: 'anna@example.it',
      emailVerified: false,
      hasProfile: false,
    });
    expect(c.cookie).toBeDefined();

    const mail = ctx.mailer.last('anna@example.it');
    expect(mail?.subject).toContain('Conferma');
    const verify = await c.post('/api/auth/verify-email', { token: tokenFrom(mail?.text) });
    expect(verify.statusCode).toBe(200);
    expect((await c.get('/api/auth/me')).json().emailVerified).toBe(true);

    // Il link di verifica è monouso.
    const again = await c.post('/api/auth/verify-email', { token: tokenFrom(mail?.text) });
    expect(again.statusCode).toBe(400);
  });

  it('rifiuta email duplicate, password corte e termini non accettati', async () => {
    const c = new TestClient(ctx.app);
    expect(
      (
        await c.post('/api/auth/register', {
          email: 'anna@example.it',
          password,
          acceptTerms: true,
        })
      ).statusCode,
    ).toBe(409);
    const short = await c.post('/api/auth/register', {
      email: 'b@example.it',
      password: 'corta',
      acceptTerms: true,
    });
    expect(short.statusCode).toBe(400);
    expect(short.json().field).toBe('password');
    expect(
      (await c.post('/api/auth/register', { email: 'b@example.it', password, acceptTerms: false }))
        .statusCode,
    ).toBe(400);
  });

  it('login, logout e accesso negato senza sessione', async () => {
    const c = new TestClient(ctx.app);
    expect((await c.get('/api/auth/me')).statusCode).toBe(401);
    const wrong = await c.post('/api/auth/login', {
      email: 'anna@example.it',
      password: 'sbagliata',
    });
    expect(wrong.statusCode).toBe(401);
    const ok = await c.post('/api/auth/login', { email: 'ANNA@example.it', password });
    expect(ok.statusCode).toBe(200);
    expect((await c.get('/api/auth/me')).statusCode).toBe(200);
    const sessionCookie = c.cookie;
    await c.post('/api/auth/logout');
    expect((await c.get('/api/auth/me')).statusCode).toBe(401);
    // Il vecchio cookie non vale più.
    c.cookie = sessionCookie;
    expect((await c.get('/api/auth/me')).statusCode).toBe(401);
  });

  it('reset password: link monouso, chiude le altre sessioni', async () => {
    const other = new TestClient(ctx.app);
    await other.post('/api/auth/login', { email: 'anna@example.it', password });
    expect((await other.get('/api/auth/me')).statusCode).toBe(200);

    const c = new TestClient(ctx.app);
    const before = ctx.mailer.sent.length;
    expect(
      (await c.post('/api/auth/forgot-password', { email: 'nessuno@example.it' })).statusCode,
    ).toBe(204);
    expect(ctx.mailer.sent.length).toBe(before);
    expect(
      (await c.post('/api/auth/forgot-password', { email: 'anna@example.it' })).statusCode,
    ).toBe(204);
    const token = tokenFrom(ctx.mailer.last('anna@example.it')?.text);

    const res = await c.post('/api/auth/reset-password', { token, password: 'nuova-password-456' });
    expect(res.statusCode).toBe(200);
    expect((await other.get('/api/auth/me')).statusCode).toBe(401);
    expect(
      (await c.post('/api/auth/reset-password', { token, password: 'altra-password-789' }))
        .statusCode,
    ).toBe(400);
    expect(
      (
        await new TestClient(ctx.app).post('/api/auth/login', {
          email: 'anna@example.it',
          password: 'nuova-password-456',
        })
      ).statusCode,
    ).toBe(200);
  });

  it('cambio password con verifica della password attuale', async () => {
    const c = new TestClient(ctx.app);
    await c.post('/api/auth/login', { email: 'anna@example.it', password: 'nuova-password-456' });
    expect(
      (
        await c.post('/api/auth/change-password', {
          currentPassword: 'x',
          newPassword: 'terza-password-000',
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await c.post('/api/auth/change-password', {
          currentPassword: 'nuova-password-456',
          newPassword: 'terza-password-000',
        })
      ).statusCode,
    ).toBe(204);
    expect((await c.get('/api/auth/me')).statusCode).toBe(200);
  });

  it("assegna il ruolo superadmin all'email configurata solo dopo la verifica", async () => {
    const c = new TestClient(ctx.app);
    const res = await c.post('/api/auth/register', {
      email: 'Admin@Example.it',
      password,
      acceptTerms: true,
    });
    expect(res.json().role).toBe('user');
    expect((await c.get('/api/admin/plans')).statusCode).toBe(403);
    await c.post('/api/auth/verify-email', {
      token: tokenFrom(ctx.mailer.last('admin@example.it')?.text),
    });
    expect((await c.get('/api/auth/me')).json().role).toBe('superadmin');
    expect((await c.get('/api/admin/plans')).statusCode).toBe(200);
  });
});
