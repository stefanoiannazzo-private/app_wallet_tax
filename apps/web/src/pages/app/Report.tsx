import type { Overview, Profile } from '@wallet/shared';
import { useState } from 'react';
import { Navigate } from 'react-router';
import { Paywall } from '../../components/Paywall';
import { Alert, Button, Loading } from '../../components/ui';
import { useMe } from '../../lib/auth';
import { useFeature } from '../../lib/features';
import { date, money, percent } from '../../lib/format';
import { isMissing, useOverview, useProfile } from '../../lib/queries';
import {
  availableYears,
  buildYearReport,
  downloadText,
  reportCsv,
  schemeLabel,
  type YearReport,
} from '../../lib/report';

const STATUS = {
  pagata: 'Pagata',
  da_pagare: 'Da pagare',
  scaduta: 'Non registrata',
  precedente: 'Prima dell’iscrizione',
} as const;

export function ReportPage() {
  const overview = useOverview();
  const profile = useProfile();
  const allowed = useFeature('export_commercialista');
  if (overview.isLoading || profile.isLoading) return <Loading />;
  if (overview.error) return <Alert kind="error">{overview.error.message}</Alert>;
  if (isMissing(overview.data) || !profile.data) return <Navigate to="/" replace />;
  if (!allowed) return <Paywall title="Riepilogo per il commercialista" />;
  return <Report o={overview.data as Overview} profile={profile.data} />;
}

function Report({ o, profile }: { o: Overview; profile: Profile }) {
  const years = availableYears(o);
  const [year, setYear] = useState(o.previousYear);
  const { data: me } = useMe();
  const rep = buildYearReport(o, year);
  if (!rep) return null;
  return (
    <div className="report">
      <div className="row no-print">
        <h1 className="spacer">Riepilogo per il commercialista</h1>
      </div>
      <div className="row no-print report-actions">
        <div className="segmented" role="tablist" aria-label="Anno">
          {years.map((y) => (
            <button
              key={y}
              role="tab"
              aria-selected={y === year}
              className={y === year ? 'active' : ''}
              onClick={() => setYear(y)}
            >
              {y}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <Button
          variant="secondary"
          onClick={() => downloadText(`riepilogo-${year}.csv`, reportCsv(rep, profile))}
        >
          Scarica CSV
        </Button>
        <Button onClick={() => window.print()}>Stampa o salva PDF</Button>
      </div>

      <header className="report-head">
        <h2>
          Riepilogo {year}
          {rep.estimated ? <span className="badge">stima</span> : null}
        </h2>
        <p className="small muted">
          Regime forfettario · {schemeLabel(profile.scheme)}
          {me ? ` · ${me.email}` : ''}
          {profile.paymentDetails.taxCode ? ` · C.F. ${profile.paymentDetails.taxCode}` : ''} ·
          generato il {date(o.today)}
        </p>
      </header>

      {rep.estimated ? (
        <Alert kind="info">
          L’anno {year} non è ancora chiuso o dichiarato: gli importi sono una stima sui ricavi
          previsti.
        </Alert>
      ) : null}
      {!o.parametersValidated ? (
        <Alert kind="warning">
          I parametri fiscali usati per i calcoli non sono ancora stati validati: verifica gli
          importi prima di usarli.
        </Alert>
      ) : null}

      <ReportTotals rep={rep} />

      <section className="card">
        <h3>Attività</h3>
        <table className="table">
          <thead>
            <tr>
              <th>ATECO</th>
              <th className="r">Ricavi</th>
              <th className="r">Coefficiente</th>
              <th className="r">Reddito lordo</th>
            </tr>
          </thead>
          <tbody>
            {rep.activities.map((a) => (
              <tr key={a.atecoCode}>
                <td>{a.atecoCode}</td>
                <td className="r">{money(a.revenueCents)}</td>
                <td className="r">{percent(a.coefficientBp)}</td>
                <td className="r">{money(a.grossIncomeCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h3>Versamenti con scadenza nel {year}</h3>
        {rep.payments.length === 0 ? (
          <p className="muted small">
            Nessuna scadenza nel {year} tra quelle che l’app conosce (da giugno {o.currentYear} a
            giugno {o.currentYear + 1}).
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Scadenza</th>
                <th>Descrizione</th>
                <th className="r">Dovuto</th>
                <th>Versamento</th>
              </tr>
            </thead>
            <tbody>
              {rep.payments.map((d) => (
                <tr key={d.key}>
                  <td className="r">{date(d.date)}</td>
                  <td>
                    {d.label}
                    <ul className="small muted plain">
                      {d.components.map((c) => (
                        <li key={c.kind + c.label}>
                          {c.label}: {money(c.amountCents)}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="r">{money(d.amountCents)}</td>
                  <td className="small">
                    {d.payment
                      ? `${money(d.payment.amountCents)} il ${date(d.payment.paidOn)}`
                      : STATUS[d.status]}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={2}>Totale</th>
                <th className="r">{money(rep.dueInYearCents)}</th>
                <th className="small">versati {money(rep.paidInYearCents)}</th>
              </tr>
            </tfoot>
          </table>
        )}
      </section>
      <p className="small muted">
        Documento generato da App Wallet Tax a scopo di simulazione. Non sostituisce la
        dichiarazione dei redditi né il parere del commercialista.
      </p>
    </div>
  );
}

function ReportTotals({ rep }: { rep: YearReport }) {
  const rows: [string, string][] = [
    ['Ricavi', money(rep.revenueCents)],
    ['Reddito lordo (ricavi × coefficiente)', money(rep.grossIncomeCents)],
    ['Contributi versati nell’anno e dedotti', `− ${money(rep.contributionsDeductedCents)}`],
    ['Reddito imponibile', money(rep.taxableIncomeCents)],
    [`Imposta sostitutiva (${percent(rep.taxRateBp)})`, money(rep.taxCents)],
  ];
  if (rep.fixedContributionsCents > 0)
    rows.push(['Contributi fissi sul minimale', money(rep.fixedContributionsCents)]);
  rows.push(['Contributi in percentuale sul reddito', money(rep.variableContributionsCents)]);
  return (
    <section className="card">
      <h3>Reddito, imposta e contributi</h3>
      <table className="table">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td className="r">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
