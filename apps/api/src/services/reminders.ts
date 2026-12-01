import { eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  fiscalProfiles,
  notificationSettings,
  notificationsSent,
  pushSubscriptions,
  users,
} from '../db/schema.js';
import type { Mailer } from '../lib/mailer.js';
import type { PushMessage, PushSender } from '../lib/push.js';
import { buildOverview, isoToday } from './overview.js';

export const DEFAULT_SETTINGS = {
  deadlines: true,
  daysBefore: 7,
  monthly: true,
  email: true,
  push: true,
};
export type NotificationSettings = typeof DEFAULT_SETTINGS;

export async function loadSettings(db: Db, userId: string): Promise<NotificationSettings> {
  const [row] = await db
    .select()
    .from(notificationSettings)
    .where(eq(notificationSettings.userId, userId));
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    deadlines: row.deadlines,
    daysBefore: row.daysBefore,
    monthly: row.monthly,
    email: row.email,
    push: row.push,
  };
}

const eur = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  // "4.500,00 €": senza 'always' Intl non separa le migliaia sotto 10.000 (tipo non ancora in lib).
  useGrouping: 'always' as unknown as boolean,
});
const money = (cents: number) => eur.format(cents / 100);
const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
const monthName = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('it-IT', { month: 'long', timeZone: 'UTC' });

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

interface Item {
  key: string;
  line: string;
}

export interface ReminderDeps {
  db: Db;
  mailer: Mailer;
  push: PushSender;
  appUrl: string;
  now: Date;
  /** Ora locale (Roma) da cui si inviano i promemoria: di notte non si disturba. */
  fromHour?: number;
}

export interface ReminderReport {
  users: number;
  emails: number;
  pushes: number;
}

/**
 * Promemoria di scadenze e quota mensile (F1-13). Idempotente: si può lanciare ogni ora e da
 * più istanze, perché ogni promemoria viene "prenotato" in notifications_sent prima dell'invio.
 */
export async function runReminders(deps: ReminderDeps): Promise<ReminderReport> {
  const { db, now } = deps;
  const report: ReminderReport = { users: 0, emails: 0, pushes: 0 };
  const hour = Number(
    now.toLocaleString('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hour12: false }),
  );
  if (hour < (deps.fromHour ?? 8)) return report;
  const today = isoToday(now);

  const candidates = await db
    .select({ id: users.id, email: users.email, verified: users.emailVerifiedAt })
    .from(users)
    .innerJoin(fiscalProfiles, eq(fiscalProfiles.userId, users.id))
    .where(isNull(users.deletedAt));

  for (const u of candidates) {
    const settings = await loadSettings(db, u.id);
    const subs = settings.push
      ? await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, u.id))
      : [];
    const canEmail = settings.email && u.verified !== null;
    if (!canEmail && subs.length === 0) continue;
    if (!settings.deadlines && !settings.monthly) continue;

    const o = await buildOverview(db, u.id, now);
    if ('missing' in o) continue;

    const items: Item[] = [];
    if (settings.deadlines) {
      for (const d of o.deadlines) {
        if (d.status !== 'da_pagare') continue;
        const days = daysBetween(today, d.date);
        if (days < 0 || days > settings.daysBefore) continue;
        const when = days === 0 ? 'oggi' : days === 1 ? 'domani' : `il ${longDate(d.date)}`;
        items.push({
          key: `scadenza:${d.key}`,
          line: `${d.label}: ${money(d.amountCents)}, scade ${when}`,
        });
      }
    }
    const thisMonth = o.plan.months[0];
    if (
      settings.monthly &&
      Number(today.slice(8, 10)) <= 3 &&
      thisMonth &&
      thisMonth.month.slice(0, 7) === today.slice(0, 7) &&
      thisMonth.targetCents > 0
    ) {
      items.push({
        key: `mese:${today.slice(0, 7)}`,
        line: `Quota da mettere da parte a ${monthName(today)}: ${money(thisMonth.targetCents)}`,
      });
    }
    if (items.length === 0) continue;

    // Prenota i promemoria: solo quelli appena inseriti vanno inviati.
    const booked = await db
      .insert(notificationsSent)
      .values(items.map((i) => ({ userId: u.id, key: i.key })))
      .onConflictDoNothing()
      .returning({ key: notificationsSent.key });
    const fresh = new Set(booked.map((b) => b.key));
    const toSend = items.filter((i) => fresh.has(i.key));
    if (toSend.length === 0) continue;
    report.users++;

    const hasDeadline = toSend.some((i) => i.key.startsWith('scadenza:'));
    const subject = hasDeadline ? 'Promemoria scadenze fiscali' : 'La quota di questo mese';
    const url = `${deps.appUrl}${hasDeadline ? '/scadenze' : '/'}`;

    if (canEmail) {
      try {
        await deps.mailer.send({
          to: u.email,
          subject: `Wallet Tax: ${subject.toLowerCase()}`,
          text: [
            'Ciao,',
            '',
            ...toSend.map((i) => `• ${i.line}`),
            '',
            `Apri l'app: ${url}`,
            '',
            `Puoi cambiare o disattivare questi promemoria dal profilo: ${deps.appUrl}/profilo#notifiche`,
            '',
            'Gli importi sono stime: verificali con il tuo commercialista.',
          ].join('\n'),
        });
        report.emails++;
      } catch {
        // Un errore SMTP non deve bloccare gli altri utenti. Il promemoria resta prenotato.
      }
    }

    const message: PushMessage = {
      title: subject,
      body: toSend.map((i) => i.line).join('\n'),
      url,
      tag: toSend[0]!.key,
    };
    const gone: string[] = [];
    for (const s of subs) {
      const r = await deps.push.send(s, message);
      if (r === 'ok') report.pushes++;
      if (r === 'gone') gone.push(s.id);
    }
    if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone));
  }
  return report;
}

/** Avvia il controllo ogni ora. Restituisce la funzione per fermarlo. */
export function scheduleReminders(
  deps: Omit<ReminderDeps, 'now'>,
  log: { info: (o: object, m: string) => void; error: (o: object, m: string) => void },
  everyMs = 60 * 60 * 1000,
): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await runReminders({ ...deps, now: new Date() });
      if (r.users > 0) log.info(r, 'Promemoria inviati');
    } catch (err) {
      log.error({ err }, 'Promemoria non inviati');
    } finally {
      running = false;
    }
  };
  const first = setTimeout(tick, 30_000);
  const timer = setInterval(tick, everyMs);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
