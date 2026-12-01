import { and, eq, gt } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { Db } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { hashToken, newToken } from '../lib/tokens.js';

export const SESSION_COOKIE = 'wt_session';

export interface SessionUser {
  id: string;
  email: string;
  role: 'user' | 'superadmin';
  emailVerified: boolean;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: SessionUser | null;
  }
  interface FastifyInstance {
    requireUser: (req: FastifyRequest) => SessionUser;
    requireAdmin: (req: FastifyRequest) => SessionUser;
    startSession: (reply: FastifyReply, userId: string, userAgent?: string) => Promise<void>;
    endSession: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

interface Options {
  db: Db;
  sessionDays: number;
  secureCookie: boolean;
}

async function authPlugin(app: FastifyInstance, opts: Options) {
  const { db } = opts;
  const maxAge = opts.sessionDays * 24 * 3600;

  app.decorateRequest('user', null);

  app.addHook('onRequest', async (req) => {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return;
    const sid = hashToken(token);
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        verifiedAt: users.emailVerifiedAt,
        deletedAt: users.deletedAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, sid), gt(sessions.expiresAt, new Date())));
    if (!row || row.deletedAt) return;
    req.user = {
      id: row.id,
      email: row.email,
      role: row.role,
      emailVerified: row.verifiedAt !== null,
      sessionId: sid,
    };
  });

  app.decorate('requireUser', (req: FastifyRequest) => {
    if (!req.user) throw unauthorized();
    return req.user;
  });

  app.decorate('requireAdmin', (req: FastifyRequest) => {
    if (!req.user) throw unauthorized();
    if (req.user.role !== 'superadmin' || !req.user.emailVerified) throw forbidden();
    return req.user;
  });

  app.decorate('startSession', async (reply: FastifyReply, userId: string, userAgent?: string) => {
    const token = newToken();
    await db.insert(sessions).values({
      id: hashToken(token),
      userId,
      userAgent: userAgent?.slice(0, 300) ?? null,
      expiresAt: new Date(Date.now() + maxAge * 1000),
    });
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: opts.secureCookie,
      path: '/',
      maxAge,
    });
  });

  app.decorate('endSession', async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.user) await db.delete(sessions).where(eq(sessions.id, req.user.sessionId));
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
  });
}

export default fp(authPlugin, { name: 'auth' });
