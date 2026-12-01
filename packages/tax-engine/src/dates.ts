/** Date come stringhe ISO "AAAA-MM-GG", senza fusi orari. */
export type IsoDate = string;

export function isoDate(year: number, month: number, day: number): IsoDate {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseIso(d: IsoDate): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) throw new RangeError(`Data non valida: ${d}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

/** Primo giorno del mese della data. */
export function monthOf(d: IsoDate): IsoDate {
  const { year, month } = parseIso(d);
  return isoDate(year, month, 1);
}

/** Indice assoluto del mese (anno*12 + mese-1), comodo per le differenze. */
export function monthIndex(d: IsoDate): number {
  const { year, month } = parseIso(d);
  return year * 12 + month - 1;
}

export function monthFromIndex(i: number): IsoDate {
  return isoDate(Math.floor(i / 12), (i % 12) + 1, 1);
}

/**
 * Sposta la scadenza al primo giorno lavorativo se cade di sabato o domenica.
 * (Le festività nazionali non sono gestite: da completare con il calendario.)
 */
export function nextBusinessDay(d: IsoDate): IsoDate {
  const { year, month, day } = parseIso(d);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dow = date.getUTCDay();
  if (dow === 6) date.setUTCDate(day + 2);
  else if (dow === 0) date.setUTCDate(day + 1);
  return date.toISOString().slice(0, 10);
}
