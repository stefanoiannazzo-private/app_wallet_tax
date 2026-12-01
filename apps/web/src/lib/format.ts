// useGrouping 'always': "4.500,00 €" e non "4500,00 €" (in italiano Intl non separa le migliaia sotto 10.000).
const eur = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
});
const eur0 = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  useGrouping: 'always',
});

/** Centesimi → "1.234,56 €". */
export function money(cents: number, opts: { round?: boolean } = {}): string {
  return (opts.round ? eur0 : eur).format(cents / 100);
}

/** "2027-06-30" → "30 giu 2027". */
export function date(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "2027-01-01" → "gennaio 2027". */
export function month(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('it-IT', {
    month: 'long',
    year: 'numeric',
  });
}

export function percent(bp: number): string {
  return `${(bp / 100).toLocaleString('it-IT', { maximumFractionDigits: 2 })}%`;
}

/** Testo inserito dall'utente ("1.234,56" o "1234.56") → centesimi. null se non valido. */
export function parseEuro(text: string): number | null {
  const t = text.trim().replace(/\s|€/g, '');
  if (!t) return null;
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}
