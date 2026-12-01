# Deploy e ambienti

Tre ambienti, tutti in UE (Scaleway, region `fr-par`):

| Ambiente    | Dove                              | Quando si aggiorna                                      |
| ----------- | --------------------------------- | ------------------------------------------------------- |
| development | in locale (`docker compose up`)   | —                                                       |
| staging     | Scaleway, URL di test per la beta | a ogni merge su `main`                                  |
| production  | Scaleway                          | avvio manuale del workflow **Deploy**, con approvazione |

## Componenti

| Pezzo                              | Servizio Scaleway                                  |
| ---------------------------------- | -------------------------------------------------- |
| API (`apps/api/Dockerfile`)        | Serverless Containers                              |
| PWA (`apps/web/Dockerfile`, nginx) | Serverless Containers                              |
| Database                           | Managed Database for PostgreSQL (uno per ambiente) |
| Documenti caricati (F1-06, F2-01)  | Object Storage, bucket privato e cifrato           |
| Immagini Docker                    | Container Registry                                 |

L'API applica da sola le migrazioni del database all'avvio (`RUN_MIGRATIONS=true`).

## Configurazione iniziale (una volta sola)

Da fare con l'account Scaleway di Stefano: le credenziali non passano mai da Claude né dal repository.

1. **Scaleway**: creare un progetto `wallet-tax`, un namespace di Container Registry, un namespace di Serverless Containers e due container per ambiente (`api`, `web`, porta 8080). Creare il database PostgreSQL di staging.
2. **Variabili d'ambiente dei container** (dalla console Scaleway, come _secret_):
   - API: `DATABASE_URL`, `RUN_MIGRATIONS=true`, `APP_ENV=staging`, `CORS_ORIGIN=<URL della PWA>`
3. **Chiave API Scaleway** con permessi su Registry e Containers.
4. **GitHub → Settings → Environments**: creare `staging` e `production` (su `production` attivare _Required reviewers_). In ciascuno:
   - Secrets: `SCW_ACCESS_KEY`, `SCW_SECRET_KEY`
   - Variables: `SCW_PROJECT_ID`, `SCW_REGISTRY` (es. `rg.fr-par.scw.cloud/wallet-tax`), `API_CONTAINER_ID`, `WEB_CONTAINER_ID`, `API_URL`

Finché `SCW_REGISTRY` non è impostata il workflow di deploy viene saltato, quindi la CI resta verde.

## Prova in locale delle immagini

```bash
docker compose --profile full up --build
# PWA su http://localhost:8080, API su http://localhost:8081/health
```
