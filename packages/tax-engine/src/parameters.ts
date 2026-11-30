/**
 * Struttura dei parametri fiscali versionati per anno (F1-03).
 *
 * I valori NON vivono nel codice: il backend li carica dal database e il
 * superadmin li aggiorna senza rilasciare l'app. Qui ci sono solo i tipi.
 * Ogni regola va validata con un commercialista (F0-02) prima dell'uso.
 */

export type SocialSecurityScheme =
  | { kind: 'gestione_separata' }
  | { kind: 'artigiani'; reduction35: boolean }
  | { kind: 'commercianti'; reduction35: boolean }
  | { kind: 'cassa_professionale'; cassaCode: string };

export interface CoefficientGroup {
  /** Identificativo del gruppo di attività (es. "professioni-tecniche"). */
  id: string;
  label: string;
  /** Coefficiente di redditività in punti base (78% = 7800). */
  coefficientBp: number;
  /** Prefissi ATECO che ricadono nel gruppo. */
  atecoPrefixes: string[];
}

export interface DueDateRule {
  kind: 'saldo_e_primo_acconto' | 'secondo_acconto' | 'contributi_fissi';
  /** Mese (1-12) e giorno della scadenza ordinaria. */
  month: number;
  day: number;
}

export interface TaxYearParameters {
  year: number;
  /** true solo dopo la firma del commercialista sui valori di quell'anno. */
  validated: boolean;
  substituteTax: {
    /** Aliquota agevolata per le nuove attività, in punti base. */
    startupRateBp: number;
    standardRateBp: number;
    /** Anni di applicazione dell'aliquota agevolata. */
    startupYears: number;
  };
  thresholds: {
    /** Oltre questa soglia si esce dal regime l'anno successivo (centesimi). */
    exitNextYearCents: number;
    /** Oltre questa soglia si esce subito (centesimi). */
    exitImmediatelyCents: number;
  };
  coefficientGroups: CoefficientGroup[];
  dueDates: DueDateRule[];
}
