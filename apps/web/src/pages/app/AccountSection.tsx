import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { Alert, Button, Card, Field } from '../../components/ui';
import { api } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { useQueryClient } from '@tanstack/react-query';

const API = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

/** Account e GDPR (F1-02): password, export dei dati, cancellazione. */
export function AccountSection() {
  const { data: me } = useMe();
  const [pwd, setPwd] = useState(false);
  const [del, setDel] = useState(false);
  return (
    <Card title="Account">
      <p>{me?.email}</p>
      <div className="row">
        <Button variant="secondary" onClick={() => setPwd(true)}>
          Cambia password
        </Button>
        <a className="btn btn-secondary" href={`${API}/api/account/export`} download>
          Scarica i miei dati
        </a>
        <Button variant="ghost" onClick={() => setDel(true)}>
          Elimina account
        </Button>
      </div>
      {pwd ? <PasswordDialog onClose={() => setPwd(false)} /> : null}
      {del ? <DeleteDialog onClose={() => setDel(false)} /> : null}
    </Card>
  );
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const m = useMutation({
    mutationFn: () => api('/auth/change-password', { body: { currentPassword, newPassword } }),
  });
  return (
    <Dialog open onClose={onClose} title="Cambia password">
      {m.isSuccess ? (
        <Alert kind="success">
          Password aggiornata. Gli altri dispositivi sono stati disconnessi.
        </Alert>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <Field
            label="Password attuale"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrent(e.target.value)}
          />
          <Field
            label="Nuova password"
            type="password"
            autoComplete="new-password"
            hint="Almeno 10 caratteri"
            value={newPassword}
            onChange={(e) => setNew(e.target.value)}
          />
          {m.error ? <Alert kind="error">{m.error.message}</Alert> : null}
          <Button type="submit" loading={m.isPending}>
            Salva
          </Button>
        </form>
      )}
    </Dialog>
  );
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => api('/account', { method: 'DELETE', body: { password } }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(['me'], null);
      navigate('/accedi', { replace: true });
    },
  });
  return (
    <Dialog open onClose={onClose} title="Elimina account">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          m.mutate();
        }}
      >
        <Alert kind="warning">
          Cancelliamo subito e per sempre profilo, dichiarazioni, scadenze, eventi e documenti
          caricati. Se ti servono, scarica prima i tuoi dati.
        </Alert>
        <Field
          label="Conferma con la password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {m.error ? <Alert kind="error">{m.error.message}</Alert> : null}
        <Button variant="danger" type="submit" loading={m.isPending}>
          Elimina definitivamente
        </Button>
      </form>
    </Dialog>
  );
}
