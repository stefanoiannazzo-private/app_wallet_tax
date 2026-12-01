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

/**
 * Servizi push dei browser. Solo questi: il server invia richieste all'endpoint, e un endpoint
 * qualsiasi permetterebbe di fargli chiamare indirizzi interni (SSRF).
 */
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
  'notify.windows.com',
];

export function isPushEndpointAllowed(endpoint: string): boolean {
  // Solo https, senza porta né credenziali nell'host.
  const host = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i.exec(endpoint)?.[1]?.toLowerCase();
  if (!host) return false;
  return PUSH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/** Iscrizione Web Push come la restituisce PushSubscription.toJSON(). */
export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .max(2000)
    .refine(isPushEndpointAllowed, 'Servizio di notifiche non riconosciuto'),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
