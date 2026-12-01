import type { Overview, OverviewDeadline, Profile } from '@wallet/shared';

/** Riepilogo di un anno per il commercialista (F5-01). */
export interface YearReport {
  year: number;
  estimated: boolean;
  revenueCents: number;
  activities: {
    atecoCode: string;
    revenueCents: number;
    coefficientBp: number;
    grossIncomeCents: number;
  }[];
  grossIncomeCents: number;
  contributionsDeductedCents: number;
  taxableIncomeCents: number;
  taxRateBp: number;
  taxCents: number;
  fixedContributionsCents: number;
  variableContributionsCents: number;
  /** Scadenze con data nell'anno solare, con lo stato del versamento. */
  payments: OverviewDeadline[];
  dueInYearCents: number;
  paidInYearCents: number;
}

export function availableYears(o: Overview): number[] {
  return Object.keys(o.results)
    .map(Number)
    .sort((a, b) => b - a);
}

export function buildYearReport(o: Overview, year: number): YearReport | null {
  const r = o.results[year];
  if (!r) return null;
  const payments = o.deadlines.filter((d) => d.date.startsWith(`${year}-`));
  return {
    year,
    estimated: r.estimated,
    revenueCents: r.revenueCents,
    activities: r.activities.map((a) => ({
      atecoCode: a.atecoCode,
      revenueCents: a.revenueCents,
      coefficientBp: a.coefficientBp,
      grossIncomeCents: a.incomeCents,
    })),
    grossIncomeCents: r.grossIncomeCents,
    contributionsDeductedCents: r.contributionsDeductedCents,
    taxableIncomeCents: r.taxableIncomeCents,
    taxRateBp: r.taxRateBp,
    taxCents: r.taxCents,
    fixedContributionsCents: r.contributions.fixedCents,
    variableContributionsCents: r.contributions.variableCents,
    payments,
    dueInYearCents: payments.reduce((s, d) => s + d.amountCents, 0),
    paidInYearCents: payments.reduce((s, d) => s + (d.payment?.amountCents ?? 0), 0),
  };
}

const SCHEME: Record<Profile['scheme'], string> = {
  gestione_separata: 'INPS Gestione Separata',
  artigiani: 'INPS Artigiani',
  commercianti: 'INPS Commercianti',
  cassa_professionale: 'Cassa professionale',
};
export const schemeLabel = (s: Profile['scheme']) => SCHEME[s];

const STATUS: Record<OverviewDeadline['status'], string> = {
  pagata: 'pagata',
  da_pagare: 'da pagare',
  scaduta: 'non registrata',
  precedente: "precedente all'iscrizione",
};

/** Importo in euro per Excel italiano: "1234,56". */
const eur = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
const pct = (bp: number) => (bp / 100).toFixed(2).replace('.', ',');

function cell(v: string | number): string {
  let s = String(v);
  // Formula injection: in Excel un testo che inizia con = + - @ verrebbe eseguito come formula.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV con separatore ";" e virgola decimale, come lo apre Excel in italiano.
 * Tre blocchi: dati dell'anno, attività, versamenti.
 */
export function reportCsv(rep: YearReport, profile: Profile): string {
  const rows: (string | number)[][] = [
    ['Riepilogo anno', rep.year],
    ['Dati', rep.estimated ? 'stima' : 'consuntivo'],
    ['Regime', 'Forfettario'],
    ['Previdenza', SCHEME[profile.scheme]],
    [],
    ['Voce', 'Importo (EUR)'],
    ['Ricavi', eur(rep.revenueCents)],
    ['Reddito lordo (ricavi x coefficiente)', eur(rep.grossIncomeCents)],
    ["Contributi dedotti (versati nell'anno)", eur(rep.contributionsDeductedCents)],
    ['Reddito imponibile', eur(rep.taxableIncomeCents)],
    ['Aliquota imposta sostitutiva (%)', pct(rep.taxRateBp)],
    ['Imposta sostitutiva', eur(rep.taxCents)],
    ['Contributi fissi', eur(rep.fixedContributionsCents)],
    ['Contributi in percentuale', eur(rep.variableContributionsCents)],
    [],
    ['Codice ATECO', 'Ricavi (EUR)', 'Coefficiente (%)', 'Reddito lordo (EUR)'],
    ...rep.activities.map((a) => [
      a.atecoCode,
      eur(a.revenueCents),
      pct(a.coefficientBp),
      eur(a.grossIncomeCents),
    ]),
    [],
    ['Scadenza', 'Descrizione', 'Dovuto (EUR)', 'Stato', 'Data versamento', 'Versato (EUR)'],
    ...rep.payments.flatMap((d) => [
      [
        d.date,
        d.label,
        eur(d.amountCents),
        STATUS[d.status],
        d.payment?.paidOn ?? '',
        d.payment ? eur(d.payment.amountCents) : '',
      ],
      ...d.components.map((c) => ['', `  ${c.label}`, eur(c.amountCents), '', '', '']),
    ]),
    ['Totale', '', eur(rep.dueInYearCents), '', '', eur(rep.paidInYearCents)],
  ];
  // BOM: Excel riconosce l'UTF-8 e le lettere accentate.
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

export function downloadText(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
