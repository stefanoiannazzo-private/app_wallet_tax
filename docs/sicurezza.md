# Revisione di sicurezza (F3-09)

Revisione interna del codice fatta il 1° dicembre 2026. Prima del lancio pubblico resta consigliato un penetration test esterno sull'ambiente di produzione.

## Corretto in questa revisione

| Problema                                                                                            | Rischio                                                                 | Correzione                                                                                                                  |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Il ruolo superadmin veniva dato alla registrazione con `SUPERADMIN_EMAIL`, senza verificare l'email | Chiunque registrasse per primo quell'indirizzo diventava amministratore | Il ruolo arriva solo dopo la verifica dell'email (o un reset della password); il pannello richiede anche l'email verificata |
| L'endpoint delle notifiche push era un URL qualsiasi                                                | SSRF: il server poteva essere spinto a chiamare indirizzi interni       | Accettati solo i servizi push dei browser (Google, Mozilla, Apple, Microsoft), in https e senza porta                       |
| Nel CSV del riepilogo un testo inserito dall'utente poteva iniziare con `=`                         | Formula eseguita all'apertura in Excel (CSV injection)                  | I testi che iniziano con `= + - @` vengono preceduti da un apostrofo                                                        |
| Le intestazioni di sicurezza di nginx non valevano per `index.html` e `/assets`                     | Pagina incorniciabile (clickjacking), niente HSTS su quelle risposte    | Intestazioni in un file incluso in ogni `location`; aggiunte `Content-Security-Policy` e `Permissions-Policy`               |

## Verificato, nessun intervento

- **Sessioni**: cookie `httpOnly`, `SameSite=Lax`, `Secure` in produzione; nel database solo l'hash SHA-256 del token; logout e cambio password chiudono le sessioni.
- **Password**: scrypt con sale; confronto a tempo costante anche per email inesistenti; limite di 10 tentativi al minuto su accesso, registrazione e reset.
- **Token di verifica e reset**: salvati come hash, monouso, con scadenza; il reset chiude tutte le sessioni.
- **CSRF**: API solo JSON e cookie `SameSite=Lax`; un altro sito non può inviare richieste con la sessione dell'utente.
- **Accesso ai dati**: ogni query filtra per l'utente della sessione (profilo, anni, dichiarazioni, eventi, documenti, versamenti, promemoria); test dedicato in `fiscal.test.ts`.
- **Documenti**: tipo controllato dai primi byte (solo PDF, JPEG, PNG), 10 MB al massimo, cifrati AES-256-GCM su disco, scaricabili solo dal proprietario, `nosniff`.
- **Stripe**: webhook con firma verificata sul corpo grezzo; nessun dato di carta passa dall'app.
- **Pannello admin**: tutte le rotte sotto `requireAdmin`.
- **Log**: cookie e header di autenticazione redatti; le segnalazioni d'errore della PWA non contengono query string né dati inseriti.
- **GDPR**: export completo e cancellazione dell'account con conferma della password; i documenti vengono cancellati dallo storage.

## Rischi accettati, da rivedere

- La registrazione dice se un'email è già usata (utile per l'utente). È limitata a 10 tentativi al minuto per IP.
- La CSP consente `style-src 'unsafe-inline'` per gli stili in linea di React; gli script restano solo `'self'`.
- I PDF caricati si aprono nel visualizzatore del browser sullo stesso dominio. Il tipo è verificato e il visualizzatore è isolato, ma si può valutare di servirli da un dominio separato.
- Il limite di richieste è per istanza dell'API: con più istanze conviene spostarlo su Redis.
