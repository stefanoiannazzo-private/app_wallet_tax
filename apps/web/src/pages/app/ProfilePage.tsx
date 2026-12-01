import { useState } from 'react';
import { draftFromProfile, ProfileEditForm } from '../../components/ProfileForm';
import { FileUpload } from '../../components/FileUpload';
import { MoneyInput } from '../../components/MoneyInput';
import { Alert, Button, Card, Loading } from '../../components/ui';
import { money, percent } from '../../lib/format';
import { useProfile, useSaveProfile, useSaveTaxReturn, useTaxReturns } from '../../lib/queries';
import type { TaxReturn } from '@wallet/shared';
import { AccountSection } from './AccountSection';
import { NotificationsSection } from './NotificationsSection';
import { Link } from 'react-router';
import { useMe } from '../../lib/auth';

const SCHEME_LABEL = {
  gestione_separata: 'Gestione Separata INPS',
  artigiani: 'Artigiani',
  commercianti: 'Commercianti',
  cassa_professionale: 'Cassa professionale',
};

export function ProfilePage() {
  const { data: me } = useMe();
  const { data: profile, isLoading } = useProfile();
  const save = useSaveProfile();
  const [editing, setEditing] = useState(false);
  if (isLoading) return <Loading />;

  return (
    <div>
      <h1>Profilo</h1>
      <Card
        title="Profilo fiscale"
        action={
          !editing ? (
            <button className="link small" onClick={() => setEditing(true)}>
              Modifica
            </button>
          ) : null
        }
      >
        {editing && profile ? (
          <ProfileEditForm
            initial={draftFromProfile(profile)}
            saving={save.isPending}
            error={save.error}
            onSave={(d) => save.mutate(d, { onSuccess: () => setEditing(false) })}
          />
        ) : profile ? (
          <table className="table">
            <tbody>
              <tr>
                <td>Partita IVA aperta il</td>
                <td className="r">{new Date(profile.vatOpenedOn).toLocaleDateString('it-IT')}</td>
              </tr>
              <tr>
                <td>Aliquota</td>
                <td className="r">{profile.startupRate ? '5% per i primi 5 anni' : '15%'}</td>
              </tr>
              <tr>
                <td>Gestione previdenziale</td>
                <td className="r">
                  {SCHEME_LABEL[profile.scheme]}
                  {profile.reduction35 ? ' (riduzione 35%)' : ''}
                </td>
              </tr>
              <tr>
                <td>Acconti</td>
                <td className="r">Metodo {profile.advanceMethod}</td>
              </tr>
              {profile.activities.map((a) => (
                <tr key={a.atecoCode}>
                  <td>
                    ATECO {a.atecoCode}
                    <br />
                    <span className="muted small">{a.groupLabel}</span>
                  </td>
                  <td className="r">
                    {percent(a.shareBp)} dei ricavi · coeff. {percent(a.coefficientBp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
      <TaxReturnsCard />
      <section className="card row">
        <span className="spacer">Piano e pagamenti</span>
        <Link to="/abbonamento" className="btn btn-secondary btn-small">
          Abbonamento
        </Link>
        {me?.role === 'superadmin' ? (
          <Link to="/admin" className="btn btn-secondary btn-small">
            Pannello admin
          </Link>
        ) : null}
      </section>
      <NotificationsSection />
      <AccountSection />
    </div>
  );
}

function TaxReturnsCard() {
  const { data = [] } = useTaxReturns();
  const [editing, setEditing] = useState<TaxReturn | null>(null);
  return (
    <Card title="Dichiarazioni dei redditi">
      {data.length === 0 ? <p className="muted">Nessuna dichiarazione inserita.</p> : null}
      <ul className="list">
        {data.map((r) => (
          <li key={r.taxYear}>
            <div className="spacer">
              <strong>Anno d'imposta {r.taxYear}</strong>
              <br />
              <span className="small muted">
                Ricavi {money(r.totalRevenueCents, { round: true })} · imposta{' '}
                {money(r.taxDueCents)}
                {r.documentId ? ' · PDF allegato' : ''}
              </span>
            </div>
            <button className="link small" onClick={() => setEditing(r)}>
              Modifica
            </button>
          </li>
        ))}
      </ul>
      {editing ? <ReturnEditor r={editing} onDone={() => setEditing(null)} /> : null}
    </Card>
  );
}

function ReturnEditor({ r, onDone }: { r: TaxReturn; onDone: () => void }) {
  const [d, setD] = useState(r);
  const save = useSaveTaxReturn();
  const set = (k: keyof TaxReturn) => (v: number | null) => setD({ ...d, [k]: v ?? 0 });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const { taxYear, ...rest } = d;
        save.mutate(
          { year: taxYear, ...rest, activities: rest.activities.length > 1 ? rest.activities : [] },
          { onSuccess: onDone },
        );
      }}
    >
      <h2>Quadro LM {r.taxYear}</h2>
      <MoneyInput
        label="Totale ricavi"
        value={d.totalRevenueCents}
        onChange={set('totalRevenueCents')}
      />
      <MoneyInput
        label="Contributi dedotti"
        value={d.contributionsDeductedCents}
        onChange={set('contributionsDeductedCents')}
      />
      <MoneyInput label="Imposta dovuta" value={d.taxDueCents} onChange={set('taxDueCents')} />
      <MoneyInput
        label="Acconti d'imposta versati"
        value={d.advancesPaidCents}
        onChange={set('advancesPaidCents')}
      />
      <MoneyInput
        label="Acconti di contributi versati"
        value={d.contribAdvancesPaidCents}
        onChange={set('contribAdvancesPaidCents')}
      />
      <FileUpload
        kind="dichiarazione"
        label="PDF della dichiarazione"
        value={
          d.documentId
            ? {
                id: d.documentId,
                kind: 'dichiarazione',
                fileName: 'Apri il PDF',
                mimeType: 'application/pdf',
                sizeBytes: 0,
                createdAt: '',
              }
            : null
        }
        onChange={(doc) => setD({ ...d, documentId: doc?.id ?? null })}
      />
      {save.error ? <Alert kind="error">{save.error.message}</Alert> : null}
      <div className="row end">
        <Button variant="secondary" type="button" onClick={onDone}>
          Annulla
        </Button>
        <Button type="submit" loading={save.isPending}>
          Salva
        </Button>
      </div>
    </form>
  );
}
