import type { PlanInfo, FeatureKey } from '@wallet/shared';
import type { TaxYearParameters } from '@wallet/tax-engine';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Button, Card, Field, Loading } from '../../components/ui';
import { api } from '../../lib/api';

type Tab = 'piani' | 'parametri' | 'ateco';

/** Pannello superadmin (F3-01, F1-03, F1-04). */
export function AdminPage() {
  const [tab, setTab] = useState<Tab>('piani');
  const { data: stats } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () =>
      api<{
        users: number;
        profiles: number;
        subscriptions: { status: string; planId: string; n: number }[];
        waitlist: number;
      }>('/admin/stats'),
  });
  return (
    <div>
      <h1>Pannello superadmin</h1>
      {stats ? (
        <p className="muted small">
          {stats.users} utenti · {stats.profiles} profili completati ·{' '}
          {stats.subscriptions.map((s) => `${s.n} ${s.planId} ${s.status}`).join(' · ')} ·{' '}
          <a href={`${import.meta.env.VITE_API_URL ?? ''}/api/admin/waitlist.csv`} download>
            {stats.waitlist} in lista d’attesa (CSV)
          </a>
        </p>
      ) : null}
      <div className="tabs" role="tablist">
        {(['piani', 'parametri', 'ateco'] as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? 'on' : ''}
            onClick={() => setTab(t)}
          >
            {t === 'piani'
              ? 'Piani e funzioni'
              : t === 'parametri'
                ? 'Parametri fiscali'
                : 'Catalogo ATECO'}
          </button>
        ))}
      </div>
      {tab === 'piani' ? (
        <PlansAdmin />
      ) : tab === 'parametri' ? (
        <ParametersAdmin />
      ) : (
        <AtecoAdmin />
      )}
    </div>
  );
}

function PlansAdmin() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: () =>
      api<{ plans: PlanInfo[]; features: { key: FeatureKey; description: string }[] }>(
        '/admin/plans',
      ),
  });
  const toggle = useMutation({
    mutationFn: ({ planId, key, enabled }: { planId: string; key: string; enabled: boolean }) =>
      api(`/admin/plans/${planId}/features/${key}`, { method: 'PUT', body: { enabled } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'plans'] }),
  });
  if (isLoading || !data) return <Loading />;
  return (
    <>
      <Card title="Funzioni per piano">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Funzione</th>
                {data.plans.map((p) => (
                  <th key={p.id} className="r">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.features.map((f) => (
                <tr key={f.key}>
                  <td>{f.description}</td>
                  {data.plans.map((p) => (
                    <td key={p.id} className="r">
                      <input
                        type="checkbox"
                        aria-label={`${f.description} nel piano ${p.name}`}
                        checked={p.features.includes(f.key)}
                        onChange={(e) =>
                          toggle.mutate({ planId: p.id, key: f.key, enabled: e.target.checked })
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Le modifiche valgono subito per tutti gli utenti del piano, senza rilasci.
        </p>
      </Card>
      {data.plans.map((p) => (
        <PlanEditor key={p.id} plan={p} />
      ))}
    </>
  );
}

function PlanEditor({ plan }: { plan: PlanInfo }) {
  const qc = useQueryClient();
  const [d, setD] = useState({
    name: plan.name,
    priceMonthlyCents: plan.priceMonthlyCents,
    priceYearlyCents: plan.priceYearlyCents,
    trialDays: plan.trialDays,
    active: plan.active,
    stripeMonthlyPriceId: plan.stripeMonthlyPriceId ?? null,
    stripeYearlyPriceId: plan.stripeYearlyPriceId ?? null,
  });
  const save = useMutation({
    mutationFn: () => api(`/admin/plans/${plan.id}`, { method: 'PUT', body: d }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'plans'] }),
  });
  const euro = (v: number | null) => (v == null ? '' : v / 100);
  const cents = (v: string) => (v === '' ? null : Math.round(Number(v) * 100));
  return (
    <Card title={`Piano ${plan.name}`}>
      <form
        className="grid grid-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Field label="Nome" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        <Field
          label="Giorni di prova"
          type="number"
          min={0}
          value={d.trialDays}
          onChange={(e) => setD({ ...d, trialDays: Number(e.target.value) })}
        />
        <Field
          label="Prezzo mensile (€)"
          type="number"
          step="0.01"
          value={euro(d.priceMonthlyCents)}
          onChange={(e) => setD({ ...d, priceMonthlyCents: cents(e.target.value) })}
        />
        <Field
          label="Prezzo annuale (€)"
          type="number"
          step="0.01"
          value={euro(d.priceYearlyCents)}
          onChange={(e) => setD({ ...d, priceYearlyCents: cents(e.target.value) })}
        />
        <Field
          label="Stripe price ID mensile"
          value={d.stripeMonthlyPriceId ?? ''}
          onChange={(e) => setD({ ...d, stripeMonthlyPriceId: e.target.value || null })}
          placeholder="price_…"
        />
        <Field
          label="Stripe price ID annuale"
          value={d.stripeYearlyPriceId ?? ''}
          onChange={(e) => setD({ ...d, stripeYearlyPriceId: e.target.value || null })}
          placeholder="price_…"
        />
        <label className="check">
          <input
            type="checkbox"
            checked={d.active}
            onChange={(e) => setD({ ...d, active: e.target.checked })}
          />{' '}
          Piano in vendita
        </label>
        <div className="row end">
          {save.isSuccess ? <span className="small muted">Salvato</span> : null}
          {save.error ? <span className="field-error">{save.error.message}</span> : null}
          <Button type="submit" loading={save.isPending}>
            Salva
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ParametersAdmin() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'params'],
    queryFn: () => api<TaxYearParameters[]>('/admin/parameters'),
  });
  const [year, setYear] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (p: TaxYearParameters) =>
      api(`/admin/parameters/${p.year}`, { method: 'PUT', body: p }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'params'] }),
  });
  if (isLoading || !data) return <Loading />;
  const selected = data.find((p) => p.year === year) ?? data.at(-1)!;
  const open = (p: TaxYearParameters) => {
    setYear(p.year);
    setText(JSON.stringify(p, null, 2));
    setParseError(null);
    save.reset();
  };
  return (
    <Card title="Parametri fiscali per anno">
      <div className="row">
        {data.map((p) => (
          <button
            key={p.year}
            className={`btn btn-small ${p.year === selected.year && text ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => open(p)}
          >
            {p.year} {p.validated ? '✓' : ''}
          </button>
        ))}
        <button
          className="btn btn-small btn-ghost"
          onClick={() => {
            const last = data.at(-1)!;
            open({ ...last, year: last.year + 1, validated: false });
          }}
        >
          + Nuovo anno
        </button>
      </div>
      {text ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              setParseError(null);
              save.mutate(JSON.parse(text) as TaxYearParameters);
            } catch {
              setParseError('JSON non valido');
            }
          }}
        >
          <p className="muted small">
            Importi in centesimi, percentuali in punti base (15% = 1500). Imposta{' '}
            <code>"validated": true</code> solo dopo la verifica del commercialista.
          </p>
          <textarea
            className="code"
            rows={24}
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
          />
          {parseError ? <Alert kind="error">{parseError}</Alert> : null}
          {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
          {save.isSuccess ? (
            <Alert kind="success">Parametri salvati: i calcoli li usano subito.</Alert>
          ) : null}
          <Button type="submit" loading={save.isPending}>
            Salva parametri {year}
          </Button>
        </form>
      ) : (
        <p className="muted">Scegli un anno da modificare.</p>
      )}
    </Card>
  );
}

function AtecoAdmin() {
  const [csv, setCsv] = useState('');
  const imp = useMutation({
    mutationFn: () =>
      api<{ imported: number; total: number }>('/admin/ateco/import', { body: { csv } }),
  });
  return (
    <Card title="Importa il catalogo ATECO">
      <p className="small">
        Incolla il file ISTAT ATECO 2025 in formato <code>codice;descrizione</code> (una riga per
        codice), oppure caricalo. Il coefficiente si ricava dal prefisso secondo i parametri
        dell'anno.
      </p>
      <input
        type="file"
        accept=".csv,.txt"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setCsv(await f.text());
        }}
      />
      <textarea
        className="code"
        rows={10}
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        placeholder="62.10.00;Attività di programmazione informatica"
      />
      {imp.error ? <Alert kind="error">{imp.error.message}</Alert> : null}
      {imp.data ? (
        <Alert kind="success">
          Importati {imp.data.imported} codici. Totale nel catalogo: {imp.data.total}.
        </Alert>
      ) : null}
      <Button onClick={() => imp.mutate()} loading={imp.isPending} disabled={!csv}>
        Importa
      </Button>
    </Card>
  );
}
