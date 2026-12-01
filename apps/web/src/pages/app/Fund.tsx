import type { Fund } from '@wallet/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { MoneyInput } from '../../components/MoneyInput';
import { Paywall } from '../../components/Paywall';
import { Alert, Button, Card, Field, Loading } from '../../components/ui';
import { useFeature } from '../../lib/features';
import { date, money, month } from '../../lib/format';
import {
  useAddFundMovement,
  useDeleteFundMovement,
  useFund,
  useFundSettings,
  useStartFund,
} from '../../lib/queries';

export function FundPage() {
  const allowed = useFeature('fondo_cinque_anni');
  const { data, isLoading, error } = useFund(allowed);
  if (!allowed) return <Paywall title="Fondo dei 5 anni" />;
  if (isLoading) return <Loading />;
  if (error) return <Alert kind="error">{error.message}</Alert>;
  return data!.active ? <ActiveFund f={data!} /> : <StartFund f={data!} />;
}

function StartFund({ f }: { f: Fund }) {
  const start = useStartFund();
  const [target, setTarget] = useState<number | null>(f.suggestedTargetCents);
  const [monthly, setMonthly] = useState<number | null>(f.suggestedMonthlyCents);
  return (
    <div>
      <h1>Fondo dei 5 anni</h1>
      <Card>
        <p>
          Un salvadanaio per i periodi difficili: scegli quanto vuoi avere da parte tra cinque anni
          e quanto aggiungere ogni mese, oltre al piano delle scadenze.
        </p>
        {f.targetSource ? (
          <p className="small muted">
            Ti suggeriamo un anno di imposta e contributi stimati per il {f.targetSource.year} (
            {money(f.suggestedTargetCents ?? 0, { round: true })}), cioè{' '}
            {money(f.suggestedMonthlyCents ?? 0)} al mese per 60 mesi. Puoi cambiarli quando vuoi.
          </p>
        ) : null}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start.mutate({ targetCents: target, monthlyCents: monthly });
          }}
        >
          <MoneyInput label="Obiettivo tra 5 anni" value={target} onChange={setTarget} required />
          <MoneyInput label="Quota mensile" value={monthly} onChange={setMonthly} required />
          <p className="small muted">
            È un fondo virtuale: l’app non custodisce denaro. Tieni i soldi su un conto separato e
            registra qui versamenti e prelievi.
          </p>
          {start.error ? <Alert kind="error">{start.error.message}</Alert> : null}
          <Button type="submit" loading={start.isPending}>
            Attiva il fondo
          </Button>
        </form>
      </Card>
    </div>
  );
}

function ActiveFund({ f }: { f: Fund }) {
  const [moving, setMoving] = useState<'versamento' | 'prelievo' | null>(null);
  const [settings, setSettings] = useState(false);
  const del = useDeleteFundMovement();
  const s = f.status;
  if (!s)
    return (
      <div>
        <h1>Fondo dei 5 anni</h1>
        <Alert kind="info">Completa i dati dell’anno chiuso per calcolare l’obiettivo.</Alert>
      </div>
    );
  const due = Math.max(0, s.monthlyCents - f.thisMonthCents);
  // Margine sopra la barra più alta per il suo valore.
  const max = Math.max(s.targetCents, ...s.yearly.map((y) => y.projectedCents), 1) * 1.18;
  return (
    <div>
      <h1>Fondo dei 5 anni</h1>
      <section className="card hero">
        <div className="stat">
          <span className="stat-label">Nel fondo</span>
          <span className="stat-value big">{money(s.balanceCents)}</span>
          <div className="progress" aria-label={`Obiettivo al ${Math.round(s.progressBp / 100)}%`}>
            <span style={{ width: `${s.progressBp / 100}%` }} />
          </div>
          <span className="small muted">
            {Math.round(s.progressBp / 100)}% dell’obiettivo di{' '}
            {money(s.targetCents, { round: true })}
            {s.monthsLeft > 0
              ? ` · mese ${s.monthNumber} di 60, fino a ${month(s.endsOn)}`
              : ' · periodo concluso'}
          </span>
        </div>
        {s.reached ? (
          <Alert kind="success">Obiettivo raggiunto: hai da parte un anno di tasse.</Alert>
        ) : (
          <div className="stat">
            <span className="stat-label">Quota di questo mese</span>
            <span className="stat-value">{money(s.monthlyCents)}</span>
            <span className="small muted">
              {f.thisMonthCents > 0
                ? due > 0
                  ? `Versati ${money(f.thisMonthCents)}, mancano ${money(due)}`
                  : `Versati ${money(f.thisMonthCents)}: quota coperta`
                : 'La quota che hai scelto'}
            </span>
          </div>
        )}
        <div className="row">
          <Button onClick={() => setMoving('versamento')}>Registra versamento</Button>
          <Button variant="secondary" onClick={() => setMoving('prelievo')}>
            Prelievo
          </Button>
          <button className="link small" onClick={() => setSettings(true)}>
            Obiettivo e quota
          </button>
        </div>
      </section>

      <Card title="Proiezione a 5 anni">
        <div className="fund-chart" role="img" aria-label="Saldo previsto alla fine di ogni anno">
          {s.yearly.map((y) => (
            <div key={y.year} className="fund-bar">
              <span className="fund-bar-track">
                <span
                  className="fund-bar-fill"
                  style={{ height: `${(y.projectedCents / max) * 100}%` }}
                />
                <span
                  className="fund-bar-value num"
                  style={{ bottom: `${(y.projectedCents / max) * 100}%` }}
                >
                  {money(y.projectedCents, { round: true })}
                </span>
              </span>
              <span className="fund-bar-label">Anno {y.year}</span>
            </div>
          ))}
          <span className="fund-target-area" aria-hidden>
            <span className="fund-target" style={{ bottom: `${(s.targetCents / max) * 100}%` }} />
          </span>
        </div>
        <p className="small muted">
          Versando la quota ogni mese.
          {f.targetOverrideCents == null && f.targetSource
            ? ` L’obiettivo segue la stima di imposta e contributi del ${f.targetSource.year}.`
            : ''}
        </p>
      </Card>

      <Card title="Movimenti">
        {f.movements.length === 0 ? (
          <p className="muted small">Nessun movimento registrato.</p>
        ) : (
          <ul className="list">
            {f.movements.map((m) => (
              <li key={m.id}>
                <span className="spacer">
                  <strong className="num">{date(m.on)}</strong>{' '}
                  {m.kind === 'versamento' ? 'Versamento' : 'Prelievo'}
                  {m.note ? <span className="small muted"> · {m.note}</span> : null}
                </span>
                <span className={`num ${m.kind === 'prelievo' ? 'negative' : ''}`}>
                  {m.kind === 'prelievo' ? '− ' : ''}
                  {money(m.amountCents)}
                </span>
                <button className="link small" onClick={() => del.mutate(m.id)}>
                  Elimina
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="small muted">Fondo virtuale: l’app non custodisce denaro e non fa pagamenti.</p>
      {moving ? (
        <MovementDialog
          kind={moving}
          suggested={moving === 'versamento' ? due || s.monthlyCents : null}
          onClose={() => setMoving(null)}
        />
      ) : null}
      {settings ? <SettingsDialog f={f} onClose={() => setSettings(false)} /> : null}
    </div>
  );
}

function today() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
}

function MovementDialog({
  kind,
  suggested,
  onClose,
}: {
  kind: 'versamento' | 'prelievo';
  suggested: number | null;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState<number | null>(suggested);
  const [on, setOn] = useState(today());
  const [note, setNote] = useState('');
  const add = useAddFundMovement();
  return (
    <Dialog
      open
      onClose={onClose}
      title={kind === 'versamento' ? 'Versamento nel fondo' : 'Prelievo dal fondo'}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!amount) return;
          add.mutate(
            { kind, on, amountCents: amount, note: note.trim() || null },
            { onSuccess: onClose },
          );
        }}
      >
        <MoneyInput label="Importo" value={amount} onChange={setAmount} required />
        <Field
          label="Data"
          type="date"
          value={on}
          max={today()}
          onChange={(e) => setOn(e.target.value)}
        />
        <Field
          label="Nota (facoltativa)"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder={kind === 'prelievo' ? 'Es. mese senza incassi' : ''}
        />
        {add.error ? <Alert kind="error">{add.error.message}</Alert> : null}
        <Button type="submit" loading={add.isPending}>
          Salva
        </Button>
      </form>
    </Dialog>
  );
}

function SettingsDialog({ f, onClose }: { f: Fund; onClose: () => void }) {
  const [target, setTarget] = useState<number | null>(
    f.targetOverrideCents ?? f.status?.targetCents ?? null,
  );
  const [monthly, setMonthly] = useState<number | null>(
    f.monthlyOverrideCents ?? f.status?.monthlyCents ?? null,
  );
  const save = useFundSettings();
  return (
    <Dialog open onClose={onClose} title="Obiettivo e quota">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ targetCents: target, monthlyCents: monthly }, { onSuccess: onClose });
        }}
      >
        <MoneyInput
          label="Obiettivo tra 5 anni"
          value={target}
          onChange={setTarget}
          required
          hint={
            f.suggestedTargetCents
              ? `Suggerito: ${money(f.suggestedTargetCents, { round: true })}, un anno di tasse`
              : undefined
          }
        />
        <MoneyInput
          label="Quota mensile"
          value={monthly}
          onChange={setMonthly}
          required
          hint={
            target
              ? `Per arrivarci in tempo: ${money(Math.ceil(Math.max(0, target - (f.status?.balanceCents ?? 0)) / Math.max(1, f.status?.monthsLeft ?? 60)))} al mese`
              : undefined
          }
        />
        {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
        <Button type="submit" loading={save.isPending}>
          Salva
        </Button>
      </form>
    </Dialog>
  );
}

/** Riquadro in panoramica (F4-03). */
export function FundSummary() {
  const allowed = useFeature('fondo_cinque_anni');
  const { data } = useFund(allowed);
  if (!allowed || !data) return null;
  const s = data.status;
  return (
    <Card
      title="Fondo dei 5 anni"
      action={
        <Link to="/fondo" className="small">
          {data.active ? 'Apri' : 'Scopri'}
        </Link>
      }
    >
      {data.active && s ? (
        <div className="stat">
          <span className="stat-value">{money(s.balanceCents, { round: true })}</span>
          <div className="progress" aria-label={`Obiettivo al ${Math.round(s.progressBp / 100)}%`}>
            <span style={{ width: `${s.progressBp / 100}%` }} />
          </div>
          <span className="small muted">
            {Math.round(s.progressBp / 100)}% di {money(s.targetCents, { round: true })} · quota del
            mese {money(s.monthlyCents)}
          </span>
        </div>
      ) : (
        <p className="small muted">
          Metti da parte un anno di tasse in cinque anni, per i mesi senza incassi.
        </p>
      )}
    </Card>
  );
}
