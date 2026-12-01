import { DEFAULT_PARAMETERS, type TaxYearParameters } from '@wallet/tax-engine';
import { asc, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { atecoCodes, taxParameters } from '../db/schema.js';
import { ATECO_SEED } from '../seed/ateco.js';

/** Inserisce parametri predefiniti e codici ATECO se le tabelle sono vuote. */
export async function seedReferenceData(db: Db) {
  const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(taxParameters);
  if (n === 0) {
    await db
      .insert(taxParameters)
      .values(DEFAULT_PARAMETERS.map((p) => ({ year: p.year, validated: p.validated, data: p })));
  }
  const [{ m } = { m: 0 }] = await db.select({ m: sql<number>`count(*)::int` }).from(atecoCodes);
  if (m === 0) {
    const params = DEFAULT_PARAMETERS.at(-1)!;
    const { groupForAteco } = await import('@wallet/tax-engine');
    await db.insert(atecoCodes).values(
      ATECO_SEED.map(([code, description]) => ({
        code,
        description,
        coefficientGroupId: groupForAteco(params, code).id,
      })),
    );
  }
}

export async function loadParameters(db: Db): Promise<TaxYearParameters[]> {
  const rows = await db.select().from(taxParameters).orderBy(asc(taxParameters.year));
  if (rows.length === 0) return DEFAULT_PARAMETERS;
  return rows.map((r) => ({
    ...(r.data as TaxYearParameters),
    year: r.year,
    validated: r.validated,
  }));
}
