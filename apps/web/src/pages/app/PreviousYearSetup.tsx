import { useState } from 'react';
import {
  emptyPreviousYear,
  PreviousYearForm,
  validatePreviousYear,
} from '../../components/PreviousYearForm';
import { Alert, Button, Card } from '../../components/ui';
import { useProfile, useSaveClosedYear, useSaveTaxReturn } from '../../lib/queries';

/** A inizio anno serve il dato dell'anno appena chiuso prima di poter calcolare. */
export function PreviousYearSetup({ year }: { year: number }) {
  const [draft, setDraft] = useState(emptyPreviousYear);
  const [error, setError] = useState<string | null>(null);
  const { data: profile } = useProfile();
  const saveReturn = useSaveTaxReturn();
  const saveClosed = useSaveClosedYear();

  async function submit() {
    const v = validatePreviousYear(draft);
    if (v) return setError(v);
    try {
      if (draft.mode === 'dichiarazione') {
        await saveReturn.mutateAsync({
          year,
          totalRevenueCents: draft.revenueCents!,
          contributionsDeductedCents: draft.contributionsCents ?? 0,
          taxDueCents: draft.taxDueCents ?? 0,
          advancesPaidCents: draft.advancesPaidCents ?? 0,
          contribAdvancesPaidCents: draft.contribAdvancesPaidCents ?? 0,
          documentId: draft.document?.id ?? null,
          substituteRateBp:
            profile?.startupRate && year - Number(profile.vatOpenedOn.slice(0, 4)) < 5 ? 500 : 1500,
          activities: [],
        });
      } else {
        await saveClosed.mutateAsync({
          year,
          revenueCents: draft.revenueCents!,
          contributionsPaidCents: draft.contributionsCents,
          taxAdvancesPaidCents: draft.advancesPaidCents,
          contribAdvancesPaidCents: draft.contribAdvancesPaidCents,
        });
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div>
      <h1>Nuovo anno, nuovo piano</h1>
      <Card>
        <p>Per calcolare le scadenze ci servono i dati del {year}.</p>
        {error ? <Alert kind="error">{error}</Alert> : null}
        <PreviousYearForm year={year} draft={draft} setDraft={setDraft} />
        <div className="row end" style={{ marginTop: '1rem' }}>
          <Button onClick={submit} loading={saveReturn.isPending || saveClosed.isPending}>
            Calcola
          </Button>
        </div>
      </Card>
    </div>
  );
}
