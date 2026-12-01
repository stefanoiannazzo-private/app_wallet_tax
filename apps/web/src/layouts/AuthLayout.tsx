import { Outlet } from 'react-router';

export function AuthLayout() {
  return (
    <div className="auth-shell">
      <div className="auth-brand">
        <img src="/icon.svg" alt="" width={40} height={40} />
        <span>Wallet Tax</span>
      </div>
      <main className="auth-card">
        <Outlet />
      </main>
      <p className="auth-foot">
        Stime per il regime forfettario. Non sostituiscono il commercialista e l'app non custodisce
        denaro.
      </p>
    </div>
  );
}
