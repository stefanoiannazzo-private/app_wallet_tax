import type { Overview, OverviewDeadline } from '@wallet/shared';
import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { MoneyInput } from '../../components/MoneyInput';
import { Alert, Button, Field, Loading } from '../../components/ui';
import { date, money } from '../../lib/format';
import { isMissing, useDeletePayment, useOverview, useSavePayment } from '../../lib/queries';

const STATUS: Record<OverviewDeadline['status'], { label: string; cls: string }> = {
  pagata: { label: 'Pagata', cls: 'badge-ok' },
  scaduta: { label: 'Non registrata', cls: 'badge-danger' },
  da_pagare: { label: 'Da pagare', cls: '' },
  precedente: { label: 'Passata', cls: '' },
};

export function DeadlinesPage() {
  const { data, isLoading, error } = useOverview();
  const [paying, setPaying] = useState<OverviewDeadline | null>(null);
  const undo = useDeletePayment();
  if (isLoading) return <Loading />;
  if (error) return <Alert kind="error">{error.message}</Alert>;
  if (isMissing(data)) return <Navigate to="/" replace />;
  const o = data as Overview;
  const past = o.deadlines.filter((d) => d.status === 'precedente');

  return (
    <div>
      <div className="row">
        <h1 className="spacer">Scadenzario</h1>
        <Link to="/riepilogo" className="small">
          Riepilogo per il commercialista
        </Link>
      </div>
      <p className="muted">
        Saldo, acconti, contributi ed eventi straordinari fino a giugno {o.currentYear + 1}. Quando
        paghi con F24, segna qui il versamento: il piano si aggiorna.
      </p>
      {past.length > 0 ? (
        <details className="card">
          <summary>
            {past.length} scadenze precedenti alla tua iscrizione{' '}
            <span className="muted small">(si considerano già pagate)</span>
          </summary>
          <ul className="list">
            {past.map((d) => (
              <li key={d.key}>
                <span className="spacer">
                  <strong className="num">{date(d.date)}</strong> {d.label}
                </span>
                <span className="num">{money(d.amountCents)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="card">
        <ul className="list">
          {o.deadlines
            .filter((d) => d.status !== 'precedente')
            .map((d) => (
              <li key={d.key} className="deadline">
                <div className="spacer">
                  <div className="row">
                    <strong className="num">{date(d.date)}</strong>
                    <span className={`badge ${STATUS[d.status].cls}`}>
                      {STATUS[d.status].label}
                    </span>
                    {d.estimated && d.status !== 'pagata' ? (
                      <span className="badge">stima</span>
                    ) : null}
                  </div>
                  <div>{d.label}</div>
                  <details>
                    <summary className="small muted">Dettaglio</summary>
                    <ul className="small">
                      {d.components.map((c) => (
                        <li key={c.kind + c.label}>
                          {c.label}: {money(c.amountCents)}
                        </li>
                      ))}
                    </ul>
                  </details>
                  {!d.eventId && d.status !== 'pagata' ? (
                    <Link to={`/scadenze/${encodeURIComponent(d.key)}/f24`} className="small">
                      Prospetto F24
                    </Link>
                  ) : null}
                  {d.payment ? (
                    <span className="small muted">
                      Versati {money(d.payment.amountCents)} il {date(d.payment.paidOn)}
                    </span>
                  ) : null}
                </div>
                <div className="deadline-side">
                  <span className="num strong">{money(d.amountCents)}</span>
                  {d.payment ? (
                    <button className="link small" onClick={() => undo.mutate(d.key)}>
                      Annulla
                    </button>
                  ) : (
                    <Button
                      variant="secondary"
                      className="btn btn-secondary btn-small"
                      onClick={() => setPaying(d)}
                    >
                      Segna pagata
                    </Button>
                  )}
                </div>
              </li>
            ))}
        </ul>
      </div>
      {paying ? <PayDialog d={paying} today={o.today} onClose={() => setPaying(null)} /> : null}
    </div>
  );
}

function PayDialog({
  d,
  today,
  onClose,
}: {
  d: OverviewDeadline;
  today: string;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState<number | null>(d.amountCents);
  const [paidOn, setPaidOn] = useState(d.date < today ? d.date : today);
  const save = useSavePayment();
  return (
    <Dialog open onClose={onClose} title="Registra il versamento">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (amount === null) return;
          save.mutate({ key: d.key, paidOn, amountCents: amount }, { onSuccess: onClose });
        }}
      >
        <p className="small">{d.label}</p>
        <MoneyInput label="Importo versato" value={amount} onChange={setAmount} />
        <Field
          label="Data del versamento"
          type="date"
          value={paidOn}
          max={today}
          onChange={(e) => setPaidOn(e.target.value)}
        />
        {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
        <Button type="submit" loading={save.isPending}>
          Salva
        </Button>
      </form>
    </Dialog>
  );
}
