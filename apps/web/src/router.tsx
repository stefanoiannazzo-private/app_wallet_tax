import { createBrowserRouter, Navigate } from 'react-router';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { GuestOnly, RequireAuth } from './layouts/guards';
import { DashboardPage } from './pages/app/Dashboard';
import { DeadlinesPage } from './pages/app/Deadlines';
import { Placeholder } from './pages/app/Placeholder';
import { ProfilePage } from './pages/app/ProfilePage';
import { OnboardingPage } from './pages/onboarding/Onboarding';
import { ForgotPasswordPage } from './pages/auth/ForgotPassword';
import { LoginPage } from './pages/auth/Login';
import { RegisterPage } from './pages/auth/Register';
import { ResetPasswordPage } from './pages/auth/ResetPassword';
import { VerifyEmailPage } from './pages/auth/VerifyEmail';
import { PrivacyPage, TermsPage } from './pages/legal/Legal';

export const routes = [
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
      { path: '/eventi', element: <Placeholder title="Eventi straordinari" /> },
      { path: '/profilo', element: <ProfilePage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(routes);
