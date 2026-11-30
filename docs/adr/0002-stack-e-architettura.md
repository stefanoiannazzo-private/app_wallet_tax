# ADR 0002 · Stack e architettura

- Stato: proposta (30/11/2026)
- Issue: F0-06

## Decisione

| Area           | Scelta                                                        | Perché                                                                                                       |
| -------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Monorepo       | pnpm workspaces                                               | Un repository per web, API e motore condiviso, senza tool aggiuntivi                                         |
| Linguaggio     | TypeScript strict ovunque                                     | Tipi condivisi tra motore, API e app                                                                         |
| Frontend       | React + Vite + `vite-plugin-pwa` (Workbox)                    | PWA installabile con service worker; build statica impacchettabile con Capacitor per App Store e Google Play |
| Backend        | Node 22 + Fastify                                             | Leggero, veloce, validazione degli schemi integrata                                                          |
| Database       | PostgreSQL (accesso via ORM tipizzato, da scegliere in F0-10) | Dati relazionali, parametri versionati per anno                                                              |
| Motore fiscale | Pacchetto `@wallet/tax-engine` puro, senza I/O                | Testabile in isolamento sui profili di F0-02; usabile sia in API sia offline nell'app                        |
| Importi        | Centesimi interi                                              | Niente errori di virgola mobile                                                                              |
| Documenti      | Object storage S3-compatibile, cifrato, in UE                 | Dichiarazioni e avvisi caricati dagli utenti (F1-06, F2-01)                                                  |
| Pagamenti      | Stripe Billing (web); acquisti in-app con gli store (F3-06)   | Le regole degli store impongono gli acquisti in-app per abbonamenti venduti nell'app                         |
| Hosting        | Provider con region UE (da scegliere in F0-08)                | GDPR: dati fiscali e documenti restano in UE                                                                 |
| CI             | GitHub Actions: format, lint, typecheck, test, build          | A ogni PR                                                                                                    |

## Da decidere

- Provider di hosting UE e ambienti dev/staging/prod (F0-08).
- ORM e migrazioni (F0-10).
- Provider email transazionali e web push (F1-13).

## Conseguenze

- Il motore fiscale gira anche nel browser: l'app può mostrare stime offline.
- Su iPhone le notifiche web push funzionano solo con la PWA installata nella Home: l'email resta il canale di riserva.
