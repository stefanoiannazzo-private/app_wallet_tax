import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ActivitiesStep,
  emptyDraft,
  SchemeStep,
  validateActivities,
  type ProfileDraft,
} from '../../components/ProfileForm';
import {
  emptyPreviousYear,
  PreviousYearForm,
  validatePreviousYear,
  type PreviousYearDraft,
} from '../../components/PreviousYearForm';
import { Alert, Button } from '../../components/ui';
import { VisuraImport } from '../../components/VisuraImport';
import { useSaveClosedYear, useSaveProfile, useSaveTaxReturn } from '../../lib/queries';

const TITLES = ['La tua attività', 'Contributi previdenziali', "L'anno appena chiuso"];

export function OnboardingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ProfileDraft>(emptyDraft);
  const [prev, setPrev] = useState<PreviousYearDraft>(emptyPreviousYear);
  const [error, setError] = useState<string | null>(null);
  const saveProfile = useSaveProfile();
  const saveReturn = useSaveTaxReturn();
  const saveClosed = useSaveClosedYear();
  const year = new Date().getFullYear() - 1;
  const busy = saveProfile.isPending || saveReturn.isPending || saveClosed.isPending;

  async function finish() {
    const v = validatePreviousYear(prev);
    if (v) return setError(v);
    setError(null);
    try {
      const profile = await saveProfile.mutateAsync(draft);
      if (prev.mode === 'dichiarazione') {
        await saveReturn.mutateAsync({
          year,
          totalRevenueCents: prev.revenueCents!,
          contributionsDeductedCents: prev.contributionsCents ?? 0,
          taxDueCents: prev.taxDueCents ?? 0,
          advancesPaidCents: prev.advancesPaidCents ?? 0,
          contribAdvancesPaidCents: prev.contribAdvancesPaidCents ?? 0,
          documentId: prev.document?.id ?? null,
          substituteRateBp:
            draft.startupRate && year - Number(draft.vatOpenedOn.slice(0, 4)) < 5 ? 500 : 1500,
          activities:
            profile.activities.length === 1
              ? [{ atecoCode: profile.activities[0]!.atecoCode, revenueCents: prev.revenueCents! }]
              : [],
        });
      } else {
        await saveClosed.mutateAsync({
          year,
          revenueCents: prev.revenueCents!,
          contributionsPaidCents: prev.contributionsCents,
          taxAdvancesPaidCents: prev.advancesPaidCents,
          contribAdvancesPaidCents: prev.contribAdvancesPaidCents,
        });
      }
      navigate('/', { replace: true });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function next() {
    if (step === 0) {
      const v = validateActivities(draft);
      if (v) return setError(v);
    }
    setError(null);
    setStep(step + 1);
  }

  return (
    <div className="auth-shell">
      <div className="auth-brand">
        <img src="/icon.svg" alt="" width={40} height={40} />
        <span>Wallet Tax</span>
      </div>
      <main className="auth-card wide">
        <div className="steps" aria-hidden>
          {TITLES.map((t, i) => (
            <span key={t} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <p className="muted small">
          Passo {step + 1} di {TITLES.length}
        </p>
        <h1>{TITLES[step]}</h1>
        {error ? <Alert kind="error">{error}</Alert> : null}
        {step === 0 ? (
          <>
            <VisuraImport draft={draft} setDraft={setDraft} />
            <ActivitiesStep draft={draft} setDraft={setDraft} />
          </>
        ) : null}
        {step === 1 ? <SchemeStep draft={draft} setDraft={setDraft} /> : null}
        {step === 2 ? <PreviousYearForm year={year} draft={prev} setDraft={setPrev} /> : null}
        <div className="row end" style={{ marginTop: '1.5rem' }}>
          {step > 0 ? (
            <Button variant="secondary" onClick={() => setStep(step - 1)} disabled={busy}>
              Indietro
            </Button>
          ) : null}
          {step < TITLES.length - 1 ? (
            <Button onClick={next}>Avanti</Button>
          ) : (
            <Button onClick={finish} loading={busy}>
              Calcola il mio piano
            </Button>
          )}
        </div>
      </main>
      <p className="auth-foot">Puoi modificare tutto in seguito dalla sezione Profilo.</p>
    </div>
  );
}
