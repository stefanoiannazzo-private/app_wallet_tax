/**
 * Lettura della visura camerale (Registro Imprese, formato InfoCamere) a partire
 * dal testo già estratto dal PDF. Funzione pura: non vede il file e non lo invia.
 * Ricava solo i dati che servono all'onboarding; l'utente li controlla sempre.
 */

export interface VisuraActivity {
  atecoCode: string;
  description: string;
  primary: boolean;
  /** Classificazione da cui viene il codice: 2025 (quella usata dall'app) o 2007 (vecchia). */
  classification: 2025 | 2007;
}

export interface VisuraData {
  /** È davvero un documento del Registro Imprese. */
  recognized: boolean;
  companyName: string | null;
  taxCode: string | null;
  vatNumber: string | null;
  /** Data di inizio attività in formato ISO (aaaa-mm-gg). */
  startedOn: string | null;
  activities: VisuraActivity[];
  /** Iscrizione all'albo o alla sezione speciale delle imprese artigiane. */
  artisan: boolean;
  /** Impresa individuale (ditta), l'unica forma compatibile con il forfettario. */
  soleTrader: boolean | null;
  inactive: boolean;
}

const DATE = '(\\d{2})/(\\d{2})/(\\d{4})';
const toIso = (m: RegExpMatchArray, i = 1) => `${m[i + 2]}-${m[i + 1]}-${m[i]}`;

/** Spazi singoli, apostrofi uniformi, righe conservate. */
function normalize(text: string): string {
  return text
    .replace(/[\u2018\u2019\u00b4`]/g, "'")
    .replace(/\u00a0/g, ' ')
    .split(/\r?\n/)
    .map((l) =>
      // Un salto ampio separa due colonne: resta come doppio spazio.
      l.replace(/\t+/g, '  ').replace(/ {3,}/g, '  ').trim(),
    )
    .filter(Boolean)
    .join('\n');
}

function firstMatch(text: string, patterns: RegExp[]): RegExpMatchArray | null {
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m;
  }
  return null;
}

function normalizeAteco(raw: string): string {
  const parts = raw.split('.');
  while (parts.length < 3) parts.push('00');
  return parts.map((p) => p.padEnd(2, '0')).join('.');
}

function parseActivities(text: string): VisuraActivity[] {
  const found: VisuraActivity[] = [];
  // Ogni "Codice: 62.10.00 - descrizione" seguito, entro poche righe, da "Importanza: ...".
  const re = /Codice(?: ATECO)?\s*:?\s*(\d{2}\.\d{1,2}(?:\.\d{1,2})?)\s*-\s*([^\n]+)/gi;
  for (const m of text.matchAll(re)) {
    const before = text.slice(Math.max(0, m.index! - 400), m.index!);
    const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 300);
    const heads = [...before.matchAll(/ATECO(?:RI)?\s*(2007|2025)/gi)];
    const year = heads.length ? Number(heads[heads.length - 1]![1]) : 2025;
    const importance = after.match(/Importanza\s*:?\s*([^\n]+)/i)?.[1] ?? '';
    let description = m[2]!.trim();
    // La descrizione può continuare sulla riga dopo, prima di "Importanza".
    // Le etichette della colonna di sinistra finiscono sulla stessa riga: si tolgono.
    const cont = after
      .split('\n')[1]
      ?.split(/ {2,}/)
      .pop()
      ?.replace(/^dell'attivit[aà]\s*/i, '');
    if (
      cont &&
      !/^(Importanza|Data|Codice|Classificazione)/i.test(cont) &&
      !importance.startsWith(cont)
    )
      description = `${description} ${cont}`.trim();
    found.push({
      atecoCode: normalizeAteco(m[1]!),
      description: description.replace(/\s+/g, ' ').trim(),
      primary: /prevalente|primaria|^\s*[PI]\b/i.test(importance),
      classification: year === 2007 ? 2007 : 2025,
    });
  }
  // Senza "Codice:" esplicito: righe del riepilogo come "Codice ATECO 62.10.00".
  if (found.length === 0) {
    for (const m of text.matchAll(/Codice ATECO\s*:?\s*(\d{2}\.\d{1,2}(?:\.\d{1,2})?)/gi))
      found.push({
        atecoCode: normalizeAteco(m[1]!),
        description: '',
        primary: found.length === 0,
        classification: 2025,
      });
  }
  // Se c'è la classificazione 2025 si usa quella; altrimenti si tengono i codici 2007.
  const has2025 = found.some((a) => a.classification === 2025);
  const pick = found.filter((a) => (has2025 ? a.classification === 2025 : true));
  const unique = new Map<string, VisuraActivity>();
  for (const a of pick) {
    const prev = unique.get(a.atecoCode);
    if (!prev) unique.set(a.atecoCode, a);
    else {
      if (a.primary) prev.primary = true;
      if (!prev.description) prev.description = a.description;
    }
  }
  const list = [...unique.values()];
  if (list.length && !list.some((a) => a.primary)) list[0]!.primary = true;
  return list.sort((a, b) => Number(b.primary) - Number(a.primary));
}

export function parseVisura(raw: string): VisuraData {
  const text = normalize(raw);
  const recognized = /Registro Imprese|Camera di Commercio|CCIAA|InfoCamere/i.test(text);

  const started = firstMatch(text, [
    new RegExp(
      `Data (?:d'|di )?inizio (?:dell')?attivit[aà](?: dell'impresa)?\\s*:?\\s*${DATE}`,
      'i',
    ),
    new RegExp(`inizio attivit[aà][^\\n]{0,40}?${DATE}`, 'i'),
  ]);

  const vat = text.match(/Partita IVA\s*:?\s*(\d{11})/i);
  // Codice fiscale dell'impresa: per una ditta individuale è quello del titolare (16 caratteri).
  const tax = firstMatch(text, [
    /Codice fiscale(?: e n(?:umero)?\.? ?(?:di )?iscr\w*\.?(?: al)?)?\s*:?\s*([A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]|\d{11})/i,
  ]);
  const name = firstMatch(text, [/Denominazione\s*:?\s*([^\n]+)/i, /Ditta\s*:\s*([^\n]+)/i]);
  const form = text.match(/Forma giuridica\s*:?\s*([^\n]+)/i)?.[1] ?? '';

  return {
    recognized,
    companyName: name?.[1]?.trim() ?? null,
    taxCode: tax?.[1]?.toUpperCase() ?? null,
    vatNumber: vat?.[1] ?? null,
    startedOn: started ? toIso(started) : null,
    activities: parseActivities(text),
    artisan:
      /imprese artigiane|impresa artigiana|albo (?:delle )?imprese artigiane|sezione speciale[^\n]{0,60}artigian/i.test(
        text,
      ),
    soleTrader: form
      ? /impresa individuale/i.test(form)
      : /impresa individuale|titolare firmatario/i.test(text)
        ? true
        : null,
    inactive: /impresa\s+inattiva/i.test(text),
  };
}
