import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from '../../test/render';

const me = {
  id: 'u1',
  email: 'anna@example.it',
  emailVerified: true,
  role: 'user',
  hasProfile: false,
  createdAt: '2026-12-01T00:00:00Z',
  entitlements: {
    billingEnabled: false,
    plan: null,
    status: 'none',
    periodEnd: null,
    cancelAtPeriodEnd: false,
    features: [],
  },
};

describe('accesso', () => {
  it('senza sessione la home mostra la presentazione, le altre pagine il login', async () => {
    mockApi({});
    const router = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: /tasse/i });
    expect(router.state.location.pathname).toBe('/scopri');
    const other = renderApp('/scadenze');
    await waitFor(() => expect(other.state.location.pathname).toBe('/accedi'));
  });

  it("mostra l'errore di credenziali e poi entra", async () => {
    let fail = true;
    mockApi({
      'POST /auth/login': () =>
        fail
          ? {
              status: 401,
              json: { error: 'unauthorized', message: 'Email o password non corretti' },
            }
          : { json: me },
    });
    const router = renderApp('/accedi');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'anna@example.it');
    await user.type(screen.getByLabelText('Password'), 'sbagliata');
    await user.click(screen.getByRole('button', { name: 'Accedi' }));
    expect(await screen.findByText('Email o password non corretti')).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Accedi' }));
    // Senza profilo fiscale si va all'onboarding.
    await waitFor(() => expect(router.state.location.pathname).toBe('/onboarding'));
  });

  it('la registrazione invia i consensi e mostra gli errori sul campo', async () => {
    const calls = mockApi({
      'POST /auth/register': () => ({
        status: 400,
        json: {
          error: 'validation',
          message: 'La password deve avere almeno 10 caratteri',
          field: 'password',
        },
      }),
    });
    renderApp('/registrati');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'anna@example.it');
    await user.type(screen.getByLabelText('Password'), 'corta');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Registrati' }));
    expect(await screen.findByText('La password deve avere almeno 10 caratteri')).toBeTruthy();
    expect(calls.at(-1)?.body).toEqual({
      email: 'anna@example.it',
      password: 'corta',
      acceptTerms: true,
    });
  });
});
