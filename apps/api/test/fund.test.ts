import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, type TestClient } from './helpers.js';

const clock = { now: new Date('2026-12-01T10:00:00Z') };
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let c: TestClient;
beforeAll(async () => {
  ctx = await createTestApp({}, clock);
  c = await signedInClient(ctx);
  await c.put('/api/profile', {
    vatOpenedOn: '2020-02-01',
    scheme: 'gestione_separata',
    activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
  });
  await c.put('/api/years/2025/closed', { revenueCents: 6_000_000 });
});
afterAll(() => ctx.close());

describe('fondo dei 5 anni', () => {
  it('prima di attivarlo mostra solo l obiettivo', async () => {
    const f = (await c.get('/api/fund')).json();
    expect(f.active).toBe(false);
    expect(f.status).toBeNull();
    expect(f.targetSource.year).toBe(2026);
    expect(f.targetSource.taxCents).toBeGreaterThan(0);
  });

  it('suggerisce un anno di tasse in 60 quote; senza scelte usa il suggerimento', async () => {
    const before = (await c.get('/api/fund')).json();
    const target = before.targetSource.taxCents + before.targetSource.contributionsCents;
    expect(before.suggestedTargetCents).toBe(target);
    expect(before.suggestedMonthlyCents).toBe(Math.ceil(target / 60));
    const f = (await c.post('/api/fund/start', { targetCents: null, monthlyCents: null })).json();
    expect(f.active).toBe(true);
    expect(f.startedOn).toBe('2026-12-01');
    expect(f.status.targetCents).toBe(target);
    expect(f.status.monthlyCents).toBe(Math.ceil(target / 60));
  });

  it('versamenti e prelievi aggiornano saldo e quota', async () => {
    const dep = await c.post('/api/fund/movements', {
      on: '2026-12-01',
      kind: 'versamento',
      amountCents: 50_000,
    });
    expect(dep.statusCode).toBe(200);
    expect(dep.json().status.balanceCents).toBe(50_000);
    expect(dep.json().thisMonthCents).toBe(50_000);
    const tooMuch = await c.post('/api/fund/movements', {
      on: '2026-12-01',
      kind: 'prelievo',
      amountCents: 60_000,
    });
    expect(tooMuch.statusCode).toBe(400);
    const future = await c.post('/api/fund/movements', {
      on: '2027-01-10',
      kind: 'versamento',
      amountCents: 1_000,
    });
    expect(future.statusCode).toBe(400);
    const w = (
      await c.post('/api/fund/movements', {
        on: '2026-12-01',
        kind: 'prelievo',
        amountCents: 20_000,
      })
    ).json();
    expect(w.status.balanceCents).toBe(30_000);
    const id = w.movements[0].id;
    const undone = (await c.del(`/api/fund/movements/${id}`)).json();
    expect(undone.status.balanceCents).toBe(50_000);
  });

  it("obiettivo e quota scelti dall'utente", async () => {
    const f = (
      await c.put('/api/fund/settings', { targetCents: 1_000_000, monthlyCents: 12_345 })
    ).json();
    expect(f.status.targetCents).toBe(1_000_000);
    expect(f.status.monthlyCents).toBe(12_345);
    expect(f.targetOverrideCents).toBe(1_000_000);
    const bad = await c.put('/api/fund/settings', { targetCents: 0, monthlyCents: null });
    expect(bad.statusCode).toBe(400);
    const back = (
      await c.put('/api/fund/settings', { targetCents: null, monthlyCents: null })
    ).json();
    expect(back.status.targetCents).toBe(back.suggestedTargetCents);
  });

  it('un altro utente non vede né cancella i movimenti', async () => {
    const other = await signedInClient(ctx);
    const mine = (await c.get('/api/fund')).json().movements[0].id;
    expect((await other.del(`/api/fund/movements/${mine}`)).statusCode).toBe(404);
    expect((await other.get('/api/fund')).json().movements).toEqual([]);
  });
});
