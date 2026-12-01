import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
  type Me,
} from '@wallet/shared';
import { and, eq, gt, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/client.js';
import { authTokens, fiscalProfiles, sessions, users } from '../db/schema.js';
import { badRequest, conflict, unauthorized } from '../lib/errors.js';
import type { Mailer } from '../lib/mailer.js';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../lib/password.js';
import { hashToken, newToken } from '../lib/tokens.js';
import { parse } from '../lib/validate.js';
import { entitlementsFor, startTrial } from '../services/billing.js';

interface Options {
  db: Db;
  mailer: Mailer;
  appUrl: string;
  superadminEmail?: string | undefined;
  billingEnabled: boolean;
  now: () => Date;
}

const VERIFY_HOURS = 48;
const RESET_HOURS = 1;

export default async function authRoutes(app: FastifyInstance, opts: Options) {
  const { db, mailer, appUrl } = opts;

  async function issueToken(
    userId: string,
    kind: 'verify_email' | 'reset_password',
    hours: number,
  ) {
    const token = newToken();
    await db.insert(authTokens).values({
      id: hashToken(token),
      userId,
      kind,
      expiresAt: new Date(Date.now() + hours * 3600_000),
    });
    return token;
  }

  async function consumeToken(token: string, kind: 'verify_email' | 'reset_password') {
    const [row] = await db
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(authTokens.id, hashToken(token)),
          eq(authTokens.kind, kind),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: authTokens.userId });
    if (!row) throw badRequest('invalid_token', 'Link non valido o scaduto');
    return row.userId;
  }

  async function sendVerification(userId: string, email: string) {
    const token = await issueToken(userId, 'verify_email', VERIFY_HOURS);
    await mailer.send({
      to: email,
      subject: 'Conferma la tua email · Wallet Tax',
      text: `Ciao,\n\nconferma il tuo indirizzo aprendo questo link (valido ${VERIFY_HOURS} ore):\n${appUrl}/verifica-email?token=${token}\n\nSe non ti sei registrato tu, ignora questa email.`,
    });
  }

  async function me(userId: string): Promise<Me> {
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        verifiedAt: users.emailVerifiedAt,
        createdAt: users.createdAt,
        profile: fiscalProfiles.userId,
      })
      .from(users)
      .leftJoin(fiscalProfiles, eq(fiscalProfiles.userId, users.id))
      .where(eq(users.id, userId));
    if (!row) throw unauthorized();
    return {
      id: row.id,
      email: row.email,
      role: row.role,
      emailVerified: row.verifiedAt !== null,
      hasProfile: row.profile !== null,
      createdAt: row.createdAt.toISOString(),
      entitlements: await entitlementsFor(db, row.id, opts.billingEnabled, opts.now()),
    };
  }

  const strict = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

  /** Email verificata e uguale a SUPERADMIN_EMAIL: l'utente diventa superadmin. */
  async function promoteSuperadmin(userId: string) {
    if (!opts.superadminEmail) return;
    await db
      .update(users)
      .set({ role: 'superadmin', updatedAt: new Date() })
      .where(
        and(
          eq(users.id, userId),
          sql`lower(${users.email}) = ${opts.superadminEmail.toLowerCase()}`,
          isNotNull(users.emailVerifiedAt),
        ),
      );
  }

  app.post('/register', strict, async (req, reply) => {
    const input = parse(registerSchema, req.body);
    const [exists] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.email}`);
    if (exists) throw conflict('email_taken', 'Esiste già un account con questa email');
    // Il ruolo superadmin arriva solo dopo la verifica dell'email (vedi promoteSuperadmin):
    // altrimenti chiunque registri per primo quell'indirizzo diventerebbe amministratore.
    const [user] = await db
      .insert(users)
      .values({ email: input.email, passwordHash: await hashPassword(input.password) })
      .returning({ id: users.id });
    await startTrial(db, user!.id, opts.now());
    await sendVerification(user!.id, input.email);
    await app.startSession(reply, user!.id, req.headers['user-agent']);
    reply.code(201);
    return me(user!.id);
  });

  app.post('/login', strict, async (req, reply) => {
    const input = parse(loginSchema, req.body);
    const [user] = await db
      .select({ id: users.id, hash: users.passwordHash, deletedAt: users.deletedAt })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.email}`);
    const ok = await verifyPassword(input.password, user?.hash ?? DUMMY_HASH);
    if (!user || !user.hash || user.deletedAt || !ok) {
      throw unauthorized('Email o password non corretti');
    }
    await app.startSession(reply, user.id, req.headers['user-agent']);
    return me(user.id);
  });

  app.post('/logout', async (req, reply) => {
    await app.endSession(req, reply);
    reply.code(204);
  });

  app.get('/me', async (req) => me(app.requireUser(req).id));

  app.post('/verify-email', strict, async (req) => {
    const { token } = parse(tokenSchema, req.body);
    const userId = await consumeToken(token, 'verify_email');
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)));
    await promoteSuperadmin(userId);
    return { ok: true };
  });

  app.post('/resend-verification', strict, async (req, reply) => {
    const user = app.requireUser(req);
    if (!user.emailVerified) await sendVerification(user.id, user.email);
    reply.code(204);
  });

  app.post('/forgot-password', strict, async (req, reply) => {
    const { email } = parse(forgotPasswordSchema, req.body);
    const [user] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)));
    if (user) {
      const token = await issueToken(user.id, 'reset_password', RESET_HOURS);
      await mailer.send({
        to: user.email,
        subject: 'Reimposta la password · Wallet Tax',
        text: `Ciao,\n\nper scegliere una nuova password apri questo link (valido ${RESET_HOURS} ora):\n${appUrl}/reimposta-password?token=${token}\n\nSe non l'hai chiesto tu, ignora questa email: la password resta quella attuale.`,
      });
    }
    // Stessa risposta in ogni caso, per non rivelare quali email sono registrate.
    reply.code(204);
  });

  app.post('/reset-password', strict, async (req, reply) => {
    const input = parse(resetPasswordSchema, req.body);
    const userId = await consumeToken(input.token, 'reset_password');
    await db
      .update(users)
      .set({
        passwordHash: await hashPassword(input.password),
        // Chi riceve il link ha dimostrato di controllare l'email.
        emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
    await promoteSuperadmin(userId);
    // Chiude tutte le sessioni aperte: se la password era compromessa, l'intruso esce.
    await db.delete(sessions).where(eq(sessions.userId, userId));
    await app.startSession(reply, userId, req.headers['user-agent']);
    return me(userId);
  });

  app.post('/change-password', strict, async (req, reply) => {
    const user = app.requireUser(req);
    const input = parse(changePasswordSchema, req.body);
    const [row] = await db
      .select({ hash: users.passwordHash })
      .from(users)
      .where(eq(users.id, user.id));
    if (!row?.hash || !(await verifyPassword(input.currentPassword, row.hash))) {
      throw badRequest('wrong_password', 'La password attuale non è corretta');
    }
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(input.newPassword), updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await db
      .delete(sessions)
      .where(and(eq(sessions.userId, user.id), ne(sessions.id, user.sessionId)));
    reply.code(204);
  });
}
