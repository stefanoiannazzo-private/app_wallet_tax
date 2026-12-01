import { monthFromIndex, monthIndex, type IsoDate } from './dates.js';

/**
 * Fondo dei 5 anni (F4): un salvadanaio virtuale, nessun denaro custodito.
 *
 * Regola (proposta, in attesa di conferma): obiettivo = un anno di imposta e contributi stimati;
 * quota mensile = quanto manca all'obiettivo diviso i mesi che restano dei 60, così chi resta
 * indietro recupera e chi preleva vede salire la quota. Si può impostare una quota fissa.
 */
export const FUND_HORIZON_MONTHS = 60;

export interface FundInput {
  targetCents: number;
  balanceCents: number;
  startedOn: IsoDate;
  today: IsoDate;
  /** Quota scelta dall'utente al posto di quella calcolata. */
  monthlyOverrideCents?: number | null;
}

export interface FundStatus {
  targetCents: number;
  balanceCents: number;
  /** Avanzamento in punti base (10000 = obiettivo raggiunto). */
  progressBp: number;
  monthlyCents: number;
  /** Mese corrente del fondo, da 1 a 60 (oltre 60 il periodo è concluso). */
  monthNumber: number;
  monthsLeft: number;
  endsOn: IsoDate;
  /** Saldo previsto a fine periodo versando la quota ogni mese. */
  projectedCents: number;
  /** Per il grafico: saldo previsto alla fine di ogni anno del fondo. */
  yearly: { year: number; projectedCents: number }[];
  reached: boolean;
}

export function fundStatus(input: FundInput): FundStatus {
  const start = monthIndex(input.startedOn);
  const now = monthIndex(input.today);
  const elapsed = Math.max(0, now - start);
  const monthNumber = elapsed + 1;
  // Il mese in corso conta tra quelli in cui si può ancora versare.
  const monthsLeft = Math.max(0, FUND_HORIZON_MONTHS - elapsed);
  const target = Math.max(0, input.targetCents);
  const balance = input.balanceCents;
  const missing = Math.max(0, target - balance);
  const computed = monthsLeft > 0 ? Math.ceil(missing / monthsLeft) : 0;
  const monthlyCents =
    input.monthlyOverrideCents != null ? Math.max(0, input.monthlyOverrideCents) : computed;
  const yearly = [1, 2, 3, 4, 5].map((y) => {
    const monthsUntil = Math.max(0, Math.min(y * 12, FUND_HORIZON_MONTHS) - elapsed);
    return { year: y, projectedCents: balance + monthlyCents * monthsUntil };
  });
  return {
    targetCents: target,
    balanceCents: balance,
    progressBp:
      target > 0 ? Math.min(10000, Math.max(0, Math.round((balance / target) * 10000))) : 0,
    monthlyCents,
    monthNumber,
    monthsLeft,
    endsOn: monthFromIndex(start + FUND_HORIZON_MONTHS - 1),
    projectedCents: balance + monthlyCents * monthsLeft,
    yearly,
    reached: target > 0 && balance >= target,
  };
}
