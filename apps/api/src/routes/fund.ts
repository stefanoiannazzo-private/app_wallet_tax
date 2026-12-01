import {
  fundMovementSchema,
  fundSettingsSchema,
  type Fund,
  type FundMovement,
} from '@wallet/shared';
import { fundStatus } from '@wallet/tax-engine';
import { and, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { fundMovements, fundSettings } from '../db/schema.js';
import { badRequest, notFound } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { buildOverview, isoToday } from '../services/overview.js';

/** Fondo dei 5 anni (F4): salvadanaio virtuale; obiettivo e quota li sceglie l'utente. */
export default async function fundRoutes(app: FastifyInstance, opts: { db: Db; now: () => Date }) {
  const { db, now } = opts;

  async function load(userId: string): Promise<Fund> {
    const today = isoToday(now());
    const [settings] = await db.select().from(fundSettings).where(eq(fundSettings.userId, userId));
    const rows = await db
      .select()
      .from(fundMovements)
      .where(eq(fundMovements.userId, userId))
      .orderBy(desc(fundMovements.on), desc(fundMovements.createdAt));
    const movements: FundMovement[] = rows.map((r) => ({
      id: r.id,
      on: r.on,
      kind: r.kind,
      amountCents: r.amountCents,
      note: r.note,
    }));
    const signed = (m: FundMovement) => (m.kind === 'versamento' ? m.amountCents : -m.amountCents);
    const balance = movements.reduce((s, m) => s + signed(m), 0);
    const thisMonth = movements
      .filter((m) => m.on.slice(0, 7) === today.slice(0, 7))
      .reduce((s, m) => s + signed(m), 0);

    const o = await buildOverview(db, userId, now());
    const current = 'missing' in o ? null : o.results[o.currentYear];
    const targetSource =
      current && !('missing' in o)
        ? {
            year: o.currentYear,
            taxCents: current.taxCents,
            contributionsCents: current.contributions.totalCents,
          }
        : null;
    const suggestedTarget = targetSource
      ? targetSource.taxCents + targetSource.contributionsCents
      : null;
    const target = settings?.targetCents ?? suggestedTarget;
    const status =
      settings && target !== null
        ? fundStatus({
            targetCents: target,
            balanceCents: balance,
            startedOn: settings.startedOn,
            today,
            monthlyOverrideCents: settings.monthlyOverrideCents,
          })
        : null;
    return {
      active: !!settings,
      startedOn: settings?.startedOn ?? null,
      targetSource,
      status,
      suggestedTargetCents: suggestedTarget,
      suggestedMonthlyCents: suggestedTarget !== null ? Math.ceil(suggestedTarget / 60) : null,
      targetOverrideCents: settings?.targetCents ?? null,
      monthlyOverrideCents: settings?.monthlyOverrideCents ?? null,
      thisMonthCents: thisMonth,
      movements,
    };
  }

  app.get('/fund', async (req) => {
    const user = app.requireUser(req);
    await app.requireFeature(req, 'fondo_cinque_anni');
    return load(user.id);
  });

  app.post('/fund/start', async (req) => {
    const user = app.requireUser(req);
    await app.requireFeature(req, 'fondo_cinque_anni');
    const input = parse(fundSettingsSchema, req.body);
    await db
      .insert(fundSettings)
      .values({
        userId: user.id,
        startedOn: isoToday(now()),
        targetCents: input.targetCents,
        monthlyOverrideCents: input.monthlyCents,
      })
      .onConflictDoNothing();
    return load(user.id);
  });

  app.put('/fund/settings', async (req) => {
    const user = app.requireUser(req);
    await app.requireFeature(req, 'fondo_cinque_anni');
    const input = parse(fundSettingsSchema, req.body);
    const updated = await db
      .update(fundSettings)
      .set({
        targetCents: input.targetCents,
        monthlyOverrideCents: input.monthlyCents,
        updatedAt: new Date(),
      })
      .where(eq(fundSettings.userId, user.id))
      .returning({ userId: fundSettings.userId });
    if (updated.length === 0) throw notFound('Fondo non ancora attivato');
    return load(user.id);
  });

  app.post('/fund/movements', async (req) => {
    const user = app.requireUser(req);
    await app.requireFeature(req, 'fondo_cinque_anni');
    const input = parse(fundMovementSchema, req.body);
    if (input.on > isoToday(now()))
      throw badRequest('future_date', 'La data non può essere nel futuro', 'on');
    const current = await load(user.id);
    if (!current.active) throw notFound('Fondo non ancora attivato');
    if (input.kind === 'prelievo') {
      const balance = current.status?.balanceCents ?? 0;
      if (input.amountCents > balance)
        throw badRequest('over_balance', 'Il prelievo supera quanto hai nel fondo', 'amountCents');
    }
    await db.insert(fundMovements).values({
      userId: user.id,
      on: input.on,
      kind: input.kind,
      amountCents: input.amountCents,
      note: input.note ?? null,
    });
    return load(user.id);
  });

  app.delete('/fund/movements/:id', async (req) => {
    const user = app.requireUser(req);
    await app.requireFeature(req, 'fondo_cinque_anni');
    const { id } = parse(z.object({ id: z.uuid() }), req.params);
    const deleted = await db
      .delete(fundMovements)
      .where(and(eq(fundMovements.id, id), eq(fundMovements.userId, user.id)))
      .returning({ id: fundMovements.id });
    if (deleted.length === 0) throw notFound('Movimento non trovato');
    return load(user.id);
  });
}
