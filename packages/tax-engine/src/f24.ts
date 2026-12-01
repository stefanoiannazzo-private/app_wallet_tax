import type { Cents } from './money.js';
import type { SchemeKind } from './parameters.js';
import type { Deadline, DeadlineComponent } from './projection.js';

/**
 * Prospetto per compilare l'F24 (F5-02).
 *
 * Codici e causali da far confermare al commercialista insieme agli altri parametri (F0-02):
 * - imposta sostitutiva forfettari: 1790 primo acconto, 1791 secondo acconto o acconto unico,
 *   1792 saldo (sezione Erario);
 * - Gestione Separata professionisti: causale PXX, matricola = codice fiscale (sezione INPS);
 * - artigiani: AF contributi fissi, APR eccedenza sul minimale;
 * - commercianti: CF contributi fissi, CPR eccedenza sul minimale.
 * Le casse professionali e gli eventi straordinari non passano dall'F24 di norma: restano fuori.
 */

export interface F24ErarioLine {
  code: string;
  description: string;
  /** Anno di riferimento del tributo. */
  referenceYear: number;
  amountCents: Cents;
}

export interface F24InpsLine {
  causale: string;
  description: string;
  /** Periodo di riferimento nel formato MM/AAAA. */
  periodFrom: string;
  periodTo: string;
  /** Per la Gestione Separata la matricola è il codice fiscale; per IVS la posizione INPS. */
  registration: 'codice_fiscale' | 'posizione_inps';
  amountCents: Cents;
}

export interface F24OtherLine {
  label: string;
  amountCents: Cents;
  reason: string;
}

export interface F24Draft {
  erario: F24ErarioLine[];
  inps: F24InpsLine[];
  /** Importi della scadenza che non si pagano con l'F24. */
  other: F24OtherLine[];
  /** Totale da versare con l'F24 (Erario + INPS). */
  totalCents: Cents;
}

const TAX_CODES: Partial<Record<DeadlineComponent['kind'], string>> = {
  primo_acconto_imposta: '1790',
  secondo_acconto_imposta: '1791',
  saldo_imposta: '1792',
};

const pad = (n: number) => String(n).padStart(2, '0');
const period = (month: number, year: number) => `${pad(month)}/${year}`;

/** Trimestre della rata dei contributi fissi, dalla chiave `AAAA:fissi:N`. */
function fixedQuarter(key: string): number {
  const n = Number(key.split(':')[2]);
  return n >= 1 && n <= 4 ? n : 1;
}

export function f24ForDeadline(deadline: Deadline, scheme: SchemeKind): F24Draft {
  const erario: F24ErarioLine[] = [];
  const inps: F24InpsLine[] = [];
  const other: F24OtherLine[] = [];

  for (const c of deadline.components) {
    if (c.amountCents <= 0) continue;
    const taxCode = TAX_CODES[c.kind];
    if (taxCode) {
      erario.push({
        code: taxCode,
        description: c.label,
        referenceYear: c.taxYear,
        amountCents: c.amountCents,
      });
      continue;
    }
    if (c.kind === 'evento_straordinario') {
      other.push({
        label: c.label,
        amountCents: c.amountCents,
        reason: "Si paga con l'avviso ricevuto (di solito pagoPA), non con questo F24.",
      });
      continue;
    }
    if (scheme === 'cassa_professionale') {
      other.push({
        label: c.label,
        amountCents: c.amountCents,
        reason: 'Si versa con le modalità indicate dalla tua cassa.',
      });
      continue;
    }
    if (c.kind === 'contributi_fissi') {
      const q = fixedQuarter(deadline.key);
      inps.push({
        causale: scheme === 'commercianti' ? 'CF' : 'AF',
        description: c.label,
        periodFrom: period(q * 3 - 2, c.taxYear),
        periodTo: period(q * 3, c.taxYear),
        registration: 'posizione_inps',
        amountCents: c.amountCents,
      });
      continue;
    }
    // Saldo e acconti dei contributi in percentuale.
    const causale =
      scheme === 'gestione_separata' ? 'PXX' : scheme === 'commercianti' ? 'CPR' : 'APR';
    inps.push({
      causale,
      description: c.label,
      periodFrom: period(1, c.taxYear),
      periodTo: period(12, c.taxYear),
      registration: scheme === 'gestione_separata' ? 'codice_fiscale' : 'posizione_inps',
      amountCents: c.amountCents,
    });
  }

  const totalCents = [...erario, ...inps].reduce((s, l) => s + l.amountCents, 0) as Cents;
  return { erario, inps, other, totalCents };
}
