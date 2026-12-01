import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, type TestClient } from './helpers.js';

const clock = { now: new Date('2026-12-01T10:00:00Z') };
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let c: TestClient;
beforeAll(async () => {
  ctx = await createTestApp({}, clock);
  c = await signedInClient(ctx);
});
afterAll(() => ctx.close());

const profile = {
  vatOpenedOn: '2020-02-01',
  scheme: 'gestione_separata',
  reduction35: false,
  startupRate: false,
  advanceMethod: 'storico',
  activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
};

describe('profilo, dichiarazione e panoramica', () => {
  it('cerca nel catalogo ATECO con il coefficiente', async () => {
    const res = await c.get('/api/catalog/ateco?q=disegnatori');
    expect(res.statusCode).toBe(200);
    expect(res.json()[0]).toMatchObject({ code: '74.10.21', coefficientBp: 7800 });
    const coeff = await c.get('/api/catalog/coefficient/43.21');
    expect(coeff.json()).toMatchObject({ coefficientBp: 8600 });
  });

  it("senza profilo la panoramica chiede l'onboarding", async () => {
    expect((await c.get('/api/overview')).json()).toEqual({
      missing: 'profile',
      previousYear: 2025,
    });
  });

  it('valida le percentuali delle attività', async () => {
    const bad = await c.put('/api/profile', {
      ...profile,
      activities: [
        { atecoCode: '74.10.29', shareBp: 6000 },
        { atecoCode: '47.91.10', shareBp: 3000 },
      ],
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().message).toContain('100%');
  });

  it("salva il profilo e poi chiede i ricavi dell'anno chiuso", async () => {
    const res = await c.put('/api/profile', profile);
    expect(res.statusCode).toBe(200);
    expect(res.json().activities[0]).toMatchObject({ coefficientBp: 7800 });
    expect((await c.get('/api/auth/me')).json().hasProfile).toBe(true);
    expect((await c.get('/api/overview')).json()).toEqual({
      missing: 'previous_year',
      previousYear: 2025,
    });
  });

  it("salva i dati per l'F24 e rifiuta un codice sede sbagliato", async () => {
    const bad = await c.put('/api/profile/payment-details', {
      taxCode: null,
      inpsOfficeCode: '12',
      inpsPosition: null,
    });
    expect(bad.statusCode).toBe(400);
    const ok = await c.put('/api/profile/payment-details', {
      taxCode: 'rssmra80a01h501u',
      inpsOfficeCode: '7000',
      inpsPosition: null,
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().paymentDetails).toEqual({
      taxCode: 'RSSMRA80A01H501U',
      inpsOfficeCode: '7000',
      inpsPosition: null,
    });
    // Salvare il profilo fiscale non cancella i dati F24.
    await c.put('/api/profile', profile);
    expect((await c.get('/api/profile')).json().paymentDetails.taxCode).toBe('RSSMRA80A01H501U');
  });

  it('con la dichiarazione calcola scadenze e piano mensile', async () => {
    const ret = await c.put('/api/tax-returns/2025', {
      totalRevenueCents: 5_000_000,
      contributionsDeductedCents: 500_000,
      taxDueCents: 510_000,
      advancesPaidCents: 400_000,
      contribAdvancesPaidCents: 800_000,
      substituteRateBp: 1500,
      activities: [{ atecoCode: '74.10.29', revenueCents: 5_000_000 }],
    });
    expect(ret.statusCode).toBe(200);
    const o = (await c.get('/api/overview')).json();
    expect(o.previousYearSource).toBe('dichiarazione');
    expect(o.estimate.revenueCents).toBe(5_000_000);
    const june = o.deadlines.find((d: { key: string }) => d.key === '2026:giugno');
    // Scaduta prima della registrazione: si presume pagata fuori dall'app.
    expect(june.status).toBe('precedente');
    const next = o.deadlines.find((d: { key: string }) => d.key === '2027:giugno');
    expect(next.status).toBe('da_pagare');
    expect(o.plan.months).toHaveLength(7);
    expect(o.plan.currentMonthlyCents).toBeGreaterThan(0);
  });

  it('la correzione della stima ricalcola il piano', async () => {
    const before = (await c.get('/api/overview')).json().plan.currentMonthlyCents;
    const res = await c.put('/api/years/2026/estimate', {
      estimatedRevenueCents: null,
      estimateAdjustmentBp: 2000,
    });
    expect(res.statusCode).toBe(200);
    const o = (await c.get('/api/overview')).json();
    expect(o.estimate.revenueCents).toBe(6_000_000);
    expect(o.plan.currentMonthlyCents).toBeGreaterThan(before);
  });

  it('accantonamenti e versamenti abbassano la quota', async () => {
    const before = (await c.get('/api/overview')).json().plan.currentMonthlyCents;
    expect((await c.put('/api/savings/2026-12-01', { savedCents: 300_000 })).statusCode).toBe(200);
    expect((await c.put('/api/savings/2027-01-01', { savedCents: 1 })).statusCode).toBe(400);
    const o = (await c.get('/api/overview')).json();
    expect(o.savings.balanceCents).toBe(300_000);
    expect(o.plan.currentMonthlyCents).toBeLessThan(before);

    await c.put('/api/deadlines/2026:novembre/payment', {
      paidOn: '2026-11-30',
      amountCents: 662_000,
    });
    const after = (await c.get('/api/overview')).json();
    expect(after.deadlines.find((d: { key: string }) => d.key === '2026:novembre').status).toBe(
      'pagata',
    );
    expect(after.savings.balanceCents).toBe(300_000 - 662_000);
  });

  it('anno chiuso non dichiarato: totale ricavi a mano', async () => {
    const other = await signedInClient(ctx);
    await other.put('/api/profile', profile);
    expect((await other.put('/api/years/2026/closed', { revenueCents: 1 })).statusCode).toBe(400);
    expect(
      (await other.put('/api/years/2025/closed', { revenueCents: 3_000_000 })).statusCode,
    ).toBe(200);
    const o = (await other.get('/api/overview')).json();
    expect(o.previousYearSource).toBe('manuale');
    expect(o.results['2025'].estimated).toBe(true);
  });

  it('un utente non vede i dati di un altro', async () => {
    const other = await signedInClient(ctx);
    expect((await other.get('/api/tax-returns')).json()).toEqual([]);
    expect((await other.get('/api/profile')).statusCode).toBe(404);
  });
});
