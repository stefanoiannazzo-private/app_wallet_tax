import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Alert, Button, Field } from '../../components/ui';
import { useLogin } from '../../lib/auth';

export function LoginPage() {
  const login = useLogin();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    login.mutate(
      { email, password },
      {
        onSuccess: () =>
          navigate((location.state as { from?: string } | null)?.from ?? '/', { replace: true }),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>Accedi</h1>
      {login.error ? <Alert kind="error">{login.error.message}</Alert> : null}
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <Button type="submit" loading={login.isPending}>
        Accedi
      </Button>
      <p className="auth-links">
        <Link to="/password-dimenticata">Password dimenticata?</Link>
        <span>
          Non hai un account? <Link to="/registrati">Registrati</Link>
        </span>
      </p>
    </form>
  );
}
