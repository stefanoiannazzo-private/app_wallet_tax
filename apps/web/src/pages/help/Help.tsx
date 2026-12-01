import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Alert, Button, Card } from '../../components/ui';
import { api } from '../../lib/api';

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: 'Come calcola l’app quanto mettere da parte ogni mese?',
    a: (
      <>
        Somma tutto quello che dovrai versare fino al saldo di giugno dell’anno prossimo: saldo e
        acconti dell’imposta sostitutiva, contributi previdenziali ed eventuali eventi straordinari.
        Poi distribuisce gli importi sui mesi che mancano a ogni scadenza, tenendo conto di quanto
        hai già accantonato.
      </>
    ),
  },
  {
    q: 'Da dove prende i dati?',
    a: (
      <>
        Dall’ultima dichiarazione dei redditi (quadro LM) oppure, se non l’hai ancora presentata,
        dal totale dei ricavi dell’anno chiuso. Per l’anno in corso parte dai ricavi dell’anno
        scorso: puoi correggere la stima dalla panoramica quando vuoi.
      </>
    ),
  },
  {
    q: 'Perché la quota mensile è cambiata?',
    a: (
      <>
        Si ricalcola ogni volta che correggi la stima dei ricavi, registri un versamento o un
        accantonamento, aggiungi un evento straordinario o aggiorni i dati della dichiarazione.
      </>
    ),
  },
  {
    q: 'L’app paga le tasse al posto mio?',
    a: (
      <>
        No. Wallet Tax è un simulatore: non custodisce denaro e non fa pagamenti. Paghi come sempre
        con l’F24 (con la partita IVA va pagato online, dall’home banking o da F24 Web). Il{' '}
        <Link to="/scadenze">prospetto F24</Link> di ogni scadenza ti dà codici e importi da
        copiare.
      </>
    ),
  },
  {
    q: 'Quanto sono affidabili i calcoli?',
    a: (
      <>
        Sono stime basate sulle regole del regime forfettario e sui dati che inserisci. Non
        sostituiscono il commercialista: prima di pagare, confronta gli importi con quelli che ti
        comunica. Se i parametri fiscali dell’anno non sono ancora stati verificati, la panoramica
        lo segnala.
      </>
    ),
  },
  {
    q: 'Ho più codici ATECO: come faccio?',
    a: (
      <>
        Nel profilo puoi indicare fino a cinque attività con la quota di ricavi di ciascuna. Ogni
        attività usa il proprio coefficiente di redditività.
      </>
    ),
  },
  {
    q: 'Quali contributi considera?',
    a: (
      <>
        Gestione Separata INPS, artigiani e commercianti (anche con la riduzione del 35%) e, in modo
        semplificato, le casse professionali con aliquota e contributo minimo che indichi tu.
      </>
    ),
  },
  {
    q: 'Cosa succede se supero 85.000 o 100.000 euro?',
    a: (
      <>
        L’app ti avvisa quando la stima dei ricavi si avvicina alle soglie. Sopra 85.000 € si esce
        dal forfettario l’anno successivo; sopra 100.000 € l’uscita è immediata. In questi casi
        parlane subito con il commercialista.
      </>
    ),
  },
  {
    q: 'Come ricevo i promemoria?',
    a: (
      <>
        Per email e con le notifiche sul telefono o sul computer: scegli cosa ricevere e con quanto
        anticipo dal <Link to="/profilo">profilo</Link>. Su iPhone le notifiche funzionano solo con
        l’app aggiunta alla schermata Home.
      </>
    ),
  },
  {
    q: 'Come installo l’app sul telefono?',
    a: (
      <>
        Su Android apri il menu del browser e scegli “Installa app”. Su iPhone tocca Condividi e poi
        “Aggiungi alla schermata Home”.
      </>
    ),
  },
  {
    q: 'I miei dati sono al sicuro?',
    a: (
      <>
        I documenti che carichi sono cifrati. Dal profilo puoi scaricare tutti i tuoi dati o
        cancellare l’account in qualsiasi momento. Leggi l’<Link to="/privacy">informativa</Link>.
      </>
    ),
  },
  {
    q: 'Come funziona l’abbonamento?',
    a: (
      <>
        Alla registrazione hai un periodo di prova gratuito. Dopo scegli un piano dalla pagina{' '}
        <Link to="/abbonamento">Piano</Link>, da dove puoi anche disdire.
      </>
    ),
  },
];

const TOPICS = {
  domanda: 'Una domanda sull’app',
  calcoli: 'Un importo che non mi torna',
  problema: 'Qualcosa non funziona',
  abbonamento: 'Abbonamento e pagamenti',
  altro: 'Altro',
} as const;

export function HelpPage() {
  return (
    <div>
      <h1>Aiuto</h1>
      <Card title="Domande frequenti">
        <div className="faq">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </Card>
      <ContactForm />
    </div>
  );
}

function ContactForm() {
  const [topic, setTopic] = useState<keyof typeof TOPICS>('domanda');
  const [message, setMessage] = useState('');
  const send = useMutation({
    mutationFn: () =>
      api('/support', {
        method: 'POST',
        body: {
          topic,
          message,
          path: document.referrer ? new URL(document.referrer).pathname : '/aiuto',
        },
      }),
  });
  return (
    <Card title="Scrivici">
      {send.isSuccess ? (
        <Alert kind="success">
          Messaggio inviato. Ti risponderemo all’indirizzo email del tuo account.
        </Alert>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <div className="field">
            <label htmlFor="topic">Argomento</label>
            <select
              id="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value as keyof typeof TOPICS)}
            >
              {Object.entries(TOPICS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="message">Messaggio</label>
            <textarea
              id="message"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              minLength={10}
              maxLength={4000}
            />
            <p className="field-hint">
              Non scrivere password né dati di pagamento. Per gli importi, indica la scadenza.
            </p>
          </div>
          {send.error ? <Alert kind="error">{send.error.message}</Alert> : null}
          <Button type="submit" loading={send.isPending}>
            Invia
          </Button>
        </form>
      )}
    </Card>
  );
}
