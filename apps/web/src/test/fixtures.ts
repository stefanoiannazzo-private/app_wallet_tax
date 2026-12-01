import type { Overview, Profile } from '@wallet/shared';
import { DEFAULT_PARAMETERS, project } from '@wallet/tax-engine';

export const profileFixture: Profile = {
  vatOpenedOn: '2020-02-01',
  scheme: 'gestione_separata',
  reduction35: false,
  startupRate: false,
  advanceMethod: 'storico',
  cassaRateBp: null,
  cassaMinimumCents: null,
  activities: [
    { atecoCode: '74.10.29', shareBp: 10000, groupLabel: 'Professioni', coefficientBp: 7800 },
  ],
  paymentDetails: { taxCode: 'RSSMRA80A01H501U', inpsOfficeCode: '7000', inpsPosition: null },
};

/** Panoramica realistica, calcolata con il motore vero. */
export function overviewFixture(today = '2026-03-01'): Overview {
  const proj = project({
    params: DEFAULT_PARAMETERS,
    profile: {
      scheme: 'gestione_separata',
      reduction35: false,
      startYear: 2020,
      startupRate: false,
      activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
      advanceMethod: 'storico',
    },
    today,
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
  return {
    today,
    currentYear: 2026,
    previousYear: 2025,
    previousYearSource: 'dichiarazione',
    estimate: {
      baseRevenueCents: 6_000_000,
      adjustmentBp: 0,
      revenueCents: 6_000_000,
      isCustom: true,
    },
    results: proj.results,
    deadlines: proj.deadlines.map((d) =>
      d.key === '2026:giugno'
        ? { ...d, status: 'pagata', payment: { paidOn: '2026-06-28', amountCents: d.amountCents } }
        : { ...d, status: 'da_pagare', payment: null },
    ),
    plan: { currentMonthlyCents: 0, months: [], totalDueCents: 0, remainingCents: 0 },
    savings: { savedTotalCents: 0, paidTotalCents: 0, balanceCents: 0 },
    accruedCurrentYearCents: 0,
    alerts: [],
    thresholds: { exitNextYearCents: 8_500_000, exitImmediatelyCents: 10_000_000 },
    parametersValidated: false,
  };
}
