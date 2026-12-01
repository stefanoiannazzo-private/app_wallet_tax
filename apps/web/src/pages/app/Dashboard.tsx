import type { Overview } from '@wallet/shared';
import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { MoneyInput } from '../../components/MoneyInput';
import { Alert, Button, Card, Loading } from '../../components/ui';
import { date, money, month, percent } from '../../lib/format';
import { useFeature } from '../../lib/features';
import { isMissing, useOverview, useSaveEstimate, useSaveSaving } from '../../lib/queries';
import { FundSummary } from './Fund';
import { PreviousYearSetup } from './PreviousYearSetup';

export function DashboardPage() {
  const { data, isLoading, error } = useOverview();
  if (isLoading) return <Loading />;
  if (error) return <Alert kind="error">{error.message}</Alert>;
  if (isMissing(data)) {
    if (data.missing === 'profile') return <Navigate to="/onboarding" replace />;
    return <PreviousYearSetup year={data.previousYear} />;
  }
  return <Dashboard o={data!} />;
}

function Dashboard({ o }: { o: Overview }) {
  const [saving, setSaving] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const canEstimate = useFeature('correzione_stima');
  const showAlerts = useFeature('avvisi_soglie');
  const current = o.results[o.currentYear]!;
  const next = o.deadlines.find((d) => d.status === 'da_pagare');
  const overdue = o.deadlines.filter(
    (d) => d.status === 'scaduta' && d.date.slice(0, 4) === String(o.currentYear),
  );
  const dueTotal = o.plan.totalDueCents;
  const balance = Math.max(0, o.savings.balanceCents);
  const coverage = dueTotal > 0 ? Math.min(1, balance / dueTotal) : 1;
  const taxesAndContrib = current.taxCents + current.contributions.totalCents;
  const net = current.revenueCents - taxesAndContrib;
  const threshold = o.thresholds.exitNextYearCents;
  const thresholdShare = Math.min(1, o.estimate.revenueCents / threshold);
  const thisMonth = o.plan.months[0];

  return (
    <div>
      <h1>Panoramica {o.currentYear}</h1>
      {o.alerts
        .filter((a) => showAlerts || a.code === 'parametri_non_validati')
        .map((a) => (
          <Alert
            key={a.code}
            kind={a.level === 'danger' ? 'error' : a.level === 'warning' ? 'warning' : 'info'}
          >
            {a.message}
          </Alert>
        ))}
      {overdue.length > 0 ? (
        <Alert kind="warning">
          {overdue.length === 1
            ? 'Una scadenza passata non risulta pagata'
            : `${overdue.length} scadenze passate non risultano pagate`}
          . <Link to="/scadenze">Segna i versamenti</Link> per tenere il piano allineato.
        </Alert>
      ) : null}

      <section className="card hero">
        <div className="stat">
          <span className="stat-label">
            Da mettere da parte {thisMonth ? `a ${month(thisMonth.month)}` : 'questo mese'}
          </span>
          <span className="stat-value big">
            {money(o.plan.currentMonthlyCents, { round: false })}
          </span>
          <span className="muted small">
            Per coprire {money(dueTotal, { round: true })} di scadenze fino al{' '}
            {o.deadlines.length ? date(o.deadlines.at(-1)!.date) : '—'}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Accantonato finora</span>
          <div className="progress" aria-label={`Copertura ${Math.round(coverage * 100)}%`}>
            <span style={{ width: `${coverage * 100}%` }} />
          </div>
          <span className="small num">
            {money(balance, { round: true })} su {money(dueTotal, { round: true })}
          </span>
        </div>
        <div className="row">
          <Button onClick={() => setSaving(true)}>Registra accantonamento</Button>
          <span className="muted small">
            I soldi restano sul tuo conto: qui tieni solo il conto.
          </span>
        </div>
      </section>

      <div className="grid grid-2">
        <Card
          title="Prossima scadenza"
          action={
            <Link to="/scadenze" className="small">
              Tutte
            </Link>
          }
        >
          {next ? (
            <div className="stat">
              <span className="stat-label">{date(next.date)}</span>
              <span className="stat-value">{money(next.amountCents)}</span>
              <span className="small">{next.label}</span>
              {next.estimated ? <span className="badge">stima</span> : null}
            </div>
          ) : (
            <p className="muted">Nessuna scadenza in arrivo.</p>
          )}
        </Card>

        <Card
          title={`Stima ${o.currentYear}`}
          action={
            canEstimate ? (
              <button className="link small" onClick={() => setEstimating(true)}>
                Correggi
              </button>
            ) : null
          }
        >
          <table className="table">
            <tbody>
              <tr>
                <td>Ricavi stimati</td>
                <td className="r">{money(current.revenueCents, { round: true })}</td>
              </tr>
              <tr>
                <td>Imposta sostitutiva ({percent(current.taxRateBp)})</td>
                <td className="r">{money(current.taxCents, { round: true })}</td>
              </tr>
              <tr>
                <td>Contributi previdenziali</td>
                <td className="r">{money(current.contributions.totalCents, { round: true })}</td>
              </tr>
              <tr>
                <th>Netto disponibile</th>
                <th className="r">{money(net, { round: true })}</th>
              </tr>
            </tbody>
          </table>
          <p className="muted small">
            Maturati finora: {money(o.accruedCurrentYearCents, { round: true })}.{' '}
            {o.estimate.adjustmentBp !== 0
              ? `Stima corretta del ${o.estimate.adjustmentBp > 0 ? '+' : ''}${percent(o.estimate.adjustmentBp)}.`
              : ''}
          </p>
        </Card>
      </div>

      <Card title="Verso la soglia del forfettario">
        <div
          className={`progress ${thresholdShare >= 1 ? 'danger' : thresholdShare >= 0.9 ? 'warn' : ''}`}
        >
          <span style={{ width: `${thresholdShare * 100}%` }} />
        </div>
        <p className="small num">
          {money(o.estimate.revenueCents, { round: true })} stimati su{' '}
          {money(threshold, { round: true })}
        </p>
      </Card>

      <Card title="Piano mensile">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Mese</th>
                <th className="r">Quota</th>
                <th className="r">Accantonato</th>
                <th>Scadenze</th>
              </tr>
            </thead>
            <tbody>
              {o.plan.months.map((m) => (
                <tr key={m.month}>
                  <td>{month(m.month)}</td>
                  <td className="r">{money(m.targetCents)}</td>
                  <td className="r">{m.savedCents == null ? '—' : money(m.savedCents)}</td>
                  <td className="small">
                    {m.deadlineKeys
                      .map((k) => o.deadlines.find((d) => d.key === k))
                      .filter(Boolean)
                      .map((d) => `${date(d!.date)}: ${money(d!.amountCents, { round: true })}`)
                      .join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Base di calcolo:{' '}
          {o.previousYearSource === 'dichiarazione'
            ? `dichiarazione ${o.previousYear}`
            : `ricavi ${o.previousYear} inseriti a mano`}
          . Se salti un mese, le quote successive si ricalcolano.
        </p>
      </Card>
      <FundSummary />

      <p className="disclaimer">
        Stime calcolate sui dati inseriti
        {o.parametersValidated ? '' : ' e su parametri non ancora verificati'}: non sostituiscono il
        commercialista.
      </p>

      <SavingDialog open={saving} onClose={() => setSaving(false)} o={o} />
      <EstimateDialog open={estimating} onClose={() => setEstimating(false)} o={o} />
    </div>
  );
}

function SavingDialog({ open, onClose, o }: { open: boolean; onClose: () => void; o: Overview }) {
  const m = o.plan.months[0];
  const monthIso = `${o.today.slice(0, 7)}-01`;
  const [amount, setAmount] = useState<number | null>(m?.savedCents ?? m?.targetCents ?? 0);
  const save = useSaveSaving();
  return (
    <Dialog open={open} onClose={onClose} title={`Accantonamento di ${month(monthIso)}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (amount === null) return;
          save.mutate(
            { month: monthIso, savedCents: amount, targetCents: m?.targetCents ?? 0 },
            { onSuccess: onClose },
          );
        }}
      >
        <MoneyInput
          label="Quanto hai messo da parte questo mese?"
          value={amount}
          onChange={setAmount}
          hint={m ? `Quota suggerita: ${money(m.targetCents)}` : undefined}
        />
        {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
        <Button type="submit" loading={save.isPending}>
          Salva
        </Button>
      </form>
    </Dialog>
  );
}

function EstimateDialog({ open, onClose, o }: { open: boolean; onClose: () => void; o: Overview }) {
  const [custom, setCustom] = useState<number | null>(
    o.estimate.isCustom ? o.estimate.baseRevenueCents : null,
  );
  const [adj, setAdj] = useState(o.estimate.adjustmentBp / 100);
  const save = useSaveEstimate();
  const base = custom ?? o.results[o.previousYear]!.revenueCents;
  const preview = Math.round(base * (1 + adj / 100));
  return (
    <Dialog open={open} onClose={onClose} title={`Stima dei ricavi ${o.currentYear}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(
            {
              year: o.currentYear,
              estimatedRevenueCents: custom,
              estimateAdjustmentBp: Math.round(adj * 100),
            },
            { onSuccess: onClose },
          );
        }}
      >
        <p className="muted small">
          Di partenza usiamo i ricavi {o.previousYear} (
          {money(o.results[o.previousYear]!.revenueCents, { round: true })}). Puoi indicare una
          cifra diversa o correggerla in percentuale.
        </p>
        <MoneyInput
          label="Ricavi previsti (lascia vuoto per usare l'anno scorso)"
          value={custom}
          onChange={setCustom}
          optional
        />
        <div className="field">
          <label htmlFor="adj">
            Correzione: {adj > 0 ? '+' : ''}
            {adj}%
          </label>
          <input
            id="adj"
            type="range"
            min={-50}
            max={50}
            step={5}
            value={adj}
            onChange={(e) => setAdj(Number(e.target.value))}
          />
        </div>
        <p>
          Nuova stima: <strong>{money(preview, { round: true })}</strong>
        </p>
        {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
        <Button type="submit" loading={save.isPending}>
          Ricalcola il piano
        </Button>
      </form>
    </Dialog>
  );
}
