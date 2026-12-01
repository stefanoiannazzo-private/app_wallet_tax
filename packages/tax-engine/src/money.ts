/** Importo in centesimi di euro. Sempre intero. */
export type Cents = number & { readonly __brand: 'Cents' };

export function cents(value: number): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Importo in centesimi non intero: ${value}`);
  }
  return value as Cents;
}

/** Converte euro (anche con decimali) in centesimi, arrotondando al centesimo. */
export function fromEuro(euro: number): Cents {
  return cents(Math.round(euro * 100));
}

export function toEuro(value: Cents): number {
  return value / 100;
}

/**
 * Applica una percentuale espressa in punti base (1% = 100 bp) arrotondando
 * al centesimo più vicino (metà in su). I punti base evitano errori di virgola mobile.
 */
export function applyBasisPoints(amount: Cents, basisPoints: number): Cents {
  if (!Number.isInteger(basisPoints)) {
    throw new RangeError(`Punti base non interi: ${basisPoints}`);
  }
  const product = amount * basisPoints;
  const sign = product < 0 ? -1 : 1;
  return cents(sign * Math.floor((Math.abs(product) + 5000) / 10000) || 0);
}

/**
 * Divide un importo in `parts` quote che differiscono al massimo di un centesimo
 * e la cui somma è esattamente l'importo di partenza. I centesimi di resto vanno
 * alle prime quote. Base del piano di accantonamento mensile (F1-09).
 */
export function splitEvenly(amount: Cents, parts: number): Cents[] {
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError(`Numero di quote non valido: ${parts}`);
  }
  if (amount < 0) throw new RangeError('Importo negativo non ripartibile');
  const base = Math.floor(amount / parts);
  const remainder = amount - base * parts;
  return Array.from({ length: parts }, (_, i) => cents(base + (i < remainder ? 1 : 0)));
}

/**
 * Ripartisce un importo secondo dei pesi (es. percentuali di ricavi per ATECO)
 * con il metodo dei resti maggiori: la somma delle quote è esattamente l'importo.
 */
export function allocateByWeights(amount: Cents, weights: readonly number[]): Cents[] {
  if (weights.length === 0) throw new RangeError('Nessun peso');
  if (weights.some((w) => w < 0 || !Number.isFinite(w))) throw new RangeError('Peso non valido');
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0) throw new RangeError('Somma dei pesi nulla');
  const raw = weights.map((w) => (amount * w) / total);
  const floors = raw.map(Math.floor);
  let rest = amount - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    rest--;
  }
  return floors.map(cents);
}
