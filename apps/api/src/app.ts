import Fastify from 'fastify';
import cors from '@fastify/cors';
import type { Config } from './config.js';

export function buildApp(config: Config) {
  const app = Fastify({
    logger: config.NODE_ENV === 'test' ? false : { level: 'info' },
  });

  app.register(cors, { origin: config.CORS_ORIGIN });

  app.get('/health', async () => ({
    status: 'ok',
    env: config.APP_ENV,
    version: config.APP_VERSION,
  }));

  return app;
}
