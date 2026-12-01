import { parseVisura, type VisuraData } from '@wallet/shared';
import { useId, useState } from 'react';
import { date } from '../lib/format';
import { pdfToText } from '../lib/pdfText';
import type { ProfileDraft } from './ProfileForm';
import { Alert, Button } from './ui';

/** Applica alla bozza del profilo i dati letti dalla visura. */
export function applyVisura(draft: ProfileDraft, v: VisuraData): ProfileDraft {
  const next = { ...draft };
  if (v.startedOn) next.vatOpenedOn = v.startedOn;
  if (v.activities.length) {
    const n = Math.min(v.activities.length, 5);
    const each = Math.floor(10000 / n);
    next.activities = v.activities.slice(0, n).map((a, i) => ({
      atecoCode: a.atecoCode,
      shareBp: i === 0 ? 10000 - each * (n - 1) : each,
    }));
  }
  if (v.artisan) next.scheme = 'artigiani';
  return next;
}

/**
 * Compila l'onboarding dalla visura camerale. Il PDF viene letto nel browser
 * e non viene caricato sul server.
 */
export function VisuraImport({
  draft,
  setDraft,
  extract = pdfToText,
}: {
  draft: ProfileDraft;
  setDraft: (d: ProfileDraft) => void;
  extract?: (file: File) => Promise<string>;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VisuraData | null>(null);
  const [applied, setApplied] = useState(false);

  async function read(file: File) {
    setError(null);
    setResult(null);
    setApplied(false);
    if (file.type && file.type !== 'application/pdf')
      return setError('Serve il PDF della visura scaricato dal Registro Imprese, non una foto.');
    setBusy(true);
    try {
      const text = await extract(file);
      if (text.trim().length < 50)
        return setError(
          'Il PDF non contiene testo leggibile (forse è una scansione). Inserisci i dati a mano.',
        );
      const v = parseVisura(text);
      if (!v.recognized)
        return setError('Non sembra una visura del Registro Imprese. Inserisci i dati a mano.');
      setResult(v);
    } catch {
      setError('Non riesco a leggere questo PDF. Inserisci i dati a mano.');
    } finally {
      setBusy(false);
    }
  }

  const usable = result && (result.activities.length > 0 || result.startedOn);

  return (
    <div className="visura">
      <div className="row between">
        <div>
          <strong>Hai la visura camerale?</strong>
          <p className="muted small" style={{ margin: 0 }}>
            Caricala e compiliamo noi codici ATECO, data di inizio e gestione INPS. Il file resta
            sul tuo dispositivo.
          </p>
        </div>
        <label htmlFor={id} className="btn btn-secondary">
          {busy ? 'Lettura…' : 'Carica la visura'}
          <input
            id={id}
            type="file"
            accept="application/pdf"
            className="visually-hidden"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {error ? <Alert kind="warning">{error}</Alert> : null}

      {result ? (
        <div className="visura-result" aria-live="polite">
          {result.soleTrader === false ? (
            <Alert kind="warning">
              La visura è di una società: il regime forfettario vale solo per le ditte individuali e
              i professionisti.
            </Alert>
          ) : null}
          {result.inactive ? (
            <Alert kind="warning">La visura indica un'impresa ancora inattiva.</Alert>
          ) : null}
          {!usable ? (
            <Alert kind="warning">
              Nella visura non ho trovato codici ATECO né la data di inizio attività. Inseriscili a
              mano qui sotto.
            </Alert>
          ) : (
            <>
              <p className="small" style={{ margin: '0.75rem 0 0.25rem' }}>
                Ecco cosa ho trovato:
              </p>
              <ul className="small visura-list">
                {result.startedOn ? <li>Inizio attività: {date(result.startedOn)}</li> : null}
                {result.activities.map((a) => (
                  <li key={a.atecoCode}>
                    <strong>{a.atecoCode}</strong> {a.description}
                    {a.primary ? ' (prevalente)' : ''}
                  </li>
                ))}
                {result.artisan ? (
                  <li>Iscritta all'albo artigiani: gestione INPS Artigiani</li>
                ) : null}
              </ul>
              {result.activities.some((a) => a.classification === 2007) ? (
                <p className="muted small">
                  Sono codici della vecchia classificazione ATECO 2007: controlla che corrispondano
                  a quelli attuali.
                </p>
              ) : null}
              {applied ? (
                <Alert kind="success">
                  Dati inseriti. Controllali e, se hai più attività, sistema le quote dei ricavi.
                </Alert>
              ) : (
                <Button
                  onClick={() => {
                    setDraft(applyVisura(draft, result));
                    setApplied(true);
                  }}
                >
                  Usa questi dati
                </Button>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
