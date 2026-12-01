import { NavLink, Outlet, useNavigate } from 'react-router';
import { Alert } from '../components/ui';
import { api } from '../lib/api';
import { useLogout, useMe } from '../lib/auth';
import { useState } from 'react';

const NAV = [
  { to: '/', label: 'Panoramica', icon: '◎', end: true },
  { to: '/scadenze', label: 'Scadenze', icon: '▦' },
  { to: '/eventi', label: 'Eventi', icon: '!' },
  { to: '/fondo', label: 'Fondo', icon: '◐' },
  { to: '/profilo', label: 'Profilo', icon: '☰' },
];

export function AppLayout() {
  const { data: me } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const [resent, setResent] = useState(false);

  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/icon.svg" alt="" width={28} height={28} />
          <span>Wallet Tax</span>
        </NavLink>
        <nav className="topnav" aria-label="Principale">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end ?? false}>
              {n.label}
            </NavLink>
          ))}
          <NavLink to="/abbonamento">Piano</NavLink>
          {me?.role === 'superadmin' ? <NavLink to="/admin">Admin</NavLink> : null}
        </nav>
        <NavLink to="/aiuto" className="btn btn-ghost btn-small">
          Aiuto
        </NavLink>
        <button
          className="btn btn-ghost btn-small"
          onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/accedi') })}
        >
          Esci
        </button>
      </header>
      <main className="content">
        {me && !me.emailVerified ? (
          <div className="no-print">
            <Alert kind="warning">
              Conferma la tua email con il link che ti abbiamo inviato.{' '}
              {resent ? (
                'Email inviata di nuovo.'
              ) : (
                <button
                  className="link"
                  onClick={() =>
                    api('/auth/resend-verification', { method: 'POST', body: {} }).then(() =>
                      setResent(true),
                    )
                  }
                >
                  Invia di nuovo
                </button>
              )}
            </Alert>
          </div>
        ) : null}
        <Outlet />
      </main>
      <nav className="bottomnav" aria-label="Principale">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end ?? false}>
            <span aria-hidden>{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
