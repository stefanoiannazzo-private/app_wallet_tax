import { eventSchema, type ExtraordinaryEvent } from '@wallet/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { deadlinePayments, documents, extraordinaryEvents } from '../db/schema.js';
import { badRequest, notFound } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { documentDto } from './documents.js';

/** Eventi straordinari (F2-02): multe, tributi, cartelle; ricalcolano il piano (F2-03). */
export default async function eventRoutes(app: FastifyInstance, opts: { db: Db }) {
  const { db } = opts;
  const idParam = z.object({ id: z.uuid() });

  async function checkDocument(userId: string, documentId: string | null | undefined) {
    if (!documentId) return;
    const [doc] = await db
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
    if (!doc) throw badRequest('document_not_found', 'Documento non trovato', 'documentId');
  }

  async function list(userId: string, ids?: string[]): Promise<ExtraordinaryEvent[]> {
    const rows = await db
      .select({ e: extraordinaryEvents, d: documents })
      .from(extraordinaryEvents)
      .leftJoin(documents, eq(documents.id, extraordinaryEvents.documentId))
      .where(
        and(
          eq(extraordinaryEvents.userId, userId),
          ids ? inArray(extraordinaryEvents.id, ids) : undefined,
        ),
      )
      .orderBy(asc(extraordinaryEvents.dueOn));
    return rows.map(({ e, d }) => ({
      id: e.id,
      category: e.category,
      description: e.description,
      amountCents: e.amountCents,
      dueOn: e.dueOn,
      installments: e.installments,
      documentId: e.documentId,
      createdAt: e.createdAt.toISOString(),
      document: d ? documentDto(d) : null,
    }));
  }

  app.get('/events', async (req) => list(app.requireUser(req).id));

  app.post('/events', async (req, reply) => {
    const user = app.requireUser(req);
    await app.requireFeature(req, 'eventi_straordinari');
    const input = parse(eventSchema, req.body);
    await checkDocument(user.id, input.documentId);
    const [row] = await db
      .insert(extraordinaryEvents)
      .values({ userId: user.id, ...input, documentId: input.documentId ?? null })
      .returning();
    reply.code(201);
    return (await list(user.id, [row!.id]))[0];
  });

  app.put('/events/:id', async (req) => {
    const user = app.requireUser(req);
    const { id } = parse(idParam, req.params);
    await app.requireFeature(req, 'eventi_straordinari');
    const input = parse(eventSchema, req.body);
    await checkDocument(user.id, input.documentId);
    const [row] = await db
      .update(extraordinaryEvents)
      .set({ ...input, documentId: input.documentId ?? null, updatedAt: new Date() })
      .where(and(eq(extraordinaryEvents.id, id), eq(extraordinaryEvents.userId, user.id)))
      .returning();
    if (!row) throw notFound('Evento non trovato');
    return (await list(user.id, [id]))[0];
  });

  app.delete('/events/:id', async (req, reply) => {
    const user = app.requireUser(req);
    const { id } = parse(idParam, req.params);
    const [row] = await db
      .delete(extraordinaryEvents)
      .where(and(eq(extraordinaryEvents.id, id), eq(extraordinaryEvents.userId, user.id)))
      .returning();
    if (!row) throw notFound('Evento non trovato');
    // I versamenti registrati sulle rate dell'evento non hanno più senso.
    const keys = await db
      .select({ k: deadlinePayments.deadlineKey })
      .from(deadlinePayments)
      .where(eq(deadlinePayments.userId, user.id));
    const stale = keys.map((r) => r.k).filter((k) => k.startsWith(`evento:${id}:`));
    if (stale.length) {
      await db
        .delete(deadlinePayments)
        .where(
          and(eq(deadlinePayments.userId, user.id), inArray(deadlinePayments.deadlineKey, stale)),
        );
    }
    reply.code(204);
  });
}
