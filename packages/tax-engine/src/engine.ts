import { allocateByWeights, applyBasisPoints, cents, type Cents } from './money.js';
import {
  groupForAteco,
  paramsForYear,
  type SchemeKind,
  type TaxYearParameters,
} from './parameters.js';

/**
 * Motore di calcolo del regime forfettario (F1-07).
 *
 * ATTENZIONE: regole scritte a partire dal backlog e NON ancora validate da un
 * commercialista (F0-02). Ogni semplificazione è segnalata con "SEMPLIFICAZIONE".
 */

export interface ActivityShare {
  atecoCode: string;
  /** Quota dei ricavi in punti base; la somma delle attività è 10000. */
  shareBp: number;
}

export interface FiscalProfile {
  scheme: SchemeKind;
  /** Riduzione contributiva per artigiani e commercianti forfettari. */
  reduction35: boolean;
  /** Solo per le casse professionali: aliquota e contributo minimo. SEMPLIFICAZIONE: regole uniche per tutte le casse. */
  cassa?: { rateBp: number; minimumCents: number } | undefined;
  /** Anno di apertura della partita IVA. */
  startYear: number;
  /** L'utente ha i requisiti per l'aliquota agevolata del 5%. */
  startupRate: boolean;
  activities: ActivityShare[];
  advanceMethod: 'storico' | 'previsionale';
}

export interface YearIncome {
  /** Totale ricavi incassati nell'anno (principio di cassa). */
  revenueCents: number;
  /** Ricavi per ATECO, se noti (es. dalla dichiarazione). Altrimenti si usano le quote del profilo. */
  revenueByAteco?: Record<string, number> | undefined;
}

export interface ActivityResult {
  atecoCode: string;
  groupId: string;
  coefficientBp: number;
  revenueCents: Cents;
  incomeCents: Cents;
}

export interface ContributionResult {
  /** Contributi fissi sul minimale (artigiani e commercianti). */
  fixedCents: Cents;
  /** Contributi in percentuale: Gestione Separata, eccedenza IVS, cassa. Si versano con saldo e acconti. */
  variableCents: Cents;
  totalCents: Cents;
}

export interface YearResult {
  year: number;
  revenueCents: Cents;
  activities: ActivityResult[];
  /** Reddito lordo: somma dei ricavi per il coefficiente di redditività. */
  grossIncomeCents: Cents;
  /** Contributi versati nell'anno e dedotti dal reddito. */
  contributionsDeductedCents: Cents;
  taxableIncomeCents: Cents;
  taxRateBp: number;
  taxCents: Cents;
  contributions: ContributionResult;
}

/** Aliquota dell'imposta sostitutiva per l'anno. */
export function taxRateFor(
  params: TaxYearParameters,
  profile: FiscalProfile,
  year: number,
): number {
  const { startupRateBp, standardRateBp, startupYears } = params.substituteTax;
  const yearsOpen = year - profile.startYear;
  return profile.startupRate && yearsOpen >= 0 && yearsOpen < startupYears
    ? startupRateBp
    : standardRateBp;
}

/** Ripartisce i ricavi tra le attività (quote del profilo, o importi per ATECO se noti). */
export function splitRevenue(
  profile: FiscalProfile,
  income: YearIncome,
): { atecoCode: string; revenueCents: Cents }[] {
  if (income.revenueByAteco && Object.keys(income.revenueByAteco).length > 0) {
    return Object.entries(income.revenueByAteco).map(([atecoCode, v]) => ({
      atecoCode,
      revenueCents: cents(v),
    }));
  }
  if (profile.activities.length === 0) throw new Error('Profilo senza attività');
  const parts = allocateByWeights(
    cents(income.revenueCents),
    profile.activities.map((a) => a.shareBp),
  );
  return profile.activities.map((a, i) => ({ atecoCode: a.atecoCode, revenueCents: parts[i]! }));
}

/** Contributi previdenziali dovuti sul reddito lordo dell'anno. */
export function computeContributions(
  params: TaxYearParameters,
  profile: FiscalProfile,
  grossIncome: Cents,
): ContributionResult {
  const income = Math.max(0, grossIncome);
  switch (profile.scheme) {
    case 'gestione_separata': {
      const gs = params.contributions.gestioneSeparata;
      const variable = applyBasisPoints(cents(Math.min(income, gs.ceilingCents)), gs.rateBp);
      return { fixedCents: cents(0), variableCents: variable, totalCents: variable };
    }
    case 'artigiani':
    case 'commercianti': {
      const ivs = params.contributions.ivs;
      const rate = profile.scheme === 'artigiani' ? ivs.artigianiRateBp : ivs.commerciantiRateBp;
      const reduce = (v: Cents) =>
        profile.reduction35 ? cents(v - applyBasisPoints(v, ivs.forfettarioReductionBp)) : v;
      const fixed = reduce(
        cents(applyBasisPoints(cents(ivs.minimumIncomeCents), rate) + ivs.fixedExtraCents),
      );
      const capped = Math.min(income, ivs.ceilingCents);
      const lowBand = Math.max(
        0,
        Math.min(capped, ivs.extraRateThresholdCents) - ivs.minimumIncomeCents,
      );
      const highBand = Math.max(
        0,
        capped - Math.max(ivs.extraRateThresholdCents, ivs.minimumIncomeCents),
      );
      const variable = reduce(
        cents(
          applyBasisPoints(cents(lowBand), rate) +
            applyBasisPoints(cents(highBand), rate + ivs.extraRateBp),
        ),
      );
      return { fixedCents: fixed, variableCents: variable, totalCents: cents(fixed + variable) };
    }
    case 'cassa_professionale': {
      // SEMPLIFICAZIONE: aliquota unica con minimo; ogni cassa ha regole proprie.
      const c = profile.cassa ?? { rateBp: 0, minimumCents: 0 };
      const variable = cents(Math.max(c.minimumCents, applyBasisPoints(cents(income), c.rateBp)));
      return { fixedCents: cents(0), variableCents: variable, totalCents: variable };
    }
  }
}

/** Calcolo completo di un anno: reddito, contributi dovuti, imposta. */
export function computeYear(
  params: TaxYearParameters,
  profile: FiscalProfile,
  year: number,
  income: YearIncome,
  contributionsDeductedCents: number,
): YearResult {
  const activities = splitRevenue(profile, income).map(({ atecoCode, revenueCents }) => {
    const group = groupForAteco(params, atecoCode);
    return {
      atecoCode,
      groupId: group.id,
      coefficientBp: group.coefficientBp,
      revenueCents,
      incomeCents: applyBasisPoints(revenueCents, group.coefficientBp),
    };
  });
  const revenue = cents(activities.reduce((s, a) => s + a.revenueCents, 0));
  const gross = cents(activities.reduce((s, a) => s + a.incomeCents, 0));
  const deducted = cents(Math.max(0, Math.round(contributionsDeductedCents)));
  const taxable = cents(Math.max(0, gross - deducted));
  const rate = taxRateFor(params, profile, year);
  return {
    year,
    revenueCents: revenue,
    activities,
    grossIncomeCents: gross,
    contributionsDeductedCents: deducted,
    taxableIncomeCents: taxable,
    taxRateBp: rate,
    taxCents: applyBasisPoints(taxable, rate),
    contributions: computeContributions(params, profile, gross),
  };
}

export interface Advances {
  taxFirst: Cents;
  taxSecond: Cents;
  contribFirst: Cents;
  contribSecond: Cents;
}

export const NO_ADVANCES: Advances = {
  taxFirst: cents(0),
  taxSecond: cents(0),
  contribFirst: cents(0),
  contribSecond: cents(0),
};

export function totalTaxAdvances(a: Advances): Cents {
  return cents(a.taxFirst + a.taxSecond);
}
export function totalContribAdvances(a: Advances): Cents {
  return cents(a.contribFirst + a.contribSecond);
}

/**
 * Acconti da versare nell'anno, calcolati su un anno base
 * (l'anno precedente col metodo storico, la stima dell'anno col previsionale).
 */
export function computeAdvances(
  params: TaxYearParameters,
  scheme: SchemeKind,
  baseTaxCents: number,
  baseVariableContribCents: number,
): Advances {
  const adv = params.advances;
  let taxFirst = cents(0);
  let taxSecond = cents(0);
  if (baseTaxCents >= adv.minimumTaxCents) {
    if (baseTaxCents < adv.singlePaymentBelowCents) {
      taxSecond = cents(baseTaxCents);
    } else {
      taxFirst = applyBasisPoints(cents(baseTaxCents), adv.firstShareBp);
      taxSecond = cents(baseTaxCents - taxFirst);
    }
  }
  const contribShare =
    scheme === 'gestione_separata'
      ? params.contributions.gestioneSeparata.advanceTotalBp
      : scheme === 'cassa_professionale'
        ? 0 // SEMPLIFICAZIONE: le casse hanno calendari propri; tutto a saldo.
        : params.contributions.ivs.advanceTotalBp;
  const contribTotal = applyBasisPoints(cents(Math.max(0, baseVariableContribCents)), contribShare);
  const contribFirst = cents(Math.floor(contribTotal / 2));
  return {
    taxFirst,
    taxSecond,
    contribFirst,
    contribSecond: cents(contribTotal - contribFirst),
  };
}

export { paramsForYear };
