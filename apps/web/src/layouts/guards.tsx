import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Loading } from '../components/ui';
import { useMe } from '../lib/auth';

/** Pagine riservate: senza sessione si va al login; senza profilo fiscale all'onboarding. */
export function RequireAuth({
  children,
  needsProfile = true,
}: {
  children: ReactNode;
  needsProfile?: boolean;
}) {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <Loading />;
  if (!me) {
    // Chi arriva sulla home senza sessione vede la presentazione; il resto va al login.
    if (location.pathname === '/')
      return <Navigate to={{ pathname: '/scopri', search: location.search }} replace />;
    return <Navigate to="/accedi" replace state={{ from: location.pathname }} />;
  }
  if (needsProfile && !me.hasProfile) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  if (isLoading) return <Loading />;
  if (me?.role !== 'superadmin') return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Login e registrazione: chi è già dentro va alla panoramica. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  if (isLoading) return <Loading />;
  if (me) return <Navigate to="/" replace />;
  return <>{children}</>;
}
