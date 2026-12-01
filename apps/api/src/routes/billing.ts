import { checkoutSchema, type PlanInfo } from '@wallet/shared';
import { asc, eq, or } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import type { Db } from '../db/client.js';
import { planFeatures, plans, subscriptions, users } from '../db/schema.js';
import { badRequest, HttpError } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { entitlementsFor } from '../services/billing.js';
import type { FeatureKey } from '@wallet/shared';

interface Options {
  db: Db;
  stripe: Stripe | null;
  webhookSecret: string | undefined;
  appUrl: string;
  now: () => Date;
}

export async function listPlans(db: Db, withStripe = false): Promise<PlanInfo[]> {
  const rows = await db.select().from(plans).orderBy(asc(plans.sortOrder));
  const pf = await db.select().from(planFeatures);
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    priceMonthlyCents: p.priceMonthlyCents,
    priceYearlyCents: p.priceYearlyCents,
    trialDays: p.trialDays,
    active: p.active,
    features: pf
      .filter((f) => f.planId === p.id && f.enabled)
      .map((f) => f.featureKey as FeatureKey),
    ...(withStripe
      ? { stripeMonthlyPriceId: p.stripeMonthlyPriceId, stripeYearlyPriceId: p.stripeYearlyPriceId }
      : {}),
  }));
}

const STATUS_MAP: Record<string, 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete'> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  unpaid: 'past_due',
  canceled: 'canceled',
  incomplete: 'incomplete',
  incomplete_expired: 'canceled',
  paused: 'canceled',
};

/** Abbonamenti web con Stripe (F3-02). */
export default async function billingRoutes(app: FastifyInstance, opts: Options) {
  const { db, stripe } = opts;
  const requireStripe = () => {
    if (!stripe) throw new HttpError(503, 'billing_disabled', 'I pagamenti non sono ancora attivi');
    return stripe;
  };

  app.get('/billing/plans', async () => (await listPlans(db)).filter((p) => p.active));

  app.get('/billing/me', async (req) => {
    const user = app.requireUser(req);
    return entitlementsFor(db, user.id, !!stripe, opts.now());
  });

  app.post('/billing/checkout', async (req) => {
    const user = app.requireUser(req);
    const s = requireStripe();
    const input = parse(checkoutSchema, req.body);
    const [plan] = await db.select().from(plans).where(eq(plans.id, input.planId));
    const price =
      input.interval === 'month' ? plan?.stripeMonthlyPriceId : plan?.stripeYearlyPriceId;
    if (!plan || !plan.active || !price)
      throw badRequest('plan_unavailable', 'Piano non disponibile');
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id));
    let customer = sub?.stripeCustomerId ?? null;
    if (!customer) {
      const c = await s.customers.create({ email: user.email, metadata: { userId: user.id } });
      customer = c.id;
      await db
        .insert(subscriptions)
        .values({
          userId: user.id,
          planId: plan.id,
          status: 'incomplete',
          stripeCustomerId: customer,
        })
        .onConflictDoUpdate({ target: subscriptions.userId, set: { stripeCustomerId: customer } });
    }
    const session = await s.checkout.sessions.create({
      mode: 'subscription',
      customer,
      line_items: [{ price, quantity: 1 }],
      client_reference_id: user.id,
      subscription_data: { metadata: { userId: user.id, planId: plan.id } },
      success_url: `${opts.appUrl}/abbonamento?esito=ok`,
      cancel_url: `${opts.appUrl}/abbonamento?esito=annullato`,
      allow_promotion_codes: true,
      billing_address_collection: 'required',
      tax_id_collection: { enabled: true },
      customer_update: { address: 'auto', name: 'auto' },
    });
    return { url: session.url };
  });

  app.post('/billing/portal', async (req) => {
    const user = app.requireUser(req);
    const s = requireStripe();
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id));
    if (!sub?.stripeCustomerId) throw badRequest('no_customer', 'Nessun abbonamento a pagamento');
    const session = await s.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${opts.appUrl}/abbonamento`,
    });
    return { url: session.url };
  });

  // Webhook: serve il corpo grezzo per verificare la firma.
  app.register(async (hook) => {
    hook.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) =>
      done(null, body),
    );
    hook.post('/billing/webhook', async (req, reply) => {
      const s = requireStripe();
      if (!opts.webhookSecret)
        throw new HttpError(503, 'billing_disabled', 'Webhook non configurato');
      let event: Stripe.Event;
      try {
        event = s.webhooks.constructEvent(
          req.body as Buffer,
          String(req.headers['stripe-signature'] ?? ''),
          opts.webhookSecret,
        );
      } catch {
        throw badRequest('bad_signature', 'Firma non valida');
      }
      if (event.type.startsWith('customer.subscription.')) {
        await syncSubscription(event.data.object as Stripe.Subscription);
      } else if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        if (typeof session.subscription === 'string') {
          await syncSubscription(await s.subscriptions.retrieve(session.subscription));
        }
      }
      reply.code(200);
      return { received: true };
    });
  });

  async function syncSubscription(sub: Stripe.Subscription) {
    const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
    const priceId = sub.items.data[0]?.price.id;
    const [plan] = priceId
      ? await db
          .select()
          .from(plans)
          .where(
            or(eq(plans.stripeMonthlyPriceId, priceId), eq(plans.stripeYearlyPriceId, priceId)),
          )
      : [];
    const item = sub.items.data[0] as
      (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
    const periodEnd =
      item?.current_period_end ??
      (sub as unknown as { current_period_end?: number }).current_period_end;
    let userId = sub.metadata?.userId;
    if (!userId) {
      const [row] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.stripeCustomerId, customer));
      userId = row?.userId;
    }
    if (!userId) return;
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!exists) return;
    const values = {
      planId: plan?.id ?? sub.metadata?.planId ?? 'base',
      status: STATUS_MAP[sub.status] ?? 'incomplete',
      stripeCustomerId: customer,
      stripeSubscriptionId: sub.id,
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      updatedAt: new Date(),
    };
    await db
      .insert(subscriptions)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: subscriptions.userId, set: values });
  }
}
