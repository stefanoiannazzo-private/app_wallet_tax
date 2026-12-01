import { isoDate, nextBusinessDay, parseIso, type IsoDate } from './dates.js';
import {
  computeAdvances,
  computeYear,
  NO_ADVANCES,
  taxRateFor,
  totalContribAdvances,
  totalTaxAdvances,
  type Advances,
  type FiscalProfile,
  type YearIncome,
  type YearResult,
} from './engine.js';
import { applyBasisPoints, cents, splitEvenly, type Cents } from './money.js';
import { paramsForYear, type TaxYearParameters } from './parameters.js';

/** Dati noti di un anno chiuso (dichiarazione o inserimento manuale). */
export interface ClosedYearInput extends YearIncome {
  /** true se i dati vengono dalla dichiarazione presentata (quadro LM). */
  declared: boolean;
  /** Contributi versati nell'anno e dedotti (rigo LM). */
  contributionsPaidCents?: number | undefined;
  /** Imposta sostitutiva dovuta, se dichiarata. Altrimenti la calcola il motore. */
  taxDueCents?: number | undefined;
  /** Acconti d'imposta versati per quell'anno. */
  taxAdvancesPaidCents?: number | undefined;
  /** Acconti di contributi versati per quell'anno. */
  contribAdvancesPaidCents?: number | undefined;
}

export interface ExtraordinaryInput {
  id: string;
  label: string;
  amountCents: number;
  dueOn: IsoDate;
  /** Numero di rate mensili a partire dalla scadenza. */
  installments: number;
}

export interface ProjectionInput {
  params: TaxYearParameters[];
  profile: FiscalProfile;
  today: IsoDate;
  /** Anni chiusi: l'anno precedente (obbligatorio) e quello prima (facoltativo). */
  closedYears: Record<number, ClosedYearInput>;
  /** Stima dei ricavi dell'anno in corso (già corretta dall'utente). */
  currentYearRevenueCents: number;
  extraordinary?: ExtraordinaryInput[];
}

export type DeadlineComponentKind =
  | 'saldo_imposta'
  | 'primo_acconto_imposta'
  | 'secondo_acconto_imposta'
  | 'saldo_contributi'
  | 'primo_acconto_contributi'
  | 'secondo_acconto_contributi'
  | 'contributi_fissi'
  | 'evento_straordinario';

export interface DeadlineComponent {
  kind: DeadlineComponentKind;
  label: string;
  /** Anno di riferimento del tributo. */
  taxYear: number;
  amountCents: Cents;
}

export interface Deadline {
  /** Chiave stabile, usata per segnare la scadenza come pagata. */
  key: string;
  date: IsoDate;
  label: string;
  amountCents: Cents;
  components: DeadlineComponent[];
  /** Importo calcolato su una stima (anno non ancora chiuso o non dichiarato). */
  estimated: boolean;
  eventId?: string;
}

export type AlertLevel = 'info' | 'warning' | 'danger';
export interface ProjectionAlert {
  code:
    | 'parametri_non_validati'
    | 'soglia_vicina'
    | 'uscita_anno_prossimo'
    | 'uscita_immediata'
    | 'fine_aliquota_agevolata'
    | 'credito_imposta'
    | 'credito_contributi';
  level: AlertLevel;
  message: string;
}

export interface Projection {
  currentYear: number;
  previousYear: number;
  results: Record<number, YearResult & { estimated: boolean }>;
  advances: Record<number, Advances>;
  deadlines: Deadline[];
  alerts: ProjectionAlert[];
  /** Imposta e contributi maturati sui ricavi dell'anno in corso fino a oggi (pro rata). */
  accruedCurrentYearCents: Cents;
}

const euro = (c: number) =>
  (c / 100).toLocaleString('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  });

function due(params: TaxYearParameters, year: number, md: { month: number; day: number }): IsoDate {
  return nextBusinessDay(isoDate(year, md.month, md.day));
}

/**
 * Proiezione (F1-08): ricostruisce l'anno chiuso, stima l'anno in corso e
 * costruisce le scadenze da oggi fino al saldo dell'anno in corso (giugno dell'anno dopo).
 */
export function project(input: ProjectionInput): Projection {
  const { profile, today } = input;
  const Y = parseIso(today).year;
  const P = Y - 1;
  const PP = Y - 2;
  const pY = paramsForYear(input.params, Y);
  const pP = paramsForYear(input.params, P);
  const pPP = paramsForYear(input.params, PP);
  const pN = paramsForYear(input.params, Y + 1);
  const isIvs = profile.scheme === 'artigiani' || profile.scheme === 'commercianti';

  const results: Projection['results'] = {};
  const advances: Projection['advances'] = {};

  // --- Anno P-1 (facoltativo): serve solo a stimare acconti e contributi versati in P.
  const inPP = input.closedYears[PP];
  if (inPP) {
    const r = computeYear(pPP, profile, PP, inPP, inPP.contributionsPaidCents ?? 0);
    if (inPP.taxDueCents !== undefined) r.taxCents = cents(inPP.taxDueCents);
    results[PP] = { ...r, estimated: !inPP.declared };
  }

  // --- Anno precedente P (chiuso).
  const inP = input.closedYears[P];
  if (!inP) throw new Error(`Mancano i ricavi dell'anno ${P}`);
  const advP =
    results[PP] !== undefined
      ? computeAdvances(
          pP,
          profile.scheme,
          results[PP]!.taxCents,
          results[PP]!.contributions.variableCents,
        )
      : NO_ADVANCES;
  // SEMPLIFICAZIONE: se non sono noti, i contributi versati in P si stimano con quelli dovuti per P-1.
  const contribPaidInP = inP.contributionsPaidCents ?? results[PP]?.contributions.totalCents ?? 0;
  const rP = computeYear(pP, profile, P, inP, contribPaidInP);
  if (inP.taxDueCents !== undefined) rP.taxCents = cents(inP.taxDueCents);
  results[P] = { ...rP, estimated: !inP.declared };
  const taxAdvPaidP = inP.taxAdvancesPaidCents ?? totalTaxAdvances(advP);
  const contribAdvPaidP = inP.contribAdvancesPaidCents ?? totalContribAdvances(advP);
  const saldoTaxP = rP.taxCents - taxAdvPaidP;
  const saldoContribP = rP.contributions.variableCents - contribAdvPaidP;

  // --- Anno in corso Y (stima). Contributi dedotti = versati in Y.
  const fixedP = computeYear(pP, profile, P, { revenueCents: 0 }, 0).contributions.fixedCents;
  const fixedY = isIvs
    ? computeYear(pY, profile, Y, { revenueCents: 0 }, 0).contributions.fixedCents
    : cents(0);
  const fixedQuarters = (f: Cents) => splitEvenly(f, 4);
  const advYStorico = computeAdvances(
    pY,
    profile.scheme,
    rP.taxCents,
    rP.contributions.variableCents,
  );
  const contribPaidInY = (adv: Advances) =>
    Math.max(0, saldoContribP) +
    totalContribAdvances(adv) +
    (isIvs
      ? fixedQuarters(fixedP)[3]! +
        fixedQuarters(fixedY)
          .slice(0, 3)
          .reduce((s, v) => s + v, 0)
      : 0);

  let rY = computeYear(
    pY,
    profile,
    Y,
    { revenueCents: input.currentYearRevenueCents },
    contribPaidInY(advYStorico),
  );
  let advY = advYStorico;
  if (profile.advanceMethod === 'previsionale') {
    advY = computeAdvances(pY, profile.scheme, rY.taxCents, rY.contributions.variableCents);
    rY = computeYear(
      pY,
      profile,
      Y,
      { revenueCents: input.currentYearRevenueCents },
      contribPaidInY(advY),
    );
  }
  results[Y] = { ...rY, estimated: true };
  advances[Y] = advY;
  const saldoTaxY = rY.taxCents - totalTaxAdvances(advY);
  const saldoContribY = rY.contributions.variableCents - totalContribAdvances(advY);
  // Acconti dell'anno dopo: base = stima dell'anno in corso (vale per entrambi i metodi).
  const advN = computeAdvances(pN, profile.scheme, rY.taxCents, rY.contributions.variableCents);
  advances[Y + 1] = advN;
  const fixedN = isIvs
    ? computeYear(pN, profile, Y + 1, { revenueCents: 0 }, 0).contributions.fixedCents
    : cents(0);

  // --- Scadenze.
  const deadlines: Deadline[] = [];
  const add = (
    key: string,
    date: IsoDate,
    label: string,
    comps: DeadlineComponent[],
    estimated: boolean,
  ) => {
    const components = comps.filter((c) => c.amountCents > 0);
    if (components.length === 0) return;
    deadlines.push({
      key,
      date,
      label,
      components,
      amountCents: cents(components.reduce((s, c) => s + c.amountCents, 0)),
      estimated,
    });
  };
  const c = (v: number) => cents(Math.max(0, Math.round(v)));
  const pos = (v: number) => c(v);
  const inst = pY.contributions.ivs.fixedInstallments;

  if (isIvs) {
    const q = fixedQuarters(fixedP);
    add(
      `${P}:fissi:4`,
      due(pY, Y, inst[3]),
      `Contributi fissi ${P}, 4ª rata`,
      [
        {
          kind: 'contributi_fissi',
          label: `Contributi fissi ${P} (4ª rata)`,
          taxYear: P,
          amountCents: q[3]!,
        },
      ],
      false,
    );
  }
  if (isIvs) {
    const q = fixedQuarters(fixedY);
    for (let i = 0; i < 3; i++) {
      add(
        `${Y}:fissi:${i + 1}`,
        due(pY, Y, inst[i]!),
        `Contributi fissi ${Y}, ${i + 1}ª rata`,
        [
          {
            kind: 'contributi_fissi',
            label: `Contributi fissi ${Y} (${i + 1}ª rata)`,
            taxYear: Y,
            amountCents: q[i]!,
          },
        ],
        false,
      );
    }
    add(
      `${Y}:fissi:4`,
      due(pY, Y + 1, inst[3]),
      `Contributi fissi ${Y}, 4ª rata`,
      [
        {
          kind: 'contributi_fissi',
          label: `Contributi fissi ${Y} (4ª rata)`,
          taxYear: Y,
          amountCents: q[3]!,
        },
      ],
      false,
    );
    const qn = fixedQuarters(fixedN);
    add(
      `${Y + 1}:fissi:1`,
      due(pN, Y + 1, inst[0]),
      `Contributi fissi ${Y + 1}, 1ª rata`,
      [
        {
          kind: 'contributi_fissi',
          label: `Contributi fissi ${Y + 1} (1ª rata)`,
          taxYear: Y + 1,
          amountCents: qn[0]!,
        },
      ],
      false,
    );
  }

  const contribLabel =
    profile.scheme === 'gestione_separata'
      ? 'contributi Gestione Separata'
      : profile.scheme === 'cassa_professionale'
        ? 'contributi cassa'
        : 'contributi sul reddito eccedente il minimale';

  add(
    `${Y}:giugno`,
    due(pY, Y, pY.dueDates.balanceAndFirstAdvance),
    `Saldo ${P} e primo acconto ${Y}`,
    [
      {
        kind: 'saldo_imposta',
        label: `Saldo imposta sostitutiva ${P}`,
        taxYear: P,
        amountCents: pos(saldoTaxP),
      },
      {
        kind: 'primo_acconto_imposta',
        label: `Primo acconto imposta ${Y}`,
        taxYear: Y,
        amountCents: advY.taxFirst,
      },
      {
        kind: 'saldo_contributi',
        label: `Saldo ${contribLabel} ${P}`,
        taxYear: P,
        amountCents: pos(saldoContribP),
      },
      {
        kind: 'primo_acconto_contributi',
        label: `Primo acconto ${contribLabel} ${Y}`,
        taxYear: Y,
        amountCents: advY.contribFirst,
      },
    ],
    !inP.declared,
  );

  add(
    `${Y}:novembre`,
    due(pY, Y, pY.dueDates.secondAdvance),
    `Secondo acconto ${Y}`,
    [
      {
        kind: 'secondo_acconto_imposta',
        label: `Secondo acconto imposta ${Y}`,
        taxYear: Y,
        amountCents: advY.taxSecond,
      },
      {
        kind: 'secondo_acconto_contributi',
        label: `Secondo acconto ${contribLabel} ${Y}`,
        taxYear: Y,
        amountCents: advY.contribSecond,
      },
    ],
    !inP.declared || profile.advanceMethod === 'previsionale',
  );

  add(
    `${Y + 1}:giugno`,
    due(pN, Y + 1, pN.dueDates.balanceAndFirstAdvance),
    `Saldo ${Y} e primo acconto ${Y + 1}`,
    [
      {
        kind: 'saldo_imposta',
        label: `Saldo imposta sostitutiva ${Y}`,
        taxYear: Y,
        amountCents: pos(saldoTaxY),
      },
      {
        kind: 'primo_acconto_imposta',
        label: `Primo acconto imposta ${Y + 1}`,
        taxYear: Y + 1,
        amountCents: advN.taxFirst,
      },
      {
        kind: 'saldo_contributi',
        label: `Saldo ${contribLabel} ${Y}`,
        taxYear: Y,
        amountCents: pos(saldoContribY),
      },
      {
        kind: 'primo_acconto_contributi',
        label: `Primo acconto ${contribLabel} ${Y + 1}`,
        taxYear: Y + 1,
        amountCents: advN.contribFirst,
      },
    ],
    true,
  );

  for (const ev of input.extraordinary ?? []) {
    const n = Math.max(1, ev.installments);
    const parts = splitEvenly(cents(ev.amountCents), n);
    const { year, month, day } = parseIso(ev.dueOn);
    parts.forEach((amount, i) => {
      const m = month - 1 + i;
      const y = year + Math.floor(m / 12);
      const mm = (m % 12) + 1;
      const dd = Math.min(day, new Date(Date.UTC(y, mm, 0)).getUTCDate());
      deadlines.push({
        key: `evento:${ev.id}:${i + 1}`,
        date: isoDate(y, mm, dd),
        label: n > 1 ? `${ev.label} (rata ${i + 1} di ${n})` : ev.label,
        amountCents: amount,
        components: [
          { kind: 'evento_straordinario', label: ev.label, taxYear: year, amountCents: amount },
        ],
        estimated: false,
        eventId: ev.id,
      });
    });
  }
  deadlines.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));

  // --- Maturato dell'anno in corso: imposta e contributi variabili pro rata dei giorni trascorsi.
  const start = Date.UTC(Y, 0, 1);
  const end = Date.UTC(Y + 1, 0, 1);
  const { month, day } = parseIso(today);
  const elapsed = (Date.UTC(Y, month - 1, day) - start) / (end - start);
  const accrued = cents(Math.round((rY.taxCents + rY.contributions.totalCents) * elapsed));

  // --- Avvisi (F1-12).
  const alerts: ProjectionAlert[] = [];
  if (!pY.validated) {
    alerts.push({
      code: 'parametri_non_validati',
      level: 'info',
      message: `I parametri fiscali del ${Y} non sono ancora stati verificati da un commercialista: le cifre sono indicative.`,
    });
  }
  const est = input.currentYearRevenueCents;
  const th = pY.thresholds;
  if (est > th.exitImmediatelyCents) {
    alerts.push({
      code: 'uscita_immediata',
      level: 'danger',
      message: `Con ricavi stimati di ${euro(est)} superi ${euro(th.exitImmediatelyCents)}: esci dal forfettario già quest'anno. Parlane subito con il commercialista.`,
    });
  } else if (est > th.exitNextYearCents) {
    alerts.push({
      code: 'uscita_anno_prossimo',
      level: 'warning',
      message: `Con ricavi stimati di ${euro(est)} superi ${euro(th.exitNextYearCents)}: dal ${Y + 1} non potrai più applicare il forfettario.`,
    });
  } else if (est >= applyBasisPoints(cents(th.exitNextYearCents), 9000)) {
    alerts.push({
      code: 'soglia_vicina',
      level: 'warning',
      message: `Sei vicino alla soglia di ${euro(th.exitNextYearCents)}: mancano ${euro(th.exitNextYearCents - est)}.`,
    });
  }
  if (
    rY.taxRateBp === pY.substituteTax.startupRateBp &&
    taxRateFor(pN, profile, Y + 1) !== rY.taxRateBp
  ) {
    alerts.push({
      code: 'fine_aliquota_agevolata',
      level: 'info',
      message: `Il ${Y} è l'ultimo anno con l'aliquota al ${pY.substituteTax.startupRateBp / 100}%: dal ${Y + 1} si applica il ${pY.substituteTax.standardRateBp / 100}%.`,
    });
  }
  if (saldoTaxP < 0) {
    alerts.push({
      code: 'credito_imposta',
      level: 'info',
      message: `Per il ${P} hai versato acconti superiori all'imposta: credito stimato di ${euro(-saldoTaxP)}, utilizzabile in compensazione.`,
    });
  }
  if (saldoContribP < 0) {
    alerts.push({
      code: 'credito_contributi',
      level: 'info',
      message: `Per il ${P} hai versato contributi in acconto superiori al dovuto: credito stimato di ${euro(-saldoContribP)}.`,
    });
  }

  return {
    currentYear: Y,
    previousYear: P,
    results,
    advances,
    deadlines,
    alerts,
    accruedCurrentYearCents: accrued,
  };
}
