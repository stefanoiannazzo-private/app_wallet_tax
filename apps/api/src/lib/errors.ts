export class HttpError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}

export const badRequest = (code: string, message: string, field?: string) =>
  new HttpError(400, code, message, field);
export const unauthorized = (message = 'Accesso richiesto') =>
  new HttpError(401, 'unauthorized', message);
export const forbidden = (message = 'Operazione non consentita') =>
  new HttpError(403, 'forbidden', message);
export const notFound = (message = 'Non trovato') => new HttpError(404, 'not_found', message);
export const conflict = (code: string, message: string) => new HttpError(409, code, message);
