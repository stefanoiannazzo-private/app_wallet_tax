import { emailSchema } from '@wallet/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { waitlist } from '../db/schema.js';
import { parse } from '../lib/validate.js';

const schema = z.object({
  email: emailSchema,
  consent: z.literal(true, {
    error: 'Serve il consenso per ricevere la comunicazione di apertura',
  }),
  source: z.string().trim().max(60).optional(),
});

/** Lista d'attesa della landing (F3-07). Pubblica, senza sessione. */
export default async function waitlistRoutes(app: FastifyInstance, opts: { db: Db }) {
  app.post(
    '/waitlist',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const input = parse(schema, req.body);
      await opts.db
        .insert(waitlist)
        .values({ email: input.email, source: input.source ?? null })
        .onConflictDoNothing();
      // Stessa risposta anche se l'email c'era già: non si rivela chi è iscritto.
      return reply.code(202).send({ ok: true });
    },
  );
}
