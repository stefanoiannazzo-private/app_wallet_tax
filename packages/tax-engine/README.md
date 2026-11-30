# @wallet/tax-engine

Libreria isolata e senza dipendenze per il calcolo di imposta sostitutiva, contributi e piano di accantonamento dei forfettari.

Stato: **scheletro (F0)**. Il motore vero (F1-07) parte solo dopo la validazione delle regole fiscali con un commercialista (F0-02, gate G1).

Regole del pacchetto:

- Gli importi sono sempre **centesimi interi** (`Cents`), mai `number` in euro con decimali.
- I parametri fiscali (aliquote, coefficienti, minimali, scadenze) sono **tabelle versionate per anno** (`TaxYearParameters`) caricate dal backend, non costanti nel codice.
- Nessun I/O: funzioni pure, testate con i profili di F0-02.
