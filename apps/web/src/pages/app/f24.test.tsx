import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { overviewFixture, profileFixture } from '../../test/fixtures';
import { mockApi, renderApp } from '../../test/render';

const me = (features: string[]) => ({
  id: 'u1',
  email: 'anna@example.it',
  emailVerified: true,
  role: 'user',
  hasProfile: true,
  createdAt: '2026-01-01T00:00:00Z',
  entitlements: {
    billingEnabled: true,
    plan: null,
    status: 'trialing',
    periodEnd: null,
    cancelAtPeriodEnd: false,
    features,
  },
});

describe('prospetto F24 e riepilogo', () => {
  it('mostra codici tributo e causali della scadenza di novembre', async () => {
    mockApi({
      'GET /auth/me': () => ({ json: me(['prospetto_f24']) }),
      'GET /overview': () => ({ json: overviewFixture() }),
      'GET /profile': () => ({ json: profileFixture }),
    });
    renderApp('/scadenze/2026%3Anovembre/f24');
    await screen.findByRole('heading', { name: 'Prospetto F24' });
    const erario = screen.getByRole('heading', { name: 'Sezione Erario' }).closest('section')!;
    expect(within(erario).getByText('1791')).toBeTruthy();
    const inps = screen.getByRole('heading', { name: 'Sezione INPS' }).closest('section')!;
    expect(within(inps).getByText('PXX')).toBeTruthy();
    // La matricola della Gestione Separata è il codice fiscale.
    expect(within(inps).getByText(/matricola RSSMRA80A01H501U/)).toBeTruthy();
  });

  it('salva i dati del contribuente', async () => {
    const calls = mockApi({
      'GET /auth/me': () => ({ json: me(['prospetto_f24']) }),
      'GET /overview': () => ({ json: overviewFixture() }),
      'GET /profile': () => ({
        json: {
          ...profileFixture,
          paymentDetails: { taxCode: null, inpsOfficeCode: null, inpsPosition: null },
        },
      }),
      'PUT /profile/payment-details': (body) => ({
        json: { ...profileFixture, paymentDetails: body },
      }),
    });
    renderApp('/scadenze/2026%3Anovembre/f24');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Completa i dati' }));
    await user.type(screen.getByLabelText('Codice fiscale'), 'rssmra80a01h501u');
    await user.type(screen.getByLabelText('Codice sede INPS'), '7000');
    await user.click(screen.getByRole('button', { name: 'Salva' }));
    await screen.findByRole('button', { name: 'Modifica' });
    expect(calls.find((c) => c.key === 'PUT /profile/payment-details')?.body).toEqual({
      taxCode: 'RSSMRA80A01H501U',
      inpsOfficeCode: '7000',
      inpsPosition: null,
    });
  });

  it('senza la funzione nel piano mostra il paywall', async () => {
    mockApi({
      'GET /auth/me': () => ({ json: me([]) }),
      'GET /overview': () => ({ json: overviewFixture() }),
      'GET /profile': () => ({ json: profileFixture }),
    });
    renderApp('/riepilogo');
    expect(
      await screen.findByText('Questa funzione non è inclusa nel tuo piano attuale.'),
    ).toBeTruthy();
  });

  it("il riepilogo parte dall'anno chiuso", async () => {
    mockApi({
      'GET /auth/me': () => ({ json: me(['export_commercialista']) }),
      'GET /overview': () => ({ json: overviewFixture() }),
      'GET /profile': () => ({ json: profileFixture }),
    });
    renderApp('/riepilogo');
    expect(await screen.findByRole('heading', { name: 'Riepilogo 2025' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: '2025', selected: true })).toBeTruthy();
  });
});
