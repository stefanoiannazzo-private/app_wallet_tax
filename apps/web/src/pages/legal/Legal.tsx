import { Link } from 'react-router';

const DRAFT = (
  <p className="muted">
    Bozza in attesa della revisione legale (F3-04). Il testo definitivo sostituirà questa pagina.
  </p>
);

export function TermsPage() {
  return (
    <article className="prose">
      <h1>Termini di servizio</h1>
      {DRAFT}
      <h2>Che cos'è Wallet Tax</h2>
      <p>
        Wallet Tax è un simulatore per contribuenti in regime forfettario. Calcola stime di imposta
        sostitutiva e contributi previdenziali e suggerisce quanto mettere da parte ogni mese.
      </p>
      <h2>Cosa non è</h2>
      <ul>
        <li>Non è un servizio di consulenza fiscale e non sostituisce il commercialista.</li>
        <li>Non custodisce denaro e non esegue pagamenti: il "fondo" è solo una simulazione.</li>
        <li>I calcoli dipendono dai dati inseriti e da parametri che possono cambiare.</li>
      </ul>
      <p>
        <Link to="/">Torna all'app</Link>
      </p>
    </article>
  );
}

export function PrivacyPage() {
  return (
    <article className="prose">
      <h1>Informativa privacy</h1>
      {DRAFT}
      <p>
        Trattiamo email, dati fiscali inseriti (ricavi, attività, gestione previdenziale) e i
        documenti che carichi, solo per fornirti le stime. I dati restano in data center nell'Unione
        Europea. Puoi scaricarli o cancellare l'account in ogni momento dalla pagina Profilo.
      </p>
      <p>
        <Link to="/">Torna all'app</Link>
      </p>
    </article>
  );
}
