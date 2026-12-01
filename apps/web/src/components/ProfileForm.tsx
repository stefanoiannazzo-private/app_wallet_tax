import type { Profile, ProfileInput } from '@wallet/shared';
import { useState } from 'react';
import { ApiError } from '../lib/api';
import { percent } from '../lib/format';
import { api } from '../lib/api';
import { useQueries } from '@tanstack/react-query';
import { AtecoPicker } from './AtecoPicker';
import { Alert, Button, Field } from './ui';
import type { AtecoHit } from '../lib/queries';

export type ProfileDraft = ProfileInput & { activities: { atecoCode: string; shareBp: number }[] };

export function emptyDraft(): ProfileDraft {
  return {
    vatOpenedOn: '',
    scheme: 'gestione_separata',
    reduction35: false,
    startupRate: false,
    advanceMethod: 'storico',
    cassaRateBp: null,
    cassaMinimumCents: null,
    activities: [],
  };
}

export function draftFromProfile(p: Profile): ProfileDraft {
  return {
    vatOpenedOn: p.vatOpenedOn,
    scheme: p.scheme,
    reduction35: p.reduction35,
    startupRate: p.startupRate,
    advanceMethod: p.advanceMethod,
    cassaRateBp: p.cassaRateBp,
    cassaMinimumCents: p.cassaMinimumCents,
    activities: p.activities.map((a) => ({ atecoCode: a.atecoCode, shareBp: a.shareBp })),
  };
}

/** Passo 1: partita IVA e attività. */
export function ActivitiesStep({
  draft,
  setDraft,
}: {
  draft: ProfileDraft;
  setDraft: (d: ProfileDraft) => void;
}) {
  const coeffs = useQueries({
    queries: draft.activities.map((a) => ({
      queryKey: ['coefficient', a.atecoCode],
      queryFn: () => api<AtecoHit>(`/catalog/coefficient/${a.atecoCode}`),
      staleTime: Infinity,
    })),
  });
  const total = draft.activities.reduce((s, a) => s + a.shareBp, 0);
  const setActs = (activities: ProfileDraft['activities']) => setDraft({ ...draft, activities });

  function add(code: string) {
    const acts = [...draft.activities, { atecoCode: code, shareBp: 0 }];
    // Ripartisce in parti uguali; l'utente può correggere.
    const each = Math.floor(10000 / acts.length);
    setActs(
      acts.map((a, i) => ({ ...a, shareBp: i === 0 ? 10000 - each * (acts.length - 1) : each })),
    );
  }

  return (
    <div className="grid">
      <Field
        label="Data di apertura della partita IVA"
        type="date"
        value={draft.vatOpenedOn}
        max={new Date().toISOString().slice(0, 10)}
        onChange={(e) => setDraft({ ...draft, vatOpenedOn: e.target.value })}
        required
      />
      <fieldset className="fieldset">
        <legend className="label">Aliquota dell'imposta sostitutiva</legend>
        <div className="choice-grid">
          <label className="choice">
            <input
              type="radio"
              name="rate"
              checked={!draft.startupRate}
              onChange={() => setDraft({ ...draft, startupRate: false })}
            />
            <span>
              <strong>15%</strong>
              <br />
              <span className="muted small">Aliquota ordinaria</span>
            </span>
          </label>
          <label className="choice">
            <input
              type="radio"
              name="rate"
              checked={draft.startupRate}
              onChange={() => setDraft({ ...draft, startupRate: true })}
            />
            <span>
              <strong>5% per i primi 5 anni</strong>
              <br />
              <span className="muted small">
                Nuova attività con i requisiti di legge: dal sesto anno si passa al 15%
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <div className="grid">
        <span className="label">Attività e quota dei ricavi</span>
        {draft.activities.length === 0 ? (
          <p className="muted small">Aggiungi almeno un codice ATECO.</p>
        ) : null}
        <ul className="list">
          {draft.activities.map((a, i) => {
            const info = coeffs[i]?.data;
            return (
              <li key={a.atecoCode}>
                <div className="spacer">
                  <strong>{a.atecoCode}</strong> <span className="small">{info?.description}</span>
                  <br />
                  <span className="muted small">
                    {info
                      ? `${info.groupLabel} · coefficiente ${percent(info.coefficientBp)}`
                      : '…'}
                  </span>
                </div>
                {draft.activities.length > 1 ? (
                  <label className="share">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      step={1}
                      aria-label={`Percentuale ricavi ${a.atecoCode}`}
                      value={a.shareBp / 100}
                      onChange={(e) =>
                        setActs(
                          draft.activities.map((x, j) =>
                            j === i
                              ? { ...x, shareBp: Math.round(Number(e.target.value) * 100) }
                              : x,
                          ),
                        )
                      }
                    />
                    %
                  </label>
                ) : null}
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  aria-label={`Rimuovi ${a.atecoCode}`}
                  onClick={() => {
                    const rest = draft.activities.filter((_, j) => j !== i);
                    setActs(rest.length === 1 ? [{ ...rest[0]!, shareBp: 10000 }] : rest);
                  }}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
        {draft.activities.length > 1 && total !== 10000 ? (
          <p className="field-error">
            Le percentuali sommano al {percent(total)}: devono fare 100%.
          </p>
        ) : null}
        {draft.activities.length < 5 ? (
          <AtecoPicker onPick={add} exclude={draft.activities.map((a) => a.atecoCode)} />
        ) : null}
      </div>
    </div>
  );
}

const SCHEMES: { id: ProfileDraft['scheme']; title: string; text: string }[] = [
  {
    id: 'gestione_separata',
    title: 'Gestione Separata INPS',
    text: 'Professionisti senza cassa (consulenti, grafici, sviluppatori…)',
  },
  { id: 'artigiani', title: 'Artigiani', text: 'Iscritti alla gestione artigiani INPS' },
  { id: 'commercianti', title: 'Commercianti', text: 'Iscritti alla gestione commercianti INPS' },
  {
    id: 'cassa_professionale',
    title: 'Cassa professionale',
    text: 'Avvocati, ingegneri, architetti, psicologi… con cassa propria',
  },
];

/** Passo 2: gestione previdenziale. */
export function SchemeStep({
  draft,
  setDraft,
}: {
  draft: ProfileDraft;
  setDraft: (d: ProfileDraft) => void;
}) {
  const ivs = draft.scheme === 'artigiani' || draft.scheme === 'commercianti';
  return (
    <div className="grid">
      <fieldset className="fieldset">
        <legend className="label">A quale gestione versi i contributi?</legend>
        <div className="choice-grid">
          {SCHEMES.map((s) => (
            <label className="choice" key={s.id}>
              <input
                type="radio"
                name="scheme"
                checked={draft.scheme === s.id}
                onChange={() => setDraft({ ...draft, scheme: s.id })}
              />
              <span>
                <strong>{s.title}</strong>
                <br />
                <span className="muted small">{s.text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {ivs ? (
        <label className="check">
          <input
            type="checkbox"
            checked={draft.reduction35 ?? false}
            onChange={(e) => setDraft({ ...draft, reduction35: e.target.checked })}
          />
          <span>Ho chiesto all'INPS la riduzione contributiva del 35% per i forfettari</span>
        </label>
      ) : null}
      {draft.scheme === 'cassa_professionale' ? (
        <div className="grid grid-2">
          <Field
            label="Aliquota contributiva della cassa (%)"
            type="number"
            min={0}
            max={50}
            step={0.01}
            value={draft.cassaRateBp == null ? '' : draft.cassaRateBp / 100}
            onChange={(e) =>
              setDraft({
                ...draft,
                cassaRateBp:
                  e.target.value === '' ? null : Math.round(Number(e.target.value) * 100),
              })
            }
            hint="Contributo soggettivo, es. 14,5"
          />
          <Field
            label="Contributo minimo annuo (€)"
            type="number"
            min={0}
            step={1}
            value={draft.cassaMinimumCents == null ? '' : draft.cassaMinimumCents / 100}
            onChange={(e) =>
              setDraft({
                ...draft,
                cassaMinimumCents:
                  e.target.value === '' ? null : Math.round(Number(e.target.value) * 100),
              })
            }
          />
          <p className="muted small">
            Per le casse il calcolo è semplificato (aliquota unica con minimo, tutto a saldo).
            Verifica le regole della tua cassa.
          </p>
        </div>
      ) : null}
      <fieldset className="fieldset">
        <legend className="label">Come calcoli gli acconti?</legend>
        <div className="choice-grid">
          <label className="choice">
            <input
              type="radio"
              name="adv"
              checked={draft.advanceMethod === 'storico'}
              onChange={() => setDraft({ ...draft, advanceMethod: 'storico' })}
            />
            <span>
              <strong>Storico</strong> <span className="muted small">(il più comune)</span>
              <br />
              <span className="muted small">
                Gli acconti si basano sull'imposta dell'anno prima
              </span>
            </span>
          </label>
          <label className="choice">
            <input
              type="radio"
              name="adv"
              checked={draft.advanceMethod === 'previsionale'}
              onChange={() => setDraft({ ...draft, advanceMethod: 'previsionale' })}
            />
            <span>
              <strong>Previsionale</strong>
              <br />
              <span className="muted small">
                Gli acconti si basano sulla stima dell'anno in corso
              </span>
            </span>
          </label>
        </div>
      </fieldset>
    </div>
  );
}

export function validateActivities(d: ProfileDraft): string | null {
  if (!d.vatOpenedOn) return 'Indica la data di apertura della partita IVA';
  if (d.activities.length === 0) return 'Aggiungi almeno un codice ATECO';
  if (d.activities.reduce((s, a) => s + a.shareBp, 0) !== 10000)
    return 'Le percentuali devono sommare al 100%';
  return null;
}

/** Modifica del profilo in una sola pagina (sezione Profilo). */
export function ProfileEditForm({
  initial,
  onSave,
  saving,
  error,
}: {
  initial: ProfileDraft;
  onSave: (d: ProfileDraft) => void;
  saving: boolean;
  error: Error | null;
}) {
  const [draft, setDraft] = useState(initial);
  const [local, setLocal] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = validateActivities(draft);
        setLocal(v);
        if (!v) onSave(draft);
      }}
    >
      {local ? <Alert kind="error">{local}</Alert> : null}
      {error ? (
        <Alert kind="error">{error instanceof ApiError ? error.message : 'Errore'}</Alert>
      ) : null}
      <ActivitiesStep draft={draft} setDraft={setDraft} />
      <SchemeStep draft={draft} setDraft={setDraft} />
      <div className="row end">
        <Button type="submit" loading={saving}>
          Salva profilo
        </Button>
      </div>
    </form>
  );
}
