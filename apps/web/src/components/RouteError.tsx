import { useEffect } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { reportError } from '../lib/telemetry';

/** Pagina mostrata quando una schermata va in errore, invece di una pagina bianca. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  useEffect(() => {
    if (!notFound) reportError(error, 'react');
  }, [error, notFound]);
  return (
    <main className="content">
      <section className="card">
        <h1>{notFound ? 'Pagina non trovata' : 'Qualcosa è andato storto'}</h1>
        <p className="muted">
          {notFound
            ? 'Il link che hai seguito non esiste più.'
            : 'Abbiamo registrato il problema. Ricarica la pagina: i tuoi dati sono al sicuro.'}
        </p>
        <div className="row">
          <button className="btn btn-primary" onClick={() => location.reload()}>
            Ricarica
          </button>
          <a className="btn btn-secondary" href="/">
            Torna alla panoramica
          </a>
        </div>
      </section>
    </main>
  );
}
