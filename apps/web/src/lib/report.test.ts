import { describe, expect, it } from 'vitest';
import { overviewFixture, profileFixture } from '../test/fixtures';
import { availableYears, buildYearReport, reportCsv } from './report';

describe('riepilogo per il commercialista', () => {
  const o = overviewFixture();

  it('offre gli anni calcolati, dal più recente', () => {
    expect(availableYears(o)).toEqual([2026, 2025]);
  });

  it("raccoglie i versamenti con scadenza nell'anno e i totali", () => {
    const rep = buildYearReport(o, 2026)!;
    expect(rep.estimated).toBe(true);
    expect(rep.payments.every((d) => d.date.startsWith('2026-'))).toBe(true);
    const june = rep.payments.find((d) => d.key === '2026:giugno')!;
    expect(rep.paidInYearCents).toBe(june.amountCents);
    expect(rep.dueInYearCents).toBe(rep.payments.reduce((s, d) => s + d.amountCents, 0));
    expect(buildYearReport(o, 2019)).toBeNull();
  });

  it('esporta un CSV per Excel in italiano', () => {
    const csv = reportCsv(buildYearReport(o, 2025)!, profileFixture);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('Riepilogo anno;2025');
    expect(lines).toContain('Ricavi;50000,00');
    expect(lines).toContain('Imposta sostitutiva;5100,00');
    expect(lines).toContain('74.10.29;50000,00;78,00;39000,00');
  });

  it('mette tra virgolette i testi con il separatore', () => {
    const rep = { ...buildYearReport(o, 2026)!, activities: [] };
    rep.payments = [{ ...rep.payments[0]!, label: 'Multa; via "Roma"', components: [] }];
    expect(reportCsv(rep, profileFixture)).toContain('"Multa; via ""Roma"""');
  });
});

describe('CSV sicuro', () => {
  it('neutralizza le formule nei testi inseriti dall utente', () => {
    const o = overviewFixture();
    const rep = { ...buildYearReport(o, 2026)!, activities: [] };
    rep.payments = [{ ...rep.payments[0]!, label: '=HYPERLINK("http://x")', components: [] }];
    const csv = reportCsv(rep, profileFixture);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
  });
});
