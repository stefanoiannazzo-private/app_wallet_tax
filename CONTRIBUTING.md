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

## Convenzioni

- Un branch per issue, PR verso `main`, la CI deve essere verde.
- Titolo PR con l'ID del backlog, es. `[F1-07] Motore di calcolo`, e `Closes #N` nel testo.
- Commit in italiano, all'imperativo ("Aggiungi…", "Correggi…").
- Importi sempre in centesimi interi (`Cents` di `@wallet/tax-engine`).
- Nessuna regola fiscale nel codice senza un profilo di test validato (F0-02).
- Le decisioni architetturali vanno in `docs/adr/`.

## Branch protection (da attivare su GitHub)

Su `main`: PR obbligatoria, check `CI / verify` obbligatorio, niente push diretti.
