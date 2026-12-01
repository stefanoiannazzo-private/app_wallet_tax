import type { z } from 'zod';
import { HttpError } from './errors.js';

/** Valida il body con uno schema zod e restituisce un 400 leggibile. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(
      400,
      'validation',
      issue?.message ?? 'Dati non validi',
      issue?.path.join('.'),
    );
  }
  return result.data;
}
