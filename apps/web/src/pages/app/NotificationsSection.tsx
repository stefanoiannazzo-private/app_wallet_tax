import type { NotificationSettings, NotificationState } from '@wallet/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Loading } from '../../components/ui';
import { api } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { currentSubscription, disablePush, enablePush, pushSupport } from '../../lib/push';

/** Preferenze dei promemoria (F1-13): email e notifiche push. */
export function NotificationsSection() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<NotificationState>('/notifications'),
  });
  const save = useMutation({
    mutationFn: (s: NotificationSettings) =>
      api<NotificationState>('/notifications', { method: 'PUT', body: s }),
    onSuccess: (s) => qc.setQueryData(['notifications'], s),
  });
  if (isLoading || !data) return <Loading />;
  const settings: NotificationSettings = {
    deadlines: data.deadlines,
    daysBefore: data.daysBefore,
    monthly: data.monthly,
    email: data.email,
    push: data.push,
  };
  const set = (patch: Partial<NotificationSettings>) => save.mutate({ ...settings, ...patch });

  return (
    <div id="notifiche">
      <Card title="Promemoria">
        <fieldset className="checks" disabled={save.isPending}>
          <legend className="small muted">Cosa ricordarti</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.deadlines}
              onChange={(e) => set({ deadlines: e.target.checked })}
            />
            <span>
              Scadenze, a partire da{' '}
              <select
                aria-label="Giorni di anticipo"
                value={settings.daysBefore}
                disabled={!settings.deadlines}
                onChange={(e) => set({ daysBefore: Number(e.target.value) })}
              >
                {[1, 3, 7, 14, 30].map((d) => (
                  <option key={d} value={d}>
                    {d === 1 ? '1 giorno' : `${d} giorni`}
                  </option>
                ))}
              </select>{' '}
              prima
            </span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.monthly}
              onChange={(e) => set({ monthly: e.target.checked })}
            />
            <span>La quota da mettere da parte, all’inizio di ogni mese</span>
          </label>
        </fieldset>
        <fieldset className="checks" disabled={save.isPending}>
          <legend className="small muted">Come</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.email}
              onChange={(e) => set({ email: e.target.checked })}
            />
            <span>
              Email a {me?.email}
              {me && !me.emailVerified ? (
                <span className="small muted"> (dopo la conferma dell’indirizzo)</span>
              ) : null}
            </span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.push}
              onChange={(e) => set({ push: e.target.checked })}
            />
            <span>Notifiche sui dispositivi attivati</span>
          </label>
        </fieldset>
        {settings.push ? <PushDevice state={data} /> : null}
        {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
      </Card>
    </div>
  );
}

function PushDevice({ state }: { state: NotificationState }) {
  const qc = useQueryClient();
  const support = pushSupport();
  const [active, setActive] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tested, setTested] = useState(false);
  useEffect(() => {
    currentSubscription()
      .then((s) => setActive(!!s))
      .catch(() => setActive(false));
  }, []);

  if (!state.pushPublicKey)
    return <p className="small muted">Le notifiche push non sono ancora attive sul server.</p>;
  if (support === 'ios_install')
    return (
      <p className="small muted">
        Su iPhone le notifiche funzionano con l’app aggiunta alla schermata Home: tocca Condividi,
        poi “Aggiungi alla schermata Home”, e apri l’app da lì.
      </p>
    );
  if (support === 'unsupported')
    return <p className="small muted">Questo browser non supporta le notifiche push.</p>;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setActive(!!(await currentSubscription()));
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operazione non riuscita');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="push-device">
      <p className="small muted">
        {state.pushDevices === 0
          ? 'Nessun dispositivo attivato.'
          : state.pushDevices === 1
            ? '1 dispositivo attivato.'
            : `${state.pushDevices} dispositivi attivati.`}
      </p>
      <div className="row">
        {active ? (
          <>
            <Button
              variant="secondary"
              loading={busy}
              onClick={() =>
                run(async () => {
                  await api('/notifications/push/test', { method: 'POST', body: {} });
                  setTested(true);
                })
              }
            >
              Invia una prova
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => run(disablePush)}>
              Disattiva su questo dispositivo
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            loading={busy || active === null}
            onClick={() => run(() => enablePush(state.pushPublicKey!))}
          >
            Attiva su questo dispositivo
          </Button>
        )}
      </div>
      {tested ? <p className="small muted">Notifica di prova inviata.</p> : null}
      {error ? <Alert kind="error">{error}</Alert> : null}
    </div>
  );
}
