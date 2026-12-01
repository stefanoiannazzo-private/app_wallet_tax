import type { Overview, OverviewDeadline, OverviewMissing, Profile } from '@wallet/shared';
import {
  buildSavingPlan,
  groupForAteco,
  paramsForYear,
  project,
  type ClosedYearInput,
  type FiscalProfile,
  type TaxYearParameters,
} from '@wallet/tax-engine';
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  deadlinePayments,
  extraordinaryEvents,
  fiscalProfiles,
  fiscalYears,
  profileActivities,
  savingPlanMonths,
  taxReturnActivities,
  taxReturns,
  users,
} from '../db/schema.js';
import { loadParameters } from './parameters.js';

export function isoToday(now: Date): string {
  // Data locale italiana: una scadenza "oggi" vale per tutta la giornata a Roma.
  return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
}

export async function loadProfile(db: Db, userId: string, params?: TaxYearParameters) {
  const [p] = await db.select().from(fiscalProfiles).where(eq(fiscalProfiles.userId, userId));
  if (!p) return null;
  const acts = await db
    .select()
    .from(profileActivities)
    .where(eq(profileActivities.userId, userId))
    .orderBy(profileActivities.atecoCode);
  return { row: p, activities: acts, params };
}

export function profileDto(
  p: NonNullable<Awaited<ReturnType<typeof loadProfile>>>,
  params: TaxYearParameters,
): Profile {
  return {
    vatOpenedOn: p.row.vatOpenedOn,
    scheme: p.row.scheme,
    reduction35: p.row.reduction35,
    startupRate: p.row.startupRate,
    advanceMethod: p.row.advanceMethod,
    cassaRateBp: p.row.cassaRateBp,
    cassaMinimumCents: p.row.cassaMinimumCents,
    activities: p.activities
      .sort((a, b) => b.revenueShareBp - a.revenueShareBp)
      .map((a) => {
        const g = groupForAteco(params, a.atecoCode);
        return {
          atecoCode: a.atecoCode,
          shareBp: a.revenueShareBp,
          groupLabel: g.label,
          coefficientBp: g.coefficientBp,
        };
      }),
    paymentDetails: {
      taxCode: p.row.taxCode,
      inpsOfficeCode: p.row.inpsOfficeCode,
      inpsPosition: p.row.inpsPosition,
    },
  };
}

export function toEngineProfile(
  p: NonNullable<Awaited<ReturnType<typeof loadProfile>>>,
): FiscalProfile {
  return {
    scheme: p.row.scheme,
    reduction35: p.row.reduction35,
    cassa:
      p.row.scheme === 'cassa_professionale'
        ? { rateBp: p.row.cassaRateBp ?? 0, minimumCents: p.row.cassaMinimumCents ?? 0 }
        : undefined,
    startYear: Number(p.row.vatOpenedOn.slice(0, 4)),
    startupRate: p.row.startupRate,
    activities: p.activities.map((a) => ({ atecoCode: a.atecoCode, shareBp: a.revenueShareBp })),
    advanceMethod: p.row.advanceMethod,
  };
}

export async function buildOverview(
  db: Db,
  userId: string,
  now: Date,
): Promise<Overview | OverviewMissing> {
  const today = isoToday(now);
  const Y = Number(today.slice(0, 4));
  const P = Y - 1;
  const PP = Y - 2;
  const params = await loadParameters(db);
  const prof = await loadProfile(db, userId);
  if (!prof) return { missing: 'profile', previousYear: P };

  const returns = await db
    .select()
    .from(taxReturns)
    .where(and(eq(taxReturns.userId, userId), inArray(taxReturns.taxYear, [P, PP])));
  const returnActs = returns.length
    ? await db
        .select()
        .from(taxReturnActivities)
        .where(
          inArray(
            taxReturnActivities.taxReturnId,
            returns.map((r) => r.id),
          ),
        )
    : [];
  const years = await db
    .select()
    .from(fiscalYears)
    .where(and(eq(fiscalYears.userId, userId), inArray(fiscalYears.year, [P, Y])));

  const fromReturn = (year: number): ClosedYearInput | undefined => {
    const r = returns.find((x) => x.taxYear === year);
    if (!r) return undefined;
    const acts = returnActs.filter((a) => a.taxReturnId === r.id);
    const byAteco = acts.length
      ? Object.fromEntries(acts.map((a) => [a.atecoCode, a.revenueCents]))
      : undefined;
    return {
      declared: true,
      revenueCents: r.totalRevenueCents,
      revenueByAteco: byAteco,
      contributionsPaidCents: r.contributionsDeductedCents,
      taxDueCents: r.taxDueCents,
      taxAdvancesPaidCents: r.advancesPaidCents,
      contribAdvancesPaidCents: r.contribAdvancesPaidCents,
    };
  };

  const closedYears: Record<number, ClosedYearInput> = {};
  const pp = fromReturn(PP);
  if (pp) closedYears[PP] = pp;
  let source: Overview['previousYearSource'] = 'dichiarazione';
  const pr = fromReturn(P);
  if (pr) {
    closedYears[P] = pr;
  } else {
    const manual = years.find((y) => y.year === P);
    if (!manual || manual.declaredRevenueCents === null)
      return { missing: 'previous_year', previousYear: P };
    source = 'manuale';
    closedYears[P] = {
      declared: false,
      revenueCents: manual.declaredRevenueCents,
      contributionsPaidCents: manual.contributionsPaidCents ?? undefined,
      taxAdvancesPaidCents: manual.taxAdvancesPaidCents ?? undefined,
      contribAdvancesPaidCents: manual.contribAdvancesPaidCents ?? undefined,
    };
  }

  const cur = years.find((y) => y.year === Y);
  const baseRevenue = cur?.estimatedRevenueCents ?? closedYears[P]!.revenueCents;
  const adjustment = cur?.estimateAdjustmentBp ?? 0;
  const estimate = Math.max(0, Math.round((baseRevenue * (10000 + adjustment)) / 10000));

  const events = await db
    .select()
    .from(extraordinaryEvents)
    .where(eq(extraordinaryEvents.userId, userId));

  const proj = project({
    params,
    profile: toEngineProfile(prof),
    today,
    closedYears,
    currentYearRevenueCents: estimate,
    extraordinary: events.map((e) => ({
      id: e.id,
      label: e.description,
      amountCents: e.amountCents,
      dueOn: e.dueOn,
      installments: e.installments,
    })),
  });

  const payments = await db
    .select()
    .from(deadlinePayments)
    .where(eq(deadlinePayments.userId, userId));
  const paid = new Map(payments.map((p) => [p.deadlineKey, p]));
  const [account] = await db
    .select({ createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, userId));
  const signedUpOn = account ? isoToday(account.createdAt) : today;
  const deadlines: OverviewDeadline[] = proj.deadlines.map((d) => {
    const p = paid.get(d.key);
    return {
      ...d,
      payment: p ? { paidOn: p.paidOn, amountCents: p.amountCents } : null,
      status: p
        ? 'pagata'
        : d.date >= today
          ? 'da_pagare'
          : d.date < signedUpOn
            ? 'precedente'
            : 'scaduta',
    };
  });

  const savingsRows = await db
    .select()
    .from(savingPlanMonths)
    .where(eq(savingPlanMonths.userId, userId));
  const savedTotal = savingsRows.reduce((s, r) => s + r.savedCents, 0);
  const paidTotal = payments.reduce((s, p) => s + p.amountCents, 0);
  const balance = savedTotal - paidTotal;

  const plan = buildSavingPlan({
    today,
    deadlines: deadlines
      .filter((d) => d.status === 'da_pagare')
      .map((d) => ({ key: d.key, date: d.date, amountCents: d.amountCents })),
    savedCents: Math.max(0, balance),
  });
  const savedByMonth = new Map(savingsRows.map((r) => [r.month, r.savedCents]));

  const pY = paramsForYear(params, Y);
  return {
    today,
    currentYear: Y,
    previousYear: P,
    previousYearSource: source,
    estimate: {
      baseRevenueCents: baseRevenue,
      adjustmentBp: adjustment,
      revenueCents: estimate,
      isCustom: cur?.estimatedRevenueCents != null,
    },
    results: proj.results,
    deadlines,
    plan: {
      currentMonthlyCents: plan.currentMonthlyCents,
      totalDueCents: plan.totalDueCents,
      remainingCents: plan.remainingCents,
      months: plan.months.map((m) => ({
        ...m,
        savedCents: savedByMonth.get(m.month) ?? null,
      })),
    },
    savings: { savedTotalCents: savedTotal, paidTotalCents: paidTotal, balanceCents: balance },
    accruedCurrentYearCents: proj.accruedCurrentYearCents,
    alerts: proj.alerts,
    thresholds: pY.thresholds,
    parametersValidated: pY.validated,
  };
}
