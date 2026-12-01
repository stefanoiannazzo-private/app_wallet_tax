export interface Email {
  to: string;
  subject: string;
  text: string;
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
