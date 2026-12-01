import type { Deadline, ProjectionAlert, SchemeKind, YearResult } from '@wallet/tax-engine';
import { z } from 'zod';

const cents = z.number().int('Importo non valido').min(0, 'Importo non valido').max(100_000_000_00);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data non valida');

export const atecoCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{2}(\.\d{1,2}){0,2}$/, 'Codice ATECO non valido (es. 74.10.29)');

export const schemeSchema = z.enum([
  'gestione_separata',
  'artigiani',
  'commercianti',
  'cassa_professionale',
]);

export const profileSchema = z
  .object({
    vatOpenedOn: isoDate,
    scheme: schemeSchema,
    reduction35: z.boolean().default(false),
    startupRate: z.boolean().default(false),
    advanceMethod: z.enum(['storico', 'previsionale']).default('storico'),
    cassaRateBp: z.number().int().min(0).max(5000).nullable().optional(),
    cassaMinimumCents: cents.nullable().optional(),
    activities: z
      .array(z.object({ atecoCode: atecoCodeSchema, shareBp: z.number().int().min(1).max(10000) }))
      .min(1, "Indica almeno un'attività")
      .max(5, 'Al massimo 5 attività'),
  })
  .refine((p) => p.activities.reduce((s, a) => s + a.shareBp, 0) === 10000, {
    message: 'Le percentuali delle attività devono sommare al 100%',
    path: ['activities'],
  })
  .refine((p) => new Set(p.activities.map((a) => a.atecoCode)).size === p.activities.length, {
    message: 'Lo stesso codice ATECO compare due volte',
    path: ['activities'],
  })
  .refine((p) => p.scheme !== 'cassa_professionale' || p.cassaRateBp != null, {
    message: "Indica l'aliquota della tua cassa",
    path: ['cassaRateBp'],
  });
export type ProfileInput = z.input<typeof profileSchema>;

export interface Profile {
  vatOpenedOn: string;
  scheme: SchemeKind;
  reduction35: boolean;
  startupRate: boolean;
  advanceMethod: 'storico' | 'previsionale';
  cassaRateBp: number | null;
  cassaMinimumCents: number | null;
  activities: { atecoCode: string; shareBp: number; groupLabel: string; coefficientBp: number }[];
  paymentDetails: PaymentDetails;
}

/** Dati anagrafici che servono solo per il prospetto F24 (F5-02). Tutti facoltativi. */
export const paymentDetailsSchema = z.object({
  taxCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z0-9]{16}|\d{11})$/, 'Codice fiscale non valido')
    .nullable(),
  inpsOfficeCode: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Il codice sede INPS ha 4 cifre')
    .nullable(),
  inpsPosition: z.string().trim().max(20, 'Posizione INPS troppo lunga').nullable(),
});
export type PaymentDetails = z.output<typeof paymentDetailsSchema>;

/** Anno chiuso non ancora dichiarato: totale ricavi inserito a mano (+ dati facoltativi). */
export const closedYearSchema = z.object({
  revenueCents: cents,
  contributionsPaidCents: cents.nullable().optional(),
  taxAdvancesPaidCents: cents.nullable().optional(),
  contribAdvancesPaidCents: cents.nullable().optional(),
});

/** Stima dell'anno in corso e correzione in percentuale. */
export const estimateSchema = z.object({
  estimatedRevenueCents: cents.nullable(),
  estimateAdjustmentBp: z.number().int().min(-9000).max(50000),
});

/** Dati del quadro LM della dichiarazione (F1-06). */
export const taxReturnSchema = z.object({
  totalRevenueCents: cents,
  contributionsDeductedCents: cents,
  taxDueCents: cents,
  advancesPaidCents: cents,
  contribAdvancesPaidCents: cents.default(0),
  substituteRateBp: z.union([z.literal(500), z.literal(1500)]),
  activities: z
    .array(z.object({ atecoCode: atecoCodeSchema, revenueCents: cents }))
    .max(5)
    .default([]),
  documentId: z.uuid().nullable().optional(),
});
export type TaxReturnInput = z.input<typeof taxReturnSchema>;

export interface TaxReturn extends z.output<typeof taxReturnSchema> {
  taxYear: number;
}

export const paymentSchema = z.object({ paidOn: isoDate, amountCents: cents });
export const savingSchema = z.object({ savedCents: cents });

/** `precedente`: scaduta prima della registrazione, si presume pagata fuori dall'app. */
export type DeadlineStatus = 'pagata' | 'scaduta' | 'da_pagare' | 'precedente';

export interface OverviewDeadline extends Deadline {
  status: DeadlineStatus;
  payment: { paidOn: string; amountCents: number } | null;
}

export interface Overview {
  today: string;
  currentYear: number;
  previousYear: number;
  /** Da dove arrivano i dati dell'anno chiuso. */
  previousYearSource: 'dichiarazione' | 'manuale';
  estimate: {
    baseRevenueCents: number;
    adjustmentBp: number;
    revenueCents: number;
    isCustom: boolean;
  };
  results: Record<number, YearResult & { estimated: boolean }>;
  deadlines: OverviewDeadline[];
  plan: {
    currentMonthlyCents: number;
    months: {
      month: string;
      targetCents: number;
      savedCents: number | null;
      deadlineKeys: string[];
    }[];
    totalDueCents: number;
    remainingCents: number;
  };
  savings: { savedTotalCents: number; paidTotalCents: number; balanceCents: number };
  accruedCurrentYearCents: number;
  alerts: ProjectionAlert[];
  thresholds: { exitNextYearCents: number; exitImmediatelyCents: number };
  parametersValidated: boolean;
}

/** Cosa manca per poter calcolare. */
export interface OverviewMissing {
  missing: 'profile' | 'previous_year';
  previousYear: number;
}

// ---------------------------------------------------------- Eventi straordinari (F2)

export const eventCategorySchema = z.enum(['multa', 'tributo', 'cartella', 'altro']);

export const eventSchema = z.object({
  category: eventCategorySchema,
  description: z.string().trim().min(2, "Descrivi l'evento").max(200),
  amountCents: cents.refine((v) => v > 0, 'Importo non valido'),
  dueOn: isoDate,
  installments: z.number().int().min(1).max(120).default(1),
  documentId: z.uuid().nullable().optional(),
});
export type EventInput = z.input<typeof eventSchema>;

export interface ExtraordinaryEvent extends z.output<typeof eventSchema> {
  id: string;
  createdAt: string;
  document: DocumentInfo | null;
}

export interface DocumentInfo {
  id: string;
  kind: 'dichiarazione' | 'evento' | 'altro';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

// ---------------------------------------------------------- Fondo dei 5 anni (F4)

export const fundMovementSchema = z.object({
  on: isoDate,
  kind: z.enum(['versamento', 'prelievo']),
  amountCents: cents.refine((v) => v > 0, 'Importo non valido'),
  note: z.string().trim().max(200).nullable().optional(),
});
export type FundMovementInput = z.input<typeof fundMovementSchema>;

/** Obiettivo e quota li sceglie l'utente (decisione del 1/12); null = valore suggerito. */
export const fundSettingsSchema = z.object({
  targetCents: cents.refine((v) => v > 0, 'Indica un obiettivo').nullable(),
  monthlyCents: cents.nullable(),
});
export type FundSettingsInput = z.input<typeof fundSettingsSchema>;

export interface FundMovement {
  id: string;
  on: string;
  kind: 'versamento' | 'prelievo';
  amountCents: number;
  note: string | null;
}

export interface Fund {
  active: boolean;
  startedOn: string | null;
  /** Da dove arriva l'obiettivo: imposta e contributi stimati dell'anno in corso. */
  targetSource: { year: number; taxCents: number; contributionsCents: number } | null;
  status: import('@wallet/tax-engine').FundStatus | null;
  /** Suggerimenti: un anno di imposta e contributi stimati, diviso 60 mesi. */
  suggestedTargetCents: number | null;
  suggestedMonthlyCents: number | null;
  /** Scelte dell'utente (null = usa il suggerimento). */
  targetOverrideCents: number | null;
  monthlyOverrideCents: number | null;
  /** Versato nel mese corrente. */
  thisMonthCents: number;
  movements: FundMovement[];
}
