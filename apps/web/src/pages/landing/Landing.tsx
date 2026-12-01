import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, Button } from '../../components/ui';
import { api } from '../../lib/api';

const STEPS = [
  {
    title: 'Inserisci i dati che hai già',
    text: 'Codici ATECO, gestione INPS e i numeri dell’ultima dichiarazione. Bastano pochi minuti.',
  },
  {
    title: 'Ricevi il piano mensile',
    text: 'Saldo, acconti e contributi fino a giugno dell’anno prossimo, divisi in quote mese per mese.',
  },
  {
    title: 'Aggiorna quando cambia qualcosa',
    text: 'Incassi diversi dal previsto, una multa, un versamento: il piano si ricalcola da solo.',
  },
];

const FEATURES = [
  ['Quota del mese', 'Quanto mettere da parte oggi per non arrivare scoperto a giugno e novembre.'],
  ['Scadenzario e F24', 'Ogni scadenza con il prospetto F24 da copiare nell’home banking.'],
  ['Più attività', 'Fino a cinque codici ATECO, ognuno con il suo coefficiente.'],
  ['Imprevisti', 'Multe, tributi e cartelle con documento allegato, anche a rate.'],
  ['Promemoria', 'Email e notifiche prima di ogni scadenza e a inizio mese.'],
  ['Per il commercialista', 'Riepilogo dell’anno in PDF e CSV, pronto da inviare.'],
];

export function LandingPage() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <span className="brand">
          <img src="/icon.svg" alt="" width={28} height={28} />
          <span>Wallet Tax</span>
        </span>
        <Link to="/accedi" className="btn btn-ghost btn-small">
          Accedi
        </Link>
      </header>

      <section className="landing-hero">
        <p className="landing-kicker">Per chi ha la partita IVA in regime forfettario</p>
        <h1>Sai sempre quanto mettere da parte per tasse e contributi</h1>
        <p className="landing-lead">
          Wallet Tax trasforma saldo, acconti e contributi INPS in una quota mensile. Niente
          sorprese a giugno, niente conti a mano.
        </p>
        <Waitlist />
        <p className="small muted">
          Vuoi provarla subito? <Link to="/registrati">Crea un account</Link>: 30 giorni gratis,
          senza carta.
        </p>
      </section>

      <section className="landing-section">
        <h2>Come funziona</h2>
        <ol className="landing-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="landing-step-n">{i + 1}</span>
              <div>
                <h3>{s.title}</h3>
                <p className="muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section">
        <h2>Cosa fa per te</h2>
        <div className="landing-grid">
          {FEATURES.map(([t, d]) => (
            <div key={t} className="card">
              <h3>{t}</h3>
              <p className="muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section landing-trust">
        <h2>Cosa non fa</h2>
        <ul>
          <li>
            <strong>Non tocca i tuoi soldi.</strong> È un simulatore: non custodisce denaro e non fa
            pagamenti.
          </li>
          <li>
            <strong>Non sostituisce il commercialista.</strong> Ti dà stime per organizzarti; la
            dichiarazione resta a lui.
          </li>
          <li>
            <strong>Non vende i tuoi dati.</strong> I documenti sono cifrati e puoi cancellare
            l’account quando vuoi.
          </li>
        </ul>
      </section>

      <section className="landing-section landing-cta">
        <h2>Ti avvisiamo all’apertura</h2>
        <Waitlist />
      </section>

      <footer className="landing-foot small muted">
        <Link to="/privacy">Privacy</Link> · <Link to="/termini">Termini</Link> · Stime per il
        regime forfettario, da verificare con il tuo commercialista.
      </footer>
    </div>
  );
}

function Waitlist() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const join = useMutation({
    mutationFn: () =>
      api('/waitlist', {
        method: 'POST',
        body: { email, consent, source: params.get('utm_source') ?? undefined },
      }),
  });
  if (join.isSuccess)
    return <Alert kind="success">Grazie! Ti scriviamo appena apriamo le iscrizioni.</Alert>;
  return (
    <form
      className="landing-form"
      onSubmit={(e) => {
        e.preventDefault();
        join.mutate();
      }}
    >
      <div className="landing-form-row">
        <input
          type="email"
          aria-label="La tua email"
          placeholder="La tua email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Button type="submit" loading={join.isPending}>
          Entra in lista d’attesa
        </Button>
      </div>
      <label className="check small">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          required
        />
        <span>
          Voglio ricevere un’email all’apertura. Ho letto l’<Link to="/privacy">informativa</Link>.
        </span>
      </label>
      {join.error ? <Alert kind="error">{join.error.message}</Alert> : null}
    </form>
  );
}
