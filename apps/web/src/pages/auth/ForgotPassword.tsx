import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Alert, Button, Field } from '../../components/ui';
import { api } from '../../lib/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const send = useMutation({ mutationFn: () => api('/auth/forgot-password', { body: { email } }) });

  function submit(e: FormEvent) {
    e.preventDefault();
    send.mutate();
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>Password dimenticata</h1>
      {send.isSuccess ? (
        <Alert kind="success">
          Se esiste un account con questa email, riceverai un link per scegliere una nuova password.
        </Alert>
      ) : (
        <>
          <p className="muted">Ti mandiamo un link valido un'ora.</p>
          {send.error ? <Alert kind="error">{send.error.message}</Alert> : null}
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Button type="submit" loading={send.isPending}>
            Invia il link
          </Button>
        </>
      )}
      <p className="auth-links">
        <Link to="/accedi">Torna all'accesso</Link>
      </p>
    </form>
  );
}
