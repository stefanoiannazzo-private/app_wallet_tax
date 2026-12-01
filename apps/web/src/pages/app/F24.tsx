import type { Overview, PaymentDetails, Profile } from '@wallet/shared';
import { f24ForDeadline } from '@wallet/tax-engine';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { Paywall } from '../../components/Paywall';
import { Alert, Button, Field, Loading } from '../../components/ui';
import { useFeature } from '../../lib/features';
import { date, money } from '../../lib/format';
import { isMissing, useOverview, usePaymentDetails, useProfile } from '../../lib/queries';

/** Importo come va scritto nell'F24: "1234,56". */
const f24Amount = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export function F24Page() {
  const { key = '' } = useParams();
  const overview = useOverview();
  const profile = useProfile();
  const allowed = useFeature('prospetto_f24');
  if (overview.isLoading || profile.isLoading) return <Loading />;
  if (overview.error) return <Alert kind="error">{overview.error.message}</Alert>;
  if (isMissing(overview.data) || !profile.data) return <Navigate to="/" replace />;
  if (!allowed) return <Paywall title="Prospetto F24" />;
  const o = overview.data as Overview;
  const d = o.deadlines.find((x) => x.key === key);
  if (!d) return <Navigate to="/scadenze" replace />;
  return <F24 o={o} profile={profile.data} deadlineKey={d.key} />;
}

function F24({ o, profile, deadlineKey }: { o: Overview; profile: Profile; deadlineKey: string }) {
  const d = o.deadlines.find((x) => x.key === deadlineKey)!;
  const f24 = f24ForDeadline(d, profile.scheme);
  const [editing, setEditing] = useState(false);
  const pd = profile.paymentDetails;
  const missing = (v: string | null) => v ?? '—';
  const inpsMatricola = (reg: 'codice_fiscale' | 'posizione_inps') =>
    reg === 'codice_fiscale' ? missing(pd.taxCode) : missing(pd.inpsPosition);
  const needsInps = f24.inps.length > 0;
  const incomplete = !pd.taxCode || (needsInps && !pd.inpsOfficeCode);

  return (
    <div className="report">
      <div className="row no-print">
        <Link to="/scadenze" className="small">
          ← Scadenzario
        </Link>
      </div>
      <h1>Prospetto F24</h1>
      <p className="muted">
        {d.label}, scadenza {date(d.date)}. Copia questi dati nel modello F24 dell’home banking o di
        F24 Web: con la partita IVA il pagamento va fatto online.
      </p>
      {d.estimated ? (
        <Alert kind="warning">
          Alcuni importi sono stimati: aggiornali con i dati della dichiarazione prima di pagare.
        </Alert>
      ) : null}
      <Alert kind="info">
        Codici tributo e causali vanno confermati dal tuo commercialista insieme ai parametri
        fiscali dell’app.
      </Alert>

      <section className="card">
        <header className="card-header">
          <h2>Contribuente</h2>
          <button className="link small no-print" onClick={() => setEditing(true)}>
            {incomplete ? 'Completa i dati' : 'Modifica'}
          </button>
        </header>
        <table className="table">
          <tbody>
            <tr>
              <td>Codice fiscale</td>
              <td className="r copy-value">{missing(pd.taxCode)}</td>
            </tr>
            {needsInps ? (
              <>
                <tr>
                  <td>Codice sede INPS</td>
                  <td className="r copy-value">{missing(pd.inpsOfficeCode)}</td>
                </tr>
                {profile.scheme !== 'gestione_separata' ? (
                  <tr>
                    <td>Matricola / posizione INPS</td>
                    <td className="r copy-value">{missing(pd.inpsPosition)}</td>
                  </tr>
                ) : null}
              </>
            ) : null}
          </tbody>
        </table>
      </section>

      {f24.erario.length > 0 ? (
        <section className="card">
          <h3>Sezione Erario</h3>
          <div className="table-wrap">
            <table className="table f24-codes">
              <thead>
                <tr>
                  <th>Codice tributo</th>
                  <th>Anno di riferimento</th>
                  <th className="r">Importo a debito</th>
                </tr>
              </thead>
              <tbody>
                {f24.erario.map((l) => (
                  <tr key={l.code + l.referenceYear}>
                    <td>
                      {l.code}
                      <div className="small muted" style={{ fontFamily: 'var(--font)' }}>
                        {l.description}
                      </div>
                    </td>
                    <td className="copy-value">{l.referenceYear}</td>
                    <td className="r copy-value">{f24Amount(l.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {f24.inps.length > 0 ? (
        <section className="card">
          <h3>Sezione INPS</h3>
          <p className="small muted">
            In ogni riga: codice sede {missing(pd.inpsOfficeCode)}, matricola{' '}
            {inpsMatricola(f24.inps[0]!.registration)}.
          </p>
          <div className="table-wrap">
            <table className="table f24-codes">
              <thead>
                <tr>
                  <th>Causale</th>
                  <th>Periodo (da – a)</th>
                  <th className="r">Importo a debito</th>
                </tr>
              </thead>
              <tbody>
                {f24.inps.map((l) => (
                  <tr key={l.causale + l.periodFrom + l.description}>
                    <td>
                      {l.causale}
                      <div className="small muted" style={{ fontFamily: 'var(--font)' }}>
                        {l.description}
                      </div>
                    </td>
                    <td className="copy-value">
                      {l.periodFrom} – {l.periodTo}
                    </td>
                    <td className="r copy-value">{f24Amount(l.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="card">
        <div className="row">
          <strong className="spacer">Saldo finale F24</strong>
          <strong className="num">{money(f24.totalCents)}</strong>
        </div>
        {f24.other.length > 0 ? (
          <>
            <p className="small muted">Non fanno parte di questo F24:</p>
            <ul className="small">
              {f24.other.map((l) => (
                <li key={l.label}>
                  {l.label}: {money(l.amountCents)}. {l.reason}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      <div className="row no-print">
        <Button onClick={() => window.print()}>Stampa o salva PDF</Button>
      </div>
      {editing ? (
        <DetailsDialog value={pd} scheme={profile.scheme} onClose={() => setEditing(false)} />
      ) : null}
    </div>
  );
}

function DetailsDialog({
  value,
  scheme,
  onClose,
}: {
  value: PaymentDetails;
  scheme: Profile['scheme'];
  onClose: () => void;
}) {
  const [taxCode, setTaxCode] = useState(value.taxCode ?? '');
  const [office, setOffice] = useState(value.inpsOfficeCode ?? '');
  const [position, setPosition] = useState(value.inpsPosition ?? '');
  const save = usePaymentDetails();
  const orNull = (v: string) => (v.trim() === '' ? null : v.trim());
  return (
    <Dialog open onClose={onClose} title="Dati per l’F24">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(
            {
              taxCode: orNull(taxCode),
              inpsOfficeCode: orNull(office),
              inpsPosition: orNull(position),
            },
            { onSuccess: onClose },
          );
        }}
      >
        <Field
          label="Codice fiscale"
          value={taxCode}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={16}
          onChange={(e) => setTaxCode(e.target.value.toUpperCase())}
        />
        {scheme !== 'cassa_professionale' ? (
          <>
            <Field
              label="Codice sede INPS"
              value={office}
              inputMode="numeric"
              maxLength={4}
              onChange={(e) => setOffice(e.target.value)}
              hint="4 cifre: lo trovi in un F24 già pagato o nel cassetto previdenziale INPS"
            />
            {scheme !== 'gestione_separata' ? (
              <Field
                label="Matricola / posizione INPS"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                hint="Il codice della tua posizione artigiani o commercianti"
              />
            ) : null}
          </>
        ) : null}
        {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
        <Button type="submit" loading={save.isPending}>
          Salva
        </Button>
      </form>
    </Dialog>
  );
}
