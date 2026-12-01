import type { FeatureKey } from '@wallet/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { Db } from '../db/client.js';
import { HttpError } from '../lib/errors.js';
import { entitlementsFor } from '../services/billing.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** Blocca la richiesta se il piano dell'utente non include la funzione (F3-03). */
    requireFeature: (req: FastifyRequest, key: FeatureKey) => Promise<void>;
  }
}

async function featuresPlugin(
  app: FastifyInstance,
  opts: { db: Db; billingEnabled: boolean; now: () => Date },
) {
  app.decorate('requireFeature', async (req: FastifyRequest, key: FeatureKey) => {
    const user = app.requireUser(req);
    const ent = await entitlementsFor(opts.db, user.id, opts.billingEnabled, opts.now());
    if (!ent.features.includes(key)) {
      throw new HttpError(402, 'feature_locked', 'Questa funzione non è inclusa nel tuo piano');
    }
  });
}

export default fp(featuresPlugin, { name: 'features', dependencies: ['auth'] });
