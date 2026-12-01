import { z } from 'zod';

/** Funzioni attivabili per piano dal superadmin (F3-01). */
export const FEATURES = [
  {
    key: 'eventi_straordinari',
    description: 'Eventi straordinari (multe, tributi, cartelle) nel piano',
  },
  { key: 'archivio_documenti', description: 'Caricamento e archivio di PDF e foto' },
  { key: 'correzione_stima', description: "Correzione della stima dei ricavi in corso d'anno" },
  { key: 'avvisi_soglie', description: 'Avvisi su soglie e cambio di aliquota' },
  {
    key: 'export_commercialista',
    description: 'Riepilogo annuale in PDF e CSV per il commercialista',
  },
  { key: 'prospetto_f24', description: "Prospetto per compilare l'F24 di ogni scadenza" },
  { key: 'fondo_cinque_anni', description: 'Fondo virtuale dei 5 anni con obiettivo e proiezione' },
] as const;
export type FeatureKey = (typeof FEATURES)[number]['key'];

export interface PlanInfo {
  id: string;
  name: string;
  priceMonthlyCents: number | null;
  priceYearlyCents: number | null;
  trialDays: number;
  active: boolean;
  features: FeatureKey[];
  /** Solo per il superadmin. */
  stripeMonthlyPriceId?: string | null;
  stripeYearlyPriceId?: string | null;
}

export interface Entitlements {
  /** Pagamenti attivi (chiave Stripe configurata). Se false, tutto è sbloccato. */
  billingEnabled: boolean;
  plan: { id: string; name: string } | null;
  status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete' | 'none';
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  features: FeatureKey[];
}

export const checkoutSchema = z.object({
  planId: z.string().min(1).max(40),
  interval: z.enum(['month', 'year']),
});

export const planUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  priceMonthlyCents: z.number().int().min(0).nullable(),
  priceYearlyCents: z.number().int().min(0).nullable(),
  trialDays: z.number().int().min(0).max(365),
  active: z.boolean(),
  stripeMonthlyPriceId: z.string().trim().max(100).nullable(),
  stripeYearlyPriceId: z.string().trim().max(100).nullable(),
});
