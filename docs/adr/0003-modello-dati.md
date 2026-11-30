# ADR 0003 · Modello dati

- Stato: proposta (30/11/2026)
- Issue: F0-10
- Schema: [`apps/api/src/db/schema.ts`](../../apps/api/src/db/schema.ts), migrazione in `apps/api/drizzle/`

## Scelte

- **PostgreSQL + Drizzle ORM.** Schema scritto in TypeScript, migrazioni SQL generate da `drizzle-kit` e versionate nel repository. Nei test lo schema gira su PGlite (Postgres in-process), quindi la CI non ha bisogno di un database.
- **Importi in centesimi** (`bigint`), **percentuali in punti base** (`integer`, 1% = 100).
- **Parametri fiscali per anno** in `tax_parameters` come JSON (`TaxYearParameters` di `@wallet/tax-engine`), con il flag `validated` che diventa vero solo dopo la firma del commercialista. Il superadmin li modifica senza rilasciare l'app.
- **Cancellazione GDPR** a cascata: eliminando l'utente spariscono profilo, anni fiscali, documenti, eventi, scadenze e piano.
- **I file non stanno nel database**: `documents` conserva solo chiave dell'object storage, tipo, dimensione e hash.
- **Nessun dato di pagamento reale**: `deadlines.paid_on` registra un versamento che l'utente dichiara di aver fatto; `saving_plan_months.saved_cents` è il salvadanaio virtuale.

## Entità

| Area                      | Tabelle                                                                 | Task          |
| ------------------------- | ----------------------------------------------------------------------- | ------------- |
| Utenti e accesso          | `users`, `oauth_accounts`                                               | F1-01, F1-02  |
| Parametri                 | `tax_parameters`, `ateco_codes`                                         | F1-03, F1-04  |
| Profilo fiscale           | `fiscal_profiles`, `profile_activities` (quota di ricavi per ATECO)     | F1-05         |
| Dichiarazione (quadro LM) | `tax_returns`, `tax_return_activities`                                  | F1-06         |
| Anno fiscale              | `fiscal_years` (ricavi dichiarati, stima, correzione stima), `receipts` | F1-08         |
| Documenti                 | `documents`                                                             | F1-06, F2-01  |
| Eventi straordinari       | `extraordinary_events`                                                  | F2-02         |
| Scadenzario               | `deadlines` (imposta, contributi, eventi)                               | F1-10         |
| Piano mensile             | `saving_plan_months`                                                    | F1-09         |
| Piani e abbonamenti       | `plans`, `features`, `plan_features`, `subscriptions`                   | F3-01 – F3-03 |

## Vincoli nel database

- Email unica senza distinzione tra maiuscole e minuscole.
- Una sola riga per utente e anno in `fiscal_years` e `tax_returns`.
- Quota per ATECO tra 0 e 10000 bp; la somma a 10000 è controllata dall'API.
- Una scadenza di tipo `evento_straordinario` deve puntare a un evento, e solo quelle.
- Il mese del piano è sempre il primo giorno del mese.

## Fuori da questo schema

- Fondo 5 anni (F4): si aggiunge quando saranno fissate le regole in F4-02.
- Contributi calcolati: non si salvano, li ricalcola il motore e finiscono in `deadlines`.
