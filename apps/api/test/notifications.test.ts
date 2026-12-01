import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemoryPushSender } from '../src/lib/push.js';
import { runReminders } from '../src/services/reminders.js';
import { createTestApp, signedInClient, type TestClient } from './helpers.js';

// 10:00 a Roma, sei giorni prima del secondo acconto del 30 novembre.
const clock = { now: new Date('2026-11-24T09:00:00Z') };
const push = new MemoryPushSender();
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let c: TestClient;
let email: string;

const run = () =>
  runReminders({
    db: ctx.db,
    mailer: ctx.mailer,
    push,
    appUrl: 'https://app.example.it',
    now: clock.now,
  });

beforeAll(async () => {
  ctx = await createTestApp({}, clock, { push });
  email = 'promemoria@example.it';
  c = await signedInClient(ctx, email);
  await c.put('/api/profile', {
    vatOpenedOn: '2020-02-01',
    scheme: 'gestione_separata',
    activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
  });
  await c.put('/api/tax-returns/2025', {
    totalRevenueCents: 5_000_000,
    contributionsDeductedCents: 500_000,
    taxDueCents: 510_000,
    advancesPaidCents: 400_000,
    contribAdvancesPaidCents: 800_000,
    substituteRateBp: 1500,
  });
});
afterAll(() => ctx.close());

describe('promemoria', () => {
  it('preferenze predefinite e validazione', async () => {
    const res = await c.get('/api/notifications');
    expect(res.json()).toMatchObject({
      deadlines: true,
      daysBefore: 7,
      monthly: true,
      email: true,
      push: true,
      pushPublicKey: 'test-public-key',
      pushDevices: 0,
    });
    const bad = await c.put('/api/notifications', { ...(res.json() as object), daysBefore: 0 });
    expect(bad.statusCode).toBe(400);
  });

  it('registra i dispositivi per le notifiche push', async () => {
    for (const endpoint of [
      'https://fcm.googleapis.com/fcm/send/ok',
      'https://fcm.googleapis.com/fcm/send/gone',
    ]) {
      const res = await c.post('/api/notifications/push', {
        endpoint,
        keys: { p256dh: 'p', auth: 'a' },
      });
      expect(res.statusCode).toBe(200);
    }
    expect((await c.get('/api/notifications')).json().pushDevices).toBe(2);
  });

  it('di notte non invia nulla', async () => {
    const saved = clock.now;
    clock.now = new Date('2026-11-24T04:00:00Z');
    expect(await run()).toEqual({ users: 0, emails: 0, pushes: 0 });
    clock.now = saved;
  });

  it('avvisa della scadenza entro i giorni scelti, una volta sola', async () => {
    const before = ctx.mailer.sent.length;
    expect(await run()).toEqual({ users: 1, emails: 1, pushes: 1 });
    const mail = ctx.mailer.sent.at(-1)!;
    expect(mail.to).toBe(email);
    expect(mail.text).toContain('Secondo acconto 2026');
    expect(mail.text).toContain('il 30 novembre');
    expect(mail.text).toContain('https://app.example.it/scadenze');
    expect(push.sent.at(-1)!.message.url).toBe('https://app.example.it/scadenze');
    // L'iscrizione scaduta viene rimossa.
    expect((await c.get('/api/notifications')).json().pushDevices).toBe(1);
    // Seconda esecuzione: niente doppioni.
    expect(await run()).toEqual({ users: 0, emails: 0, pushes: 0 });
    expect(ctx.mailer.sent.length).toBe(before + 1);
  });

  it('il primo del mese ricorda la quota da mettere da parte', async () => {
    clock.now = new Date('2026-12-01T09:00:00Z');
    expect((await run()).emails).toBe(1);
    expect(ctx.mailer.sent.at(-1)!.text).toContain('Quota da mettere da parte a dicembre');
  });

  it('rispetta le preferenze', async () => {
    const s = (await c.get('/api/notifications')).json();
    await c.put('/api/notifications', {
      deadlines: s.deadlines,
      daysBefore: s.daysBefore,
      monthly: s.monthly,
      email: false,
      push: false,
    });
    clock.now = new Date('2027-01-02T09:00:00Z');
    expect(await run()).toEqual({ users: 0, emails: 0, pushes: 0 });
  });
});

describe('sicurezza delle iscrizioni push', () => {
  it('accetta solo i servizi push dei browser', async () => {
    for (const endpoint of [
      'http://169.254.169.254/latest/meta-data',
      'https://localhost/push',
      'https://fcm.googleapis.com.evil.it/x',
      'https://fcm.googleapis.com:8443/x',
    ]) {
      const res = await c.post('/api/notifications/push', {
        endpoint,
        keys: { p256dh: 'p', auth: 'a' },
      });
      expect(res.statusCode, endpoint).toBe(400);
    }
    const apple = await c.post('/api/notifications/push', {
      endpoint: 'https://web.push.apple.com/abc',
      keys: { p256dh: 'p', auth: 'a' },
    });
    expect(apple.statusCode).toBe(200);
  });
});
