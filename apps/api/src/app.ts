import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import Fastify, { type FastifyError } from 'fastify';
import { randomUUID } from 'node:crypto';
import telemetryRoutes from './routes/telemetry.js';
import supportRoutes from './routes/support.js';
import fundRoutes from './routes/fund.js';
import waitlistRoutes from './routes/waitlist.js';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { HttpError } from './lib/errors.js';
import type { Mailer } from './lib/mailer.js';
import { DisabledPushSender, type PushSender } from './lib/push.js';
import notificationRoutes from './routes/notifications.js';
import type { FileStorage } from './lib/storage.js';
import accountRoutes from './routes/account.js';
import documentRoutes, { MAX_FILE_BYTES } from './routes/documents.js';
import eventRoutes from './routes/events.js';
import adminRoutes from './routes/admin.js';
import billingRoutes from './routes/billing.js';
import featuresPlugin from './plugins/features.js';
import type Stripe from 'stripe';
import authPlugin from './plugins/auth.js';
import authRoutes from './routes/auth.js';
import fiscalRoutes from './routes/fiscal.js';

export interface Deps {
  db: Db;
  mailer: Mailer;
  storage: FileStorage;
  stripe?: Stripe | null;
  push?: PushSender;
  /** Orologio iniettabile per i test. */
  now?: () => Date;
}

export function buildApp(config: Config, deps: Deps) {
  const now = deps.now ?? (() => new Date());
  const app = Fastify({
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: 'info',
            // Mai dati personali nei log.
            redact: [
              'req.headers.cookie',
              'req.headers.authorization',
              'res.headers["set-cookie"]',
            ],
          },
    trustProxy: true,
    bodyLimit: 1024 * 1024,
    // Un id per richiesta, ripreso dal proxy se c'è: lega log, errori e segnalazioni del client.
    requestIdHeader: 'x-request-id',
    genReqId: () => randomUUID(),
  });
  app.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id);
  });

  app.register(cors, { origin: config.CORS_ORIGIN, credentials: true });
  app.register(cookie);
  app.register(multipart, { limits: { fileSize: MAX_FILE_BYTES, files: 1 } });
  app.register(rateLimit, {
    global: false,
    // Nei test (unitari ed end-to-end) i limiti disturbano: si possono spegnere.
    ...(config.NODE_ENV === 'test' || !config.RATE_LIMIT_ENABLED ? { allowList: () => true } : {}),
  });

  app.setErrorHandler((err: FastifyError | HttpError, req, reply) => {
    if (err instanceof HttpError) {
      return reply.code(err.statusCode).send({
        error: err.code,
        message: err.message,
        field: err.field,
      });
    }
    if (err.statusCode === 429) {
      return reply
        .code(429)
        .send({ error: 'rate_limited', message: 'Troppi tentativi, riprova tra poco' });
    }
    if (err.validation || (err.statusCode && err.statusCode < 500)) {
      return reply.code(err.statusCode ?? 400).send({ error: 'bad_request', message: err.message });
    }
    req.log.error({ err, route: req.routeOptions.url }, 'Errore non gestito');
    return reply
      .code(500)
      .send({ error: 'internal', message: 'Errore inatteso, riprova', requestId: req.id });
  });

  app.get('/health', async () => ({
    status: 'ok',
    env: config.APP_ENV,
    version: config.APP_VERSION,
  }));

  /** Pronto a servire: risponde anche il database. Per il controllo di salute del container. */
  app.get('/health/ready', async (_req, reply) => {
    try {
      await deps.db.execute(sql`select 1`);
      return { status: 'ok', db: 'ok' };
    } catch (err) {
      app.log.error({ err }, 'Database non raggiungibile');
      return reply.code(503).send({ status: 'error', db: 'unreachable' });
    }
  });

  app.register(
    async (api) => {
      await api.register(authPlugin, {
        db: deps.db,
        sessionDays: config.SESSION_DAYS,
        secureCookie: config.NODE_ENV === 'production',
      });
      await api.register(featuresPlugin, { db: deps.db, billingEnabled: !!deps.stripe, now });
      await api.register(authRoutes, {
        prefix: '/auth',
        db: deps.db,
        mailer: deps.mailer,
        appUrl: config.APP_URL,
        superadminEmail: config.SUPERADMIN_EMAIL,
        billingEnabled: !!deps.stripe,
        now,
      });
      await api.register(fiscalRoutes, { db: deps.db, now });
      await api.register(documentRoutes, { db: deps.db, storage: deps.storage });
      await api.register(eventRoutes, { db: deps.db });
      await api.register(telemetryRoutes);
      await api.register(fundRoutes, { db: deps.db, now });
      await api.register(waitlistRoutes, { db: deps.db });
      await api.register(supportRoutes, {
        mailer: deps.mailer,
        supportEmail: config.SUPPORT_EMAIL,
        appVersion: config.APP_VERSION,
      });
      await api.register(notificationRoutes, {
        db: deps.db,
        push: deps.push ?? new DisabledPushSender(),
      });
      await api.register(accountRoutes, { db: deps.db, storage: deps.storage });
      await api.register(billingRoutes, {
        db: deps.db,
        stripe: deps.stripe ?? null,
        webhookSecret: config.STRIPE_WEBHOOK_SECRET,
        appUrl: config.APP_URL,
        now,
      });
      await api.register(adminRoutes, { db: deps.db });
    },
    { prefix: '/api' },
  );

  return app;
}
