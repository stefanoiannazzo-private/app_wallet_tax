import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../lib/api';
import { Alert, Button, Field } from '../../components/ui';
import { useRegister } from '../../lib/auth';

export function RegisterPage() {
  const register = useRegister();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accept, setAccept] = useState(false);
  const err = register.error instanceof ApiError ? register.error : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    register.mutate(
      { email, password, acceptTerms: accept as true },
      { onSuccess: () => navigate('/onboarding', { replace: true }) },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>Crea il tuo account</h1>
      <p className="muted">Scopri ogni mese quanto mettere da parte per imposta e contributi.</p>
      {err && !err.field ? <Alert kind="error">{err.message}</Alert> : null}
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={err?.field === 'email' ? err.message : undefined}
        required
      />
      <Field
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="Almeno 10 caratteri"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={err?.field === 'password' ? err.message : undefined}
        required
      />
      <label className="check">
        <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
        <span>
          Ho letto e accetto i <Link to="/termini">termini di servizio</Link> e l'
          <Link to="/privacy">informativa privacy</Link>. Ho capito che i calcoli sono stime e non
          sostituiscono il commercialista.
        </span>
      </label>
      {err?.field === 'acceptTerms' ? <p className="field-error">{err.message}</p> : null}
      <Button type="submit" loading={register.isPending}>
        Registrati
      </Button>
      <p className="auth-links">
        <span>
          Hai già un account? <Link to="/accedi">Accedi</Link>
        </span>
      </p>
    </form>
  );
}
