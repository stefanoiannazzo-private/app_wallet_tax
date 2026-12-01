import type { Me } from '@wallet/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alert, Button, Field } from '../../components/ui';
import { api } from '../../lib/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [password, setPassword] = useState('');
  const reset = useMutation({
    mutationFn: () =>
      api<Me>('/auth/reset-password', { body: { token: params.get('token') ?? '', password } }),
    onSuccess: (me) => {
      qc.setQueryData(['me'], me);
      navigate('/', { replace: true });
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    reset.mutate();
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>Nuova password</h1>
      {reset.error ? <Alert kind="error">{reset.error.message}</Alert> : null}
      <Field
        label="Nuova password"
        type="password"
        autoComplete="new-password"
        hint="Almeno 10 caratteri. Verrai disconnesso dagli altri dispositivi."
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <Button type="submit" loading={reset.isPending}>
        Salva e accedi
      </Button>
      <p className="auth-links">
        <Link to="/accedi">Torna all'accesso</Link>
      </p>
    </form>
  );
}
