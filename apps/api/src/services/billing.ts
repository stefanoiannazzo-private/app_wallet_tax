import { FEATURES, type Entitlements, type FeatureKey } from '@wallet/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { features, planFeatures, plans, subscriptions } from '../db/schema.js';

/** Piani iniziali: all'inizio includono tutto (decisione del 30/11). */
export async function seedPlans(db: Db) {
  await db
    .insert(features)
    .values(FEATURES.map((f, i) => ({ key: f.key, description: f.description, sortOrder: i })))
    .onConflictDoNothing();
  const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(plans);
  if (n === 0) {
    await db.insert(plans).values([
      {
        id: 'base',
        name: 'Base',
        trialDays: 30,
        priceMonthlyCents: 499,
        priceYearlyCents: 4900,
        sortOrder: 0,
      },
      {
        id: 'premium',
        name: 'Premium',
        trialDays: 30,
        priceMonthlyCents: 999,
        priceYearlyCents: 9900,
        sortOrder: 1,
      },
    ]);
  }
  for (const p of ['base', 'premium']) {
    await db
      .insert(planFeatures)
      .values(FEATURES.map((f) => ({ planId: p, featureKey: f.key, enabled: true })))
      .onConflictDoNothing();
  }
}

/** Prova gratuita alla registrazione, senza carta: piano Premium per i giorni configurati. */
export async function startTrial(db: Db, userId: string, now: Date) {
  const [premium] = await db.select().from(plans).where(eq(plans.id, 'premium'));
  if (!premium) return;
  await db
    .insert(subscriptions)
    .values({
      userId,
      planId: premium.id,
      status: 'trialing',
      currentPeriodEnd: new Date(now.getTime() + premium.trialDays * 86_400_000),
    })
    .onConflictDoNothing();
}

export async function entitlementsFor(
  db: Db,
  userId: string,
  billingEnabled: boolean,
  now: Date,
): Promise<Entitlements> {
  const allKeys = FEATURES.map((f) => f.key) as FeatureKey[];
  const [row] = await db
    .select({ sub: subscriptions, plan: plans })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.userId, userId));
  const base = {
    billingEnabled,
    plan: row ? { id: row.plan.id, name: row.plan.name } : null,
    status: row?.sub.status ?? ('none' as const),
    periodEnd: row?.sub.currentPeriodEnd?.toISOString() ?? null,
    cancelAtPeriodEnd: row?.sub.cancelAtPeriodEnd ?? false,
  };
  // Senza pagamenti configurati (sviluppo, beta) tutto è sbloccato.
  if (!billingEnabled) return { ...base, features: allKeys };
  const valid =
    row &&
    (row.sub.status === 'active' ||
      row.sub.status === 'trialing' ||
      row.sub.status === 'past_due') &&
    (!row.sub.currentPeriodEnd || row.sub.currentPeriodEnd > now);
  if (!valid) return { ...base, features: [] };
  const enabled = await db
    .select({ key: planFeatures.featureKey })
    .from(planFeatures)
    .where(and(eq(planFeatures.planId, row.plan.id), eq(planFeatures.enabled, true)));
  return { ...base, features: enabled.map((e) => e.key as FeatureKey) };
}
