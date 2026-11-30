# Wallet Tax

Simulatore per forfettari italiani: calcola imposta sostitutiva e contributi INPS sugli incassi e dice quanto mettere da parte ogni mese per arrivare pronti alle scadenze.

L'app **non custodisce denaro e non esegue pagamenti**. I calcoli sono stime e non sostituiscono il commercialista.

## Struttura

```
apps/web               PWA React + Vite (service worker, pronta per Capacitor)
apps/api               API Fastify + TypeScript
packages/tax-engine    Motore di calcolo puro e testato (importi in centesimi)
docs/adr               Decisioni di prodotto e di architettura
```

## Avvio rapido

```bash
corepack enable
pnpm install
docker compose up -d db
cp apps/api/.env.example apps/api/.env
pnpm dev
```

Vedi [CONTRIBUTING.md](CONTRIBUTING.md) per comandi e convenzioni, e il backlog nelle [issue](../../issues) organizzate per milestone (F0–F5) e priorità (P0–P2).
