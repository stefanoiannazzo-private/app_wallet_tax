import { createBrowserRouter, Navigate } from 'react-router';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { GuestOnly, RequireAuth } from './layouts/guards';
import { Placeholder } from './pages/app/Placeholder';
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
    element: (
      <RequireAuth needsProfile={false}>
        <AuthLayout />
      </RequireAuth>
    ),
    children: [{ path: '/onboarding', element: <Placeholder title="Onboarding" /> }],
  },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/', element: <Placeholder title="Panoramica" /> },
      { path: '/scadenze', element: <Placeholder title="Scadenze" /> },
      { path: '/eventi', element: <Placeholder title="Eventi straordinari" /> },
      { path: '/profilo', element: <Placeholder title="Profilo" /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(routes);
