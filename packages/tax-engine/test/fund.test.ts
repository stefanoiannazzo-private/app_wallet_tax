import { describe, expect, it } from 'vitest';
import { fundStatus } from '../src/index.js';

describe('fondo dei 5 anni', () => {
  it('al primo mese divide l obiettivo in 60 quote', () => {
    const s = fundStatus({
      targetCents: 1_200_000,
      balanceCents: 0,
      startedOn: '2026-12-01',
      today: '2026-12-15',
    });
    expect(s.monthNumber).toBe(1);
    expect(s.monthsLeft).toBe(60);
    expect(s.monthlyCents).toBe(20_000);
    expect(s.projectedCents).toBe(1_200_000);
    expect(s.endsOn).toBe('2031-11-01');
    expect(s.yearly.map((y) => y.projectedCents)).toEqual([
      240_000, 480_000, 720_000, 960_000, 1_200_000,
    ]);
  });

  it('chi è indietro recupera, chi preleva vede salire la quota', () => {
    const behind = fundStatus({
      targetCents: 1_200_000,
      balanceCents: 100_000,
      startedOn: '2026-01-01',
      today: '2026-12-10',
    });
    // 11 mesi passati, ne restano 49 compreso dicembre.
    expect(behind.monthsLeft).toBe(49);
    expect(behind.monthlyCents).toBe(Math.ceil(1_100_000 / 49));
    expect(behind.progressBp).toBe(833);
  });

  it('obiettivo raggiunto e quota scelta dall utente', () => {
    const done = fundStatus({
      targetCents: 500_000,
      balanceCents: 600_000,
      startedOn: '2026-01-01',
      today: '2026-06-01',
    });
    expect(done.reached).toBe(true);
    expect(done.monthlyCents).toBe(0);
    expect(done.progressBp).toBe(10000);
    const custom = fundStatus({
      targetCents: 500_000,
      balanceCents: 0,
      startedOn: '2026-01-01',
      today: '2026-01-01',
      monthlyOverrideCents: 15_000,
    });
    expect(custom.monthlyCents).toBe(15_000);
  });

  it('dopo 60 mesi il periodo è concluso', () => {
    const s = fundStatus({
      targetCents: 500_000,
      balanceCents: 300_000,
      startedOn: '2020-01-01',
      today: '2026-01-01',
    });
    expect(s.monthsLeft).toBe(0);
    expect(s.monthlyCents).toBe(0);
  });
});
