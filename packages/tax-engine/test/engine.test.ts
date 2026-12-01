import { describe, expect, it } from 'vitest';
import {
  computeAdvances,
  computeYear,
  DEFAULT_PARAMETERS,
  groupForAteco,
  paramsForYear,
  taxRateFor,
  type FiscalProfile,
} from '../src/index.js';

const p2026 = paramsForYear(DEFAULT_PARAMETERS, 2026);

const designer: FiscalProfile = {
  scheme: 'gestione_separata',
  reduction35: false,
  startYear: 2020,
  startupRate: false,
  activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
  advanceMethod: 'storico',
};

describe('coefficienti ATECO', () => {
  it('sceglie il prefisso più lungo e il gruppo residuale', () => {
    expect(groupForAteco(p2026, '74.10.29').coefficientBp).toBe(7800);
    expect(groupForAteco(p2026, '46.18.99').id).toBe('intermediari');
    expect(groupForAteco(p2026, '46.90.00').id).toBe('commercio');
    expect(groupForAteco(p2026, '47.89.09').coefficientBp).toBe(5400);
    expect(groupForAteco(p2026, '62.01.00').id).toBe('altre');
  });
});

describe('computeYear', () => {
  it('Gestione Separata: reddito, deduzione contributi, imposta al 15%', () => {
    const r = computeYear(p2026, designer, 2026, { revenueCents: 5_000_000 }, 500_000);
    expect(r.grossIncomeCents).toBe(3_900_000);
    expect(r.taxableIncomeCents).toBe(3_400_000);
    expect(r.taxCents).toBe(510_000);
    expect(r.contributions.variableCents).toBe(1_016_730);
    expect(r.contributions.fixedCents).toBe(0);
  });

  it('aliquota 5% per i primi cinque anni, poi 15%', () => {
    const start = { ...designer, startYear: 2022, startupRate: true };
    expect(taxRateFor(p2026, start, 2026)).toBe(500);
    expect(taxRateFor(p2026, start, 2027)).toBe(1500);
  });

  it('più ATECO: ogni quota con il suo coefficiente', () => {
    const mixed: FiscalProfile = {
      ...designer,
      activities: [
        { atecoCode: '74.10.29', shareBp: 7000 },
        { atecoCode: '47.91.10', shareBp: 3000 },
      ],
    };
    const r = computeYear(p2026, mixed, 2026, { revenueCents: 10_000_000 }, 0);
    // 70.000 × 78% + 30.000 × 40%
    expect(r.grossIncomeCents).toBe(5_460_000 + 1_200_000);
    expect(r.activities.map((a) => a.coefficientBp)).toEqual([7800, 4000]);
  });

  it('commercianti sotto il minimale: solo contributi fissi', () => {
    const shop: FiscalProfile = {
      ...designer,
      scheme: 'commercianti',
      activities: [{ atecoCode: '47.91.10', shareBp: 10000 }],
    };
    const r = computeYear(p2026, shop, 2026, { revenueCents: 4_000_000 }, 0);
    expect(r.grossIncomeCents).toBe(1_600_000);
    expect(r.contributions.fixedCents).toBe(454_970);
    expect(r.contributions.variableCents).toBe(0);
  });

  it('artigiani con riduzione 35%: fissi ed eccedenza su due fasce', () => {
    const builder: FiscalProfile = {
      ...designer,
      scheme: 'artigiani',
      reduction35: true,
      activities: [{ atecoCode: '43.21.01', shareBp: 10000 }],
    };
    const r = computeYear(p2026, builder, 2026, { revenueCents: 7_000_000 }, 0);
    expect(r.grossIncomeCents).toBe(6_020_000);
    expect(r.contributions.variableCents).toBe(652_751);
    expect(r.contributions.fixedCents).toBe(289_942);
  });

  it('cassa professionale: percentuale con minimo', () => {
    const lawyer: FiscalProfile = {
      ...designer,
      scheme: 'cassa_professionale',
      cassa: { rateBp: 1700, minimumCents: 300_000 },
    };
    expect(
      computeYear(p2026, lawyer, 2026, { revenueCents: 1_000_000 }, 0).contributions.variableCents,
    ).toBe(300_000);
    expect(
      computeYear(p2026, lawyer, 2026, { revenueCents: 5_000_000 }, 0).contributions.variableCents,
    ).toBe(663_000);
  });
});

describe('acconti', () => {
  it('imposta: due rate sopra la soglia, rata unica sotto, niente sotto il minimo', () => {
    expect(computeAdvances(p2026, 'gestione_separata', 510_000, 0)).toMatchObject({
      taxFirst: 255_000,
      taxSecond: 255_000,
    });
    expect(computeAdvances(p2026, 'gestione_separata', 20_000, 0)).toMatchObject({
      taxFirst: 0,
      taxSecond: 20_000,
    });
    expect(computeAdvances(p2026, 'gestione_separata', 4_000, 0)).toMatchObject({
      taxFirst: 0,
      taxSecond: 0,
    });
  });

  it('Gestione Separata: 80% del contributo in due rate', () => {
    const a = computeAdvances(p2026, 'gestione_separata', 0, 1_016_730);
    expect(a.contribFirst + a.contribSecond).toBe(813_384);
    expect(a.contribFirst).toBe(406_692);
  });
});
