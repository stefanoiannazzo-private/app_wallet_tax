import { useState } from 'react';
import type { DocumentInfo } from '@wallet/shared';
import { FileUpload } from './FileUpload';
import { MoneyInput } from './MoneyInput';

export interface PreviousYearDraft {
  mode: 'dichiarazione' | 'manuale';
  revenueCents: number | null;
  contributionsCents: number | null;
  taxDueCents: number | null;
  advancesPaidCents: number | null;
  contribAdvancesPaidCents: number | null;
  document: DocumentInfo | null;
}

export const emptyPreviousYear = (): PreviousYearDraft => ({
  mode: 'dichiarazione',
  revenueCents: null,
  contributionsCents: null,
  taxDueCents: null,
  advancesPaidCents: null,
  contribAdvancesPaidCents: null,
  document: null,
});

export function validatePreviousYear(d: PreviousYearDraft): string | null {
  if (d.revenueCents === null) return 'Indica il totale dei ricavi';
  if (
    d.mode === 'dichiarazione' &&
    (d.contributionsCents === null || d.taxDueCents === null || d.advancesPaidCents === null)
  ) {
    return 'Compila i dati della dichiarazione (contributi, imposta e acconti)';
  }
  return null;
}

/** Dati dell'anno appena chiuso: dalla dichiarazione (quadro LM) o solo il totale ricavi. */
export function PreviousYearForm({
  year,
  draft,
  setDraft,
}: {
  year: number;
  draft: PreviousYearDraft;
  setDraft: (d: PreviousYearDraft) => void;
}) {
  const [showOptional, setShowOptional] = useState(false);
  const set = (patch: Partial<PreviousYearDraft>) => setDraft({ ...draft, ...patch });
  return (
    <div className="grid">
      <fieldset className="fieldset">
        <legend className="label">
          Hai già presentato la dichiarazione dei redditi {year + 1} (anno d'imposta {year})?
        </legend>
        <div className="choice-grid">
          <label className="choice">
            <input
              type="radio"
              name="mode"
              checked={draft.mode === 'dichiarazione'}
              onChange={() => set({ mode: 'dichiarazione' })}
            />
            <span>
              <strong>Sì</strong>
              <br />
              <span className="muted small">Copio i dati dal quadro LM</span>
            </span>
          </label>
          <label className="choice">
            <input
              type="radio"
              name="mode"
              checked={draft.mode === 'manuale'}
              onChange={() => set({ mode: 'manuale' })}
            />
            <span>
              <strong>Non ancora</strong>
              <br />
              <span className="muted small">
                Inserisco solo il totale dei ricavi incassati nel {year}
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <MoneyInput
        label={`Totale ricavi incassati nel ${year}`}
        value={draft.revenueCents}
        onChange={(v) => set({ revenueCents: v })}
        hint={
          draft.mode === 'dichiarazione'
            ? 'Quadro LM, somma dei ricavi (rigo LM22 e seguenti)'
            : "Somma degli incassi dell'anno, al netto della rivalsa INPS"
        }
        required
      />

      {draft.mode === 'dichiarazione' ? (
        <>
          <FileUpload
            kind="dichiarazione"
            label="PDF della dichiarazione (facoltativo, resta nel tuo archivio)"
            value={draft.document}
            onChange={(d) => set({ document: d })}
          />
          <MoneyInput
            label="Contributi previdenziali dedotti"
            value={draft.contributionsCents}
            onChange={(v) => set({ contributionsCents: v })}
            hint="Quadro LM, rigo LM35"
            required
          />
          <MoneyInput
            label="Imposta sostitutiva dovuta"
            value={draft.taxDueCents}
            onChange={(v) => set({ taxDueCents: v })}
            hint="Quadro LM, rigo LM39"
            required
          />
          <MoneyInput
            label="Acconti d'imposta versati"
            value={draft.advancesPaidCents}
            onChange={(v) => set({ advancesPaidCents: v })}
            hint="Quadro LM, rigo LM45"
            required
          />
          <MoneyInput
            label="Acconti di contributi versati"
            value={draft.contribAdvancesPaidCents}
            onChange={(v) => set({ contribAdvancesPaidCents: v })}
            hint="Quadro RR (Gestione Separata o eccedenza del minimale)"
            optional
          />
          <p className="muted small">
            I numeri di rigo sono indicativi: verificali sul tuo modello.
          </p>
        </>
      ) : (
        <>
          {!showOptional ? (
            <button type="button" className="link small" onClick={() => setShowOptional(true)}>
              Conosco anche contributi e acconti versati nel {year} (migliora la stima)
            </button>
          ) : (
            <>
              <MoneyInput
                label={`Contributi versati nel ${year}`}
                value={draft.contributionsCents}
                onChange={(v) => set({ contributionsCents: v })}
                optional
              />
              <MoneyInput
                label={`Acconti d'imposta versati per il ${year}`}
                value={draft.advancesPaidCents}
                onChange={(v) => set({ advancesPaidCents: v })}
                optional
              />
              <MoneyInput
                label={`Acconti di contributi versati per il ${year}`}
                value={draft.contribAdvancesPaidCents}
                onChange={(v) => set({ contribAdvancesPaidCents: v })}
                optional
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
