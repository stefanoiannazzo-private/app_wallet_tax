# ADR 0001 · Decisioni di prodotto

- Stato: accettata (30/11/2026)
- Issue: F0-01

## Contesto

Il business plan lascia aperte decisioni che cambiano l'architettura. Sono state chiuse con Stefano il 30/11/2026.

## Decisioni

1. **Target**: solo contribuenti in regime forfettario.
2. **Niente custodia di denaro né pagamenti.** L'app è un simulatore: mostra quanto mettere da parte. Il fondo 5 anni è un salvadanaio virtuale. F4-04 (partner bancario) e F5-05 (pagamento F24) sono fuori perimetro.
3. **Contributi INPS inclusi**, con tre gestioni: Gestione Separata, Artigiani e Commercianti (minimale + eccedenza, riduzione 35% opzionale), Casse professionali.
4. **Base di calcolo**: ultima dichiarazione dei redditi (quadro LM) caricata dall'utente, più il totale ricavi dell'anno appena chiuso inserito a mano finché non è dichiarato.
5. **Correzione della stima in corso d'anno** (es. +10%) con ricalcolo della rata mensile. _Assunzione, da confermare._
6. **Eventi straordinari** (multe, tributi, cartelle): upload del file + importo e scadenza inseriti dall'utente, con ricalcolo della rata. La lettura automatica è un miglioramento P1.
7. **Più attività/ATECO**: l'utente indica la percentuale di ricavi di ciascuna; il motore applica a ogni quota il suo coefficiente di redditività.
8. **Piattaforma**: PWA prima, poi store tramite Capacitor sulla stessa base di codice.
9. **Abbonamenti**: Stripe per il web; piani Base e Premium inizialmente identici; un pannello superadmin attiva o disattiva ogni funzione per piano senza rilasci.
10. **"Un anno senza imposte"** è un messaggio commerciale: le imposte si pagano, le copre il fondo virtuale.

## Conseguenze

- Nessun requisito di autorizzazione Banca d'Italia / IMEL.
- Il motore di calcolo deve gestire più gestioni previdenziali e più ATECO dal primo giorno.
- Le regole fiscali sono **da validare con un commercialista (F0-02)** prima di scrivere il motore (F1-07).
