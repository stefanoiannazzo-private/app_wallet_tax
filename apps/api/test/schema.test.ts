import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '../src/db/schema.js';

const client = new PGlite();
const db = drizzle(client, { schema: s });

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)),
  });
});
afterAll(() => client.close());

/** Postgres riporta il nome del vincolo violato nella causa dell'errore. */
async function rejectsWith(promise: Promise<unknown>, constraint: string) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).not.toBeNull();
  const cause = (err as { cause?: { message?: string } }).cause;
  expect(String(cause?.message ?? err)).toContain(constraint);
}

describe('schema del database', () => {
  it('applica la migrazione iniziale e salva un profilo con più ATECO', async () => {
    const [user] = await db.insert(s.users).values({ email: 'Mario@Example.it' }).returning();
    await db.insert(s.atecoCodes).values([
      { code: '62.01.00', description: 'Produzione di software', coefficientGroupId: 'prof' },
      { code: '47.91.10', description: 'Commercio online', coefficientGroupId: 'commercio' },
    ]);
    await db.insert(s.fiscalProfiles).values({
      userId: user!.id,
      vatOpenedOn: '2024-03-01',
      scheme: 'gestione_separata',
    });
    await db.insert(s.profileActivities).values([
      { userId: user!.id, atecoCode: '62.01.00', revenueShareBp: 7000 },
      { userId: user!.id, atecoCode: '47.91.10', revenueShareBp: 3000 },
    ]);
    const acts = await db.select().from(s.profileActivities);
    expect(acts.reduce((a, r) => a + r.revenueShareBp, 0)).toBe(10000);
  });

  it("rifiuta un'email già registrata con maiuscole diverse", async () => {
    await rejectsWith(
      db.insert(s.users).values({ email: 'mario@example.it' }),
      'users_email_unique',
    );
  });

  it('impone il primo giorno del mese nel piano di accantonamento', async () => {
    const [user] = await db.select().from(s.users);
    await db
      .insert(s.savingPlanMonths)
      .values({ userId: user!.id, month: '2027-01-01', targetCents: 41667 });
    await rejectsWith(
      db
        .insert(s.savingPlanMonths)
        .values({ userId: user!.id, month: '2027-02-15', targetCents: 1 }),
      'saving_month_first_day',
    );
  });

  it('registra un solo versamento per scadenza', async () => {
    const [user] = await db.select().from(s.users);
    const row = {
      userId: user!.id,
      deadlineKey: '2027:giugno',
      paidOn: '2027-06-28',
      amountCents: 120_000,
    };
    await db.insert(s.deadlinePayments).values(row);
    await rejectsWith(
      db.insert(s.deadlinePayments).values(row),
      'deadline_payments_user_id_deadline_key_pk',
    );
  });

  it('gestisce le funzioni per piano', async () => {
    await db.insert(s.plans).values([
      { id: 'base', name: 'Base' },
      { id: 'premium', name: 'Premium' },
    ]);
    await db.insert(s.features).values({ key: 'eventi_straordinari', description: 'Eventi' });
    await db.insert(s.planFeatures).values([
      { planId: 'base', featureKey: 'eventi_straordinari', enabled: false },
      { planId: 'premium', featureKey: 'eventi_straordinari' },
    ]);
    const rows = await db.select().from(s.planFeatures);
    expect(rows.map((r) => [r.planId, r.enabled]).sort()).toEqual([
      ['base', false],
      ['premium', true],
    ]);
  });

  it('cancella a cascata i dati di un utente (GDPR)', async () => {
    const [user] = await db.select().from(s.users);
    await db.delete(s.users);
    expect(await db.select().from(s.profileActivities)).toHaveLength(0);
    expect(await db.select().from(s.deadlinePayments)).toHaveLength(0);
    expect(user).toBeDefined();
  });
});
