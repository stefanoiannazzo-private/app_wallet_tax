import type { DocumentInfo, ExtraordinaryEvent } from '@wallet/shared';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { FileUpload } from '../../components/FileUpload';
import { MoneyInput } from '../../components/MoneyInput';
import { Alert, Button, Card, Field, Loading } from '../../components/ui';
import { date, money } from '../../lib/format';
import { Paywall } from '../../components/Paywall';
import { useFeature } from '../../lib/features';
import { documentUrl, useDeleteEvent, useEvents, useSaveEvent } from '../../lib/queries';

const CATEGORY = {
  multa: 'Multa',
  tributo: 'Tributo',
  cartella: 'Cartella',
  altro: 'Altro',
} as const;

export function EventsPage() {
  const { data = [], isLoading } = useEvents();
  const [editing, setEditing] = useState<ExtraordinaryEvent | 'new' | null>(null);
  const del = useDeleteEvent();
  const allowed = useFeature('eventi_straordinari');
  const canUpload = useFeature('archivio_documenti');
  if (isLoading) return <Loading />;
  if (!allowed && data.length === 0) return <Paywall title="Eventi straordinari" />;
  return (
    <div>
      <div className="row">
        <h1 className="spacer">Eventi straordinari</h1>
        {allowed ? <Button onClick={() => setEditing('new')}>Aggiungi</Button> : null}
      </div>
      <p className="muted">
        Multe, tributi locali, cartelle: inseriscili con importo e scadenza e il piano mensile li
        include subito.
      </p>
      {data.length === 0 ? (
        <Card>
          <p className="muted">Nessun evento. Quando ricevi un avviso, caricalo qui.</p>
        </Card>
      ) : (
        <div className="card">
          <ul className="list">
            {data.map((e) => (
              <li key={e.id}>
                <div className="spacer">
                  <div className="row">
                    <span className="badge">{CATEGORY[e.category]}</span>
                    <strong>{e.description}</strong>
                  </div>
                  <span className="small muted">
                    Scadenza {date(e.dueOn)}
                    {e.installments > 1 ? ` · ${e.installments} rate mensili` : ''}
                    {e.document ? (
                      <>
                        {' · '}
                        <a href={documentUrl(e.document.id)} target="_blank" rel="noreferrer">
                          documento
                        </a>
                      </>
                    ) : null}
                  </span>
                </div>
                <div className="deadline-side">
                  <span className="num strong">{money(e.amountCents)}</span>
                  <span className="row">
                    <button className="link small" onClick={() => setEditing(e)}>
                      Modifica
                    </button>
                    <button className="link small" onClick={() => del.mutate(e.id)}>
                      Elimina
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {editing ? (
        <EventDialog
          event={editing === 'new' ? null : editing}
          canUpload={canUpload}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function EventDialog({
  event,
  canUpload,
  onClose,
}: {
  event: ExtraordinaryEvent | null;
  canUpload: boolean;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<ExtraordinaryEvent['category']>(
    event?.category ?? 'multa',
  );
  const [description, setDescription] = useState(event?.description ?? '');
  const [amount, setAmount] = useState<number | null>(event?.amountCents ?? null);
  const [dueOn, setDueOn] = useState(event?.dueOn ?? '');
  const [installments, setInstallments] = useState(event?.installments ?? 1);
  const [doc, setDoc] = useState<DocumentInfo | null>(event?.document ?? null);
  const save = useSaveEvent();
  return (
    <Dialog open onClose={onClose} title={event ? 'Modifica evento' : 'Nuovo evento'}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(
            {
              ...(event ? { id: event.id } : {}),
              category,
              description,
              amountCents: amount ?? 0,
              dueOn,
              installments,
              documentId: doc?.id ?? null,
            },
            { onSuccess: onClose },
          );
        }}
      >
        {canUpload ? <FileUpload kind="evento" value={doc} onChange={setDoc} /> : null}
        <div className="field">
          <label htmlFor="cat">Tipo</label>
          <select
            id="cat"
            value={category}
            onChange={(e) => setCategory(e.target.value as ExtraordinaryEvent['category'])}
          >
            {Object.entries(CATEGORY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <Field
          label="Descrizione"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Es. multa divieto di sosta"
          required
        />
        <MoneyInput label="Importo" value={amount} onChange={setAmount} required />
        <Field
          label="Scadenza"
          type="date"
          value={dueOn}
          onChange={(e) => setDueOn(e.target.value)}
          required
        />
        <Field
          label="Numero di rate mensili"
          type="number"
          min={1}
          max={120}
          value={installments}
          onChange={(e) => setInstallments(Math.max(1, Number(e.target.value) || 1))}
          hint="1 se paghi in un'unica soluzione"
        />
        {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
        <Button type="submit" loading={save.isPending}>
          Salva e ricalcola il piano
        </Button>
      </form>
    </Dialog>
  );
}
