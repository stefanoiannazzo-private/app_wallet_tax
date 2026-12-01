import Stripe from 'stripe';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, TestClient, type TestClient as TC } from './helpers.js';

const clock = { now: new Date('2027-01-15T10:00:00Z') };
const WEBHOOK_SECRET = 'whsec_test_segreto';

// Stripe reale per firmare/verificare i webhook (offline), con le chiamate di rete simulate.
const stripe = new Stripe('sk_test_finto');
const calls: string[] = [];
Object.assign(stripe.customers, { create: async () => (calls.push('customer'), { id: 'cus_1' }) });
Object.assign(stripe.checkout.sessions, {
  create: async (p: Stripe.Checkout.SessionCreateParams) => (
    calls.push(`checkout:${p.line_items?.[0]?.price}`),
    { url: 'https://checkout.stripe.test/s' }
  ),
});
Object.assign(stripe.billingPortal.sessions, {
  create: async () => ({ url: 'https://billing.stripe.test/p' }),
});

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let admin: TC;
let user: TC;
beforeAll(async () => {
  ctx = await createTestApp(
    { SUPERADMIN_EMAIL: 'admin@example.it', STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET },
    clock,
    { stripe },
  );
  admin = await signedInClient(ctx, 'admin@example.it');
  user = await signedInClient(ctx, 'cliente@example.it');
});
afterAll(() => ctx.close());

function webhook(event: object) {
  const payload = JSON.stringify(event);
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return ctx.app.inject({
    method: 'POST',
    url: '/api/billing/webhook',
    payload,
    headers: { 'content-type': 'application/json', 'stripe-signature': header },
  });
}

describe('piani, prova gratuita e funzioni', () => {
  it('alla registrazione parte la prova Premium con tutte le funzioni', async () => {
    const me = (await user.get('/api/auth/me')).json();
    expect(me.entitlements).toMatchObject({
      billingEnabled: true,
      status: 'trialing',
      plan: { id: 'premium' },
    });
    expect(me.entitlements.features).toContain('eventi_straordinari');
  });

  it('solo il superadmin entra nel pannello', async () => {
    expect((await user.get('/api/admin/plans')).statusCode).toBe(403);
    const res = await admin.get('/api/admin/plans');
    expect(res.statusCode).toBe(200);
    expect(res.json().plans.map((p: { id: string }) => p.id)).toEqual(['base', 'premium']);
  });

  it("il superadmin toglie una funzione al piano e l'API la blocca", async () => {
    await admin.put('/api/admin/plans/premium/features/eventi_straordinari', { enabled: false });
    const res = await user.post('/api/events', {
      category: 'multa',
      description: 'Multa',
      amountCents: 1000,
      dueOn: '2027-02-01',
    });
    expect(res.statusCode).toBe(402);
    expect(res.json().error).toBe('feature_locked');
    await admin.put('/api/admin/plans/premium/features/eventi_straordinari', { enabled: true });
  });

  it('a prova scaduta senza abbonamento le funzioni si bloccano', async () => {
    const saved = clock.now;
    clock.now = new Date('2027-03-01T10:00:00Z');
    const me = (await user.get('/api/auth/me')).json();
    expect(me.entitlements.features).toEqual([]);
    clock.now = saved;
  });
});

describe('Stripe', () => {
  it('checkout con il prezzo configurato dal superadmin', async () => {
    expect(
      (await user.post('/api/billing/checkout', { planId: 'base', interval: 'month' })).statusCode,
    ).toBe(400);
    await admin.put('/api/admin/plans/base', {
      name: 'Base',
      priceMonthlyCents: 499,
      priceYearlyCents: 4900,
      trialDays: 30,
      active: true,
      stripeMonthlyPriceId: 'price_base_m',
      stripeYearlyPriceId: 'price_base_y',
    });
    const res = await user.post('/api/billing/checkout', { planId: 'base', interval: 'month' });
    expect(res.json()).toEqual({ url: 'https://checkout.stripe.test/s' });
    expect(calls).toEqual(['customer', 'checkout:price_base_m']);
  });

  it("il webhook firmato attiva l'abbonamento; uno non firmato è rifiutato", async () => {
    const me = (await user.get('/api/auth/me')).json();
    const sub = {
      id: 'sub_1',
      object: 'subscription',
      customer: 'cus_1',
      status: 'active',
      cancel_at_period_end: false,
      metadata: { userId: me.id, planId: 'base' },
      items: { data: [{ price: { id: 'price_base_m' }, current_period_end: 1_900_000_000 }] },
    };
    const bad = await ctx.app.inject({
      method: 'POST',
      url: '/api/billing/webhook',
      payload: JSON.stringify({ type: 'customer.subscription.updated', data: { object: sub } }),
      headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=falso' },
    });
    expect(bad.statusCode).toBe(400);
    const ok = await webhook({
      id: 'evt_1',
      object: 'event',
      type: 'customer.subscription.updated',
      data: { object: sub },
    });
    expect(ok.statusCode).toBe(200);
    const ent = (await user.get('/api/auth/me')).json().entitlements;
    expect(ent).toMatchObject({ status: 'active', plan: { id: 'base' } });
  });

  it('portale clienti', async () => {
    expect((await user.post('/api/billing/portal')).json().url).toContain('billing.stripe.test');
  });
});

describe('parametri e catalogo dal pannello', () => {
  it('valida e salva i parametri di un anno', async () => {
    const all = (await admin.get('/api/admin/parameters')).json();
    const p2027 = all.find((p: { year: number }) => p.year === 2027);
    const bad = await admin.put('/api/admin/parameters/2027', { ...p2027, coefficientGroups: [] });
    expect(bad.statusCode).toBe(400);
    const ok = await admin.put('/api/admin/parameters/2027', { ...p2027, validated: true });
    expect(ok.statusCode).toBe(200);
    const o = (await new TestClient(ctx.app).get('/api/billing/plans')).json();
    expect(o).toHaveLength(2);
  });

  it('importa il catalogo ATECO da CSV', async () => {
    const res = await admin.post('/api/admin/ateco/import', {
      csv: 'codice;descrizione\n01.11.10;Coltivazione di cereali\n62.10.00;Programmazione informatica aggiornata\nriga sbagliata',
    });
    expect(res.json().imported).toBe(2);
    const hit = (await user.get('/api/catalog/ateco?q=01.11')).json();
    expect(hit[0]).toMatchObject({ code: '01.11.10', coefficientBp: 6700 });
  });
});
