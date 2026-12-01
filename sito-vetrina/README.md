# Sito vetrina di Wallet Tax

Pagina statica di presentazione dell'app, separata dalla PWA (`apps/web`). Nessuna dipendenza da
installare e nessun build: è HTML, CSS e JavaScript già pronti.

**Non è pubblicato da nessuna parte.** Il deploy resta fermo finché non si decide diversamente.

## Vederlo in locale

```bash
cd sito-vetrina
python3 -m http.server 8080
# poi apri http://localhost:8080
```

Serve un server locale (non `file://`), perché gli script sono moduli ES.

## Cosa contiene

| Sezione | Cosa mostra |
|---|---|
| Hero | La panoramica dell'app con la quota del mese e le prossime scadenze |
| Scadenze e F24 | Lo scadenzario accanto al prospetto F24 del 30 giugno |
| Funzioni | Quota del mese, promemoria, eventi straordinari, file per il commercialista |
| Prezzi | Base 4,99 €/mese o 49 €/anno, Premium 9,99 €/mese o 99 €/anno, 30 giorni di prova Premium |
| Fondo | Il fondo dei 5 anni |
| Domande | Quattro domande frequenti e il modulo di contatto della pagina Aiuto |
| Chiusura | Lista d'attesa e footer |

Gli schermi dell'app sono disegnati in HTML con dati d'esempio (importi, codice fiscale di prova),
non sono immagini. Testi, prezzi e funzioni vengono dalla PWA (`seedPlans`, pagina Aiuto, landing `/scopri`).

## Da completare prima di pubblicare

- **Lista d'attesa:** i pulsanti "Entra in lista d'attesa" aprono una mail a `lista@wallettax.example`
  (segnaposto). Da collegare alla landing `/scopri` della PWA o all'endpoint `/waitlist`.
- **Supporto:** `supporto@wallettax.example` è un segnaposto; va messo l'indirizzo `SUPPORT_EMAIL`.
- **Dominio:** `link rel="canonical"` è commentato finché il dominio non è deciso.
- **Privacy e termini:** non ci sono link perché i testi legali sono ancora in bozza (#36).
- **Prezzi:** sono quelli iniziali del seed; se cambiano dal pannello superadmin vanno aggiornati qui.

## Come è stato fatto

Costruito con il kit taste-skill (licenza MIT, `assets/LICENSE-taste-skill.txt`). Nella cartella
`assets/` ci sono solo i file che la pagina carica davvero. Il controllo finale del kit (`gate.mjs`)
è passato (`GATE: PASS`); l'unica deroga è il controllo dei titoli, che riconosce solo titoli in inglese.

Screenshot in `screenshot/` a 1440, 1024, 768 e 390 px.
