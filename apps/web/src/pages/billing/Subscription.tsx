import type { PlanInfo } from '@wallet/shared';
import { FEATURES } from '@wallet/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert, Button, Card, Loading } from '../../components/ui';
import { api } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { money } from '../../lib/format';

const STATUS = {
  trialing: 'In prova gratuita',
  active: 'Attivo',
  past_due: 'Pagamento non riuscito',
  canceled: 'Annullato',
  incomplete: 'Da completare',
  none: 'Nessun abbonamento',
};

export function SubscriptionPage() {
  const { data: me } = useMe();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const [interval, setInterval] = useState<'month' | 'year'>('year');
  const { data: plans, isLoading } = useQuery({
    queryKey: ['plans'],
    queryFn: () => api<PlanInfo[]>('/billing/plans'),
  });
  const checkout = useMutation({
    mutationFn: (planId: string) =>
      api<{ url: string }>('/billing/checkout', { body: { planId, interval } }),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const portal = useMutation({
    mutationFn: () => api<{ url: string }>('/billing/portal', { method: 'POST', body: {} }),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  useEffect(() => {
    // Dopo il ritorno da Stripe il webhook può arrivare con qualche secondo di ritardo.
    if (params.get('esito') === 'ok') {
      const t = setTimeout(() => qc.invalidateQueries({ queryKey: ['me'] }), 2500);
      return () => clearTimeout(t);
    }
  }, [params, qc]);

  if (isLoading || !me) return <Loading />;
  const ent = me.entitlements;

  return (
    <div>
      <h1>Abbonamento</h1>
      {params.get('esito') === 'ok' ? (
        <Alert kind="success">Grazie! Il pagamento è andato a buon fine.</Alert>
      ) : null}
      {params.get('esito') === 'annullato' ? (
        <Alert kind="info">Pagamento annullato, nessun addebito.</Alert>
      ) : null}
      <Card title="Il tuo piano">
        <p>
          <strong>{ent.plan?.name ?? 'Nessuno'}</strong> · {STATUS[ent.status]}
          {ent.periodEnd ? (
            <span className="muted">
              {' '}
              ·{' '}
              {ent.status === 'trialing'
                ? 'fino al'
                : ent.cancelAtPeriodEnd
                  ? 'termina il'
                  : 'rinnovo il'}{' '}
              {new Date(ent.periodEnd).toLocaleDateString('it-IT')}
            </span>
          ) : null}
        </p>
        {!ent.billingEnabled ? (
          <p className="muted small">
            I pagamenti non sono ancora attivi: durante la beta tutte le funzioni sono incluse.
          </p>
        ) : ent.status === 'active' || ent.status === 'past_due' ? (
          <Button variant="secondary" loading={portal.isPending} onClick={() => portal.mutate()}>
            Gestisci pagamento e fatture
          </Button>
        ) : null}
      </Card>

      {ent.billingEnabled ? (
        <>
          <div className="row" role="radiogroup" aria-label="Fatturazione">
            <label className="choice">
              <input
                type="radio"
                checked={interval === 'month'}
                onChange={() => setInterval('month')}
              />{' '}
              Mensile
            </label>
            <label className="choice">
              <input
                type="radio"
                checked={interval === 'year'}
                onChange={() => setInterval('year')}
              />{' '}
              Annuale
            </label>
          </div>
          {checkout.error ? <Alert kind="error">{checkout.error.message}</Alert> : null}
          <div className="grid grid-2" style={{ marginTop: '1rem' }}>
            {plans?.map((p) => {
              const price = interval === 'month' ? p.priceMonthlyCents : p.priceYearlyCents;
              return (
                <Card key={p.id} title={p.name}>
                  <p className="stat-value">
                    {price != null ? money(price) : '—'}
                    <span className="muted small"> / {interval === 'month' ? 'mese' : 'anno'}</span>
                  </p>
                  <ul className="small">
                    {FEATURES.map((f) => (
                      <li key={f.key} className={p.features.includes(f.key) ? '' : 'muted strike'}>
                        {f.description}
                      </li>
                    ))}
                  </ul>
                  <Button
                    onClick={() => checkout.mutate(p.id)}
                    loading={checkout.isPending && checkout.variables === p.id}
                    disabled={ent.status === 'active' && ent.plan?.id === p.id}
                  >
                    {ent.status === 'active' && ent.plan?.id === p.id
                      ? 'Piano attuale'
                      : `Scegli ${p.name}`}
                  </Button>
                </Card>
              );
            })}
          </div>
          <p className="muted small">
            Pagamento sicuro con Stripe. Puoi disdire quando vuoi dal portale clienti.
          </p>
        </>
      ) : null}
    </div>
  );
}
