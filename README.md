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
pnpm dev
```

Serve solo Node 22 (https://nodejs.org, versione LTS). Senza configurazione l'API usa un database su file locale (`apps/api/.data/dev`) e applica le migrazioni da sola. Per personalizzare copia `apps/api/.env.example` in `apps/api/.env`; per usare PostgreSQL avvia `docker compose up -d db` e imposta `DATABASE_URL` nel file.

La PWA è su http://localhost:5173, l'API su http://localhost:3000. Le email (verifica, reset password) in sviluppo vengono stampate nel terminale dell'API. Con `SUPERADMIN_EMAIL` nel file `.env`, l'account registrato con quella email apre il pannello admin.

## Cosa fa oggi

- Registrazione, accesso, verifica email, reset e cambio password
- Onboarding: partita IVA, uno o più ATECO con quote di ricavi, gestione previdenziale, dati dell'anno chiuso (quadro LM o totale ricavi)
- Motore di calcolo: imposta 5%/15%, contributi Gestione Separata, artigiani/commercianti (anche riduzione 35%), casse (semplificato), acconti storico/previsionale
- Panoramica con quota mensile da accantonare, scadenze fino al saldo di giugno dell'anno dopo, stima correggibile, soglie 85.000/100.000 €
- Scadenzario con registrazione dei versamenti; eventi straordinari con documento allegato e rate
- Documenti cifrati, export dei dati e cancellazione dell'account (GDPR)
- Piani Base/Premium con funzioni gestite dal superadmin, prova gratuita, Stripe (si attiva con `STRIPE_SECRET_KEY`)
- Riepilogo annuale per il commercialista (PDF dalla stampa e CSV per Excel) e prospetto F24 per ogni scadenza
- Promemoria di scadenze e quota mensile via email (`SMTP_URL`) e notifiche push (chiavi `VAPID_*`), controllati ogni ora

**I parametri fiscali iniziali non sono validati**: vanno verificati con un commercialista e confermati dal pannello admin (F0-02).

Vedi [CONTRIBUTING.md](CONTRIBUTING.md) per comandi e convenzioni, e il backlog nelle [issue](../../issues) organizzate per milestone (F0–F5) e priorità (P0–P2).
