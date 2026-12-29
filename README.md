# Viaggi in Moto

App per tappe e spese di gruppo durante i viaggi in moto. Funziona offline e si sincronizza con Firebase.

- Codice: `src/` (app.js, calc.js, features.js, db.js), file statici in `public/`
- Test: `npm test` (logica cestino/filtri/duplica/sync e batch del db finto, solo dati demo)
- Build: `npm install && node build.mjs`, poi copiare `dist/` in `docs/`
- Pubblicata con GitHub Pages dalla cartella `docs/`

## Cestino condiviso

Spese, tappe, GPX e messaggi eliminati vengono spostati nella raccolta
Firestore `trash` del viaggio e tolti dalle raccolte attive con una scrittura
collegata. Così non contano in saldi, percorso, mappa o esportazioni, anche
sulle copie vecchie dell'app. Chi ha la versione nuova può ripristinarli con
lo stesso ID dal cestino nella scheda Viaggio (o dai pulsanti nelle schede
Spese/Tappe/Bacheca) oppure eliminarli definitivamente con conferma separata.
Non c'è nessuna cancellazione automatica a scadenza. Il backup completo
include anche il cestino; i backup vecchi senza cestino restano ripristinabili.
