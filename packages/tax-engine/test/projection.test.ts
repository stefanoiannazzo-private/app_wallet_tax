import { describe, expect, it } from 'vitest';
import { buildSavingPlan, DEFAULT_PARAMETERS, project, type FiscalProfile } from '../src/index.js';

const designer: FiscalProfile = {
  scheme: 'gestione_separata',
  reduction35: false,
  startYear: 2020,
  startupRate: false,
  activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
  advanceMethod: 'storico',
};

describe('proiezione', () => {
  const proj = project({
    params: DEFAULT_PARAMETERS,
    profile: designer,
    today: '2026-12-01',
    closedYears: {
      2025: {
        declared: true,
        revenueCents: 5_000_000,
        contributionsPaidCents: 500_000,
        taxAdvancesPaidCents: 400_000,
        contribAdvancesPaidCents: 800_000,
      },
    },
    currentYearRevenueCents: 6_000_000,
  });

  it("ricostruisce l'anno chiuso e stima quello in corso", () => {
    expect(proj.results[2025]!.taxCents).toBe(510_000);
    // Contributi versati nel 2026 = saldo GS 2025 + acconti 2026.
    expect(proj.results[2026]!.contributionsDeductedCents).toBe(216_730 + 813_384);
    expect(proj.results[2026]!.taxCents).toBe(547_483);
    expect(proj.results[2026]!.contributions.variableCents).toBe(1_220_076);
  });

  it('costruisce le scadenze di giugno, novembre e del giugno successivo', () => {
    const june = proj.deadlines.find((d) => d.key === '2026:giugno')!;
    expect(june.date).toBe('2026-06-30');
    expect(june.amountCents).toBe(110_000 + 255_000 + 216_730 + 406_692);
    const next = proj.deadlines.find((d) => d.key === '2027:giugno')!;
    expect(next.components.map((c) => [c.kind, c.amountCents])).toEqual([
      ['saldo_imposta', 37_483],
      ['primo_acconto_imposta', 273_742],
      ['saldo_contributi', 406_692],
      ['primo_acconto_contributi', 488_030],
    ]);
    expect(next.amountCents).toBe(1_205_947);
    expect(proj.alerts.map((a) => a.code)).toContain('parametri_non_validati');
  });

  it('commercianti: rate fisse trimestrali, con la quarta a febbraio', () => {
    const shop = project({
      params: DEFAULT_PARAMETERS,
      profile: {
        ...designer,
        scheme: 'commercianti',
        activities: [{ atecoCode: '47.91.10', shareBp: 10000 }],
      },
      today: '2027-01-10',
      closedYears: { 2026: { declared: false, revenueCents: 4_000_000 } },
      currentYearRevenueCents: 4_000_000,
    });
    const fixed = shop.deadlines.filter((d) => d.key.includes('fissi'));
    expect(fixed.map((d) => d.date)).toEqual([
      '2027-02-16',
      '2027-05-17', // il 16 maggio 2027 è domenica
      '2027-08-20',
      '2027-11-16',
      '2028-02-16',
      '2028-05-16',
    ]);
    expect(fixed[1]!.amountCents).toBe(113_743);
  });

  it('avvisa vicino alla soglia e oltre i 100.000 €', () => {
    const base = {
      params: DEFAULT_PARAMETERS,
      profile: designer,
      today: '2026-03-01',
      closedYears: { 2025: { declared: false, revenueCents: 5_000_000 } },
    };
    expect(
      project({ ...base, currentYearRevenueCents: 8_000_000 }).alerts.map((a) => a.code),
    ).toContain('soglia_vicina');
    expect(
      project({ ...base, currentYearRevenueCents: 9_000_000 }).alerts.map((a) => a.code),
    ).toContain('uscita_anno_prossimo');
    expect(
      project({ ...base, currentYearRevenueCents: 10_100_000 }).alerts.map((a) => a.code),
    ).toContain('uscita_immediata');
  });

  it('avvisa del passaggio dal 5% al 15%', () => {
    const p = project({
      params: DEFAULT_PARAMETERS,
      profile: { ...designer, startYear: 2022, startupRate: true },
      today: '2026-03-01',
      closedYears: { 2025: { declared: false, revenueCents: 3_000_000 } },
      currentYearRevenueCents: 3_000_000,
    });
    expect(p.alerts.map((a) => a.code)).toContain('fine_aliquota_agevolata');
  });

  it('eventi straordinari rateizzati', () => {
    const p = project({
      params: DEFAULT_PARAMETERS,
      profile: designer,
      today: '2026-03-01',
      closedYears: { 2025: { declared: false, revenueCents: 3_000_000 } },
      currentYearRevenueCents: 3_000_000,
      extraordinary: [
        { id: 'e1', label: 'Cartella', amountCents: 100_000, dueOn: '2026-01-31', installments: 3 },
      ],
    });
    const ev = p.deadlines.filter((d) => d.eventId === 'e1');
    expect(ev.map((d) => [d.date, d.amountCents])).toEqual([
      ['2026-01-31', 33_334],
      ['2026-02-28', 33_333],
      ['2026-03-31', 33_333],
    ]);
  });
});

describe('piano di accantonamento', () => {
  it('quota costante fino alla scadenza', () => {
    const plan = buildSavingPlan({
      today: '2026-12-01',
      deadlines: [{ key: 'g', date: '2027-06-30', amountCents: 1_205_947 }],
      savedCents: 0,
    });
    expect(plan.months).toHaveLength(7);
    expect(plan.currentMonthlyCents).toBe(172_279);
    expect(plan.months.reduce((s, m) => s + m.targetCents, 0)).toBe(1_205_947);
  });

  it('una scadenza vicina alza le prime quote, poi si scende', () => {
    const plan = buildSavingPlan({
      today: '2027-01-01',
      deadlines: [
        { key: 'a', date: '2027-01-20', amountCents: 70_000 },
        { key: 'b', date: '2027-06-30', amountCents: 60_000 },
      ],
      savedCents: 0,
    });
    expect(plan.months.map((m) => m.targetCents)).toEqual([
      70_000, 12_000, 12_000, 12_000, 12_000, 12_000,
    ]);
  });

  it('quanto già accantonato riduce le quote; i mesi saltati le alzano', () => {
    const d = [{ key: 'g', date: '2027-06-30', amountCents: 600_000 }];
    expect(
      buildSavingPlan({ today: '2027-01-05', deadlines: d, savedCents: 0 }).currentMonthlyCents,
    ).toBe(100_000);
    expect(
      buildSavingPlan({ today: '2027-01-05', deadlines: d, savedCents: 300_000 })
        .currentMonthlyCents,
    ).toBe(50_000);
    // Saltati gennaio e febbraio: a marzo servono 150.000 al mese.
    expect(
      buildSavingPlan({ today: '2027-03-05', deadlines: d, savedCents: 0 }).currentMonthlyCents,
    ).toBe(150_000);
    expect(
      buildSavingPlan({ today: '2027-03-05', deadlines: d, savedCents: 700_000 })
        .currentMonthlyCents,
    ).toBe(0);
  });
});
