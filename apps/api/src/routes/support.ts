import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Mailer } from '../lib/mailer.js';
import { parse } from '../lib/validate.js';

const supportSchema = z.object({
  topic: z.enum(['domanda', 'calcoli', 'problema', 'abbonamento', 'altro']),
  message: z
    .string()
    .trim()
    .min(10, 'Scrivi almeno qualche parola')
    .max(4000, 'Messaggio troppo lungo'),
  /** Pagina da cui scrive, per capire il contesto. */
  path: z.string().max(200).optional(),
});

/** Contatto con il supporto (F3-08): un'email alla casella del supporto, con risposta all'utente. */
export default async function supportRoutes(
  app: FastifyInstance,
  opts: { mailer: Mailer; supportEmail: string | undefined; appVersion: string },
) {
  app.post(
    '/support',
    { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const user = app.requireUser(req);
      const input = parse(supportSchema, req.body);
      const text = [
        `Da: ${user.email} (utente ${user.id})`,
        `Argomento: ${input.topic}`,
        `Pagina: ${input.path ?? '-'}`,
        `Versione: ${opts.appVersion}`,
        `Richiesta: ${req.id}`,
        '',
        input.message,
      ].join('\n');
      if (opts.supportEmail) {
        await opts.mailer.send({
          to: opts.supportEmail,
          replyTo: user.email,
          subject: `[Supporto] ${input.topic} da ${user.email}`,
          text,
        });
      } else {
        req.log.warn(
          { support: { topic: input.topic, userId: user.id } },
          'SUPPORT_EMAIL mancante',
        );
      }
      await opts.mailer.send({
        to: user.email,
        subject: 'Wallet Tax: abbiamo ricevuto il tuo messaggio',
        text: [
          'Ciao,',
          '',
          'abbiamo ricevuto il tuo messaggio e ti risponderemo a questo indirizzo.',
          '',
          'Il tuo messaggio:',
          input.message,
        ].join('\n'),
      });
      return reply.code(202).send({ ok: true });
    },
  );
}
