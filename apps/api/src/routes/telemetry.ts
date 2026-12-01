import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validate.js';

const clientError = z.object({
  message: z.string().max(1000),
  stack: z.string().max(4000).optional(),
  /** Solo il percorso, senza query string: niente dati personali nei log. */
  path: z.string().max(200),
  release: z.string().max(64).optional(),
  kind: z.enum(['error', 'unhandledrejection', 'react']),
});

/** Errori della PWA (F1-16): finiscono nei log dell'API, raccolti dal monitoraggio. */
export default async function telemetryRoutes(app: FastifyInstance) {
  app.post(
    '/telemetry/client-error',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const e = parse(clientError, req.body);
      req.log.warn(
        {
          client: {
            kind: e.kind,
            message: e.message,
            stack: e.stack,
            path: e.path.split('?')[0],
            release: e.release,
            userAgent: req.headers['user-agent']?.slice(0, 200),
          },
          userId: req.user?.id,
        },
        'Errore nella PWA',
      );
      return reply.code(204).send();
    },
  );
}
