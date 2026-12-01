import { Link } from 'react-router';

export function Paywall({ title }: { title: string }) {
  return (
    <section className="card paywall">
      <h2>{title}</h2>
      <p className="muted">Questa funzione non è inclusa nel tuo piano attuale.</p>
      <Link to="/abbonamento" className="btn btn-primary">
        Vedi i piani
      </Link>
    </section>
  );
}
