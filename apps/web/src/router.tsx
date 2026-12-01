import { createBrowserRouter, Navigate } from 'react-router';
import { RouteError } from './components/RouteError';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { GuestOnly, RequireAdmin, RequireAuth } from './layouts/guards';
import { AdminPage } from './pages/admin/Admin';
import { LandingPage } from './pages/landing/Landing';
import { HelpPage } from './pages/help/Help';
import { SubscriptionPage } from './pages/billing/Subscription';
import { DashboardPage } from './pages/app/Dashboard';
import { DeadlinesPage } from './pages/app/Deadlines';
import { EventsPage } from './pages/app/Events';
import { F24Page } from './pages/app/F24';
import { FundPage } from './pages/app/Fund';
import { ReportPage } from './pages/app/Report';
import { ProfilePage } from './pages/app/ProfilePage';
import { OnboardingPage } from './pages/onboarding/Onboarding';
import { ForgotPasswordPage } from './pages/auth/ForgotPassword';
import { LoginPage } from './pages/auth/Login';
import { RegisterPage } from './pages/auth/Register';
import { ResetPasswordPage } from './pages/auth/ResetPassword';
import { VerifyEmailPage } from './pages/auth/VerifyEmail';
import { PrivacyPage, TermsPage } from './pages/legal/Legal';

const pages = [
  {
    path: '/scopri',
    element: (
      <GuestOnly>
        <LandingPage />
      </GuestOnly>
    ),
  },
  {
    element: <AuthLayout />,
    children: [
      {
        path: '/accedi',
        element: (
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        ),
      },
      {
        path: '/registrati',
        element: (
          <GuestOnly>
            <RegisterPage />
          </GuestOnly>
        ),
      },
      { path: '/password-dimenticata', element: <ForgotPasswordPage /> },
      { path: '/reimposta-password', element: <ResetPasswordPage /> },
      { path: '/verifica-email', element: <VerifyEmailPage /> },
      { path: '/termini', element: <TermsPage /> },
      { path: '/privacy', element: <PrivacyPage /> },
    ],
  },
  {
    path: '/onboarding',
    element: (
      <RequireAuth needsProfile={false}>
        <OnboardingPage />
      </RequireAuth>
    ),
  },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/scadenze', element: <DeadlinesPage /> },
      { path: '/eventi', element: <EventsPage /> },
      { path: '/profilo', element: <ProfilePage /> },
      { path: '/riepilogo', element: <ReportPage /> },
      { path: '/fondo', element: <FundPage /> },
      { path: '/scadenze/:key/f24', element: <F24Page /> },
    ],
  },
  {
    // Abbonamento e pannello admin funzionano anche senza profilo fiscale.
    element: (
      <RequireAuth needsProfile={false}>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/abbonamento', element: <SubscriptionPage /> },
      { path: '/aiuto', element: <HelpPage /> },
      {
        path: '/admin',
        element: (
          <RequireAdmin>
            <AdminPage />
          </RequireAdmin>
        ),
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

/** Tutte le schermate sotto un'unica pagina d'errore (F1-16). */
export const routes = [{ errorElement: <RouteError />, children: pages }];

export const router = createBrowserRouter(routes);
