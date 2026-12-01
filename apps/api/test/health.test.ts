import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

describe('GET /health', () => {
  it('risponde ok', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', env: 'development', version: 'dev' });
  });
});

describe('osservabilità', () => {
  it('controlla anche il database', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.json()).toEqual({ status: 'ok', db: 'ok' });
  });

  it("restituisce l'id della richiesta, anche quello passato dal proxy", async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/health',
      headers: { 'x-request-id': 'abc-123' },
    });
    expect(res.headers['x-request-id']).toBe('abc-123');
    const own = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(own.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('accetta le segnalazioni di errore della PWA', async () => {
    const ok = await ctx.app.inject({
      method: 'POST',
      url: '/api/telemetry/client-error',
      payload: { kind: 'error', message: 'boom', path: '/scadenze?x=1' },
    });
    expect(ok.statusCode).toBe(204);
    const bad = await ctx.app.inject({
      method: 'POST',
      url: '/api/telemetry/client-error',
      payload: { kind: 'altro', message: 'x', path: '/' },
    });
    expect(bad.statusCode).toBe(400);
  });
});
