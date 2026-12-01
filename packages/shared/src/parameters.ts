import { z } from 'zod';

const bp = z.number().int().min(0).max(10000);
const cents = z.number().int().min(0);
const monthDay = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});

/** Validazione dei parametri fiscali modificati dal superadmin (F1-03). */
export const taxYearParametersSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  validated: z.boolean(),
  notes: z.string().max(4000).optional(),
  substituteTax: z.object({
    startupRateBp: bp,
    standardRateBp: bp,
    startupYears: z.number().int().min(0).max(10),
  }),
  thresholds: z.object({ exitNextYearCents: cents, exitImmediatelyCents: cents }),
  advances: z.object({ minimumTaxCents: cents, singlePaymentBelowCents: cents, firstShareBp: bp }),
  contributions: z.object({
    gestioneSeparata: z.object({ rateBp: bp, ceilingCents: cents, advanceTotalBp: bp }),
    ivs: z.object({
      artigianiRateBp: bp,
      commerciantiRateBp: bp,
      minimumIncomeCents: cents,
      fixedExtraCents: cents,
      extraRateThresholdCents: cents,
      extraRateBp: bp,
      ceilingCents: cents,
      forfettarioReductionBp: bp,
      advanceTotalBp: bp,
      fixedInstallments: z.tuple([monthDay, monthDay, monthDay, monthDay]),
    }),
  }),
  dueDates: z.object({ balanceAndFirstAdvance: monthDay, secondAdvance: monthDay }),
  coefficientGroups: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        label: z.string().min(1).max(200),
        coefficientBp: bp,
        atecoPrefixes: z.array(z.string().regex(/^\d{2}(\.\d{1,2}){0,2}$/)),
      }),
    )
    .min(1)
    .refine(
      (g) => g.some((x) => x.atecoPrefixes.length === 0),
      'Serve un gruppo residuale senza prefissi',
    ),
});
