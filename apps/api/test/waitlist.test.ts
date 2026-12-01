import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp({ SUPERADMIN_EMAIL: 'admin@example.it' });
});
afterAll(() => ctx.close());

const join = (payload: object) => ctx.app.inject({ method: 'POST', url: '/api/waitlist', payload });

describe("lista d'attesa", () => {
  it('serve il consenso', async () => {
    expect((await join({ email: 'a@example.it', consent: false })).statusCode).toBe(400);
  });

  it('iscrive senza rivelare i doppioni', async () => {
    expect((await join({ email: 'a@example.it', consent: true, source: 'ig' })).statusCode).toBe(
      202,
    );
    expect((await join({ email: 'A@Example.it', consent: true })).statusCode).toBe(202);
  });

  it("il superadmin scarica l'elenco", async () => {
    const admin = await signedInClient(ctx, 'admin@example.it');
    expect((await admin.get('/api/admin/stats')).json().waitlist).toBe(1);
    const csv = await admin.get('/api/admin/waitlist.csv');
    expect(csv.body).toContain('a@example.it;ig;');
    const user = await signedInClient(ctx);
    expect((await user.get('/api/admin/waitlist.csv')).statusCode).toBe(403);
  });
});
