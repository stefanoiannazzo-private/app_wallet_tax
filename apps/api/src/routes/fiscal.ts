import {
  closedYearSchema,
  estimateSchema,
  paymentSchema,
  paymentDetailsSchema,
  profileSchema,
  savingSchema,
  taxReturnSchema,
  type TaxReturn,
} from '@wallet/shared';
import { groupForAteco, paramsForYear } from '@wallet/tax-engine';
import { and, asc, desc, eq, ilike, or } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import {
  atecoCodes,
  deadlinePayments,
  documents,
  fiscalProfiles,
  fiscalYears,
  profileActivities,
  savingPlanMonths,
  taxReturnActivities,
  taxReturns,
} from '../db/schema.js';
import { badRequest, notFound } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { buildOverview, isoToday, loadProfile, profileDto } from '../services/overview.js';
import { loadParameters } from '../services/parameters.js';

interface Options {
  db: Db;
  now: () => Date;
}

const yearParam = z.object({ year: z.coerce.number().int().min(2000).max(2100) });

export default async function fiscalRoutes(app: FastifyInstance, opts: Options) {
  const { db, now } = opts;
  const currentYear = () => Number(isoToday(now()).slice(0, 4));

  // ---------------------------------------------------------- Catalogo
  app.get('/catalog/ateco', async (req) => {
    app.requireUser(req);
    const q = parse(z.object({ q: z.string().trim().max(80).default('') }), req.query).q;
    const params = paramsForYear(await loadParameters(db), currentYear());
    const like = `%${q.replace(/[%_]/g, '')}%`;
    const rows = await db
      .select()
      .from(atecoCodes)
      .where(
        q
          ? or(
              ilike(atecoCodes.code, `${q.replace(/[%_]/g, '')}%`),
              ilike(atecoCodes.description, like),
            )
          : undefined,
      )
      .orderBy(asc(atecoCodes.code))
      .limit(20);
    return rows.map((r) => {
      const g = groupForAteco(params, r.code);
      return {
        code: r.code,
        description: r.description,
        groupLabel: g.label,
        coefficientBp: g.coefficientBp,
      };
    });
  });

  /** Gruppo e coefficiente per un codice qualsiasi (anche fuori dal catalogo). */
  app.get('/catalog/coefficient/:code', async (req) => {
    app.requireUser(req);
    const { code } = parse(
      z.object({ code: z.string().regex(/^\d{2}(\.\d{1,2}){0,2}$/, 'Codice non valido') }),
      req.params,
    );
    const params = paramsForYear(await loadParameters(db), currentYear());
    const g = groupForAteco(params, code);
    const [row] = await db.select().from(atecoCodes).where(eq(atecoCodes.code, code));
    return {
      code,
      description: row?.description ?? null,
      groupLabel: g.label,
      coefficientBp: g.coefficientBp,
    };
  });

  app.get('/parameters/current', async (req) => {
    app.requireUser(req);
    return paramsForYear(await loadParameters(db), currentYear());
  });

  // ---------------------------------------------------------- Profilo fiscale (F1-05)
  app.get('/profile', async (req) => {
    const user = app.requireUser(req);
    const params = paramsForYear(await loadParameters(db), currentYear());
    const p = await loadProfile(db, user.id);
    if (!p) throw notFound('Profilo fiscale non ancora compilato');
    return profileDto(p, params);
  });

  app.put('/profile', async (req) => {
    const user = app.requireUser(req);
    const input = parse(profileSchema, req.body);
    const isIvs = input.scheme === 'artigiani' || input.scheme === 'commercianti';
    const values = {
      vatOpenedOn: input.vatOpenedOn,
      scheme: input.scheme,
      reduction35: isIvs ? input.reduction35 : false,
      startupRate: input.startupRate,
      advanceMethod: input.advanceMethod,
      cassaCode: null,
      cassaRateBp: input.scheme === 'cassa_professionale' ? (input.cassaRateBp ?? null) : null,
      cassaMinimumCents:
        input.scheme === 'cassa_professionale' ? (input.cassaMinimumCents ?? 0) : null,
      updatedAt: new Date(),
    };
    await db.transaction(async (tx) => {
      await tx
        .insert(fiscalProfiles)
        .values({ userId: user.id, ...values })
        .onConflictDoUpdate({ target: fiscalProfiles.userId, set: values });
      await tx.delete(profileActivities).where(eq(profileActivities.userId, user.id));
      await tx.insert(profileActivities).values(
        input.activities.map((a) => ({
          userId: user.id,
          atecoCode: a.atecoCode,
          revenueShareBp: a.shareBp,
        })),
      );
    });
    const params = paramsForYear(await loadParameters(db), currentYear());
    return profileDto((await loadProfile(db, user.id))!, params);
  });

  app.put('/profile/payment-details', async (req) => {
    const user = app.requireUser(req);
    const input = parse(paymentDetailsSchema, req.body);
    const empty = (v: string | null) => (v === null || v === '' ? null : v);
    const updated = await db
      .update(fiscalProfiles)
      .set({
        taxCode: empty(input.taxCode),
        inpsOfficeCode: empty(input.inpsOfficeCode),
        inpsPosition: empty(input.inpsPosition),
        updatedAt: new Date(),
      })
      .where(eq(fiscalProfiles.userId, user.id))
      .returning({ userId: fiscalProfiles.userId });
    if (updated.length === 0) throw notFound('Profilo fiscale non ancora compilato');
    const params = paramsForYear(await loadParameters(db), currentYear());
    return profileDto((await loadProfile(db, user.id))!, params);
  });

  // ---------------------------------------------------------- Anni fiscali (F1-06, F1-08)
  async function upsertYear(
    userId: string,
    year: number,
    set: Partial<typeof fiscalYears.$inferInsert>,
  ) {
    await db
      .insert(fiscalYears)
      .values({ userId, year, ...set })
      .onConflictDoUpdate({
        target: [fiscalYears.userId, fiscalYears.year],
        set: { ...set, updatedAt: new Date() },
      });
    const [row] = await db
      .select()
      .from(fiscalYears)
      .where(and(eq(fiscalYears.userId, userId), eq(fiscalYears.year, year)));
    return row!;
  }

  app.get('/years/:year', async (req) => {
    const user = app.requireUser(req);
    const { year } = parse(yearParam, req.params);
    const [row] = await db
      .select()
      .from(fiscalYears)
      .where(and(eq(fiscalYears.userId, user.id), eq(fiscalYears.year, year)));
    return row ?? null;
  });

  /** Anno chiuso non ancora dichiarato: totale ricavi a mano. */
  app.put('/years/:year/closed', async (req) => {
    const user = app.requireUser(req);
    const { year } = parse(yearParam, req.params);
    if (year >= currentYear()) throw badRequest('year_not_closed', "L'anno non è ancora chiuso");
    const input = parse(closedYearSchema, req.body);
    return upsertYear(user.id, year, {
      status: 'chiuso',
      declaredRevenueCents: input.revenueCents,
      contributionsPaidCents: input.contributionsPaidCents ?? null,
      taxAdvancesPaidCents: input.taxAdvancesPaidCents ?? null,
      contribAdvancesPaidCents: input.contribAdvancesPaidCents ?? null,
    });
  });

  /** Stima dell'anno in corso e correzione in percentuale (assunzione F1-08). */
  app.put('/years/:year/estimate', async (req) => {
    const user = app.requireUser(req);
    const { year } = parse(yearParam, req.params);
    if (year !== currentYear())
      throw badRequest('not_current_year', "Si può stimare solo l'anno in corso");
    await app.requireFeature(req, 'correzione_stima');
    const input = parse(estimateSchema, req.body);
    return upsertYear(user.id, year, {
      estimatedRevenueCents: input.estimatedRevenueCents,
      estimateAdjustmentBp: input.estimateAdjustmentBp,
    });
  });

  // ---------------------------------------------------------- Dichiarazioni (F1-06)
  async function returnDto(row: typeof taxReturns.$inferSelect): Promise<TaxReturn> {
    const acts = await db
      .select()
      .from(taxReturnActivities)
      .where(eq(taxReturnActivities.taxReturnId, row.id));
    return {
      taxYear: row.taxYear,
      totalRevenueCents: row.totalRevenueCents,
      contributionsDeductedCents: row.contributionsDeductedCents,
      taxDueCents: row.taxDueCents,
      advancesPaidCents: row.advancesPaidCents,
      contribAdvancesPaidCents: row.contribAdvancesPaidCents,
      substituteRateBp: row.substituteRateBp as 500 | 1500,
      activities: acts.map((a) => ({ atecoCode: a.atecoCode, revenueCents: a.revenueCents })),
      documentId: row.documentId,
    };
  }

  app.get('/tax-returns', async (req) => {
    const user = app.requireUser(req);
    const rows = await db
      .select()
      .from(taxReturns)
      .where(eq(taxReturns.userId, user.id))
      .orderBy(desc(taxReturns.taxYear));
    return Promise.all(rows.map(returnDto));
  });

  app.put('/tax-returns/:year', async (req) => {
    const user = app.requireUser(req);
    const { year } = parse(yearParam, req.params);
    if (year >= currentYear())
      throw badRequest('year_not_closed', 'Si dichiarano solo anni chiusi');
    const input = parse(taxReturnSchema, req.body);
    if (input.activities.length > 0) {
      const sum = input.activities.reduce((s, a) => s + a.revenueCents, 0);
      if (sum !== input.totalRevenueCents) {
        throw badRequest(
          'activities_mismatch',
          'La somma dei ricavi per attività deve essere uguale al totale',
          'activities',
        );
      }
    }
    if (input.documentId) {
      const [doc] = await db
        .select({ id: documents.id })
        .from(documents)
        .where(and(eq(documents.id, input.documentId), eq(documents.userId, user.id)));
      if (!doc) throw badRequest('document_not_found', 'Documento non trovato', 'documentId');
    }
    const values = {
      totalRevenueCents: input.totalRevenueCents,
      contributionsDeductedCents: input.contributionsDeductedCents,
      taxDueCents: input.taxDueCents,
      advancesPaidCents: input.advancesPaidCents,
      contribAdvancesPaidCents: input.contribAdvancesPaidCents,
      substituteRateBp: input.substituteRateBp,
      documentId: input.documentId ?? null,
      updatedAt: new Date(),
    };
    const row = await db.transaction(async (tx) => {
      const [r] = await tx
        .insert(taxReturns)
        .values({ userId: user.id, taxYear: year, ...values })
        .onConflictDoUpdate({ target: [taxReturns.userId, taxReturns.taxYear], set: values })
        .returning();
      await tx.delete(taxReturnActivities).where(eq(taxReturnActivities.taxReturnId, r!.id));
      if (input.activities.length) {
        await tx.insert(taxReturnActivities).values(
          input.activities.map((a) => ({
            taxReturnId: r!.id,
            atecoCode: a.atecoCode,
            revenueCents: a.revenueCents,
          })),
        );
      }
      // L'anno dichiarato non ha più bisogno del totale inserito a mano.
      await tx
        .update(fiscalYears)
        .set({ status: 'dichiarato', updatedAt: new Date() })
        .where(and(eq(fiscalYears.userId, user.id), eq(fiscalYears.year, year)));
      return r!;
    });
    return returnDto(row);
  });

  app.delete('/tax-returns/:year', async (req, reply) => {
    const user = app.requireUser(req);
    const { year } = parse(yearParam, req.params);
    await db
      .delete(taxReturns)
      .where(and(eq(taxReturns.userId, user.id), eq(taxReturns.taxYear, year)));
    reply.code(204);
  });

  // ---------------------------------------------------------- Panoramica (F1-08 – F1-11)
  app.get('/overview', async (req) => {
    const user = app.requireUser(req);
    return buildOverview(db, user.id, now());
  });

  // ---------------------------------------------------------- Scadenze pagate (F1-10)
  const keyParam = z.object({ key: z.string().min(3).max(120) });

  app.put('/deadlines/:key/payment', async (req) => {
    const user = app.requireUser(req);
    const { key } = parse(keyParam, req.params);
    const input = parse(paymentSchema, req.body);
    await db
      .insert(deadlinePayments)
      .values({ userId: user.id, deadlineKey: key, ...input })
      .onConflictDoUpdate({
        target: [deadlinePayments.userId, deadlinePayments.deadlineKey],
        set: input,
      });
    return { key, ...input };
  });

  app.delete('/deadlines/:key/payment', async (req, reply) => {
    const user = app.requireUser(req);
    const { key } = parse(keyParam, req.params);
    await db
      .delete(deadlinePayments)
      .where(and(eq(deadlinePayments.userId, user.id), eq(deadlinePayments.deadlineKey, key)));
    reply.code(204);
  });

  // ---------------------------------------------------------- Accantonamenti (F1-09)
  const monthParam = z.object({ month: z.string().regex(/^\d{4}-\d{2}-01$/, 'Mese non valido') });

  app.put('/savings/:month', async (req) => {
    const user = app.requireUser(req);
    const { month } = parse(monthParam, req.params);
    if (month > isoToday(now()))
      throw badRequest('future_month', 'Non puoi registrare mesi futuri');
    const input = parse(
      savingSchema.extend({ targetCents: z.number().int().min(0).optional() }),
      req.body,
    );
    const values = {
      savedCents: input.savedCents,
      targetCents: input.targetCents ?? 0,
      computedAt: new Date(),
    };
    await db
      .insert(savingPlanMonths)
      .values({ userId: user.id, month, ...values })
      .onConflictDoUpdate({
        target: [savingPlanMonths.userId, savingPlanMonths.month],
        set: values,
      });
    return { month, ...values };
  });

  app.get('/savings', async (req) => {
    const user = app.requireUser(req);
    return db
      .select({
        month: savingPlanMonths.month,
        savedCents: savingPlanMonths.savedCents,
        targetCents: savingPlanMonths.targetCents,
      })
      .from(savingPlanMonths)
      .where(eq(savingPlanMonths.userId, user.id))
      .orderBy(asc(savingPlanMonths.month));
  });
}
