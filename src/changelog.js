// ---------- Novità dell'aggiornamento dell'app (elenco versioni) ----------
// ATTENZIONE a non confonderle con le "novità" dei contatori sulle schede:
// quelle indicano spese/tappe/messaggi aggiunti o modificati dagli altri
// partecipanti (vedi novelties() in app.js). Qui invece c'è l'elenco delle
// modifiche fatte all'app stessa, mostrato una sola volta dopo un
// aggiornamento e rileggibile da Viaggio → Dati.
//
// REGOLA per ogni futura modifica visibile all'app: aggiungere qui in cima
// una voce nuova (id più recente, formato AAAA-MM-GG; se servono due voci lo
// stesso giorno usare AAAA-MM-GG.2, .3, …) e ricostruire con
// `node build.mjs`, copiando dist/ in docs/: la build genera da sola il
// nuovo numero di versione/cache. Senza voce nuova, la schermata non
// ricompare; senza build, gli aggiornamenti non arrivano sui telefoni.
export const CHANGELOG = [
  {
    id: '2026-12-29.4',
    dateLabel: '29 dicembre 2026',
    items: [
      {
        icon: '📌',
        title: 'Barra inferiore sempre visibile',
        text: 'Saldi, Spese, Tappe, Bacheca e Viaggio restano tutte e cinque visibili in basso, anche nella schermata Tappe e quando ingrandisci la pagina con due dita.',
      },
    ],
  },
  {
    id: '2026-12-29.2',
    dateLabel: '29 dicembre 2026',
    items: [
      {
        icon: '🔗',
        title: 'Link cliccabili nelle note delle tappe',
        text: 'Gli indirizzi web scritti nelle note delle tappe, come Park4Night, iOverlander, Campercontact e Google Maps, compaiono ora come pulsanti sotto la tappa e si aprono con un tocco.',
      },
    ],
  },
  {
    id: '2026-12-29',
    dateLabel: '29 dicembre 2026',
    items: [
      {
        icon: '🗑️',
        title: 'Cestino condiviso e pulsante Annulla',
        text: 'Spese, rimborsi, tappe, file GPX e messaggi eliminati non spariscono più subito: vanno nel cestino condiviso e si possono ripristinare. Subito dopo un\'eliminazione compare anche "Annulla", per tornare indietro con un tocco.',
      },
      {
        icon: '🔎',
        title: 'Ricerca e filtri nelle spese',
        text: 'Nella scheda Spese puoi cercare per parola e filtrare per categoria, chi ha pagato, partecipante e mese. In alto vedi quante voci hai trovato e il totale delle spese filtrate.',
      },
      {
        icon: '⧉',
        title: 'Duplica spesa',
        text: 'Aprendo una spesa (o un rimborso) trovi "Duplica spesa": crea una copia con la data di oggi, da controllare e salvare. Comodo per le spese che si ripetono uguali, come benzina e campeggi.',
      },
      {
        icon: '🗺️',
        title: 'Pulsanti GPX e Maps più grandi',
        text: 'I pulsanti GPX e Maps sulle tappe sono più grandi e facili da toccare, anche al sole o con i guanti leggeri.',
      },
      {
        icon: '🔄',
        title: 'Sincronizzazione più chiara',
        text: 'Sotto il nome del viaggio leggi sempre lo stato: "Sincronizzato", quante modifiche mancano da inviare, oppure se sei offline e i dati sono salvati sul telefono.',
      },
    ],
  },
];

export const LATEST_CHANGELOG_ID = CHANGELOG[0]?.id || '';

// Confronta id versione come 2026-12-29 o 2026-12-29.2, numero per numero.
// Restituisce -1, 0, 1; null se uno dei due non è un id valido.
export function compareChangelogIds(a, b) {
  const parse = (v) => {
    if (typeof v !== 'string') return null;
    const parts = v.split(/[-.]/);
    if (parts.length < 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
    return parts.map(Number);
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return null;
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

// Decide cosa fare all'avvio, in base alla versione dell'elenco già vista
// su questo telefono (salvata in locale, mai su Firebase: ognuno la vede
// una volta sul proprio telefono).
// - seen più vecchia dell'ultima voce: mostra le voci non ancora viste
//   (al massimo le 3 più recenti, per non sommergere chi salta molti
//   aggiornamenti; l'elenco completo si rilegge da Viaggio → Dati).
// - seen mancante ma app già usata (prima transizione: questa schermata
//   prima non esisteva): mostra solo l'ultima voce, non tutto lo storico.
// - seen mancante e prima installazione/nuovo partecipante: segna l'ultima
//   voce come vista senza mostrare niente, così non interrompe l'ingresso
//   nel viaggio; l'elenco resta rileggibile da Viaggio → Dati.
// - seen uguale o più recente dell'ultima voce: niente, già vista.
export function decideChangelog({ seen, hasExistingInstall, entries = CHANGELOG, maxAutoEntries = 3 } = {}) {
  const latest = entries[0]?.id || '';
  if (!latest) return { action: 'none', entries: [], latest, truncated: false };
  const cmp = compareChangelogIds(seen, latest);
  if (cmp !== null && cmp >= 0) return { action: 'none', entries: [], latest, truncated: false };
  if (cmp === null) {
    // Mai vista (o valore non valido salvato in locale).
    if (!hasExistingInstall) return { action: 'mark-seen', entries: [], latest, truncated: false };
    return { action: 'show', entries: [entries[0]], latest, truncated: false };
  }
  const unseen = entries.filter((e) => compareChangelogIds(e.id, seen) > 0);
  return {
    action: 'show',
    entries: unseen.slice(0, maxAutoEntries),
    latest,
    truncated: unseen.length > maxAutoEntries,
  };
}

// La schermata automatica compare solo in un momento sicuro: mai sopra un
// altro modale, mentre si modifica qualcosa, durante un'importazione o un
// salvataggio, con la mappa a tutto schermo aperta o con l'avviso "Annulla"
// ancora visibile. Se non è il momento, resta in attesa e compare alla
// prima occasione sicura (chiusura del modale, fine modifica, …).
export function isSafeToShowChangelog({
  modal = null, view = 'home', editing = false, importing = false,
  saving = false, mapFullOpen = false, toastOpen = false,
} = {}) {
  if (modal) return false;
  if (view !== 'home' && view !== 'trip') return false; // niente durante ingresso/creazione viaggio
  if (editing || importing || saving || mapFullOpen || toastOpen) return false;
  return true;
}
