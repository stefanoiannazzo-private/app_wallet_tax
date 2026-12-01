# Osservabilità (F1-16)

Niente servizi esterni obbligatori: tutto passa dai log dei container, che su Scaleway finiscono in **Cockpit** (Grafana + Loki) senza configurazione.

## Cosa c'è

| Cosa                                                                                                                                                   | Dove          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| Log JSON di ogni richiesta (pino), senza cookie né header di autenticazione                                                                            | API, stdout   |
| `x-request-id` su ogni risposta, ripreso dal proxy se presente                                                                                         | API           |
| Errori 500 con percorso e id della richiesta; l'id torna anche al client (`requestId`)                                                                 | API           |
| Errori della PWA (eccezioni, promise rifiutate, schermate in errore) inviati a `POST /api/telemetry/client-error` e registrati come `Errore nella PWA` | PWA → log API |
| Pagina "Qualcosa è andato storto" al posto della pagina bianca                                                                                         | PWA           |
| `GET /health` (vivo) e `GET /health/ready` (risponde anche il database)                                                                                | API           |
| Esito dei promemoria (`Promemoria inviati`, `Promemoria non inviati`)                                                                                  | API           |

Le segnalazioni della PWA non contengono dati personali: messaggio, stack, percorso senza query string, versione e browser. Se l'utente è collegato si registra solo il suo id.

## Alert consigliati in Cockpit

Da creare quando l'ambiente sarà attivo (Cockpit → Alerting), con notifica via email:

1. **API giù**: `/health/ready` non risponde 200 per 2 minuti (controllo HTTP del container o sonda esterna).
2. **Errori del server**: più di 5 righe con `"level":50` in 5 minuti.
3. **Errori della PWA**: più di 20 righe `Errore nella PWA` in 15 minuti (di solito dopo un rilascio).
4. **Promemoria non inviati**: almeno una riga `Promemoria non inviati` in un'ora.

Query Loki di esempio per il punto 2:

```
sum(count_over_time({resource_name="wallet-api"} | json | level >= 50 [5m]))
```

## Se servirà di più

Per raggruppare gli errori e vedere le sessioni si può aggiungere Sentry (o GlitchTip, compatibile e ospitabile in UE): basta inviare a quel servizio quello che oggi arriva a `/api/telemetry/client-error`.
