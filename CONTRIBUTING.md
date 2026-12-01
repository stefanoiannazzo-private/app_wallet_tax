# Contribuire

## Requisiti

- Node 22 (`.nvmrc`) e pnpm 10 (`corepack enable`)
- Docker per PostgreSQL locale (`docker compose up -d db`)

## Comandi

| Comando          | Cosa fa                                     |
| ---------------- | ------------------------------------------- |
| `pnpm install`   | Installa le dipendenze di tutto il monorepo |
| `pnpm dev`       | Avvia web (5173) e API (3000) in watch      |
| `pnpm test`      | Test di tutti i pacchetti                   |
| `pnpm lint`      | ESLint                                      |
| `pnpm typecheck` | Controllo dei tipi                          |
| `pnpm format`    | Prettier                                    |

Test end-to-end (Playwright, PWA compilata e API con database in memoria):

```sh
pnpm build
pnpm --filter @wallet/e2e exec playwright install chromium   # solo la prima volta
pnpm --filter @wallet/e2e e2e
```

## Convenzioni

- Un branch per issue, PR verso `main`, la CI deve essere verde.
- Titolo PR con l'ID del backlog, es. `[F1-07] Motore di calcolo`, e `Closes #N` nel testo.
- Commit in italiano, all'imperativo ("Aggiungi…", "Correggi…").
- Importi sempre in centesimi interi (`Cents` di `@wallet/tax-engine`).
- Nessuna regola fiscale nel codice senza un profilo di test validato (F0-02).
- Le decisioni architetturali vanno in `docs/adr/`.

## Branch protection (da attivare su GitHub)

Su `main`: PR obbligatoria, check `CI / verify` obbligatorio, niente push diretti.

## Database

- Lo schema è in `apps/api/src/db/schema.ts`. Dopo una modifica: `pnpm --filter @wallet/api db:generate` crea la migrazione SQL in `apps/api/drizzle/`, da committare.
- `pnpm --filter @wallet/api db:migrate` la applica al database di `DATABASE_URL`.
