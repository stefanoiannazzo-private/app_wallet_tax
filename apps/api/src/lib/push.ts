import webpush from 'web-push';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Pagina da aprire al tocco. */
  url: string;
  tag?: string;
}

/** 'gone': l'iscrizione non esiste più (app disinstallata, permesso revocato) e va cancellata. */
export type PushResult = 'ok' | 'gone' | 'error';

export interface PushSender {
  readonly publicKey: string | null;
  send(target: PushTarget, message: PushMessage): Promise<PushResult>;
}

/** Web Push con chiavi VAPID. Senza chiavi le notifiche push sono spente. */
export class WebPushSender implements PushSender {
  constructor(
    readonly publicKey: string,
    privateKey: string,
    subject: string,
  ) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
  }
  async send(target: PushTarget, message: PushMessage): Promise<PushResult> {
    try {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify(message),
        { TTL: 24 * 3600 },
      );
      return 'ok';
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      return status === 404 || status === 410 ? 'gone' : 'error';
    }
  }
}

export class DisabledPushSender implements PushSender {
  readonly publicKey = null;
  async send(): Promise<PushResult> {
    return 'error';
  }
}

/** Test: conserva i messaggi. Gli endpoint che contengono "gone" simulano un'iscrizione scaduta. */
export class MemoryPushSender implements PushSender {
  readonly publicKey = 'test-public-key';
  sent: { target: PushTarget; message: PushMessage }[] = [];
  async send(target: PushTarget, message: PushMessage): Promise<PushResult> {
    if (target.endpoint.includes('gone')) return 'gone';
    this.sent.push({ target, message });
    return 'ok';
  }
}

export function createPushSender(config: {
  VAPID_PUBLIC_KEY?: string | undefined;
  VAPID_PRIVATE_KEY?: string | undefined;
  VAPID_SUBJECT: string;
}): PushSender {
  return config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY
    ? new WebPushSender(config.VAPID_PUBLIC_KEY, config.VAPID_PRIVATE_KEY, config.VAPID_SUBJECT)
    : new DisabledPushSender();
}
