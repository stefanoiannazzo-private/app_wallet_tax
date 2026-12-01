import { FEATURES, planUpdateSchema, taxYearParametersSchema } from '@wallet/shared';
import { groupForAteco, paramsForYear } from '@wallet/tax-engine';
import { asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import {
  atecoCodes,
  fiscalProfiles,
  planFeatures,
  plans,
  subscriptions,
  taxParameters,
  users,
  waitlist,
} from '../db/schema.js';
import { badRequest, notFound } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { loadParameters } from '../services/parameters.js';
import { listPlans } from './billing.js';

/** Pannello superadmin: piani e funzioni (F3-01), parametri fiscali (F1-03), catalogo ATECO (F1-04). */
export default async function adminRoutes(app: FastifyInstance, opts: { db: Db }) {
  const { db } = opts;
  app.addHook('onRequest', async (req) => {
    app.requireAdmin(req);
  });

  /** Lista d'attesa in CSV (F3-07). */
  app.get('/admin/waitlist.csv', async (_req, reply) => {
    const rows = await db.select().from(waitlist).orderBy(asc(waitlist.createdAt));
    const csv = [
      'email;fonte;data',
      ...rows.map(
        (r) =>
          `${r.email};${(r.source ?? '').replace(/[;\r\n]/g, ' ')};${r.createdAt.toISOString()}`,
      ),
    ].join('\r\n');
    reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', 'attachment; filename="lista-attesa.csv"');
    return csv;
  });

  app.get('/admin/stats', async () => {
    const [u] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
    const [p] = await db.select({ n: sql<number>`count(*)::int` }).from(fiscalProfiles);
    const subs = await db
      .select({
        status: subscriptions.status,
        planId: subscriptions.planId,
        n: sql<number>`count(*)::int`,
      })
      .from(subscriptions)
      .groupBy(subscriptions.status, subscriptions.planId);
    const [w] = await db.select({ n: sql<number>`count(*)::int` }).from(waitlist);
    return { users: u?.n ?? 0, profiles: p?.n ?? 0, subscriptions: subs, waitlist: w?.n ?? 0 };
  });

  // ---------------------------------------------------------- Piani e funzioni
  app.get('/admin/plans', async () => ({ plans: await listPlans(db, true), features: FEATURES }));

  app.put('/admin/plans/:id', async (req) => {
    const { id } = parse(z.object({ id: z.string() }), req.params);
    const input = parse(planUpdateSchema, req.body);
    const [row] = await db.update(plans).set(input).where(eq(plans.id, id)).returning();
    if (!row) throw notFound('Piano non trovato');
    return (await listPlans(db, true)).find((p) => p.id === id);
  });

  app.put('/admin/plans/:id/features/:key', async (req) => {
    const { id, key } = parse(z.object({ id: z.string(), key: z.string() }), req.params);
    const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
    if (!FEATURES.some((f) => f.key === key)) throw notFound('Funzione non trovata');
    await db
      .insert(planFeatures)
      .values({ planId: id, featureKey: key, enabled })
      .onConflictDoUpdate({
        target: [planFeatures.planId, planFeatures.featureKey],
        set: { enabled, updatedAt: new Date() },
      });
    return { planId: id, featureKey: key, enabled };
  });

  // ---------------------------------------------------------- Parametri fiscali
  app.get('/admin/parameters', async () => loadParameters(db));

  app.put('/admin/parameters/:year', async (req) => {
    const user = app.requireAdmin(req);
    const { year } = parse(
      z.object({ year: z.coerce.number().int().min(2000).max(2100) }),
      req.params,
    );
    const data = parse(taxYearParametersSchema, req.body);
    if (data.year !== year) throw badRequest('year_mismatch', "L'anno nel corpo non corrisponde");
    const values = { validated: data.validated, data, updatedBy: user.id, updatedAt: new Date() };
    await db
      .insert(taxParameters)
      .values({ year, ...values })
      .onConflictDoUpdate({ target: taxParameters.year, set: values });
    return data;
  });

  // ---------------------------------------------------------- Catalogo ATECO
  /** Import CSV "codice;descrizione" (es. dal file ISTAT ATECO 2025). */
  app.post('/admin/ateco/import', async (req) => {
    const { csv } = parse(z.object({ csv: z.string().min(1).max(5_000_000) }), req.body);
    const params = paramsForYear(await loadParameters(db), new Date().getFullYear());
    const rows: { code: string; description: string; coefficientGroupId: string }[] = [];
    for (const line of csv.split(/\r?\n/)) {
      const [rawCode, ...rest] = line.split(/[;\t]/);
      const code = rawCode?.trim().replace(/^"|"$/g, '');
      const description = rest.join(' ').trim().replace(/^"|"$/g, '');
      if (!code || !description || !/^\d{2}(\.\d{1,2}){0,2}$/.test(code)) continue;
      rows.push({ code, description, coefficientGroupId: groupForAteco(params, code).id });
    }
    if (rows.length === 0)
      throw badRequest('empty_csv', 'Nessuna riga valida: formato atteso "codice;descrizione"');
    for (let i = 0; i < rows.length; i += 500) {
      await db
        .insert(atecoCodes)
        .values(rows.slice(i, i + 500))
        .onConflictDoUpdate({
          target: atecoCodes.code,
          set: {
            description: sql`excluded.description`,
            coefficientGroupId: sql`excluded.coefficient_group_id`,
          },
        });
    }
    const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(atecoCodes);
    return { imported: rows.length, total: n };
  });

  app.get('/admin/ateco', async () =>
    db.select().from(atecoCodes).orderBy(asc(atecoCodes.code)).limit(50),
  );
}
