import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import * as s from '../db/schema.js';
import { badRequest } from '../lib/errors.js';
import { verifyPassword } from '../lib/password.js';
import type { FileStorage } from '../lib/storage.js';
import { parse } from '../lib/validate.js';

/** Gestione account e GDPR (F1-02): export dei dati e cancellazione. */
export default async function accountRoutes(
  app: FastifyInstance,
  opts: { db: Db; storage: FileStorage },
) {
  const { db, storage } = opts;

  app.get(
    '/account/export',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = app.requireUser(req);
      const uid = user.id;
      const [account] = await db
        .select({
          email: s.users.email,
          createdAt: s.users.createdAt,
          emailVerifiedAt: s.users.emailVerifiedAt,
          role: s.users.role,
        })
        .from(s.users)
        .where(eq(s.users.id, uid));
      const returns = await db.select().from(s.taxReturns).where(eq(s.taxReturns.userId, uid));
      const returnActs: (typeof s.taxReturnActivities.$inferSelect)[] = [];
      for (const r of returns) {
        returnActs.push(
          ...(await db
            .select()
            .from(s.taxReturnActivities)
            .where(eq(s.taxReturnActivities.taxReturnId, r.id))),
        );
      }
      const data = {
        exportedAt: new Date().toISOString(),
        account,
        fiscalProfile:
          (await db.select().from(s.fiscalProfiles).where(eq(s.fiscalProfiles.userId, uid)))[0] ??
          null,
        activities: await db
          .select()
          .from(s.profileActivities)
          .where(eq(s.profileActivities.userId, uid)),
        fiscalYears: await db.select().from(s.fiscalYears).where(eq(s.fiscalYears.userId, uid)),
        taxReturns: returns.map((r) => ({
          ...r,
          activities: returnActs.filter((a) => a.taxReturnId === r.id),
        })),
        extraordinaryEvents: await db
          .select()
          .from(s.extraordinaryEvents)
          .where(eq(s.extraordinaryEvents.userId, uid)),
        deadlinePayments: await db
          .select()
          .from(s.deadlinePayments)
          .where(eq(s.deadlinePayments.userId, uid)),
        savings: await db
          .select()
          .from(s.savingPlanMonths)
          .where(eq(s.savingPlanMonths.userId, uid)),
        documents: (await db.select().from(s.documents).where(eq(s.documents.userId, uid))).map(
          (d) => ({ ...d, storageKey: undefined }),
        ),
        fund: {
          settings:
            (await db.select().from(s.fundSettings).where(eq(s.fundSettings.userId, uid)))[0] ??
            null,
          movements: await db.select().from(s.fundMovements).where(eq(s.fundMovements.userId, uid)),
        },
        notificationSettings:
          (
            await db
              .select()
              .from(s.notificationSettings)
              .where(eq(s.notificationSettings.userId, uid))
          )[0] ?? null,
        subscription:
          (await db.select().from(s.subscriptions).where(eq(s.subscriptions.userId, uid)))[0] ??
          null,
      };
      reply
        .header('content-type', 'application/json; charset=utf-8')
        .header('content-disposition', 'attachment; filename="wallet-tax-dati.json"')
        .header('cache-control', 'no-store');
      return JSON.stringify(data, null, 2);
    },
  );

  app.delete(
    '/account',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = app.requireUser(req);
      const { password } = parse(
        z.object({ password: z.string().min(1, 'Inserisci la password').max(200) }),
        req.body,
      );
      const [row] = await db
        .select({ hash: s.users.passwordHash })
        .from(s.users)
        .where(eq(s.users.id, user.id));
      if (!row?.hash || !(await verifyPassword(password, row.hash))) {
        throw badRequest('wrong_password', 'Password non corretta', 'password');
      }
      const docs = await db
        .select({ key: s.documents.storageKey })
        .from(s.documents)
        .where(eq(s.documents.userId, user.id));
      for (const d of docs) await storage.delete(d.key);
      // La cancellazione a cascata rimuove profilo, anni, eventi, versamenti, sessioni e documenti.
      await db.delete(s.users).where(eq(s.users.id, user.id));
      reply.clearCookie('wt_session', { path: '/' });
      reply.code(204);
    },
  );
}
