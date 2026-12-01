import { createHash, randomBytes } from 'node:crypto';

/** Token casuale da 256 bit, sicuro da mettere in un cookie o in un link. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Nel database si salva solo l'hash del token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}
