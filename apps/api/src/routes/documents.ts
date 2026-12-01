import type { DocumentInfo } from '@wallet/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { documents } from '../db/schema.js';
import { badRequest, notFound } from '../lib/errors.js';
import { sniffMime } from '../lib/filetype.js';
import type { FileStorage } from '../lib/storage.js';
import { storageKey } from '../lib/storage.js';
import { parse } from '../lib/validate.js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function documentDto(d: typeof documents.$inferSelect): DocumentInfo {
  return {
    id: d.id,
    kind: d.kind,
    fileName: d.fileName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    createdAt: d.createdAt.toISOString(),
  };
}

export default async function documentRoutes(
  app: FastifyInstance,
  opts: { db: Db; storage: FileStorage },
) {
  const { db, storage } = opts;
  const idParam = z.object({ id: z.uuid() });

  /** Upload (F2-01): PDF o immagine, al massimo 10 MB, salvato cifrato. */
  app.post(
    '/documents',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const user = app.requireUser(req);
      await app.requireFeature(req, 'archivio_documenti');
      const file = await req.file({ limits: { fileSize: MAX_FILE_BYTES, files: 1 } });
      if (!file) throw badRequest('no_file', 'Nessun file ricevuto');
      const kindField = file.fields.kind as { value?: string } | undefined;
      const kind = z
        .enum(['dichiarazione', 'evento', 'altro'])
        .catch('altro')
        .parse(kindField?.value);
      const buf = await file.toBuffer();
      if (file.file.truncated) throw badRequest('too_large', 'Il file supera i 10 MB');
      const mime = sniffMime(buf);
      if (!mime)
        throw badRequest(
          'bad_type',
          'Formato non supportato: carica un PDF o una foto (JPG, PNG, HEIC)',
        );
      const id = randomUUID();
      const key = storageKey(user.id, id);
      await storage.put(key, buf);
      const [row] = await db
        .insert(documents)
        .values({
          id,
          userId: user.id,
          kind,
          storageKey: key,
          fileName: (file.filename || 'documento').slice(0, 200),
          mimeType: mime,
          sizeBytes: buf.length,
          sha256: createHash('sha256').update(buf).digest('hex'),
        })
        .returning();
      reply.code(201);
      return documentDto(row!);
    },
  );

  app.get('/documents', async (req) => {
    const user = app.requireUser(req);
    const rows = await db
      .select()
      .from(documents)
      .where(eq(documents.userId, user.id))
      .orderBy(desc(documents.createdAt));
    return rows.map(documentDto);
  });

  app.get('/documents/:id/file', async (req, reply) => {
    const user = app.requireUser(req);
    const { id } = parse(idParam, req.params);
    const [doc] = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, id), eq(documents.userId, user.id)));
    if (!doc) throw notFound('Documento non trovato');
    const data = await storage.get(doc.storageKey);
    reply
      .header('content-type', doc.mimeType)
      .header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`)
      .header('cache-control', 'private, no-store')
      .header('x-content-type-options', 'nosniff');
    return data;
  });

  app.delete('/documents/:id', async (req, reply) => {
    const user = app.requireUser(req);
    const { id } = parse(idParam, req.params);
    const [doc] = await db
      .delete(documents)
      .where(and(eq(documents.id, id), eq(documents.userId, user.id)))
      .returning();
    if (!doc) throw notFound('Documento non trovato');
    await storage.delete(doc.storageKey);
    reply.code(204);
  });
}
