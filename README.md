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

## Novità dell'aggiornamento dell'app (elenco versioni)

All'avvio, se l'elenco in `src/changelog.js` contiene una voce più recente
di quella già vista su quel telefono (`local.changelogSeen`, solo locale,
mai su Firebase), l'app mostra una sola volta la schermata
"✨ Novità dell'aggiornamento dell'app" alla prima occasione sicura (mai
sopra un modale, in modifica o durante un'importazione). L'elenco si può
rileggere da Viaggio → Dati. Non va confusa con i numeri sulle schede:
quelli sono le attività aggiunte o modificate dagli altri partecipanti.
Alla prima installazione (o per un nuovo partecipante) l'ultima voce viene
segnata come vista senza mostrare lo storico; chi usava già l'app prima che
questa schermata esistesse vede solo l'ultima voce.

**Regola per ogni futura PR con un cambiamento visibile:** aggiungere in
cima a `CHANGELOG` in `src/changelog.js` una voce nuova in italiano semplice
(id `AAAA-MM-GG`, oppure `AAAA-MM-GG.2` per una seconda voce lo stesso
giorno), eseguire test e build (`npm test && node build.mjs`) e copiare
`dist/` in `docs/`: la build genera da sola il nuovo numero di
versione/cache che fa arrivare l'aggiornamento sui telefoni. Senza voce
nuova la schermata non ricompare; senza build/copia in `docs/` la modifica
non viene pubblicata.
