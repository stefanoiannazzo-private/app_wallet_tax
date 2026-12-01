import {
  notificationSettingsSchema,
  pushSubscriptionSchema,
  type NotificationState,
} from '@wallet/shared';
import { and, count, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { notificationSettings, pushSubscriptions } from '../db/schema.js';
import type { PushSender } from '../lib/push.js';
import { parse } from '../lib/validate.js';
import { loadSettings } from '../services/reminders.js';

/** Preferenze dei promemoria e iscrizioni Web Push (F1-13). */
export default async function notificationRoutes(
  app: FastifyInstance,
  opts: { db: Db; push: PushSender },
) {
  const { db, push } = opts;

  async function state(userId: string): Promise<NotificationState> {
    const [{ n } = { n: 0 }] = await db
      .select({ n: count() })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId));
    return { ...(await loadSettings(db, userId)), pushPublicKey: push.publicKey, pushDevices: n };
  }

  app.get('/notifications', async (req) => state(app.requireUser(req).id));

  app.put('/notifications', async (req) => {
    const user = app.requireUser(req);
    const input = parse(notificationSettingsSchema, req.body);
    const values = { ...input, updatedAt: new Date() };
    await db
      .insert(notificationSettings)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({ target: notificationSettings.userId, set: values });
    return state(user.id);
  });

  app.post('/notifications/push', async (req) => {
    const user = app.requireUser(req);
    const sub = parse(pushSubscriptionSchema, req.body);
    // Lo stesso browser può passare a un altro utente: l'endpoint segue l'ultimo che ha fatto accesso.
    await db
      .insert(pushSubscriptions)
      .values({
        userId: user.id,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      });
    return state(user.id);
  });

  app.delete('/notifications/push', async (req) => {
    const user = app.requireUser(req);
    const { endpoint } = parse(z.object({ endpoint: z.string().max(2000) }), req.body);
    await db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, user.id), eq(pushSubscriptions.endpoint, endpoint)));
    return state(user.id);
  });

  /** Notifica di prova su tutti i dispositivi dell'utente. */
  app.post('/notifications/push/test', async (req) => {
    const user = app.requireUser(req);
    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, user.id));
    let sent = 0;
    for (const s of subs) {
      const r = await push.send(s, {
        title: 'Notifiche attive',
        body: 'Ti avviseremo prima di ogni scadenza.',
        url: '/',
        tag: 'test',
      });
      if (r === 'ok') sent++;
      if (r === 'gone') await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
    }
    return { sent };
  });
}
