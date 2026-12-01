import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, type TestClient } from './helpers.js';

const clock = { now: new Date('2027-02-10T10:00:00Z') };
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let c: TestClient;
beforeAll(async () => {
  ctx = await createTestApp({}, clock);
  c = await signedInClient(ctx, 'eventi@example.it');
  await c.put('/api/profile', {
    vatOpenedOn: '2020-02-01',
    scheme: 'gestione_separata',
    activities: [{ atecoCode: '74.10.29', shareBp: 10000 }],
  });
  await c.put('/api/years/2026/closed', { revenueCents: 4_000_000 });
});
afterAll(() => ctx.close());

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

function multipart(file: Buffer, name: string, kind = 'evento') {
  const boundary = '----wt' + Math.random().toString(16).slice(2);
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\n${kind}\r\n`),
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ),
    file,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

async function upload(file: Buffer, name: string) {
  const { body, contentType } = multipart(file, name);
  return ctx.app.inject({
    method: 'POST',
    url: '/api/documents',
    payload: body,
    headers: { 'content-type': contentType, cookie: c.cookie! },
  });
}

describe('documenti ed eventi straordinari', () => {
  let docId: string;

  it('carica un PDF cifrato e rifiuta formati non ammessi', async () => {
    const res = await upload(PDF, 'multa.pdf');
    expect(res.statusCode).toBe(201);
    docId = res.json().id;
    expect(res.json()).toMatchObject({
      mimeType: 'application/pdf',
      kind: 'evento',
      fileName: 'multa.pdf',
    });
    const bad = await upload(Buffer.from('MZ eseguibile'), 'virus.pdf');
    expect(bad.statusCode).toBe(400);
    const file = await c.get(`/api/documents/${docId}/file`);
    expect(file.statusCode).toBe(200);
    expect(file.rawPayload.equals(PDF)).toBe(true);
  });

  it('un altro utente non vede il documento', async () => {
    const other = await signedInClient(ctx);
    expect((await other.get(`/api/documents/${docId}/file`)).statusCode).toBe(404);
    expect(
      (
        await other.post('/api/events', {
          category: 'multa',
          description: 'x',
          amountCents: 100,
          dueOn: '2027-03-01',
          documentId: docId,
        })
      ).statusCode,
    ).toBe(400);
  });

  it('un evento entra nello scadenzario e alza la quota mensile', async () => {
    const before = (await c.get('/api/overview')).json().plan.currentMonthlyCents;
    const res = await c.post('/api/events', {
      category: 'multa',
      description: 'Multa autovelox',
      amountCents: 30_000,
      dueOn: '2027-03-15',
      documentId: docId,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().document.fileName).toBe('multa.pdf');
    const o = (await c.get('/api/overview')).json();
    const d = o.deadlines.find((x: { label: string }) => x.label === 'Multa autovelox');
    expect(d).toMatchObject({ date: '2027-03-15', amountCents: 30_000 });
    expect(o.plan.currentMonthlyCents).toBeGreaterThan(before);
  });

  it('rateizzazione ed eliminazione', async () => {
    const created = await c.post('/api/events', {
      category: 'cartella',
      description: 'Cartella 2023',
      amountCents: 120_000,
      dueOn: '2027-04-30',
      installments: 6,
    });
    const id = created.json().id;
    await c.put(`/api/deadlines/evento:${id}:1/payment`, {
      paidOn: '2027-02-01',
      amountCents: 20_000,
    });
    let o = (await c.get('/api/overview')).json();
    expect(o.deadlines.filter((d: { eventId?: string }) => d.eventId === id)).toHaveLength(6);
    expect((await c.del(`/api/events/${id}`)).statusCode).toBe(204);
    o = (await c.get('/api/overview')).json();
    expect(o.deadlines.filter((d: { eventId?: string }) => d.eventId === id)).toHaveLength(0);
    expect(o.savings.paidTotalCents).toBe(0);
  });
});

describe('account e GDPR', () => {
  it("esporta tutti i dati dell'utente", async () => {
    const res = await c.get('/api/account/export');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    const data = JSON.parse(res.body);
    expect(data.account.email).toBe('eventi@example.it');
    expect(data.extraordinaryEvents).toHaveLength(1);
    expect(data.documents[0]).not.toHaveProperty('storageKey');
  });

  it("cancella l'account con la password, compresi i file", async () => {
    expect((await c.req('DELETE', '/api/account', { password: 'sbagliata' })).statusCode).toBe(400);
    expect(ctx.storage.files.size).toBeGreaterThan(0);
    const res = await c.req('DELETE', '/api/account', { password: 'password-sicura-123' });
    expect(res.statusCode).toBe(204);
    expect((await c.get('/api/auth/me')).statusCode).toBe(401);
    expect(ctx.storage.files.size).toBe(0);
    const login = await c.post('/api/auth/login', {
      email: 'eventi@example.it',
      password: 'password-sicura-123',
    });
    expect(login.statusCode).toBe(401);
  });
});
