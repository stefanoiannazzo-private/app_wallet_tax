/**
 * Parametri fiscali versionati per anno (F1-03).
 *
 * In esercizio i valori arrivano dal database (tabella tax_parameters) e il
 * superadmin li aggiorna senza rilasciare l'app. I valori predefiniti in
 * `defaults.ts` servono a inizializzare il database e ai test.
 * Ogni valore va validato con un commercialista (F0-02) prima dell'uso.
 */

export type SchemeKind = 'gestione_separata' | 'artigiani' | 'commercianti' | 'cassa_professionale';

export interface CoefficientGroup {
  /** Identificativo stabile del gruppo (es. "professionali"). */
  id: string;
  label: string;
  /** Coefficiente di redditività in punti base (78% = 7800). */
  coefficientBp: number;
  /** Prefissi ATECO del gruppo. Vince il prefisso più lungo; nessun prefisso = gruppo residuale. */
  atecoPrefixes: string[];
}

/** Giorno e mese di una scadenza ordinaria. */
export interface MonthDay {
  month: number;
  day: number;
}

export interface TaxYearParameters {
  year: number;
  /** true solo dopo la firma del commercialista sui valori di quell'anno. */
  validated: boolean;
  /** Note libere (fonti, circolari, cosa resta da verificare). */
  notes?: string;

  substituteTax: {
    /** Aliquota agevolata per le nuove attività. */
    startupRateBp: number;
    standardRateBp: number;
    /** Numero di anni (incluso quello di apertura) con l'aliquota agevolata. */
    startupYears: number;
  };

  thresholds: {
    /** Oltre questa soglia di ricavi si esce dal regime l'anno successivo. */
    exitNextYearCents: number;
    /** Oltre questa soglia si esce dal regime nell'anno stesso. */
    exitImmediatelyCents: number;
  };

  advances: {
    /** Sotto questa imposta dell'anno base non si versano acconti. */
    minimumTaxCents: number;
    /** Se l'acconto totale è sotto questa soglia si versa tutto con il secondo acconto. */
    singlePaymentBelowCents: number;
    /** Quota del primo acconto sul totale. */
    firstShareBp: number;
  };

  contributions: {
    gestioneSeparata: {
      rateBp: number;
      ceilingCents: number;
      /** Quota degli acconti sul contributo dell'anno base (es. 80%). */
      advanceTotalBp: number;
    };
    /** Artigiani e commercianti (IVS). */
    ivs: {
      artigianiRateBp: number;
      commerciantiRateBp: number;
      /** Reddito minimale su cui si pagano i contributi fissi. */
      minimumIncomeCents: number;
      /** Importo annuo fisso aggiuntivo (es. contributo maternità). */
      fixedExtraCents: number;
      /** Oltre questo reddito l'aliquota aumenta di `extraRateBp`. */
      extraRateThresholdCents: number;
      extraRateBp: number;
      ceilingCents: number;
      /** Riduzione per i forfettari che la richiedono (35% = 3500). */
      forfettarioReductionBp: number;
      /** Quota degli acconti sul contributo eccedente dell'anno base. */
      advanceTotalBp: number;
      /** Scadenze delle quattro rate dei contributi fissi; l'ultima cade nell'anno successivo. */
      fixedInstallments: [MonthDay, MonthDay, MonthDay, MonthDay];
    };
  };

  dueDates: {
    /** Saldo dell'anno precedente e primo acconto. */
    balanceAndFirstAdvance: MonthDay;
    secondAdvance: MonthDay;
  };

  coefficientGroups: CoefficientGroup[];
}

/** Trova il gruppo di coefficiente per un codice ATECO (prefisso più lungo). */
export function groupForAteco(params: TaxYearParameters, atecoCode: string): CoefficientGroup {
  const code = atecoCode.trim();
  let best: CoefficientGroup | undefined;
  let bestLen = -1;
  for (const g of params.coefficientGroups) {
    if (g.atecoPrefixes.length === 0 && bestLen < 0) {
      best = g;
      bestLen = 0;
    }
    for (const p of g.atecoPrefixes) {
      if (code.startsWith(p) && p.length > bestLen) {
        best = g;
        bestLen = p.length;
      }
    }
  }
  if (!best) throw new Error(`Nessun gruppo di coefficiente per ATECO ${atecoCode}`);
  return best;
}

/** Parametri dell'anno richiesto, o dell'ultimo anno disponibile precedente. */
export function paramsForYear(all: readonly TaxYearParameters[], year: number): TaxYearParameters {
  const sorted = [...all].sort((a, b) => b.year - a.year);
  const found = sorted.find((p) => p.year <= year) ?? sorted.at(-1);
  if (!found) throw new Error('Nessun parametro fiscale configurato');
  return found;
}
