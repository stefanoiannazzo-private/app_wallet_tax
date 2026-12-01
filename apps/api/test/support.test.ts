import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, type TestClient } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let c: TestClient;
beforeAll(async () => {
  ctx = await createTestApp({ SUPPORT_EMAIL: 'supporto@example.it' });
  c = await signedInClient(ctx, 'chiede@example.it');
});
afterAll(() => ctx.close());

describe('supporto', () => {
  it('serve un messaggio vero', async () => {
    const res = await c.post('/api/support', { topic: 'domanda', message: 'ciao' });
    expect(res.statusCode).toBe(400);
  });

  it('inoltra al supporto e conferma all utente', async () => {
    const res = await c.post('/api/support', {
      topic: 'calcoli',
      message: 'Il saldo di giugno non torna con quello del commercialista.',
      path: '/scadenze',
    });
    expect(res.statusCode).toBe(202);
    const toSupport = ctx.mailer.last('supporto@example.it')!;
    expect(toSupport.replyTo).toBe('chiede@example.it');
    expect(toSupport.text).toContain('Pagina: /scadenze');
    expect(toSupport.text).toContain('non torna');
    expect(ctx.mailer.last('chiede@example.it')!.subject).toContain('ricevuto');
  });

  it('solo per utenti collegati', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/support',
      payload: { topic: 'altro', message: 'messaggio anonimo di prova' },
    });
    expect(res.statusCode).toBe(401);
  });
});
