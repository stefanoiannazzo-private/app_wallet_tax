import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, Loading } from '../../components/ui';
import { api } from '../../lib/api';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api('/auth/verify-email', { body: { token: params.get('token') ?? '' } })
      .then(() => {
        setState('ok');
        void qc.invalidateQueries({ queryKey: ['me'] });
      })
      .catch((e: Error) => {
        setState('error');
        setMessage(e.message);
      });
  }, [params, qc]);

  if (state === 'loading') return <Loading />;
  return (
    <div>
      <h1>Verifica email</h1>
      {state === 'ok' ? (
        <Alert kind="success">Email confermata. Grazie!</Alert>
      ) : (
        <Alert kind="error">{message}</Alert>
      )}
      <p>
        <Link to="/">Vai all'app</Link>
      </p>
    </div>
  );
}
