import { appendFile } from 'node:fs/promises';
import { createTransport, type Transporter } from 'nodemailer';

export interface Email {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

/** Sviluppo: stampa l'email nel log invece di spedirla. */
export class ConsoleMailer implements Mailer {
  constructor(private log: (msg: string) => void = console.log) {}
  async send(email: Email) {
    this.log(`\n[email] A: ${email.to}\nOggetto: ${email.subject}\n\n${email.text}\n`);
  }
}

/** Test: conserva le email inviate. */
export class MemoryMailer implements Mailer {
  sent: Email[] = [];
  async send(email: Email) {
    this.sent.push(email);
  }
  last(to?: string) {
    return [...this.sent].reverse().find((e) => !to || e.to === to);
  }
}

/**
 * Produzione: SMTP (per esempio Scaleway Transactional Email).
 * SMTP_URL nel formato smtps://utente:password@smtp.tem.scaleway.com:465
 */
export class SmtpMailer implements Mailer {
  private transport: Transporter;
  constructor(
    url: string,
    private from: string,
  ) {
    this.transport = createTransport(url);
  }
  async send(email: Email) {
    await this.transport.sendMail({
      from: this.from,
      to: email.to,
      subject: email.subject,
      text: email.text,
      ...(email.replyTo ? { replyTo: email.replyTo } : {}),
    });
  }
}

/** Test end-to-end: scrive le email su file (una per riga, in JSON) per leggere i link. */
export class FileMailer implements Mailer {
  constructor(private path: string) {}
  async send(email: Email) {
    await appendFile(this.path, `${JSON.stringify(email)}\n`);
  }
}

export function createMailer(config: {
  SMTP_URL?: string | undefined;
  MAIL_FROM: string;
  MAIL_OUTBOX?: string | undefined;
}): Mailer {
  if (config.SMTP_URL) return new SmtpMailer(config.SMTP_URL, config.MAIL_FROM);
  if (config.MAIL_OUTBOX) return new FileMailer(config.MAIL_OUTBOX);
  return new ConsoleMailer();
}
