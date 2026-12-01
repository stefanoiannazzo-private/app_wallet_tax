import { monthFromIndex, monthIndex, type IsoDate } from './dates.js';
import { cents, type Cents } from './money.js';

export interface PlanDeadline {
  key: string;
  date: IsoDate;
  /** Importo ancora da coprire (al netto di quanto già versato). */
  amountCents: number;
}

export interface PlanMonth {
  /** Primo giorno del mese. */
  month: IsoDate;
  targetCents: Cents;
  /** Scadenze che cadono nel mese. */
  deadlineKeys: string[];
}

export interface SavingPlan {
  /** Quota da mettere da parte questo mese. */
  currentMonthlyCents: Cents;
  months: PlanMonth[];
  /** Totale ancora da accantonare (dovuto futuro meno accantonato). */
  remainingCents: Cents;
  /** Dovuto totale delle scadenze future. */
  totalDueCents: Cents;
}

/**
 * Piano di accantonamento (F1-09).
 *
 * Calcola quote mensili costanti a tratti, le più basse possibili, che coprono
 * ogni scadenza in tempo. La quota di un mese si mette da parte a inizio mese,
 * quindi una scadenza del mese M può usare anche la quota di M.
 * `savedCents` è quanto risulta già accantonato e non ancora usato per pagare:
 * se l'utente salta un mese, al ricalcolo le quote successive crescono.
 */
export function buildSavingPlan(input: {
  today: IsoDate;
  deadlines: PlanDeadline[];
  savedCents: number;
}): SavingPlan {
  const startIdx = monthIndex(input.today);
  const future = input.deadlines
    .filter((d) => d.date >= input.today && d.amountCents > 0)
    .map((d) => ({ ...d, idx: monthIndex(d.date) }))
    .sort((a, b) => a.idx - b.idx);
  const totalDue = future.reduce((s, d) => s + d.amountCents, 0);

  const months = new Map<number, PlanMonth>();
  const lastIdx = future.at(-1)?.idx ?? startIdx;
  for (let i = startIdx; i <= lastIdx; i++) {
    months.set(i, { month: monthFromIndex(i), targetCents: cents(0), deadlineKeys: [] });
  }
  for (const d of future) months.get(d.idx)!.deadlineKeys.push(d.key);

  // Ripartizione a tratti: si trova la scadenza "più stringente", si fissa la quota fino a lì, si ripete.
  let available = Math.max(0, input.savedCents);
  let from = startIdx;
  let remaining = future;
  while (remaining.length > 0) {
    let best = { rate: -1, cut: 0, idx: from };
    let cumulative = 0;
    remaining.forEach((d, i) => {
      cumulative += d.amountCents;
      const n = d.idx - from + 1;
      const rate = Math.max(0, cumulative - available) / n;
      if (rate >= best.rate) best = { rate, cut: i + 1, idx: d.idx };
    });
    const n = best.idx - from + 1;
    const need = Math.max(
      0,
      remaining.slice(0, best.cut).reduce((s, d) => s + d.amountCents, 0) - available,
    );
    // Quote intere in centesimi, i resti nei primi mesi.
    const base = Math.floor(need / n);
    let rest = need - base * n;
    for (let i = from; i <= best.idx; i++) {
      const m = months.get(i)!;
      m.targetCents = cents(base + (rest > 0 ? 1 : 0));
      if (rest > 0) rest--;
    }
    const covered = remaining.slice(0, best.cut).reduce((s, d) => s + d.amountCents, 0);
    available = available + need - covered;
    from = best.idx + 1;
    remaining = remaining.slice(best.cut);
  }

  const list = [...months.values()];
  return {
    currentMonthlyCents: list[0]?.targetCents ?? cents(0),
    months: list,
    remainingCents: cents(Math.max(0, totalDue - Math.max(0, input.savedCents))),
    totalDueCents: cents(totalDue),
  };
}
