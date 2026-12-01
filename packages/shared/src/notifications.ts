import { z } from 'zod';

/** Preferenze dei promemoria (F1-13). */
export const notificationSettingsSchema = z.object({
  deadlines: z.boolean(),
  daysBefore: z.number().int().min(1, 'Almeno 1 giorno').max(30, 'Al massimo 30 giorni'),
  monthly: z.boolean(),
  email: z.boolean(),
  push: z.boolean(),
});
export type NotificationSettings = z.output<typeof notificationSettingsSchema>;

export interface NotificationState extends NotificationSettings {
  /** Chiave pubblica VAPID; null se il server non ha le notifiche push attive. */
  pushPublicKey: string | null;
  /** Dispositivi iscritti alle notifiche push. */
  pushDevices: number;
}

/** Iscrizione Web Push come la restituisce PushSubscription.toJSON(). */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
