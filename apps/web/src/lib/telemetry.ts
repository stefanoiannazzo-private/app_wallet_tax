const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const RELEASE = import.meta.env.VITE_APP_VERSION ?? 'dev';

type Kind = 'error' | 'unhandledrejection' | 'react';

let sent = 0;
const seen = new Set<string>();

/**
 * Segnala un errore della PWA all'API (F1-16). Mai dati personali: solo messaggio, stack e
 * percorso senza query string. Al massimo 10 segnalazioni per pagina, senza doppioni.
 */
export function reportError(error: unknown, kind: Kind = 'error') {
  if (import.meta.env.MODE === 'test') return;
  const err = error instanceof Error ? error : new Error(String(error));
  const key = `${kind}:${err.message}`;
  if (seen.has(key) || sent >= 10) return;
  seen.add(key);
  sent++;
  const body = JSON.stringify({
    kind,
    message: err.message.slice(0, 1000),
    stack: err.stack?.slice(0, 4000),
    path: location.pathname,
    release: RELEASE,
  });
  // keepalive: la segnalazione parte anche se la pagina si sta chiudendo.
  fetch(`${BASE}/api/telemetry/client-error`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    body,
    keepalive: true,
  }).catch(() => {});
}

export function installErrorReporting() {
  window.addEventListener('error', (e) => reportError(e.error ?? e.message, 'error'));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'unhandledrejection'));
}
