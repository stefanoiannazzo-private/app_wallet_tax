import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMETERS, f24ForDeadline, project, type FiscalProfile } from '../src/index.js';

const designer: FiscalProfile = {
  scheme: 'gestione_separata',
  reduction35: false,
  startYear: 2020,
  startupRate: false,
  activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
  advanceMethod: 'storico',
};

const closed = {
  2025: {
    declared: true,
    revenueCents: 5_000_000,
    contributionsPaidCents: 500_000,
    taxAdvancesPaidCents: 400_000,
    contribAdvancesPaidCents: 800_000,
  },
};

describe('prospetto F24', () => {
  it('Gestione Separata: codici 1792/1790 e causale PXX con il periodo annuale', () => {
    const proj = project({
      params: DEFAULT_PARAMETERS,
      profile: designer,
      today: '2026-03-01',
      closedYears: closed,
      currentYearRevenueCents: 6_000_000,
    });
    const june = proj.deadlines.find((d) => d.key === '2026:giugno')!;
    const f24 = f24ForDeadline(june, 'gestione_separata');
    expect(f24.erario.map((l) => [l.code, l.referenceYear, l.amountCents])).toEqual([
      ['1792', 2025, 110_000],
      ['1790', 2026, 255_000],
    ]);
    expect(f24.inps.map((l) => [l.causale, l.periodFrom, l.periodTo, l.registration])).toEqual([
      ['PXX', '01/2025', '12/2025', 'codice_fiscale'],
      ['PXX', '01/2026', '12/2026', 'codice_fiscale'],
    ]);
    expect(f24.totalCents).toBe(june.amountCents);
    expect(f24.other).toEqual([]);

    const nov = proj.deadlines.find((d) => d.key === '2026:novembre')!;
    expect(f24ForDeadline(nov, 'gestione_separata').erario[0]!.code).toBe('1791');
  });

  it('commercianti: rata fissa CF sul trimestre e eccedenza CPR', () => {
    const proj = project({
      params: DEFAULT_PARAMETERS,
      profile: {
        ...designer,
        scheme: 'commercianti',
        activities: [{ atecoCode: '47.91.10', shareBp: 10000 }],
      },
      today: '2026-03-01',
      closedYears: closed,
      currentYearRevenueCents: 6_000_000,
    });
    const q2 = proj.deadlines.find((d) => d.key === '2026:fissi:2')!;
    const fixed = f24ForDeadline(q2, 'commercianti');
    expect(fixed.inps).toHaveLength(1);
    expect(fixed.inps[0]).toMatchObject({
      causale: 'CF',
      periodFrom: '04/2026',
      periodTo: '06/2026',
      registration: 'posizione_inps',
    });
    const june = proj.deadlines.find((d) => d.key === '2026:giugno')!;
    expect(new Set(f24ForDeadline(june, 'commercianti').inps.map((l) => l.causale))).toEqual(
      new Set(['CPR']),
    );
    const q4 = proj.deadlines.find((d) => d.key === '2026:fissi:4')!;
    expect(f24ForDeadline(q4, 'artigiani').inps[0]).toMatchObject({
      causale: 'AF',
      periodFrom: '10/2026',
      periodTo: '12/2026',
    });
  });

  it('cassa professionale ed eventi restano fuori dall F24', () => {
    const draft = f24ForDeadline(
      {
        key: 'x',
        date: '2026-06-30',
        label: 'x',
        estimated: false,
        amountCents: 30_000 as never,
        components: [
          {
            kind: 'saldo_contributi',
            label: 'Saldo cassa',
            taxYear: 2025,
            amountCents: 20_000 as never,
          },
          {
            kind: 'saldo_imposta',
            label: 'Saldo imposta',
            taxYear: 2025,
            amountCents: 10_000 as never,
          },
        ],
      },
      'cassa_professionale',
    );
    expect(draft.erario).toHaveLength(1);
    expect(draft.inps).toHaveLength(0);
    expect(draft.other[0]!.label).toBe('Saldo cassa');
    expect(draft.totalCents).toBe(10_000);
  });
});
