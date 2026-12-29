import L from 'leaflet';
import { catIcon, CAT_COLORS, avatar, memberColor, navIcon, COVERS, coverSvg, initCoverAnimations, donut } from './ui.js';
import {
  toCents, parseNum, fmt, fmtSigned, expenseEffect, balances, settle, stageKm, duration, toEur,
} from './calc.js';
import {
  TRASH_COLLECTION, makeTrashRecord, groupTrash, restorePlan,
  filterExpenses, duplicateExpenseData, syncLabel,
} from './features.js';
import {
  CHANGELOG, LATEST_CHANGELOG_ID, decideChangelog, isSafeToShowChangelog,
} from './changelog.js';
import { extractNoteLinks, noteTextWithoutLinks } from './note-links.js';

// ---------- utilità ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = (n = 12) => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => a[x % a.length]).join('');
};
const today = () => new Date().toISOString().slice(0, 10);
const dayLabel = (d) => {
  if (!d) return '';
  const dt = new Date(`${d}T12:00:00`);
  return dt.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
};
const centsToInput = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

const CATEGORIES = [
  ['spesa', '🛒', 'Spesa'], ['carburante', '⛽', 'Carburante'], ['pernotto', '⛺', 'Pernotto'],
  ['ristorante', '🍽️', 'Ristorante/bar'], ['trasporti', '⛴️', 'Traghetti/pedaggi'],
  ['moto', '🔧', 'Moto/ricambi'], ['altro', '📦', 'Altro'],
];
const catOf = (k) => CATEGORIES.find((c) => c[0] === k) || CATEGORIES[CATEGORIES.length - 1];
const SLEEP = [['', '—'], ['tenda', '⛺ Tenda'], ['campeggio', '🏕️ Campeggio'], ['struttura', '🏨 Struttura'], ['deserto', '🐪 Deserto'], ['altro', 'Altro']];

// Conto alla rovescia: giorni di calendario che mancano alla partenza.
function countdown(startDate, startTime) {
  if (!startDate) return null;
  const start = new Date(`${startDate}T12:00:00`);
  const now = new Date();
  const todayNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const days = Math.round((start - todayNoon) / 86400000);
  const label = start.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  const at = startTime ? `, ore ${startTime.replace(/^0/, '')}` : '';
  if (days > 1) return { big: `${days.toLocaleString('it-IT')}`, unit: 'giorni alla partenza', sub: `Partenza ${label}${at}` };
  if (days === 1) return { big: '1', unit: 'giorno alla partenza: è domani!', sub: `Partenza ${label}${at}` };
  if (days === 0) return { big: '🏍️', unit: 'Si parte oggi!', sub: startTime ? `Partenza ore ${startTime}` : 'Buon viaggio' };
  return { big: `${-days + 1}°`, unit: 'giorno di viaggio', sub: `Partiti ${label}` };
}
const countdownHtml = (t) => {
  const c = countdown(t?.startDate, t?.startTime);
  return c ? `<div class="countdown"><div class="cd-big">${c.big}</div><div><div class="cd-unit">${c.unit}</div><div class="small">${esc(c.sub)}</div></div></div>` : '';
};

// ---------- installazione facile ----------
const UA = navigator.userAgent || '';
const isIOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok/i.test(UA);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; render(); });
window.addEventListener('appinstalled', () => { installEvt = null; render(); });

const SHARE_ICON = '<svg class="ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><rect x="5" y="10" width="14" height="11" rx="2"/></svg>';

function installCard(invite) {
  if (standalone() || local.hideInstall) return '';
  if (isInApp) {
    return `<div class="card install"><b>📲 Per installare l'app</b>
      <p>Tocca <b>⋯</b> o <b>⋮</b> in alto e scegli <b>"Apri nel browser"</b> (Safari o Chrome).</p></div>`;
  }
  if (isIOS) {
    return `<div class="card install"><b>📲 Installa l'app sull'iPhone</b>
      ${invite ? '<p>1. Tocca qui per <b>copiare l\'invito</b>, ti servirà tra poco:</p><button class="btn" data-a="copy-invite">📋 Copia l\'invito</button>' : ''}
      <p>${invite ? '2' : '1'}. In basso tocca il pulsante <b>Condividi</b> ${SHARE_ICON}</p>
      <p>${invite ? '3' : '2'}. Scorri e tocca <b>"Aggiungi alla schermata Home"</b>, poi <b>"Aggiungi"</b>.</p>
      <p>${invite ? '4' : '3'}. Apri l'app dall'icona nuova${invite ? ' e tocca <b>"📋 Incolla invito"</b>' : ''}.</p>
      <p class="small muted">Se non trovi "Condividi", apri questo link con <b>Safari</b>.</p>
      <button class="link small" data-a="hide-install">Non ora</button>
      <div class="arrow-down">⬇︎</div></div>`;
  }
  if (installEvt) {
    return `<div class="card install"><b>📲 Metti l'app sul telefono</b>
      <p>Un tocco e trovi l'icona sulla schermata Home, come un'app normale.</p>
      <button class="btn" data-a="install">📲 Installa l'app</button>
      ${invite ? '<p class="small muted">Puoi anche entrare subito nel viaggio qui sotto: lo ritrovi nell\'app.</p>' : ''}
      <button class="link small" data-a="hide-install">Non ora</button></div>`;
  }
  return `<div class="card install"><b>📲 Metti l'app sul telefono</b>
    <p>Tocca il menu <b>⋮</b> in alto a destra di Chrome e scegli <b>"Installa app"</b> o <b>"Aggiungi a schermata Home"</b>.</p>
    <button class="link small" data-a="hide-install">Non ora</button></div>`;
}


// ---------- stato locale (sul telefono) ----------
const LS = 'viaggi-moto';
const local = (() => { try { return JSON.parse(localStorage.getItem(LS)) || { trips: [] }; } catch { return { trips: [] }; } })();
const saveLocal = () => localStorage.setItem(LS, JSON.stringify(local));

const S = {
  db: null, view: 'home', tab: 'spese',
  tripId: null, trip: null, expenses: [], stages: [], posts: [], gpx: [], trash: [], presence: [], presenceDone: false, unsub: [], postDraft: '', hl: {}, counts: {}, homeData: {}, homeUnsub: [], balFrom: undefined, justUpdated: false,
  expFilters: { q: '', category: '', payer: '', participant: '', month: '' }, toast: null, toastTimer: null, savingAction: '',
  pending: 0, syncError: '', online: navigator.onLine, modal: null, form: null, joinCode: '', joinTrip: null, msg: '',
  changelogPending: false, changelogEntries: [], changelogTruncated: false,
};

const me = () => local.trips.find((t) => t.id === S.tripId)?.me;
const members = () => S.trip?.members || [];
const nameOf = (id) => members().find((m) => m.id === id)?.name || '?';
const myName = () => nameOf(me());
const rate = () => Number(S.trip?.rate) || 10.8;
// Il creatore del viaggio (per i viaggi vecchi: il primo partecipante).
const ownerId = () => S.trip?.ownerId || members()[0]?.id;
const isOwner = () => !!me() && me() === ownerId();

// ---------- avvio ----------
export async function start(db) {
  S.db = db;
  db.onSync((n, error = '') => { S.pending = n; S.syncError = error; renderSync(); });
  window.addEventListener('online', () => { S.online = true; renderSync(); });
  window.addEventListener('offline', () => { S.online = false; renderSync(); });
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onInput);
  // Finita una modifica (campo lasciato), la schermata Novità dell'app in
  // attesa può comparire: piccola pausa per lasciar aprire eventuali modali.
  document.addEventListener('focusout', () => setTimeout(maybeShowChangelog, 350));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.modal === 'changelog') closeChangelog();
  });
  // Quando si torna all'app dopo averla lasciata in sottofondo, aggiorna "visto alle…".
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { S.presenceDone = false; markPresence(); } });

  $('#app').innerHTML = '<div class="center muted">Caricamento…</div>';
  try {
    await db.init();
  } catch (e) {
    $('#app').innerHTML = `<div class="center"><p><b>Serve internet al primo avvio.</b></p><p class="muted">Collegati e riapri l'app. Dopo funzionerà anche senza rete.</p><button class="btn" data-a="reload">Riprova</button></div>`;
    return;
  }
  const hadVersion = !!local.lastVersion;
  if (hadVersion && local.lastVersion !== window.APP_VERSION) S.justUpdated = true;
  local.lastVersion = window.APP_VERSION;
  // Novità dell'aggiornamento dell'app (elenco versioni, da non confondere
  // con i contatori delle attività degli altri partecipanti): confronto con
  // la voce già vista su questo telefono. Prima installazione/nuovo
  // partecipante: segnata vista senza mostrare niente. App già usata ma
  // schermata mai esistita: si mostra solo l'ultima voce.
  const changelogDecision = decideChangelog({
    seen: local.changelogSeen,
    hasExistingInstall: hadVersion || local.trips.length > 0,
  });
  if (changelogDecision.action === 'mark-seen') local.changelogSeen = changelogDecision.latest;
  if (changelogDecision.action === 'show') {
    S.changelogPending = true;
    S.changelogEntries = changelogDecision.entries;
    S.changelogTruncated = changelogDecision.truncated;
  }
  saveLocal();
  const t = new URLSearchParams(location.search).get('t');
  if (t) history.replaceState(null, '', location.pathname);
  if (t && !local.trips.find((x) => x.id === t)) {
    S.view = 'join'; S.joinCode = t;
    lookupTrip();
  } else if (t) {
    S.tab = 'spese'; openTrip(t); // link di un viaggio in cui sei già: aprilo
  } else if (local.current && local.trips.find((x) => x.id === local.current)) {
    openTrip(local.current);
  } else watchHome();
  render();
}

function openTrip(id) {
  S.unsub.forEach((f) => f());
  unwatchHome();
  ratesFrozen = false;
  S.tripId = id; S.view = 'trip'; S.trip = null; S.expenses = []; S.stages = []; S.posts = []; S.gpx = []; S.trash = []; S.presence = []; S.expFilters = { q: '', category: '', payer: '', participant: '', month: '' }; S.presenceDone = false; S.hl = {}; S.balFrom = undefined;
  local.current = id; saveLocal();
  S.unsub = [
    S.db.watchTrip(id, (t) => {
      S.trip = t;
      freezeOldRates();
      const lt = local.trips.find((x) => x.id === id);
      const own = !!lt && lt.me === (t.ownerId || t.members?.[0]?.id);
      if (lt && (lt.name !== t.name || lt.startDate !== t.startDate || lt.owner !== own)) { lt.name = t.name; lt.startDate = t.startDate || ''; lt.owner = own; saveLocal(); }
      render();
    }),
    S.db.watchColl(id, 'expenses', (items, meta) => { initKnown(id, 'expenses', items, meta); S.expenses = items; freezeOldRates(); render(); }),
    S.db.watchColl(id, 'stages', (items, meta) => { initKnown(id, 'stages', items, meta); S.stages = items; render(); }),
    S.db.watchColl(id, 'posts', (items, meta) => { initKnown(id, 'posts', items, meta); S.posts = items; render(); }),
    S.db.watchColl(id, 'gpx', (items, meta) => { initKnown(id, 'gpx', items, meta); S.gpx = items; render(); }),
    S.db.watchColl(id, 'presence', (items, meta) => { initKnown(id, 'presence', items, meta); S.presence = items; markPresence(); render(); }),
    S.db.watchColl(id, TRASH_COLLECTION, (items, meta) => { initKnown(id, TRASH_COLLECTION, items, meta); S.trash = items; render(); }),
  ];
}

// Le spese in dirham inserite prima di questa versione non avevano il cambio salvato:
// le "blocchiamo" una volta con il cambio attuale del viaggio (lo fa solo il creatore).
let ratesFrozen = false;
function freezeOldRates() {
  if (ratesFrozen || !S.trip || !isOwner()) return;
  const old = S.expenses.filter((e) => e.currency === 'MAD' && !e.rate);
  if (!old.length) return;
  ratesFrozen = true;
  old.forEach((e) => S.db.saveItem(S.tripId, 'expenses', { ...e, rate: rate(), rateAt: Date.now() }));
}

// Segna che questo partecipante ha aperto l'app (una volta per apertura).
const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
function markPresence() {
  const m = me();
  if (S.presenceDone || !m || !S.tripId) return;
  S.presenceDone = true;
  const mine = S.presence.find((x) => x.id === m) || {};
  S.db.mergeItem(S.tripId, 'presence', m, {
    joinedAt: mine.joinedAt || Date.now(), lastSeen: Date.now(),
    installed: !!(mine.installed || isInstalled()), version: window.APP_VERSION || '',
  });
}
function seenLabel(ms) {
  if (!ms) return '';
  const d = new Date(ms), now = new Date();
  const hm = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return `oggi alle ${hm}`;
  if (diff === 1) return `ieri alle ${hm}`;
  return `${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })} alle ${hm}`;
}
function presenceLine(memberId) {
  const p = S.presence.find((x) => x.id === memberId);
  if (!p || !p.joinedAt) return '<div class="small muted pres">⏳ non ancora entrato</div>';
  const joined = new Date(p.joinedAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  const old = p.version && window.APP_VERSION && p.version < window.APP_VERSION ? ' · ⚠️ versione vecchia' : '';
  return `<div class="small muted pres">✅ entrato il ${joined}${p.installed ? ' · 📱 app installata' : ''} · visto ${seenLabel(p.lastSeen)}${old}</div>`;
}

// ---------- novità (contatori) ----------
// Ogni telefono ricorda quali voci ha già visto (id + data dell'ultima modifica).
// Quello che gli altri aggiungono o modificano dopo è una "novità".
const TAB_COLLS = { spese: ['expenses'], tappe: ['stages', 'gpx'], bacheca: ['posts'], viaggio: ['presence', TRASH_COLLECTION] };
const ALL_COLLS = ['expenses', 'stages', 'gpx', 'posts', 'presence', TRASH_COLLECTION];
const stampOf = (c, x) => (c === 'presence' ? x.joinedAt || 0 : c === TRASH_COLLECTION ? x.deletedAt || 0 : x.updatedAt || x.createdAt || 0);
const whoId = (c, x) => (c === 'presence' ? x.id : c === TRASH_COLLECTION ? x.deletedById || null : x.updatedById || x.createdById || x.authorId || x.uploadedById || null);
const whoName = (c, x) => (c === 'presence' ? null : c === TRASH_COLLECTION ? x.deletedBy || null : x.updatedBy || x.createdBy || x.author || x.uploadedBy || null);
function knownOf(tid) { local.known = local.known || {}; return (local.known[tid] = local.known[tid] || { _init: {} }); }

// Prima volta che una raccolta arriva dal server su questo telefono: tutto quello che c'è è "già visto".
function initKnown(tid, c, items, meta) {
  const k = knownOf(tid);
  if (k._init[c]) return;
  if (meta?.fromCache && !items.length) return; // aspetta i dati veri dal server
  items.forEach((x) => { k[`${c}:${x.id}`] = stampOf(c, x); });
  k._init[c] = true; saveLocal();
}

function novelties(tid, data, meId, meName) {
  const k = knownOf(tid), out = { spese: [], tappe: [], bacheca: [], viaggio: [] };
  Object.entries(TAB_COLLS).forEach(([tab, colls]) => colls.forEach((c) => {
    if (!k._init[c]) return;
    (data[c] || []).forEach((x) => {
      const st = stampOf(c, x);
      if (!st) return;
      const id = whoId(c, x), nm = whoName(c, x);
      const other = id ? id !== meId : nm ? nm !== meName : false;
      if (!other) return;
      const prev = k[`${c}:${x.id}`];
      if (prev === undefined) out[tab].push({ key: `${c}:${x.id}`, kind: 'new', who: c === 'presence' ? null : nm });
      else if (st > prev) out[tab].push({ key: `${c}:${x.id}`, kind: 'mod', who: nm });
    });
  }));
  return out;
}
const countNov = (n) => (n ? n.spese.length + n.tappe.length + n.bacheca.length + n.viaggio.length : 0);

function markKnown(tid, tab, data) {
  const k = knownOf(tid); let changed = false;
  (TAB_COLLS[tab] || []).forEach((c) => (data[c] || []).forEach((x) => {
    const key = `${c}:${x.id}`, st = stampOf(c, x);
    if (k[key] !== st) { k[key] = st; changed = true; }
  }));
  if (changed) saveLocal();
}

const curData = () => ({ expenses: S.expenses, stages: S.stages, gpx: S.gpx, posts: S.posts, presence: S.presence, trash: S.trash });

// Calcola le novità del viaggio aperto: la scheda che stai guardando si azzera,
// ma le voci restano evidenziate finché non cambi scheda.
function refreshNovelties() {
  if (S.view !== 'trip' || !S.trip) return null;
  const nov = novelties(S.tripId, curData(), me(), myName());
  (nov[S.tab] || []).forEach((n) => { if (!S.hl[n.key]) S.hl[n.key] = n; });
  if (TAB_COLLS[S.tab]) { markKnown(S.tripId, S.tab, curData()); nov[S.tab] = []; }
  S.counts[S.tripId] = countNov(nov);
  updateIconBadge();
  return nov;
}
const hlTag = (c, id) => {
  const h = S.hl[`${c}:${id}`];
  if (!h) return '';
  const word = h.kind === 'new' ? (c === 'expenses' || c === 'stages' ? 'NUOVA' : 'NUOVO') : (c === 'expenses' || c === 'stages' ? 'MODIFICATA' : 'MODIFICATO');
  return `<span class="tag-new">${word}${h.who ? ` · ${esc(h.who)}` : ''}</span>`;
};
const hlCls = (c, id) => (S.hl[`${c}:${id}`] ? ' is-new' : '');

// Numero sull'icona (solo iPhone con permesso notifiche; Android non lo supporta).
function updateIconBadge() {
  if (!('setAppBadge' in navigator) || !standalone()) return;
  if (window.Notification && Notification.permission !== 'granted') return;
  const tot = Object.values(S.counts).reduce((a, b) => a + (b || 0), 0);
  (tot ? navigator.setAppBadge(tot) : navigator.clearAppBadge()).catch(() => {});
}

// Nella pagina iniziale: tiene d'occhio anche gli altri viaggi per mostrare il numero di novità.
function watchHome() {
  S.homeUnsub.forEach((f) => f()); S.homeUnsub = [];
  local.trips.forEach((t) => {
    const data = S.homeData[t.id] = S.homeData[t.id] || {};
    ALL_COLLS.forEach((c) => {
      S.homeUnsub.push(S.db.watchColl(t.id, c, (items, meta) => {
        initKnown(t.id, c, items, meta);
        data[c] = items;
        S.counts[t.id] = countNov(novelties(t.id, data, t.me, t.meName));
        updateIconBadge();
        if (S.view === 'home') render();
      }));
    });
  });
}
function unwatchHome() { S.homeUnsub.forEach((f) => f()); S.homeUnsub = []; }

// ---------- messaggi pronti per WhatsApp ----------
const WA_ICON = '<svg class="wa-ico" viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>';
const tripLink = () => `${location.origin}${location.pathname}?t=${S.tripId}`;
const waOpen = (text) => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
const namesList = (ids) => {
  if (ids.length === members().length) return 'tutti';
  const n = ids.map(nameOf);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0] || '';
};
// Messaggi brevi: chi ha fatto cosa, più il link per aprire il viaggio.
function expenseMsg(exp, edited) {
  const what = exp.kind === 'rimborso' ? 'un rimborso' : 'una spesa';
  const verb = exp.kind === 'rimborso' && !edited ? 'registrato' : edited ? 'modificato' : 'aggiunto';
  return `${exp.kind === 'rimborso' ? '↔️' : '💶'} ${myName()} ha ${verb} ${what}\n👉 ${tripLink()}`;
}
const stageMsg = (s, edited) => `🏍️ ${myName()} ha ${edited ? 'modificato la tappa' : 'aggiunto la tappa'} ${stageNumOf(s)}\n👉 ${tripLink()}`;
const updateMsg = () => `🔄 È disponibile una nuova versione dell'app: aprila per aggiornarla.\n👉 ${location.origin}${location.pathname}`;

// ---------- rendering ----------
function render() {
  const app = $('#app');
  const activeSearch = document.activeElement?.dataset?.filter === 'q'
    ? { value: document.activeElement.value, start: document.activeElement.selectionStart, end: document.activeElement.selectionEnd }
    : null;
  if (S.view === 'home') app.innerHTML = viewHome();
  else if (S.view === 'create') app.innerHTML = viewCreate();
  else if (S.view === 'join') app.innerHTML = viewJoin();
  else if (S.view === 'trip') {
    S.nov = refreshNovelties();
    S.animTab = S.tab !== S.lastTab; S.lastTab = S.tab;
    app.innerHTML = S.trip ? viewTrip() : '<div class="center muted">Apro il viaggio…</div>';
    if (S.trip && S.tab === 'tappe') drawMap(); else if (tmap) { tmap.remove(); tmap = null; }
  }
  // Se un modulo è aperto non lo ridisegniamo: chi sta scrivendo non perde il cursore.
  if (!S.modal || !$('#modal')) renderModal();
  else if (S.modal === 'conv' && !document.activeElement?.matches?.('input')) renderModal();
  initCoverAnimations(app);
  renderSync();
  renderToast();
  maybeShowChangelog();
  if (activeSearch) {
    const input = $('[data-filter="q"]');
    if (input) {
      input.focus({ preventScroll: true });
      try { input.setSelectionRange(activeSearch.start, activeSearch.end); } catch { /* selezione non disponibile */ }
    }
  }
}

function renderSync() {
  const el = $('#sync');
  if (!el) return;
  const state = syncLabel({ online: S.online, pending: S.pending, error: S.syncError });
  el.innerHTML = `<span class="dot ${state.kind}"></span>${esc(state.text)}`;
  el.setAttribute('aria-live', 'polite');
}

// Avviso temporaneo con azione (Annulla dopo un'eliminazione).
function showToast(text, groupId = '') {
  clearTimeout(S.toastTimer);
  S.toast = { text, groupId };
  renderToast();
  S.toastTimer = setTimeout(() => { S.toast = null; renderToast(); maybeShowChangelog(); }, 10000);
}
function renderToast() {
  let el = $('#toast');
  if (!S.toast) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.innerHTML = `<span>${esc(S.toast.text)}</span>${S.toast.groupId ? `<button data-a="undo-trash" data-id="${esc(S.toast.groupId)}">Annulla</button>` : ''}<button data-a="toast-close" aria-label="Chiudi avviso">✕</button>`;
}

// ---------- cestino condiviso ----------
// Gli elementi eliminati vengono spostati nella raccolta "trash" e tolti
// dalle raccolte attive con un'unica scrittura collegata. Così non contano
// in saldi/tappe/mappa nemmeno sulle copie vecchie dell'app, e possono essere
// ripristinati da chiunque abbia la versione nuova. Nessuna scadenza automatica.
const trashGroups = () => groupTrash(S.trash);
const trashCount = (collections = null) => S.trash.filter((r) => !collections || collections.includes(r.originalCollection)).length;
const activeByCollection = () => ({ expenses: S.expenses, stages: S.stages, gpx: S.gpx, posts: S.posts });

function trashLabel(records) {
  const stage = records.find((r) => r.originalCollection === 'stages');
  if (stage) {
    const gpx = records.filter((r) => r.originalCollection === 'gpx').length;
    return `Tappa ${stage.item.from || '?'} → ${stage.item.to || '?'}${gpx ? ` con ${gpx} GPX` : ''}`;
  }
  const exp = records.find((r) => r.originalCollection === 'expenses');
  if (exp) return exp.item.kind === 'rimborso' ? 'Rimborso' : `Spesa ${exp.item.description || catOf(exp.item.category)[2]}`;
  const gpx = records.find((r) => r.originalCollection === 'gpx');
  if (gpx) return records.length > 1 ? `${records.length} file GPX` : `GPX ${gpx.item.name || ''}`;
  const post = records.find((r) => r.originalCollection === 'posts');
  if (post) return 'Messaggio in bacheca';
  return 'Elemento';
}

function moveToTrash(entries, reason = '', announce = true) {
  const valid = entries.filter((e) => e?.collection && e?.item?.id);
  if (!valid.length) return '';
  const groupId = rid(16);
  const meta = { groupId, deletedAt: Date.now(), deletedBy: myName(), deletedById: me(), reason };
  const records = valid.map((e) => makeTrashRecord(e.collection, e.item, meta));
  S.db.batch(S.tripId, [
    ...records.map((r) => ({ type: 'set', collection: TRASH_COLLECTION, id: r.id, item: r })),
    ...valid.map((e) => ({ type: 'delete', collection: e.collection, id: e.item.id })),
  ]);
  if (announce) showToast(`${trashLabel(records)} nel cestino condiviso`, groupId);
  return groupId;
}

function restoreTrashGroup(groupId) {
  const group = trashGroups().find((g) => g.groupId === groupId);
  if (!group) { showToast('Elemento già ripristinato o eliminato'); return false; }
  const plan = restorePlan(group.records, activeByCollection());
  if (!plan.ok) {
    showToast('Non ripristino: una voce con lo stesso codice è già attiva');
    return false;
  }
  S.db.batch(S.tripId, [
    ...plan.items.map(({ collection, item }) => ({ type: 'set', collection, id: item.id, item })),
    ...plan.trashIds.map((id) => ({ type: 'delete', collection: TRASH_COLLECTION, id })),
  ]);
  showToast(`${trashLabel(group.records)} ripristinato`);
  if (S.modal === 'trash') setTimeout(renderModal, 0);
  return true;
}

function permanentlyDeleteTrashGroup(groupId) {
  const group = trashGroups().find((g) => g.groupId === groupId);
  if (!group) return;
  if (!confirm(`Eliminare definitivamente ${trashLabel(group.records)} dal cestino? Non si potrà più ripristinare.`)) return;
  S.db.batch(S.tripId, group.records.map((r) => ({ type: 'delete', collection: TRASH_COLLECTION, id: r.id })));
  showToast('Eliminato definitivamente dal cestino');
  if (S.modal === 'trash') setTimeout(renderModal, 0);
}

function trashButton(collections = null) {
  const n = trashCount(collections);
  return n ? `<button class="btn ghost trash-open" data-a="open-trash">🗑️ Cestino condiviso (${n})</button>` : '';
}

function trashRecordHtml(r) {
  const x = r.item || {};
  if (r.originalCollection === 'expenses') {
    return `<div class="small">${x.kind === 'rimborso' ? '↔️ Rimborso' : `${catOf(x.category)[1]} ${esc(x.description || catOf(x.category)[2])}`} · <b>${fmt(x.total, x.currency)}</b> · ${dayLabel(x.date)} · pagato da ${esc(nameOf(x.payer))}</div>`;
  }
  if (r.originalCollection === 'stages') {
    return `<div class="small">🏍️ <b>${esc(x.from || '?')} → ${esc(x.to || '?')}</b> · ${dayLabel(x.date)}${stageKm(x) ? ` · ${stageKm(x).toLocaleString('it-IT')} km` : ''}</div>`;
  }
  if (r.originalCollection === 'gpx') {
    return `<div class="small">🗺️ <b>${esc(x.name || 'GPX')}</b>${x.km ? ` · ${x.km} km` : ''}${x.stageId ? ' · collegato a una tappa' : ''}</div>`;
  }
  if (r.originalCollection === 'posts') {
    return `<div class="small">📌 ${esc(String(x.text || '').slice(0, 140))}</div>`;
  }
  return `<div class="small">${esc(r.originalCollection)}</div>`;
}

function modalTrash() {
  const groups = trashGroups();
  return `<div class="sheet">
    <header class="top"><button class="back" data-a="close" aria-label="Chiudi">✕</button><h1>Cestino condiviso</h1></header>
    <main class="pad">
      <p class="muted small">Qui finiscono spese, tappe, GPX e messaggi eliminati. Non contano in saldi, percorso o mappa finché non vengono ripristinati. Non vengono cancellati da soli: l'eliminazione definitiva la decide una persona.</p>
      ${groups.length ? groups.map((g) => {
        const plan = restorePlan(g.records, activeByCollection());
        return `<div class="card trash-item">
          <div class="row"><b>${esc(trashLabel(g.records))}</b><span class="muted small">${when(g.deletedAt)}</span></div>
          ${g.records.map(trashRecordHtml).join('')}
          <div class="muted small">Eliminato da ${esc(g.deletedBy || '?')}${g.reason ? ` · ${esc(g.reason)}` : ''}</div>
          ${plan.ok ? '' : '<p class="err">Conflitto: una voce con lo stesso codice è già attiva, quindi non la sovrascrivo.</p>'}
          <div class="row gap">
            <button class="btn" data-a="restore-trash" data-id="${esc(g.groupId)}" ${plan.ok ? '' : 'disabled'}>↩️ Ripristina</button>
            <button class="btn danger trash-permanent" data-a="delete-trash" data-id="${esc(g.groupId)}">Elimina definitivamente</button>
          </div>
        </div>`;
      }).join('') : '<p class="muted center">Il cestino è vuoto.</p>'}
    </main></div>`;
}


function viewHome() {
  const list = local.trips.map((t) => `
    <button class="card row" data-a="open" data-id="${t.id}">
      <div><div class="title">${esc(t.name)}${S.counts[t.id] ? ` <span class="badge">${S.counts[t.id]}</span>` : ''}</div><div class="muted small">${S.counts[t.id] ? `<b class="acc">${S.counts[t.id] === 1 ? '1 novità' : `${S.counts[t.id]} novità`}</b> · ` : ''}Tu sei: ${esc(t.meName || '')}${(() => { const c = countdown(t.startDate); return c && /giorn/.test(c.unit) && !/viaggio/.test(c.unit) ? ` · 🏁 tra ${c.big} ${c.big === '1' ? 'giorno' : 'giorni'}` : ''; })()}</div></div>
      <span class="chev">›</span>
    </button>`).join('');
  return `
    <header class="top"><h1>Viaggi in Moto</h1></header>
    <main class="pad">
      ${installCard(false)}
      ${S.justUpdated && local.trips.some((t) => t.owner) ? `<div class="card install"><b>✅ App aggiornata</b> <span class="muted small">(versione ${esc(window.APP_VERSION)})</span>
        <p class="small">Vuoi avvisare il gruppo che c'è la nuova versione?</p>
        <div class="row gap"><button class="btn wa" data-a="wa-update">${WA_ICON} Avvisa su WhatsApp</button><button class="btn ghost" data-a="hide-updated">No</button></div></div>` : ''}
      ${isIOS && standalone() && 'setAppBadge' in navigator && window.Notification && Notification.permission === 'default' && !local.badgeAsked ? `<div class="card install"><b>🔢 Numero delle novità sull'icona</b>
        <p class="small">Vuoi vedere sull'icona dell'app quante novità ci sono? L'iPhone ti chiederà il permesso.</p>
        <div class="row gap"><button class="btn" data-a="badge-yes">Sì, attiva</button><button class="btn ghost" data-a="badge-no">No</button></div></div>` : ''}
      ${list ? `<h2>I tuoi viaggi</h2>${list}` : '<p class="muted">Nessun viaggio ancora. Se ti hanno mandato un invito, tocca "Incolla invito".</p>'}
      <div class="stack">
        <button class="btn ${list ? 'ghost' : ''}" data-a="paste-invite">📋 Incolla invito</button>
        <button class="btn" data-a="go-create">＋ Crea un viaggio</button>
        <button class="btn ghost" data-a="go-join">Entra con un codice</button>
        <label class="btn ghost">♻️ Ripristina da un backup<input type="file" id="restoreFile" hidden></label>
      </div>
      ${S.msg ? `<p class="err">${esc(S.msg)}</p>` : ''}
      <button class="btn ghost" data-a="open-changelog">✨ Novità dell'aggiornamento dell'app (elenco versioni)</button>
    </main>`;
}

function viewCreate() {
  const f = S.form || (S.form = { name: '', people: ['', '', ''], meIdx: 0, rate: '10,8' });
  return `
    <header class="top"><button class="back" data-a="home">‹</button><h1>Nuovo viaggio</h1></header>
    <main class="pad">
      <label>Nome del viaggio<input data-f="name" value="${esc(f.name)}" placeholder="Marocco 2027"></label>
      <h2>Partecipanti</h2>
      ${f.people.map((p, i) => `
        <div class="row gap">
          <input data-f="people.${i}" value="${esc(p)}" placeholder="Nome ${i + 1}">
          <button class="pill ${f.meIdx === i ? 'on' : ''}" data-a="create-me" data-i="${i}">${f.meIdx === i ? '✓ Sono io' : 'Sono io'}</button>
        </div>`).join('')}
      <button class="link" data-a="create-add">＋ aggiungi partecipante</button>
      <label>Cambio: dirham per 1 euro<input data-f="rate" inputmode="decimal" value="${esc(f.rate)}"></label>
      <p class="muted small">Puoi cambiare tutto anche dopo, dalla scheda Viaggio.</p>
      ${S.msg ? `<p class="err">${esc(S.msg)}</p>` : ''}
      <button class="btn" data-a="create-save">Crea viaggio</button>
    </main>`;
}

function viewJoin() {
  const t = S.joinTrip;
  return `
    <header class="top"><button class="back" data-a="home">‹</button><h1>Entra in un viaggio</h1></header>
    <main class="pad">
      ${installCard(true)}
      ${t ? `
        <h2>${esc(t.name)}</h2>
        <p>Chi sei?</p>
        <div class="stack">${(t.members || []).map((m) => `<button class="btn ghost" data-a="join-as" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div>
      ` : `
        <label>Codice del viaggio<input data-f="joinCode" value="${esc(S.joinCode)}" placeholder="incolla il codice o il link"></label>
        ${S.msg ? `<p class="err">${esc(S.msg)}</p>` : ''}
        <button class="btn" data-a="join-find">Cerca viaggio</button>
      `}
    </main>`;
}

function viewTrip() {
  if (S.trip.deleted) {
    return `<header class="top"><button class="back" data-a="home">‹</button><h1>${esc(S.trip.name)}</h1></header>
      <main class="pad center"><p><b>Questo viaggio è stato eliminato.</b></p>
      <p class="muted">Chi l'ha creato può ripristinarlo da un backup.</p>
      <button class="btn" data-a="forget">Togli dalla mia lista</button></main>`;
  }
  const tabs = [['spese', '💶', 'Spese'], ['saldi', '⚖️', 'Saldi'], ['tappe', '🏍️', 'Tappe'], ['bacheca', '📌', 'Bacheca'], ['viaggio', '⚙️', 'Viaggio']];
  const body = { spese: tabSpese, saldi: tabSaldi, tappe: tabTappe, bacheca: tabBacheca, viaggio: tabViaggio }[S.tab]();
  return `
    <header class="top">
      <button class="back" data-a="home" aria-label="Tutti i viaggi">‹</button>
      <div class="grow"><h1>${esc(S.trip.name)}</h1><div id="sync" class="sync"></div></div>
      <button class="hbtn" data-a="conv" aria-label="Convertitore">💱</button>
    </header>
    <main class="pad with-nav${S.animTab ? ' anim' : ''}">${body}</main>
    <nav class="nav">${tabs.map(([k, i, l]) => {
      const n = S.nov?.[k]?.length || 0;
      const dot = k === 'saldi' && S.tab !== 'saldi' && balChanged();
      return `<button class="${S.tab === k ? 'on' : ''}" data-a="tab" data-tab="${k}"><span class="nic">${navIcon(k)}${n ? `<i class="nbadge">${n}</i>` : dot ? '<i class="nbadge dot"></i>' : ''}</span>${l}</button>`;
    }).join('')}</nav>`;
}

// ---------- scheda Spese ----------
const sortExp = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0);

function effectChips(eff) {
  return Object.entries(eff.net).filter(([, v]) => v)
    .sort((a, b) => b[1] - a[1])
    .map(([id, v]) => `<span class="chip ${v > 0 ? 'pos' : 'neg'}">${esc(nameOf(id))} ${fmtSigned(v)}</span>`).join('');
}

const isMoroccoTrip = () => /marocco|morocco/i.test(S.trip?.name || '');
const effectiveCover = () => {
  const key = S.trip?.cover || 'deserto';
  if (key === 'deserto-vero') return 'deserto';
  if (key === 'deserto' && isMoroccoTrip()) return 'marocco';
  return key;
};

function coverHtml() {
  const c = countdown(S.trip?.startDate, S.trip?.startTime);
  return `<div class="cover">${coverSvg(effectiveCover(), true)}
    <div class="cover-txt">${c
      ? `<div class="cd-big">${c.big}</div><div><div class="cd-unit">${c.unit}</div><div class="cd-sub">${esc(c.sub.replace(/^Partenza /, ''))}</div></div>`
      : `<div><div class="cd-unit">${esc(S.trip.name)}</div><div class="cd-sub">Imposta la data di partenza nella scheda Viaggio</div></div>`}</div>
  </div>`;
}
const expEur = (e) => toEur(e.total, e.currency, e.rate || rate());

function filteredExpenses() {
  const exps = [...S.expenses].sort(sortExp);
  return filterExpenses(exps, S.expFilters, {
    memberName: nameOf,
    categoryLabel: (k) => catOf(k)[2],
    rate: rate(),
  });
}

function expenseResultsHtml() {
  const result = filteredExpenses();
  const exps = result.items;
  const real = exps.filter((e) => e.kind !== 'rimborso');
  const dayTot = {};
  real.forEach((e) => { dayTot[e.date] = (dayTot[e.date] || 0) + expEur(e); });
  const ms = members();
  let lastDay = null;
  const list = exps.map((e) => {
    const eff = expenseEffect(e, rate());
    const head = e.date !== lastDay ? `<div class="day"><span>${dayLabel(e.date)}</span><span>${dayTot[e.date] ? fmt(dayTot[e.date]) : ''}</span></div>` : '';
    lastDay = e.date;
    const pend = e._pending ? ' · ⏳' : '';
    if (e.kind === 'rimborso') {
      const to = e.lines?.[0]?.users?.[0];
      return `${head}<button class="exp${hlCls('expenses', e.id)}" data-a="edit-exp" data-id="${e.id}">${hlTag('expenses', e.id)}
        <div class="exp-in">${catIcon('rimborso')}
        <div class="exp-mid"><div class="title">Rimborso</div><div class="sub">${avatar(ms, e.payer, nameOf(e.payer))} → ${avatar(ms, to, nameOf(to))}&nbsp; ${esc(nameOf(e.payer))} a ${esc(nameOf(to))}${pend}</div></div>
        <div class="exp-amt">${fmt(e.total, e.currency)}</div></div>
      </button>`;
    }
    const personal = Object.keys(eff.net).every((k) => !eff.net[k]);
    const users = [...new Set((e.lines || []).flatMap((l) => l.users || []))];
    const mine = eff.net[me()] || 0;
    const sub2 = e.currency === 'MAD' ? fmt(eff.totalEur) : mine ? `${fmtSigned(mine)} ${mine > 0 ? 'a te' : 'per te'}` : personal ? 'personale' : '';
    return `${head}<button class="exp${hlCls('expenses', e.id)}" data-a="edit-exp" data-id="${e.id}">${hlTag('expenses', e.id)}
      <div class="exp-in">${catIcon(e.category)}
      <div class="exp-mid"><div class="title">${esc(e.description || catOf(e.category)[2])}</div>
        <div class="sub"><span class="avs">${users.map((u) => avatar(ms, u, nameOf(u))).join('')}</span> pagato da ${esc(nameOf(e.payer))}${(e.lines || []).length > 1 ? ` · ${e.lines.length} parti` : ''}${pend}</div></div>
      <div class="exp-amt">${fmt(e.total, e.currency)}${sub2 ? `<small class="${e.currency !== 'MAD' && mine ? (mine > 0 ? 'pos' : 'neg') : ''}">${sub2}</small>` : ''}</div></div>
    </button>`;
  }).join('');
  const summary = result.active
    ? `<div class="filter-summary" aria-live="polite"><span><b>${result.count}</b> ${result.count === 1 ? 'voce trovata' : 'voci trovate'} · totale filtrato spese <b>${fmt(result.expenseTotalEur)}</b>${result.transferTotalEur ? ` · rimborsi ${fmt(result.transferTotalEur)}` : ''}</span><button class="pill" data-a="exp-filters-reset">Azzera filtri</button></div>`
    : '';
  return `${summary}${list || `<p class="muted center">${result.active ? 'Nessuna spesa corrisponde ai filtri.' : 'Nessuna spesa ancora.'}</p>`}`;
}

function updateExpenseResults() {
  const el = $('#exp-results');
  if (el) el.innerHTML = expenseResultsHtml();
}

function expenseToolsHtml() {
  const f = S.expFilters;
  const months = [...new Set(S.expenses.map((e) => (e.date || '').slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
  const monthLabel = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const memberOptions = (selected) => `<option value="">Tutti</option>${members().map((m) => `<option value="${esc(m.id)}" ${selected === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}`;
  return `<div class="card exp-tools">
    <label>Cerca nelle spese<input data-filter="q" type="search" value="${esc(f.q)}" placeholder="benzina, campeggio, nome…" autocomplete="off"></label>
    <div class="filter-grid">
      <label>Categoria<select data-filter="category"><option value="">Tutte</option>${CATEGORIES.map(([k, icon, label]) => `<option value="${k}" ${f.category === k ? 'selected' : ''}>${icon} ${label}</option>`).join('')}<option value="rimborso" ${f.category === 'rimborso' ? 'selected' : ''}>↔️ Rimborsi</option></select></label>
      <label>Pagato da<select data-filter="payer">${memberOptions(f.payer)}</select></label>
      <label>Per chi<select data-filter="participant">${memberOptions(f.participant)}</select></label>
      <label>Mese<select data-filter="month"><option value="">Tutti</option>${months.map((m) => `<option value="${m}" ${f.month === m ? 'selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select></label>
    </div>
    <p class="muted small">I filtri cambiano solo questa lista e il totale filtrato: saldo del viaggio e statistiche qui sopra restano completi.</p>
  </div>`;
}

function tabSpese() {
  const exps = [...S.expenses].sort(sortExp);
  const real = exps.filter((e) => e.kind !== 'rimborso');
  const tot = real.reduce((s, e) => s + expEur(e), 0);
  const days = new Set(real.map((e) => e.date).filter(Boolean)).size;
  const net = myNet();
  return `
    ${coverHtml()}
    <div class="stats">
      <div class="stat"><div class="l">Speso</div><div class="v">${fmt(tot).replace(',00', '')}</div></div>
      <div class="stat"><div class="l">Al giorno</div><div class="v">${days ? fmt(Math.round(tot / days)).replace(',00', '') : '—'}</div></div>
      <div class="stat"><div class="l">Il tuo saldo</div><div class="v ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${net ? fmtSigned(net).replace(',00', '') : '0 €'}</div></div>
    </div>
    <div class="row gap"><button class="btn green" data-a="new-exp">＋ Spesa</button><button class="btn red" data-a="new-transfer">⇄ Rimborso</button></div>
    ${expenseToolsHtml()}
    ${trashButton(['expenses'])}
    <div id="exp-results">${expenseResultsHtml()}</div>`;
}

// ---------- scheda Saldi ----------
const myNet = () => (balances(S.expenses, members(), rate())[me()]?.net || 0);
const balChanged = () => { const prev = (local.balSeen || {})[S.tripId]; return prev !== undefined && prev !== myNet(); };
function tabSaldi() {
  const bal = balances(S.expenses, members(), rate());
  const moves = settle(bal);
  const ms = members();
  const maxNet = Math.max(1, ...ms.map((m) => Math.abs(bal[m.id]?.net || 0)));
  const cards = ms.map((m) => {
    const b = bal[m.id] || { paid: 0, used: 0, net: 0 };
    const cls = b.net > 0 ? 'pos' : b.net < 0 ? 'neg' : '';
    const label = b.net > 0 ? 'riceve' : b.net < 0 ? 'deve dare' : 'in pari';
    const w = Math.round((Math.abs(b.net) / maxNet) * 48);
    return `<div class="person">
      <div class="prow">${avatar(ms, m.id, m.name, 44)}
        <div class="grow"><b>${esc(m.name)}</b>${m.id === me() ? ' <span class="muted small">(tu)</span>' : ''}<div class="muted small">pagato ${fmt(b.paid)} · consumato ${fmt(b.used)}</div></div>
        <div class="pamt ${cls}">${b.net ? fmtSigned(b.net) : '—'}<div class="small">${label}</div></div></div>
      <div class="bar">${b.net ? `<div class="fill ${b.net > 0 ? 'f-pos' : 'f-neg'}" style="${b.net > 0 ? 'left' : 'right'}:50%;width:${w}%"></div>` : ''}</div>
    </div>`;
  }).join('');
  const mv = moves.map((x, i) => `<div class="move">
      ${avatar(ms, x.from, nameOf(x.from), 34)}
      <div class="arrow"><b>${fmt(x.amount)}</b><span>${esc(nameOf(x.from))} → ${esc(nameOf(x.to))}</span></div>
      ${avatar(ms, x.to, nameOf(x.to), 34)}
      <button class="pill" data-a="settle" data-i="${i}">Fatto</button></div>`).join('');
  const byCat = {};
  S.expenses.filter((e) => e.kind !== 'rimborso').forEach((e) => { byCat[e.category || 'altro'] = (byCat[e.category || 'altro'] || 0) + toEur(e.total, e.currency, e.rate || rate()); });
  const catList = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const catTot = catList.reduce((a, [, v]) => a + v, 0);
  const cats = catList.length ? `<div class="donutw">${donut(catList.map(([k, v]) => ({ value: v, color: CAT_COLORS[k] || CAT_COLORS.altro })), fmt(catTot).replace(',00', ''))}
    <div class="leg">${catList.map(([k, v]) => `<div><span class="sw" style="background:${CAT_COLORS[k] || CAT_COLORS.altro}"></span>${catOf(k)[2]} <b>${Math.round((v / catTot) * 100)}%</b><span class="muted small"> ${fmt(v)}</span></div>`).join('')}</div></div>` : '';
  const now = myNet();
  if (S.balFrom === undefined) S.balFrom = (local.balSeen || {})[S.tripId];
  local.balSeen = local.balSeen || {};
  if (local.balSeen[S.tripId] !== now) { local.balSeen[S.tripId] = now; saveLocal(); }
  const lbl = (v) => (v > 0 ? `ricevi ${fmt(v)}` : v < 0 ? `devi dare ${fmt(-v)}` : 'sei in pari');
  const changedLine = S.balFrom !== undefined && S.balFrom !== now
    ? `<div class="card is-new"><span class="tag-new">NOVITÀ</span><div>Dall'ultima volta il tuo saldo è cambiato: prima ${lbl(S.balFrom)}, <b>ora ${lbl(now)}</b>.</div></div>` : '';
  return `
    ${changedLine}
    <h2>Situazione di ognuno</h2>${cards}
    <h2>Per pareggiare</h2>
    ${mv || '<p class="muted">Siete in pari 👍</p>'}
    ${mv ? '<p class="muted small">Quando qualcuno paga davvero, tocca "Fatto": viene registrato come rimborso.</p>' : ''}
    ${cats ? `<h2>Dove vanno i soldi</h2>${cats}` : ''}`;
}

// ---------- scheda Tappe ----------
// Tappe in ordine di data e ora: la prima è la "Tappa 0".
const sortedStages = () => [...S.stages].sort((a, b) => stageSort(a, b));
const stageSort = (a, b) => (a.date || '').localeCompare(b.date || '') || (a.depTime || '').localeCompare(b.depTime || '') || (a.createdAt || 0) - (b.createdAt || 0);
const stageNum = (id) => sortedStages().findIndex((x) => x.id === id);
// Numero che avrà una tappa appena salvata (anche se la lista non si è ancora aggiornata).
const stageNumOf = (item) => S.stages.filter((x) => x.id !== item.id).concat(item).sort(stageSort).findIndex((x) => x.id === item.id);
// File GPX di una tappa, nell'ordine in cui sono stati caricati (GPX 1, GPX 2…).
const stageGpx = (id) => S.gpx.filter((g) => g.stageId === id).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

function gpxRow(g, label) {
  return `<div class="gpx-row${hlCls('gpx', g.id)}">${hlTag('gpx', g.id)}
    <div class="row"><div><b>🗺️ ${esc(label)}</b> <span class="muted small">${esc(g.name)}</span></div><div class="amt small">${g.km ? `${g.km} km` : ''}</div></div>
    <div class="muted small">caricato da ${esc(g.uploadedBy || '?')}${g.simplified ? ' · alleggerito' : ''}${g._pending ? ' · ⏳' : ''}</div>
    <div class="row gap"><button class="pill" data-a="gpx-dl" data-id="${g.id}">⬇️ Scarica / apri</button><button class="pill" data-a="gpx-del" data-id="${g.id}">Sposta nel cestino</button></div>
  </div>`;
}

// Coordinate dei GPX (calcolate una volta sola).
const gpxCoordsCache = {};
function gpxCoords(g) {
  if (gpxCoordsCache[g.id]) return gpxCoordsCache[g.id];
  const doc = new DOMParser().parseFromString(g.text || '', 'application/xml');
  const pts = [...doc.querySelectorAll('trkpt, rtept')].map((n) => [parseFloat(n.getAttribute('lat')), parseFloat(n.getAttribute('lon'))]).filter((p) => p.every(Number.isFinite));
  const step = Math.max(1, Math.floor(pts.length / 1500)); // basta meno precisione per disegnare
  return (gpxCoordsCache[g.id] = pts.filter((_, i) => i % step === 0 || i === pts.length - 1));
}

// Mappa in cima alla scheda Tappe (serve internet per lo sfondo della cartina).
let tmap = null;
// Disegna tracce e numeri delle tappe su una mappa. full: mappa a tutto schermo (con popup).
function addRoutes(map, full) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  const bounds = [];
  sortedStages().forEach((st, n) => {
    const gpx = stageGpx(st.id);
    gpx.forEach((g, i) => {
      const pts = gpxCoords(g);
      if (!pts.length) return;
      const planned = st.status === 'prevista';
      const line = L.polyline(pts, { color: planned ? '#f4c25b' : '#e0703f', weight: i ? 3 : (full ? 5 : 4), opacity: i ? 0.6 : 0.95, dashArray: planned ? '6 6' : null }).addTo(map);
      if (full) line.bindPopup(`<b>Tappa ${n}</b><br>${esc(st.from || '?')} → ${esc(st.to || '?')}<br>GPX ${i + 1}${g.km ? ` · ${g.km} km` : ''}`);
      if (i === 0) {
        const mk = L.marker(pts[0], { icon: L.divIcon({ className: 'map-num', html: `<span class="${planned ? 'p' : ''}">${n}</span>`, iconSize: [24, 24] }) }).addTo(map);
        if (full) mk.bindPopup(`<b>Tappa ${n}</b><br>${esc(st.from || '?')} → ${esc(st.to || '?')}<br>${dayLabel(st.date)}${stageKm(st) ? ` · ${stageKm(st)} km` : ''}`);
      }
      bounds.push(...pts);
    });
  });
  S.gpx.filter((g) => !g.stageId || !S.stages.some((x) => x.id === g.stageId)).forEach((g) => {
    const pts = gpxCoords(g);
    if (pts.length) { L.polyline(pts, { color: '#a8998a', weight: 3 }).addTo(map); bounds.push(...pts); }
  });
  if (bounds.length) map.fitBounds(bounds, { padding: [24, 24] });
}

// Anteprima ferma in cima alla scheda: si tocca per aprirla a tutto schermo.
function drawMap() {
  const el = $('#tmap');
  if (tmap) { tmap.remove(); tmap = null; }
  if (!el) return;
  if (!navigator.onLine) { el.innerHTML = '<div class="map-off">🗺️ La mappa si vede con internet.<br>I file GPX restano disponibili qui sotto.</div>'; return; }
  tmap = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false, boxZoom: false, keyboard: false, tap: false });
  L.control.attribution({ position: 'topright', prefix: false }).addTo(tmap);
  addRoutes(tmap, false);
}

// Mappa a tutto schermo: si sposta e si ingrandisce con le dita; la freccia (o il tasto indietro del telefono) la chiude.
let fullMap = null;
function openMapFull() {
  if (!navigator.onLine || $('#mapfull')) return;
  const box = document.createElement('div');
  box.id = 'mapfull';
  const st = sortedStages();
  box.innerHTML = `<div id="fmap"></div>
    <button class="mf-back" data-a="map-close" aria-label="Indietro">‹</button>
    <div class="mf-title">${esc(S.trip.name)} · ${st.length} tappe</div>`;
  document.body.appendChild(box);
  document.body.classList.add('lock');
  fullMap = L.map('fmap', { zoomControl: false, attributionControl: false });
  L.control.zoom({ position: 'bottomright' }).addTo(fullMap);
  L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(fullMap);
  addRoutes(fullMap, true);
  history.pushState({ mapfull: 1 }, '');
}
function closeMapFull(fromHistory) {
  const box = $('#mapfull');
  if (!box) return;
  if (fullMap) { fullMap.remove(); fullMap = null; }
  box.remove();
  if (!S.modal) document.body.classList.remove('lock');
  setTimeout(maybeShowChangelog, 0);
  if (!fromHistory && history.state?.mapfull) history.back();
}
window.addEventListener('popstate', () => closeMapFull(true));

function tabTappe() {
  const st = sortedStages();
  const done = st.filter((s) => s.status !== 'prevista');
  const km = done.reduce((s, x) => s + stageKm(x), 0);
  const days = new Set(done.map((s) => s.date).filter(Boolean)).size;
  const kmPlan = st.filter((s) => s.status === 'prevista').reduce((s, x) => s + stageKm(x), 0);
  const maxKm = Math.max(1, ...st.map(stageKm));
  const hasGpx = S.gpx.length > 0;
  const list = st.map((s, n) => {
    const k = stageKm(s);
    const gpx = stageGpx(s.id);
    const dur = duration(s.depTime, s.arrTime);
    const planned = s.status === 'prevista';
    const noteLinks = extractNoteLinks(s.notes);
    const noteText = noteTextWithoutLinks(s.notes);
    return `<div class="st${planned ? ' plan' : ''}${hlCls('stages', s.id)}"><div class="st-n">${n}</div>${hlTag('stages', s.id)}
      <button class="plain" data-a="edit-stage" data-id="${s.id}">
        <div class="row"><div class="title">${esc(s.from || '?')} → ${esc(s.to || '?')}</div><div class="amt">${k ? `${k.toLocaleString('it-IT')} km` : ''}</div></div>
        <div class="muted small">${planned ? '📝 prevista' : '✅ fatta'} · ${dayLabel(s.date)}${s.depTime ? ` · ${s.depTime}` : ''}${s.arrTime ? `–${s.arrTime}` : ''}${dur ? ` (${dur})` : ''}${s.sleep ? ` · ${sleepLabel(s.sleep)}` : ''}${s._pending ? ' · ⏳' : ''}</div>
        ${noteText ? `<div class="small st-note">${esc(noteText)}</div>` : ''}
        ${k ? `<div class="kmbar"><i style="width:${Math.round((k / maxKm) * 100)}%"></i></div>` : ''}
      </button>
      ${noteLinks.length ? `<div class="chips st-links">${noteLinks.map((l) => `<a class="chip-b st-link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">🔗 ${esc(l.label)}</a>`).join('')}</div>` : ''}
      <div class="chips st-chips">
        ${gpx.map((g, i) => `<button class="chip-b${hlCls('gpx', g.id)}" data-a="gpx-menu" data-id="${g.id}" data-n="${i + 1}">🗺️ GPX ${i + 1}</button>`).join('')}
        <label class="chip-b">＋ GPX<input type="file" class="gpxIn" data-stage="${s.id}" hidden></label>
        ${s.from && s.to ? `<button class="chip-b" data-a="maps" data-id="${s.id}">📍 Maps</button>` : ''}
      </div>
    </div>`;
  }).join('');
  return `
    ${hasGpx ? `<div class="map-wrap" data-a="map-open"><div id="tmap"></div><div class="map-chip">🏍️ ${(km + kmPlan).toLocaleString('it-IT')} km · ${st.length} tappe</div>${navigator.onLine ? '<div class="map-zoom">⤢ Tocca per ingrandire</div>' : ''}</div>` : ''}
    <div class="stats">
      <div class="stat"><div class="l">Km fatti</div><div class="v">${km.toLocaleString('it-IT')}</div></div>
      <div class="stat"><div class="l">Giorni</div><div class="v">${days}</div></div>
      <div class="stat"><div class="l">Media/giorno</div><div class="v">${days ? Math.round(km / days) : 0}</div></div>
    </div>
    ${kmPlan ? `<p class="muted small">Tappe previste ancora da fare: ${kmPlan.toLocaleString('it-IT')} km</p>` : ''}
    <div class="row gap"><button class="btn" data-a="new-stage">＋ Tappa</button><button class="btn ghost" data-a="new-stage" data-plan="1">📝 Tappa prevista</button></div>
    <button class="btn ghost" data-a="export-stages">🧭 Esporta tappe per Muse</button>
    <button class="btn ghost" data-a="import-stages">📥 Importa modifiche tappe e GPX</button>
    <p class="muted small center">L’esportazione contiene solo percorso e tappe, senza spese e senza il codice segreto. Modifiche e GPX importati vengono mostrati prima di applicarli.</p>
    ${trashButton(['stages', 'gpx'])}
    ${list ? `<div class="tl">${list}</div>` : '<p class="muted center">Nessuna tappa ancora.</p>'}
    ${gpxSection()}`;
}

function modalGpxMenu() {
  const g = S.gpx.find((x) => x.id === S.form.id);
  if (!g) return '<div class="sheet small-sheet"><main class="pad"><p>File non trovato.</p><button class="btn ghost" data-a="close">Chiudi</button></main></div>';
  const st = S.stages.find((x) => x.id === g.stageId);
  return `<div class="sheet small-sheet"><main class="pad">
    <h2>🗺️ GPX ${S.form.n}${st ? ` · Tappa ${stageNum(st.id)}` : ''}</h2>
    <div class="card"><b>${esc(g.name)}</b>
      <div class="muted small">${g.km ? `${g.km} km · ` : ''}${g.points || 0} punti${g.simplified ? ' · alleggerito' : ''}</div>
      <div class="muted small">Caricato da ${esc(g.uploadedBy || '?')}${g.createdAt ? `, ${when(g.createdAt)}` : ''}</div></div>
    <button class="btn" data-a="gpx-dl" data-id="${g.id}">⬇️ Scarica / apri</button>
    <p class="muted small">Ti fa scegliere l'app: OsmAnd, un navigatore da moto o "Salva sul telefono".</p>
    <button class="btn ghost" data-a="gpx-del" data-id="${g.id}">🗑️ Sposta questo GPX nel cestino</button>
    <button class="btn ghost" data-a="close">Chiudi</button>
  </main></div>`;
}

// ---------- file GPX ----------
// I GPX caricati prima che esistessero quelli per tappa restano qui, finché non vengono eliminati.
function gpxSection() {
  const items = S.gpx.filter((g) => !g.stageId || !S.stages.some((x) => x.id === g.stageId)).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  return `
    ${S.msg && S.tab === 'tappe' ? `<p class="err">${esc(S.msg)}</p>` : ''}
    ${items.length ? `<h2>Altri file GPX (non collegati a una tappa)</h2><div class="card">${items.map((g) => gpxRow(g, g.name)).join('')}</div>` : ''}
    <p class="muted small">Ogni tappa può avere uno o più file GPX: tutti li avranno sul telefono, anche senza rete. "Scarica / apri" ti fa scegliere l'app (OsmAnd, navigatore da moto o Salva sul telefono).</p>`;
}

const hav = (a, b) => {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b[0] - a[0]), dLon = r(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

async function uploadGpx(file, stageId = null) {
  S.msg = '';
  const text = await file.text();
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (!/<gpx[\s>]/i.test(text) || doc.querySelector('parsererror')) { S.msg = 'Questo file non sembra un GPX.'; render(); return; }
  const pts = [...doc.querySelectorAll('trkpt, rtept')].map((n) => [parseFloat(n.getAttribute('lat')), parseFloat(n.getAttribute('lon'))]).filter((p) => p.every(Number.isFinite));
  const wpts = doc.querySelectorAll('wpt').length;
  let km = 0;
  for (let i = 1; i < pts.length; i++) km += hav(pts[i - 1], pts[i]);
  let out = text, simplified = false;
  const LIMIT = 900000; // un documento Firestore regge circa 1 MB
  if (text.length > LIMIT) {
    simplified = true;
    const wptXml = [...doc.querySelectorAll('wpt')].map((n) => new XMLSerializer().serializeToString(n)).join('\n');
    let step = 1, body = '';
    do {
      step += 1;
      const keep = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
      body = keep.map((p) => `<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}"/>`).join('');
      out = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Viaggi in Moto" xmlns="http://www.topografix.com/GPX/1/1">${wptXml}<trk><name>${esc(file.name)}</name><trkseg>${body}</trkseg></trk></gpx>`;
    } while (out.length > LIMIT && step < 200);
    if (out.length > LIMIT) { S.msg = 'File troppo grande anche alleggerito: dividilo in più tappe.'; render(); return; }
  }
  S.db.saveItem(S.tripId, 'gpx', {
    id: rid(16), name: file.name.replace(/\.gpx$/i, ''), text: out, km: Math.round(km), points: pts.length, wpts, simplified,
    uploadedBy: myName(), uploadedById: me(), createdAt: Date.now(), ...(stageId ? { stageId } : {}),
  });
  render();
  const n = stageId ? stageNum(stageId) : -1;
  S.form = { title: '✅ File GPX caricato', msg: `🗺️ ${myName()} ha caricato un file GPX${n >= 0 ? ` nella tappa ${n}` : ''}\n👉 ${tripLink()}` };
  S.modal = 'share'; renderModal();
}

// ---------- scheda Bacheca ----------
const linkify = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');
const when = (ms) => new Date(ms).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Assicurazioni consigliate per il Marocco. Ognuno segna se l'ha fatta (salvato nel viaggio, campo ins).
const INSURANCES = [
  { k: 'rc', icon: '📄', title: 'RC moto di frontiera', tag: 'Obbligatoria se la tua non copre il Marocco',
    text: 'Linear e quasi tutte le compagnie italiane escludono il Marocco: controlla la casella MA sulla carta verde, se è barrata non sei coperto. Si fa agli sportelli della dogana al porto di Tanger Med, circa 60–80 € per due settimane. Copre solo i danni a terzi.' },
  { k: 'ass', icon: '🛠️', title: 'Assistenza stradale moto', tag: 'Facoltativa, consigliata',
    text: "L'assistenza BMW (Mobile Care) e quella delle polizze italiane di solito non valgono in Marocco. Europ Assistance Moto Noproblem, versione Plus, include il Marocco ed esiste anche semestrale: soccorso per guasto e incidente, recupero della moto.",
    link: 'https://www.europassistance.it/prodotti-per-te/mobilita/moto-noproblem' },
  { k: 'san', icon: '🏥', title: 'Assicurazione sanitaria di viaggio', tag: 'Facoltativa, consigliata',
    text: 'Per esempio Heymondo. Prima di comprarla controlla nelle condizioni che copra gli incidenti mentre guidi una moto di grossa cilindrata: alcune polizze viaggio li escludono.' },
];

function insuranceCard() {
  const ins = S.trip?.ins || {};
  const ms = members();
  const open = !!local.insOpen;
  const done = INSURANCES.filter((x) => ins[x.k]?.[me()]).length;
  return `
    <div class="card">
      <button class="plain row" style="width:100%;text-align:left" data-a="ins-toggle">
        <b>🛡️ Assicurazioni per il Marocco</b><span class="muted small" style="white-space:nowrap">${me() ? `${done}/${INSURANCES.length} fatte ` : ''}${open ? '▲' : '▼'}</span>
      </button>
      ${open ? `
      <p class="small muted">Promemoria per tutti: chi vuole le fa, chi non vuole no. Tocca "L'ho fatta" quando sei a posto, così gli altri lo vedono.</p>
      ${INSURANCES.map((x) => {
        const who = ms.filter((m) => ins[x.k]?.[m.id]);
        const mine = !!ins[x.k]?.[me()];
        return `<div class="line" style="padding:10px 0;border-top:1px solid var(--line)">
          <div><b>${x.icon} ${x.title}</b></div>
          <div class="small" style="color:var(--acc)">${x.tag}</div>
          <p class="small">${esc(x.text)}</p>
          ${x.link ? `<p class="small"><a href="${x.link}" target="_blank" rel="noopener">Vedi la polizza</a></p>` : ''}
          <div class="row gap">
            ${me() ? `<button class="pill${mine ? ' on' : ''}" data-a="ins-done" data-k="${x.k}">${mine ? "✅ L'ho fatta" : "L'ho fatta"}</button>` : ''}
            <span class="small muted">${who.length ? `<span class="avs">${who.map((m) => avatar(ms, m.id, m.name)).join('')}</span>${who.map((m) => esc(m.name)).join(', ')}` : 'Nessuno ancora'}</span>
          </div>
        </div>`;
      }).join('')}
      <p class="small muted">Attenzione: infortuni del conducente e tutela legale della polizza italiana valgono dove vale la RC, quindi in Marocco di solito no.</p>` : ''}
    </div>`;
}

function tabBacheca() {
  const posts = [...S.posts].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return `
    ${insuranceCard()}
    <div class="card">
      <textarea data-p="1" rows="3" placeholder="Scrivi un aggiornamento: traghetto prenotato, campeggio confermato, link utili…">${esc(S.postDraft)}</textarea>
      <button class="btn" data-a="post-send">Pubblica</button>
    </div>
    ${trashButton(['posts'])}
    ${posts.map((p) => `<div class="card${hlCls('posts', p.id)}">${hlTag('posts', p.id)}
      <div class="row"><b>${esc(p.author)}</b><span class="muted small">${when(p.createdAt)}${p._pending ? ' · ⏳' : ''}</span></div>
      <div class="post">${linkify(p.text)}</div>
      ${p.author === myName() ? `<button class="link small" data-a="post-del" data-id="${p.id}">Sposta nel cestino</button>` : ''}
    </div>`).join('') || '<p class="muted center">Ancora nessun aggiornamento.</p>'}`;
}

// ---------- scheda Viaggio ----------
function tabViaggio() {
  const link = `${location.origin}${location.pathname}?t=${S.tripId}`;
  return `
    <h2>Invita gli altri</h2>
    <div class="card">
      <p class="small">Manda questo link a chi viaggia con te. Si apre l'app, sceglie il suo nome ed è dentro.</p>
      <div class="code">${esc(link)}</div>
      <div class="row gap"><button class="btn" data-a="share">📤 Condividi link</button><button class="btn ghost" data-a="copy">Copia</button></div>
    </div>
    <h2>Impostazioni</h2>
    <div class="card">
      <label>Nome del viaggio<input data-t="name" value="${esc(S.trip.name)}"></label>
      <label>Cambio attuale: dirham per 1 euro<input data-t="rate" inputmode="decimal" value="${esc(String(S.trip.rate).replace('.', ','))}"></label>
      <p class="small muted">Si aggiorna da solo da internet quando apri il convertitore o inserisci una spesa in dirham. Ogni spesa tiene il cambio del momento in cui è stata inserita.</p>
      <div class="row gap">
        <label class="grow">Data di partenza<input type="date" data-t="startDate" value="${esc(S.trip.startDate || '')}"></label>
        <label class="grow">Ora<input type="time" data-t="startTime" value="${esc(S.trip.startTime || '')}"></label>
      </div>
      <p class="small muted">Con la data di partenza compare il conto alla rovescia.</p>
      <div class="lbl">Copertina</div>
      <div class="covers">${Object.entries(COVERS).map(([k, c]) => `<button class="cover-opt${effectiveCover() === k ? ' on' : ''}" data-a="cover" data-k="${k}">${coverSvg(k)}<span>${c.name}</span></button>`).join('')}</div>
    </div>
    <h2>Partecipanti</h2>
    <div class="card">
      ${members().map((m) => `<div class="line"><div class="row gap"><input data-member="${m.id}" value="${esc(m.name)}">
        ${m.id === me() ? '<span class="pill on">Tu</span>' : `<button class="pill" data-a="i-am" data-id="${m.id}">Sono io</button>`}</div>
        ${presenceLine(m.id)}${S.hl[`presence:${m.id}`] ? '<span class="tag-new">🆕 È APPENA ENTRATO</span>' : ''}</div>`).join('')}
      <button class="link" data-a="add-member">＋ aggiungi partecipante</button>
    </div>
    <h2>Dati</h2>
    <div class="card stack">
      <button class="btn ghost" data-a="open-trash">🗑️ Cestino condiviso (${trashCount()})</button>
      <p class="small muted">Spese, tappe, GPX e messaggi eliminati restano qui finché qualcuno non li ripristina o li elimina definitivamente. Nessuna cancellazione automatica.</p>
      <button class="btn ghost" data-a="open-changelog">✨ Novità dell'aggiornamento dell'app (elenco versioni)</button>
      <p class="small muted">È l'elenco delle modifiche fatte all'app. È diverso dai numeri sulle schede: quelli indicano le attività aggiunte o modificate dagli altri partecipanti.</p>
      <button class="btn ghost" data-a="export-json">💾 Esporta backup completo</button>
      <button class="btn ghost" data-a="export-csv">📊 Esporta spese (per Excel)</button>
    </div>
    <h2>Lista viaggi</h2>
    <div class="card stack">
      <p class="small muted">Nasconde il viaggio solo da questo telefono. Per gli altri resta com'è e puoi rientrare con il link.</p>
      <button class="btn ghost" data-a="forget">Togli dalla mia lista</button>
      ${isOwner() ? '<button class="btn danger" data-a="ask-del-trip">🗑️ Elimina viaggio per tutti</button><p class="small muted">Questo pulsante lo vedi solo tu, che hai creato il viaggio.</p>' : ''}
    </div>
    <p class="muted small center">Versione ${window.APP_VERSION || ''}</p>
    ${isOwner() ? `<button class="btn wa" data-a="wa-update">${WA_ICON} Avvisa il gruppo che c'è una nuova versione</button>` : ''}`;
}

// ---------- Novità dell'aggiornamento dell'app ----------
// Schermata dell'elenco versioni: compare una sola volta alla prima
// occasione sicura dopo un aggiornamento e si può rileggere da
// Viaggio → Dati. Non tocca i contatori delle attività dei partecipanti.
function maybeShowChangelog() {
  if (!S.changelogPending || S.modal === 'changelog') return;
  const active = document.activeElement;
  const editing = !!active?.matches?.('input, textarea, select, [contenteditable="true"]') || !!S.postDraft;
  const safe = isSafeToShowChangelog({
    modal: S.modal,
    view: S.view,
    editing,
    importing: S.modal === 'importstages' || S.modal === 'importerror',
    saving: !!S.savingAction,
    mapFullOpen: !!$('#mapfull'),
    toastOpen: !!S.toast,
  });
  if (!safe) return; // resta in attesa: riproveremo alla prima occasione sicura
  S.modal = 'changelog';
  renderModal();
  setTimeout(() => $('#changelog-title')?.focus({ preventScroll: true }), 60);
}

function modalChangelog() {
  const entries = S.changelogEntries.length ? S.changelogEntries : CHANGELOG;
  return `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="changelog-title">
    <header class="top"><button class="back" data-a="close-changelog" aria-label="Chiudi le novità dell'aggiornamento dell'app">✕</button><h1 id="changelog-title" tabindex="-1">✨ Novità dell'aggiornamento dell'app</h1></header>
    <main class="pad">
      <p class="muted">Queste sono le modifiche fatte all'app. Non sono le spese o le tappe aggiunte dagli altri: quelle le vedi dai numeri sulle schede in basso.</p>
      ${entries.map((entry) => `
        <h2>${esc(entry.dateLabel)}</h2>
        <div class="card changelog-card">
          ${entry.items.map((item) => `<div class="changelog-item"><div class="changelog-ico" aria-hidden="true">${esc(item.icon)}</div><div><b>${esc(item.title)}</b><p>${esc(item.text)}</p></div></div>`).join('')}
        </div>`).join('')}
      ${S.changelogTruncated ? '<p class="muted small">Ci sono anche modifiche più vecchie: le trovi tutte rileggendo questo elenco da Viaggio → Dati.</p>' : ''}
      <p class="muted small">Puoi rileggere questo elenco quando vuoi da <b>Viaggio → Dati → Novità dell'aggiornamento dell'app</b>.</p>
      <button class="btn changelog-close" data-a="close-changelog">Ho capito, chiudi</button>
    </main></div>`;
}

function closeChangelog() {
  // Segnata vista solo alla chiusura: se l'app viene chiusa prima, la
  // schermata ricompare alla prossima apertura sicura.
  local.changelogSeen = LATEST_CHANGELOG_ID;
  saveLocal();
  S.changelogPending = false;
  S.changelogEntries = [];
  S.changelogTruncated = false;
  S.modal = null;
  S.form = null;
  renderModal();
}

// ---------- modali (form) ----------
function renderModal() {
  let el = $('#modal');
  if (!S.modal) { if (el) el.remove(); document.body.classList.remove('lock'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'modal'; document.body.appendChild(el); }
  document.body.classList.add('lock');
  el.innerHTML = { expense: modalExpense, transfer: modalTransfer, stage: modalStage, saved: modalSaved, deltrip: modalDelTrip, conv: modalConv, share: modalShare, gpxmenu: modalGpxMenu, importstages: modalImportStages, importerror: modalImportError, trash: modalTrash, changelog: modalChangelog }[S.modal]();
  if (S.modal === 'expense') updatePreview();
}

function memberPicker(selected, action, extra = '') {
  return `<div class="chips">${members().map((m) => `<button class="pill ${selected.includes(m.id) ? 'on' : ''}" data-a="${action}" data-id="${m.id}" ${extra}>${esc(m.name)}</button>`).join('')}</div>`;
}

function newExpenseForm() {
  return {
    id: null, kind: 'spesa', description: '', date: today(), category: 'spesa', currency: S.trip.lastCurrency || 'EUR',
    total: '', payer: me(), lines: [{ amount: 0, users: members().map((m) => m.id) }],
  };
}

function modalExpense() {
  const f = S.form;
  const extra = f.lines.slice(1);
  return `<div class="sheet">
    <header class="top"><button class="back" data-a="close">✕</button><h1>${f.id ? 'Modifica spesa' : f.duplicated ? 'Nuova spesa (copia)' : 'Nuova spesa'}</h1>
      <button class="save" data-a="save-exp">Salva</button></header>
    <main class="pad">
      <div class="row gap">
        <label class="grow">Totale scontrino<input data-e="total" inputmode="decimal" value="${esc(f.total)}" placeholder="0,00"></label>
        <div class="seg">${['EUR', 'MAD'].map((c) => `<button class="${f.currency === c ? 'on' : ''}" data-a="cur" data-c="${c}">${c === 'EUR' ? '€' : 'DH'}</button>`).join('')}</div>
      </div>
      <div id="eqv" class="small muted eqv"></div>
      <label>Descrizione<input data-e="description" value="${esc(f.description)}" placeholder="es. Supermercato"></label>
      <div class="row gap">
        <label class="grow">Data<input type="date" data-e="date" value="${esc(f.date)}"></label>
        <label class="grow">Categoria<select data-e="category">${CATEGORIES.map(([k, i, l]) => `<option value="${k}" ${f.category === k ? 'selected' : ''}>${i} ${l}</option>`).join('')}</select></label>
      </div>
      <div class="lbl">Pagato da</div>
      ${memberPicker([f.payer], 'payer')}

      <div class="lbl">Divisione</div>
      <div class="card line-card">
        <div class="row"><b>${extra.length ? 'Il resto' : 'Tutto lo scontrino'}</b><span id="resto" class="amt"></span></div>
        <div class="muted small">Chi ne usufruisce:</div>
        ${memberPicker(f.lines[0].users, 'line-user', 'data-l="0"')}
      </div>
      ${extra.map((l, k) => `<div class="card line-card">
        <div class="row gap"><label class="grow">Importo a parte<input data-line="${k + 1}" inputmode="decimal" value="${esc(l.amountStr ?? centsToInput(l.amount))}" placeholder="es. 20,00"></label>
          <button class="pill" data-a="line-del" data-l="${k + 1}">Togli</button></div>
        <div class="muted small">Solo per:</div>
        ${memberPicker(l.users, 'line-user', `data-l="${k + 1}"`)}
      </div>`).join('')}
      <button class="link" data-a="line-add">＋ Aggiungi una parte della spesa da dividere diversamente</button>
      <div id="preview" class="card preview"></div>
      <p id="experr" class="err"></p>
      ${f.duplicated ? '<p class="small muted center">Copia non ancora salvata: controlla importo e data, poi tocca Salva. Chiudendo senza salvare non resta niente.</p>' : ''}
      ${f.id ? '<button class="btn ghost" data-a="dup-exp">⧉ Duplica spesa</button><button class="btn danger" data-a="del-exp">🗑️ Sposta nel cestino</button>' : ''}
      ${f.createdBy ? `<p class="muted small center">Inserita da ${esc(f.createdBy)}${f.createdAt ? `, ${when(f.createdAt)}` : ''}</p>` : ''}
      ${historyHtml(f)}
    </main></div>`;
}

// Calcola le righe definitive (la prima riga prende il resto).
function resolveLines(f) {
  const total = toCents(f.total);
  const extra = f.lines.slice(1).map((l) => ({ amount: toCents(l.amountStr ?? centsToInput(l.amount)), users: l.users }));
  const rest = total - extra.reduce((s, l) => s + l.amount, 0);
  return { total, rest, lines: [{ amount: rest, users: f.lines[0].users }, ...extra] };
}

function validateExpense(f) {
  const { total, rest, lines } = resolveLines(f);
  if (!total) return 'Scrivi il totale.';
  if (!f.payer) return 'Scegli chi ha pagato.';
  if (rest < 0) return 'Le parti a parte superano il totale.';
  if (lines.some((l) => l.amount > 0 && !l.users.length)) return 'Ogni parte deve avere almeno una persona.';
  if (lines.slice(1).some((l) => !l.amount)) return 'Scrivi l\'importo di ogni parte (o toglila).';
  return '';
}

function updatePreview() {
  const f = S.form;
  if (!f || S.modal !== 'expense') return;
  const { rest, lines, total } = resolveLines(f);
  const restEl = $('#resto'); if (restEl) restEl.textContent = fmt(rest, f.currency);
  const q = $('#eqv');
  const r = f.rate || rate();
  const note = f.rate ? `cambio salvato con la spesa${f.rateAt ? ` il ${new Date(f.rateAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}` : ''}` : rateFetching ? 'aggiorno il cambio…' : S.trip.rateUpdatedAt ? `cambio reale aggiornato ${seenLabel(S.trip.rateUpdatedAt)}` : 'cambio del viaggio';
  if (q) q.textContent = total ? (f.currency === 'MAD' ? `≈ ${fmt(toEur(total, 'MAD', r))} (1 € = ${fmtNum(r)} DH, ${note})` : `≈ ${fmt(Math.round(total * r), 'MAD')}`) : '';
  const p = $('#preview'); if (!p) return;
  if (!total) { p.innerHTML = '<span class="muted small">Scrivi il totale per vedere la divisione.</span>'; return; }
  const eff = expenseEffect({ total, currency: f.currency, payer: f.payer, lines, rate: f.rate }, rate());
  const rows = members().map((m) => {
    const u = eff.used[m.id] || 0, n = eff.net[m.id] || 0;
    return `<div class="row line"><span>${esc(m.name)}</span><span class="muted small">consuma ${fmt(u)}</span><span class="${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${n ? fmtSigned(n) : '—'}</span></div>`;
  }).join('');
  p.innerHTML = `<div class="small muted">Con questa spesa${f.currency === 'MAD' ? ` (${fmt(eff.totalEur)})` : ''}:</div>${rows}`;
  const err = $('#experr'); if (err) err.textContent = rest < 0 ? 'Le parti a parte superano il totale.' : '';
}

// ---------- cronologia modifiche ----------
// Ogni modifica vera (con almeno un campo cambiato) viene salvata nella voce:
// chi, quando e cosa è cambiato (prima → dopo). Salvare senza cambiare niente non conta.
const sleepLabel = (k) => (SLEEP.find((x) => x[0] === k) || [])[1] || '';
function stageFields(x) {
  return [
    ['Stato', x.status === 'prevista' ? 'Prevista' : 'Fatta'], ['Data', x.date ? dayLabel(x.date) : ''],
    ['Partenza', (x.from || '').trim()], ['Arrivo', (x.to || '').trim()], ['Passando da', (x.via || '').trim()],
    ['Ora partenza', x.depTime || ''], ['Ora arrivo', x.arrTime || ''],
    ['Contakm inizio', String(x.odoStart || '')], ['Contakm fine', String(x.odoEnd || '')], ['Km', String(x.km || '')],
    ['Dove si dorme', x.sleep ? sleepLabel(x.sleep) : ''], ['Note', (x.notes || '').trim()],
  ];
}
function expFields(x) {
  if (x.kind === 'rimborso') {
    return [['Chi dà', nameOf(x.payer)], ['A chi', nameOf(x.lines?.[0]?.users?.[0])], ['Importo', fmt(x.total, x.currency)], ['Data', x.date ? dayLabel(x.date) : '']];
  }
  return [
    ['Descrizione', (x.description || '').trim()], ['Data', x.date ? dayLabel(x.date) : ''], ['Categoria', catOf(x.category)[2]],
    ['Totale', fmt(x.total, x.currency)], ['Pagato da', nameOf(x.payer)],
    ['Divisione', (x.lines || []).map((l) => `${fmt(l.amount, x.currency)} per ${namesList(l.users || [])}`).join('; ')],
  ];
}
function diffFields(before, after) {
  const out = [];
  before.forEach(([f, from], i) => { const to = after[i][1]; if (from !== to) out.push({ f, from, to }); });
  return out;
}
// Prepara la voce da salvare: null se non è cambiato niente.
function withHistory(old, item, fieldsFn) {
  if (!old) return item;
  const changes = diffFields(fieldsFn(old), fieldsFn(item));
  if (!changes.length) return null;
  const history = [...(old.history || []), { by: myName(), byId: me(), at: Date.now(), changes }].slice(-30);
  return { ...item, history };
}
function historyHtml(x) {
  if (!x || !x.id) return '';
  const h = x.history || [];
  const legacy = !h.length && x.updatedBy && x.updatedAt && x.createdAt && x.updatedAt - x.createdAt > 2000
    ? `<div class="small muted">✏️ Ultima modifica di <b>${esc(x.updatedBy)}</b>, ${when(x.updatedAt)}. I dettagli non ci sono: è precedente alla cronologia.</div>` : '';
  if (!h.length && !legacy) return '';
  return `<div class="card hist"><div class="lbl">Cronologia modifiche</div>${legacy}${[...h].reverse().map((e) => `<div class="hist-item">
    <div class="small">✏️ <b>${esc(e.by)}</b>, ${when(e.at)}</div>
    ${e.changes.map((c) => `<div class="small">${esc(c.f)}: <span class="muted"><s>${esc(c.from || '—')}</s></span> → <b>${esc(c.to || '—')}</b></div>`).join('')}
  </div>`).join('')}</div>`;
}

function modalTransfer() {
  const f = S.form;
  return `<div class="sheet">
    <header class="top"><button class="back" data-a="close">✕</button><h1>${f.duplicated ? 'Nuovo rimborso (copia)' : 'Rimborso'}</h1><button class="save" data-a="save-transfer">Salva</button></header>
    <main class="pad">
      <p class="muted small">Quando qualcuno restituisce soldi a un altro.</p>
      <div class="lbl">Chi dà i soldi</div>${memberPicker([f.payer], 'payer')}
      <div class="lbl">A chi</div>${memberPicker([f.to], 'to')}
      <div class="row gap">
        <label class="grow">Importo<input data-e="total" inputmode="decimal" value="${esc(f.total)}" placeholder="0,00"></label>
        <div class="seg">${['EUR', 'MAD'].map((c) => `<button class="${f.currency === c ? 'on' : ''}" data-a="cur" data-c="${c}">${c === 'EUR' ? '€' : 'DH'}</button>`).join('')}</div>
      </div>
      <label>Data<input type="date" data-e="date" value="${esc(f.date)}"></label>
      <p id="experr" class="err"></p>
      ${f.duplicated ? '<p class="small muted center">Copia non ancora salvata: controlla importo e data, poi tocca Salva.</p>' : ''}
      ${f.id ? '<button class="btn ghost" data-a="dup-exp">⧉ Duplica rimborso</button><button class="btn danger" data-a="del-exp">🗑️ Sposta nel cestino</button>' : ''}
      ${historyHtml(f)}
    </main></div>`;
}

function modalStage() {
  const f = S.form;
  const inp = (k, label, attrs = '') => `<label class="grow">${label}<input data-s="${k}" value="${esc(f[k] ?? '')}" ${attrs}></label>`;
  return `<div class="sheet">
    <header class="top"><button class="back" data-a="close">✕</button><h1>${f.id ? `Modifica tappa ${stageNum(f.id)}` : 'Nuova tappa'}</h1><button class="save" data-a="save-stage">Salva</button></header>
    <main class="pad">
      <div class="seg wide">${[['fatta', '✅ Fatta'], ['prevista', '📝 Prevista']].map(([k, l]) => `<button class="${f.status === k ? 'on' : ''}" data-a="stage-status" data-v="${k}">${l}</button>`).join('')}</div>
      ${inp('date', 'Data', 'type="date"')}
      <div class="row gap">${inp('from', 'Partenza', 'placeholder="es. Fès"')}${inp('to', 'Arrivo', 'placeholder="es. Merzouga"')}</div>
      ${inp('via', 'Passando da (facoltativo)', 'placeholder="es. Midelt; Er-Rich"')}
      <div class="row gap">${inp('depTime', 'Ora partenza', 'type="time"')}${inp('arrTime', 'Ora arrivo', 'type="time"')}</div>
      <div class="row gap">${inp('odoStart', 'Contakm inizio', 'inputmode="numeric"')}${inp('odoEnd', 'Contakm fine', 'inputmode="numeric"')}</div>
      ${inp('km', 'Oppure km fatti', 'inputmode="numeric"')}
      <label>Dove si dorme<select data-s="sleep">${SLEEP.map(([k, l]) => `<option value="${k}" ${f.sleep === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Note<textarea data-s="notes" rows="3">${esc(f.notes || '')}</textarea></label>
      ${f.id ? '<button class="btn danger" data-a="del-stage">🗑️ Sposta tappa e GPX nel cestino</button>' : ''}
      ${f.createdBy ? `<p class="muted small center">Inserita da ${esc(f.createdBy)}${f.createdAt ? `, ${when(f.createdAt)}` : ''}</p>` : ''}
      ${historyHtml(f)}
    </main></div>`;
}

const num = parseNum;
const fmtNum = (v) => (Number.isFinite(v) ? v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

function modalConv() {
  const upd = S.trip.rateUpdatedAt ? `Cambio reale aggiornato ${seenLabel(S.trip.rateUpdatedAt)}` : 'Cambio inserito alla creazione del viaggio';
  return `<div class="sheet small-sheet"><main class="pad">
    <div class="row"><h2>💱 Convertitore</h2><button class="back" data-a="close">✕</button></div>
    <label>Dirham (DH)<input class="conv" data-cv="mad" inputmode="decimal" placeholder="0,00" autocomplete="off"></label>
    <label>Euro (€)<input class="conv" data-cv="eur" inputmode="decimal" placeholder="0,00" autocomplete="off"></label>
    <div class="card">
      <div class="row"><span>1 € = <b>${fmtNum(rate())} DH</b></span><span class="muted small">1 DH = ${(1 / rate()).toLocaleString('it-IT', { maximumFractionDigits: 3 })} €</span></div>
      <div class="muted small">${upd}</div>
      <p id="rateMsg" class="small muted">${S.rateMsg || ''}</p>
    </div>
  </main></div>`;
}

// Scarica il cambio reale da internet e lo salva nel viaggio (per tutti e tre).
// maxAgeMin: se è stato aggiornato da poco non lo riscarica. Senza rete resta l'ultimo.
let rateFetching = null;
function fetchRate(maxAgeMin = 0) {
  if (S.trip?.rateUpdatedAt && Date.now() - S.trip.rateUpdatedAt < maxAgeMin * 60000) return Promise.resolve(rate());
  if (rateFetching) return rateFetching;
  const msg = (t) => { S.rateMsg = t; const e = $('#rateMsg'); if (e) e.textContent = t; };
  msg('Aggiorno il cambio da internet…');
  const sources = [
    ['https://open.er-api.com/v6/latest/EUR', (d) => d?.rates?.MAD],
    ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json', (d) => d?.eur?.mad],
    ['https://latest.currency-api.pages.dev/v1/currencies/eur.json', (d) => d?.eur?.mad],
  ];
  rateFetching = (async () => {
    for (const [url, pick] of sources) {
      try {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
        const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' }); clearTimeout(tm);
        const v = Number(pick(await r.json()));
        if (v > 5 && v < 25) { // controllo di buon senso: 1 € vale circa 10-11 DH
          const val = Math.round(v * 1000) / 1000;
          S.trip = { ...S.trip, rate: val, rateUpdatedAt: Date.now() };
          S.db.updateTrip(S.tripId, { rate: val, rateUpdatedAt: Date.now(), rateBy: myName() });
          msg('');
          return val;
        }
      } catch (e) { /* provo la fonte successiva */ }
    }
    msg(`Senza internet: uso l'ultimo cambio scaricato.`);
    return rate();
  })().finally(() => { rateFetching = null; afterRate(); });
  return rateFetching;
}
// Dopo l'aggiornamento: ricalcola convertitore e anteprima della spesa aperti.
function afterRate() {
  if (S.modal === 'conv') {
    const mad = $('[data-cv=mad]'), eur = $('[data-cv=eur]');
    const madV = mad?.value, eurV = eur?.value, focus = document.activeElement?.dataset?.cv;
    renderModal();
    const m2 = $('[data-cv=mad]'), e2 = $('[data-cv=eur]');
    if (m2) m2.value = madV || ''; if (e2) e2.value = eurV || '';
    const src = focus === 'eur' ? e2 : m2;
    if (src && src.value) src.dispatchEvent(new Event('input', { bubbles: true }));
    if (focus) $(`[data-cv=${focus}]`)?.focus();
  }
  if (S.modal === 'expense') updatePreview();
}

function modalDelTrip() {
  return `<div class="sheet small-sheet"><main class="pad">
    <h2>🗑️ Eliminare "${esc(S.trip.name)}"?</h2>
    <p>Spariscono <b>per tutti e tre</b> spese, tappe, bacheca e file GPX. Si può recuperare solo da un backup.</p>
    <button class="btn ghost" data-a="export-json">💾 Prima salva il backup</button>
    <label>Per confermare scrivi il nome del viaggio<input data-e="confirm" placeholder="${esc(S.trip.name)}" autocomplete="off"></label>
    <p id="experr" class="err"></p>
    <button class="btn danger" data-a="del-trip">Elimina definitivamente</button>
    <button class="btn ghost" data-a="close">Annulla</button>
  </main></div>`;
}

function modalShare() {
  return `<div class="sheet small-sheet"><main class="pad">
    <h2>${esc(S.form.title)}</h2>
    <div class="card small waprev">${linkify(S.form.msg)}</div>
    <button class="btn wa" data-a="wa-send">${WA_ICON} Avvisa il gruppo su WhatsApp</button>
    <button class="btn ghost" data-a="close">OK</button>
  </main></div>`;
}

function modalSaved() {
  const { exp } = S.form;
  const eff = expenseEffect(exp, rate());
  const bal = balances(S.expenses.filter((e) => e.id !== exp.id).concat(exp), members(), rate());
  const rows = members().map((m) => {
    const n = eff.net[m.id] || 0, b = bal[m.id]?.net || 0;
    return `<div class="row line"><span>${esc(m.name)}</span>
      <span class="${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${n ? fmtSigned(n) : '—'}</span>
      <span class="${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}"><b>${b ? fmtSigned(b) : '0'}</b></span></div>`;
  }).join('');
  return `<div class="sheet small-sheet">
    <main class="pad">
      <h2>✅ ${exp.kind === 'rimborso' ? 'Rimborso salvato' : 'Spesa salvata'}</h2>
      <div class="card">
        <div class="row line muted small"><span></span><span>Questa spesa</span><span>Saldo del viaggio</span></div>
        ${rows}
      </div>
      <p class="muted small">+ deve ricevere · − deve dare</p>
      <button class="btn wa" data-a="wa-send">${WA_ICON} Avvisa il gruppo su WhatsApp</button>
      <button class="btn ghost" data-a="close">OK</button>
    </main></div>`;
}

// ---------- eventi ----------
function onInput(ev) {
  const t = ev.target;
  if (t.type === 'file') {
    if (ev.type !== 'change' || !t.files?.[0]) return;
    const file = t.files[0]; t.value = '';
    if (t.id === 'restoreFile') restoreBackup(file);
    if (t.id === 'importStagesFile') importStagesPreview(file);
    if (t.id === 'gpxFile') uploadGpx(file);
    if (t.classList.contains('gpxIn')) uploadGpx(file, t.dataset.stage);
    return;
  }
  if (t.dataset.p !== undefined) { S.postDraft = t.value; return; }
  if (t.dataset.cv !== undefined) {
    if (ev.type !== 'input') return;
    const v = num(t.value);
    const other = $(`[data-cv="${t.dataset.cv === 'mad' ? 'eur' : 'mad'}"]`);
    if (other) other.value = t.value.trim() === '' || !Number.isFinite(v) ? '' : fmtNum(t.dataset.cv === 'mad' ? v / rate() : v * rate());
    return;
  }
  if (t.dataset.f !== undefined) {
    const k = t.dataset.f;
    if (k === 'joinCode') { S.joinCode = t.value; return; }
    if (k.startsWith('people.')) S.form.people[+k.split('.')[1]] = t.value;
    else S.form[k] = t.value;
  } else if (t.dataset.e !== undefined) {
    S.form[t.dataset.e] = t.value; updatePreview();
  } else if (t.dataset.line !== undefined) {
    S.form.lines[+t.dataset.line].amountStr = t.value; updatePreview();
  } else if (t.dataset.s !== undefined) {
    S.form[t.dataset.s] = t.value;
  } else if (t.dataset.t !== undefined && ev.type === 'change') {
    const k = t.dataset.t;
    if (k === 'startDate' || k === 'startTime') { S.db.updateTrip(S.tripId, { [k]: t.value }); return; }
    const v = k === 'rate' ? parseFloat(t.value.replace(',', '.')) || rate() : t.value.trim();
    if (k === 'rate') { S.db.updateTrip(S.tripId, { rate: v, rateUpdatedAt: Date.now(), rateBy: myName() }); return; }
    if (v) S.db.updateTrip(S.tripId, { [k]: v });
  } else if (t.dataset.member !== undefined && ev.type === 'change') {
    const ms = members().map((m) => (m.id === t.dataset.member ? { ...m, name: t.value.trim() || m.name } : m));
    S.db.updateTrip(S.tripId, { members: ms });
  }
}

async function onClick(ev) {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  const f = S.form;
  switch (a) {
    case 'reload': location.reload(); break;
    case 'home': S.view = 'home'; S.form = null; S.msg = ''; S.unsub.forEach((x) => x()); S.unsub = []; local.current = null; saveLocal(); watchHome(); render(); break;
    case 'open': openTrip(id); render(); break;
    case 'go-create': S.view = 'create'; S.form = null; S.msg = ''; render(); break;
    case 'go-join': S.view = 'join'; S.joinTrip = null; S.joinCode = ''; S.msg = ''; render(); break;
    case 'create-me': f.meIdx = +b.dataset.i; render(); break;
    case 'create-add': f.people.push(''); render(); break;
    case 'create-save': {
      const people = f.people.map((p) => p.trim());
      if (!f.name.trim()) { S.msg = 'Dai un nome al viaggio.'; render(); return; }
      if (!people[f.meIdx]) { S.msg = 'Scrivi il tuo nome (la riga con "Sono io").'; render(); return; }
      const ms = []; let meId = null;
      people.forEach((p, i) => { if (p) { const m = { id: rid(6), name: p }; ms.push(m); if (i === f.meIdx) meId = m.id; } });
      const tid = rid(20);
      await S.db.createTrip(tid, { name: f.name.trim(), members: ms, ownerId: meId, rate: parseFloat(String(f.rate).replace(',', '.')) || 10.8, createdAt: Date.now() });
      local.trips.push({ id: tid, name: f.name.trim(), me: meId, meName: people[f.meIdx] }); saveLocal();
      S.form = null; S.tab = 'viaggio'; openTrip(tid); render(); break;
    }
    case 'join-find': lookupTrip(); break;
    case 'join-as': {
      const t = S.joinTrip;
      const m = t.members.find((x) => x.id === id);
      local.trips = local.trips.filter((x) => x.id !== S.joinCode);
      local.trips.push({ id: S.joinCode, name: t.name, me: id, meName: m.name }); saveLocal();
      S.joinTrip = null; S.tab = 'spese'; openTrip(S.joinCode); render(); break;
    }
    case 'tab': S.tab = b.dataset.tab; S.hl = {}; S.balFrom = undefined; render(); window.scrollTo(0, 0); break;
    case 'close': S.modal = null; S.form = null; S.savingAction = ''; renderModal(); maybeShowChangelog(); break;
    case 'open-changelog':
      S.changelogEntries = CHANGELOG; S.changelogTruncated = false;
      S.modal = 'changelog'; renderModal();
      setTimeout(() => $('#changelog-title')?.focus({ preventScroll: true }), 60);
      break;
    case 'close-changelog': closeChangelog(); break;
    case 'exp-filters-reset':
      S.expFilters = { q: '', category: '', payer: '', participant: '', month: '' };
      render(); break;
    case 'open-trash': S.form = {}; S.modal = 'trash'; renderModal(); break;
    case 'undo-trash':
      if (restoreTrashGroup(id)) { clearTimeout(S.toastTimer); }
      break;
    case 'restore-trash': restoreTrashGroup(id); break;
    case 'delete-trash': permanentlyDeleteTrashGroup(id); break;
    case 'toast-close': clearTimeout(S.toastTimer); S.toast = null; renderToast(); break;
    case 'dup-exp': {
      if (!f?.id || S.savingAction) break;
      S.savingAction = 'duplicate';
      const stored = S.expenses.find((x) => x.id === f.id) || f;
      const current = stored.kind === 'rimborso'
        ? { ...stored, total: toCents(f.total), date: f.date, currency: f.currency, payer: f.payer, lines: [{ amount: toCents(f.total), users: [f.to] }] }
        : { ...stored, ...f, total: toCents(f.total), lines: resolveLines(f).lines.filter((l) => l.amount > 0) };
      const copy = duplicateExpenseData(current, today());
      S.form = copy.kind === 'rimborso'
        ? { ...copy, id: null, duplicated: true, to: copy.lines?.[0]?.users?.[0], total: centsToInput(copy.total) }
        : { ...copy, id: null, duplicated: true, total: centsToInput(copy.total), lines: copy.lines.map((l) => ({ ...l, users: [...l.users] })) };
      S.savingAction = '';
      renderModal(); break;
    }

    // spese
    case 'new-exp': S.form = newExpenseForm(); S.modal = 'expense'; renderModal(); if (S.form.currency === 'MAD') fetchRate(60); break;
    case 'new-transfer': {
      const mv = settle(balances(S.expenses, members(), rate())).find((x) => x.from === me());
      S.form = { kind: 'rimborso', date: today(), currency: 'EUR', payer: me(), to: mv?.to || null, total: mv ? centsToInput(mv.amount) : '' };
      S.modal = 'transfer'; renderModal(); break;
    }
    case 'edit-exp': {
      const e = S.expenses.find((x) => x.id === id);
      if (e.kind === 'rimborso') {
        S.form = { ...e, to: e.lines?.[0]?.users?.[0], total: centsToInput(e.total) }; S.modal = 'transfer';
      } else {
        S.form = { ...e, total: centsToInput(e.total), lines: e.lines.map((l) => ({ ...l, users: [...l.users] })) }; S.modal = 'expense';
      }
      renderModal(); break;
    }
    case 'cur': f.currency = b.dataset.c; renderModal(); if (f.currency === 'MAD' && !f.rate) fetchRate(60); break;
    case 'payer': f.payer = id; renderModal(); break;
    case 'to': f.to = id; renderModal(); break;
    case 'line-user': {
      const l = f.lines[+b.dataset.l];
      l.users = l.users.includes(id) ? l.users.filter((x) => x !== id) : [...l.users, id];
      renderModal(); break;
    }
    case 'line-add': f.lines.push({ amount: 0, amountStr: '', users: [] }); renderModal(); break;
    case 'line-del': f.lines.splice(+b.dataset.l, 1); renderModal(); break;
    case 'save-exp': {
      if (S.savingAction) break;
      const err = validateExpense(f);
      if (err) { $('#experr').textContent = err; return; }
      const { total, lines } = resolveLines(f);
      const exp = {
        id: f.id || rid(16), kind: 'spesa', description: f.description.trim(), date: f.date, category: f.category,
        currency: f.currency, total, payer: f.payer, lines: lines.filter((l) => l.amount > 0).map((l) => ({ amount: l.amount, users: l.users })),
        ...(f.currency === 'MAD' ? { rate: f.rate || rate(), rateAt: f.rateAt || Date.now() } : {}),
        createdAt: f.createdAt || Date.now(), createdBy: f.createdBy || myName(), updatedBy: myName(), updatedAt: Date.now(),
        createdById: f.createdById || me(), updatedById: me(),
      };
      const oldE = f.id ? S.expenses.find((x) => x.id === f.id) : null;
      const toSave = withHistory(oldE, exp, expFields);
      if (!toSave) { S.modal = null; S.form = null; renderModal(); break; } // nessuna modifica: non salvo
      S.savingAction = 'save-exp';
      S.db.saveItem(S.tripId, 'expenses', toSave);
      S.savingAction = '';
      if (S.trip.lastCurrency !== f.currency) S.db.updateTrip(S.tripId, { lastCurrency: f.currency });
      S.form = { exp: toSave, msg: expenseMsg(toSave, !!f.id) }; S.modal = 'saved'; renderModal(); break;
    }
    case 'save-transfer': {
      if (S.savingAction) break;
      const total = toCents(f.total);
      const err = !f.payer || !f.to ? 'Scegli chi dà e chi riceve.' : f.payer === f.to ? 'Devono essere due persone diverse.' : !total ? 'Scrivi l\'importo.' : '';
      if (err) { $('#experr').textContent = err; return; }
      const exp = {
        id: f.id || rid(16), kind: 'rimborso', date: f.date, currency: f.currency, total, payer: f.payer,
        ...(f.currency === 'MAD' ? { rate: f.rate || rate(), rateAt: f.rateAt || Date.now() } : {}),
        lines: [{ amount: total, users: [f.to] }], createdAt: f.createdAt || Date.now(), createdBy: f.createdBy || myName(), updatedBy: myName(), updatedAt: Date.now(),
        createdById: f.createdById || me(), updatedById: me(),
      };
      const oldT = f.id ? S.expenses.find((x) => x.id === f.id) : null;
      const toSaveT = withHistory(oldT, exp, expFields);
      if (!toSaveT) { S.modal = null; S.form = null; renderModal(); break; }
      S.savingAction = 'save-transfer';
      S.db.saveItem(S.tripId, 'expenses', toSaveT);
      S.savingAction = '';
      S.form = { exp: toSaveT, msg: expenseMsg(toSaveT, !!f.id) }; S.modal = 'saved'; renderModal(); break;
    }
    case 'del-exp': {
      const item = S.expenses.find((x) => x.id === f.id);
      if (item && confirm('Spostare nel cestino condiviso? Non conterà più nei saldi, ma si potrà ripristinare.')) {
        moveToTrash([{ collection: 'expenses', item }]);
        S.modal = null; S.form = null; renderModal();
      }
      break;
    }
    case 'settle': {
      const mv = settle(balances(S.expenses, members(), rate()))[+b.dataset.i];
      S.form = { kind: 'rimborso', date: today(), currency: 'EUR', payer: mv.from, to: mv.to, total: centsToInput(mv.amount) };
      S.modal = 'transfer'; renderModal(); break;
    }

    // tappe
    case 'new-stage': S.form = { status: b.dataset.plan ? 'prevista' : 'fatta', date: today(), sleep: '' }; S.modal = 'stage'; renderModal(); break;
    case 'edit-stage': S.form = { ...S.stages.find((x) => x.id === id) }; S.modal = 'stage'; renderModal(); break;
    case 'stage-status': f.status = b.dataset.v; renderModal(); break;
    case 'save-stage': {
      if (S.savingAction) break;
      const s = { ...f, id: f.id || rid(16), updatedBy: myName(), updatedAt: Date.now(), createdBy: f.createdBy || myName(), createdAt: f.createdAt || Date.now(), createdById: f.createdById || me(), updatedById: me() };
      ['km', 'odoStart', 'odoEnd'].forEach((k) => { s[k] = s[k] ? Number(String(s[k]).replace(/\D/g, '')) || '' : ''; });
      const oldS = f.id ? S.stages.find((x) => x.id === f.id) : null;
      const toSaveS = withHistory(oldS, s, stageFields);
      if (!toSaveS) { S.modal = null; S.form = null; renderModal(); break; } // nessuna modifica: non salvo
      S.savingAction = 'save-stage';
      S.db.saveItem(S.tripId, 'stages', toSaveS);
      S.savingAction = '';
      S.form = { title: '✅ Tappa salvata', msg: stageMsg(toSaveS, !!f.id) }; S.modal = 'share'; renderModal(); break;
    }
    case 'del-stage': {
      const stage = S.stages.find((x) => x.id === f.id);
      const linked = stageGpx(f.id);
      if (stage && confirm(linked.length ? `Spostare nel cestino condiviso la tappa e i suoi ${linked.length} GPX? Si potranno ripristinare insieme.` : 'Spostare la tappa nel cestino condiviso? Si potrà ripristinare.')) {
        moveToTrash([
          { collection: 'stages', item: stage },
          ...linked.map((g) => ({ collection: 'gpx', item: g })),
        ]);
        S.modal = null; S.form = null; renderModal();
      }
      break;
    }
    case 'maps': {
      const s = S.stages.find((x) => x.id === id);
      const u = new URL('https://www.google.com/maps/dir/');
      u.searchParams.set('api', '1'); u.searchParams.set('origin', s.from); u.searchParams.set('destination', s.to);
      const via = (s.via || '').split(/[;|]/).map((x) => x.trim()).filter(Boolean);
      if (via.length) u.searchParams.set('waypoints', via.join('|'));
      u.searchParams.set('travelmode', 'driving');
      window.open(u.toString(), '_blank'); break;
    }

    // viaggio
    case 'share': {
      const link = `${location.origin}${location.pathname}?t=${S.tripId}`;
      if (navigator.share) navigator.share({ title: S.trip.name, text: `Entra nel viaggio "${S.trip.name}":`, url: link }).catch(() => {});
      else { navigator.clipboard?.writeText(link); alert('Link copiato'); }
      break;
    }
    case 'copy': navigator.clipboard?.writeText(`${location.origin}${location.pathname}?t=${S.tripId}`).then(() => alert('Link copiato')); break;
    case 'i-am': {
      const lt = local.trips.find((x) => x.id === S.tripId);
      lt.me = id; lt.meName = nameOf(id); saveLocal(); S.presenceDone = false; markPresence(); render(); break;
    }
    case 'add-member': {
      const n = prompt('Nome del nuovo partecipante');
      if (n && n.trim()) S.db.updateTrip(S.tripId, { members: [...members(), { id: rid(6), name: n.trim() }] });
      break;
    }
    case 'export-json': exportBackup(); break;
    case 'export-stages': exportStages(); break;
    case 'import-stages': chooseStageImportFile(); break;
    case 'apply-import-stages': applyImportStages(); break;
    case 'forget':
      local.trips = local.trips.filter((x) => x.id !== S.tripId);
      S.unsub.forEach((x) => x()); S.unsub = []; local.current = null; saveLocal();
      S.view = 'home'; S.modal = null; S.form = null; watchHome(); render(); break;
    case 'ask-del-trip': S.form = { confirm: '' }; S.modal = 'deltrip'; renderModal(); break;
    case 'del-trip': {
      if ((f.confirm || '').trim().toLowerCase() !== S.trip.name.trim().toLowerCase()) { $('#experr').textContent = 'Il nome non corrisponde.'; return; }
      const id = S.tripId;
      [['expenses', S.expenses], ['stages', S.stages], ['posts', S.posts], ['gpx', S.gpx], ['presence', S.presence], [TRASH_COLLECTION, S.trash]].forEach(([c, items]) => items.forEach((x) => S.db.deleteItem(id, c, x.id)));
      S.db.updateTrip(id, { deleted: true, deletedAt: Date.now() });
      local.trips = local.trips.filter((x) => x.id !== id);
      S.unsub.forEach((x) => x()); S.unsub = []; local.current = null; saveLocal();
      S.view = 'home'; S.modal = null; S.form = null; render(); break;
    }
    case 'post-send': {
      const text = S.postDraft.trim();
      if (!text) return;
      S.db.saveItem(S.tripId, 'posts', { id: rid(16), text, author: myName(), authorId: me(), createdAt: Date.now() });
      S.postDraft = ''; render();
      S.form = { title: '✅ Messaggio pubblicato', msg: `📌 ${myName()} ha scritto in bacheca\n👉 ${tripLink()}` }; S.modal = 'share'; renderModal(); break;
    }
    case 'post-del': {
      const post = S.posts.find((x) => x.id === id);
      if (post && confirm('Spostare il messaggio nel cestino condiviso? Si potrà ripristinare.')) moveToTrash([{ collection: 'posts', item: post }]);
      break;
    }
    case 'gpx-menu': S.form = { id, n: b.dataset.n }; S.modal = 'gpxmenu'; renderModal(); break;
    case 'gpx-dl': { const g = S.gpx.find((x) => x.id === id); download(`${g.name}.gpx`, g.text, 'application/gpx+xml'); break; }
    case 'gpx-del': {
      const gpx = S.gpx.find((x) => x.id === id);
      if (gpx && confirm('Spostare il file GPX nel cestino condiviso per tutti? Si potrà ripristinare.')) {
        moveToTrash([{ collection: 'gpx', item: gpx }]);
        if (S.modal === 'gpxmenu') { S.modal = null; S.form = null; renderModal(); }
      }
      break;
    }
    case 'wa-send': waOpen(f.msg); break;
    case 'wa-update': waOpen(updateMsg()); S.justUpdated = false; render(); break;
    case 'hide-updated': S.justUpdated = false; render(); break;
    case 'badge-yes': local.badgeAsked = true; saveLocal(); try { await Notification.requestPermission(); } catch { /* niente */ } updateIconBadge(); render(); break;
    case 'badge-no': local.badgeAsked = true; saveLocal(); render(); break;
    case 'install':
      if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); }
      break;
    case 'hide-install': local.hideInstall = true; saveLocal(); render(); break;
    case 'copy-invite': {
      const link = `${location.origin}${location.pathname}?t=${S.joinCode}`;
      navigator.clipboard?.writeText(link).then(() => { b.textContent = '✅ Invito copiato'; }, () => { b.textContent = 'Copia non riuscita: tienilo nel messaggio'; });
      break;
    }
    case 'paste-invite': {
      let txt = '';
      try { txt = await navigator.clipboard.readText(); } catch { txt = ''; }
      S.view = 'join'; S.joinTrip = null; S.msg = '';
      if (/[?&]t=[A-Za-z0-9]{16,}/.test(txt) || /^[A-Za-z0-9]{16,}$/.test(txt.trim())) { S.joinCode = txt.trim(); lookupTrip(); }
      else { S.joinCode = ''; S.msg = txt ? 'Negli appunti non c\'è un invito. Copia il link che ti hanno mandato e riprova, oppure incollalo qui sotto.' : ''; render(); }
      break;
    }
    case 'map-open': openMapFull(); break;
    case 'map-close': closeMapFull(false); break;
    case 'ins-toggle': local.insOpen = !local.insOpen; saveLocal(); render(); break;
    case 'ins-done': {
      const k = b.dataset.k, cur = !!S.trip?.ins?.[k]?.[me()];
      S.db.updateTrip(S.tripId, { ins: { [k]: { [me()]: !cur } } });
      break;
    }
    case 'cover': {
      // Nei viaggi in Marocco il vecchio valore "deserto" mostra la nuova copertina;
      // questo valore distinto permette comunque di scegliere il disegno del deserto.
      const cover = b.dataset.k === 'deserto' && isMoroccoTrip() ? 'deserto-vero' : b.dataset.k;
      S.db.updateTrip(S.tripId, { cover });
      break;
    }
    case 'conv': S.modal = 'conv'; S.form = {}; S.rateMsg = ''; renderModal(); setTimeout(() => $('[data-cv=mad]')?.focus(), 50); fetchRate(10); break;
    case 'export-csv': download(`${S.trip.name}-spese.csv`, expensesCsv(), 'text/csv'); break;
    default: break;
  }
}

async function lookupTrip() {
  let code = (S.joinCode || '').trim();
  const m = code.match(/[?&]t=([A-Za-z0-9]+)/);
  if (m) code = m[1];
  S.joinCode = code; S.msg = '';
  if (code.length < 16) { S.msg = 'Codice non valido.'; render(); return; }
  try {
    const t = await S.db.getTrip(code);
    if (!t) S.msg = 'Viaggio non trovato. Controlla il codice.';
    else S.joinTrip = t;
  } catch (e) {
    S.msg = 'Non riesco a collegarmi. Serve internet per entrare la prima volta.';
  }
  render();
}

// Importazione delle modifiche alle tappe preparate da Muse. Il file viene
// validato per intero e mostrato in anteprima: niente cambia finché l'utente
// non conferma nella schermata di riepilogo.
const STAGE_IMPORT_FIELDS = new Set(['stato', 'data', 'partenza', 'passandoDa', 'arrivo', 'oraPartenza', 'oraArrivo', 'km', 'contakmInizio', 'contakmFine', 'doveSiDorme', 'note']);
const STAGE_TARGET_FIELDS = new Set(['numero', 'data', 'partenza', 'passandoDa', 'arrivo', 'km', 'note']);

function stageImportFail(message) {
  S.msg = '';
  S.tab = 'tappe';
  S.form = { message };
  S.modal = 'importerror';
  render();
  renderModal();
}

function modalImportError() {
  return `<div class="sheet small-sheet"><main class="pad">
    <h2>⚠️ Importazione non riuscita</h2>
    <div class="card small">${esc(S.form?.message || 'Non riesco a leggere il file delle modifiche.')}</div>
    <p class="muted small">Non è stato cambiato niente.</p>
    <button class="btn ghost" data-a="close">OK</button>
  </main></div>`;
}

// Il selettore viene creato fuori dalla pagina delle tappe: così un
// aggiornamento in tempo reale mentre Android mostra i file non può
// sostituire l'input e far perdere la selezione.
function chooseStageImportFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json,text/json';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.remove();
    if (file) importStagesPreview(file);
  }, { once: true });
  document.body.appendChild(input);
  input.click();
}

function normalizeStageImportValues(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Una modifica non contiene i valori della tappa.');
  const unknown = Object.keys(raw).filter((k) => !STAGE_IMPORT_FIELDS.has(k));
  if (unknown.length) throw new Error(`Campo non riconosciuto nelle modifiche: ${unknown[0]}.`);
  const text = (v, label, max) => {
    if (v === undefined) return undefined;
    const s = String(v ?? '').trim();
    if (s.length > max) throw new Error(`${label} è troppo lungo.`);
    return s;
  };
  const date = text(raw.data, 'La data', 10);
  if (date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
    if (!d || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw new Error(`Data non valida: ${date}.`);
  }
  const time = (v, label) => {
    const s = text(v, label, 5);
    if (s && !/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new Error(`${label} non valida: ${s}.`);
    return s;
  };
  const number = (v, label, max) => {
    if (v === undefined) return undefined;
    if (v === null || v === '') return '';
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`${label} non valido.`);
    return Math.round(n);
  };
  let status;
  if (raw.stato !== undefined) {
    status = String(raw.stato).trim().toLowerCase();
    if (!['prevista', 'fatta'].includes(status)) throw new Error('Lo stato deve essere “prevista” oppure “fatta”.');
  }
  let sleep;
  if (raw.doveSiDorme !== undefined) {
    const wanted = String(raw.doveSiDorme ?? '').trim().toLowerCase().replace(/^\S+\s+/, '');
    const found = SLEEP.find(([k, label]) => k === wanted || label.toLowerCase().replace(/^\S+\s+/, '') === wanted || (!wanted && !k));
    if (!found) throw new Error(`Tipo di pernottamento non riconosciuto: ${raw.doveSiDorme}.`);
    sleep = found[0];
  }
  const out = {
    status,
    date,
    from: text(raw.partenza, 'La partenza', 120),
    via: text(raw.passandoDa, 'Il passaggio', 200),
    to: text(raw.arrivo, 'L’arrivo', 120),
    depTime: time(raw.oraPartenza, 'L’ora di partenza'),
    arrTime: time(raw.oraArrivo, 'L’ora di arrivo'),
    km: number(raw.km, 'I chilometri', 10000),
    odoStart: number(raw.contakmInizio, 'Il contakm iniziale', 9999999),
    odoEnd: number(raw.contakmFine, 'Il contakm finale', 9999999),
    sleep,
    notes: text(raw.note, 'Le note', 2000),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

function findStageImportTarget(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Manca l’indicazione della tappa da modificare o eliminare.');
  const unknown = Object.keys(raw).filter((k) => !STAGE_TARGET_FIELDS.has(k));
  if (unknown.length) throw new Error(`Campo non riconosciuto per individuare la tappa: ${unknown[0]}.`);
  const hasRoute = raw.data && raw.partenza && raw.arrivo;
  if (raw.numero === undefined && !hasRoute) throw new Error('Per individuare una tappa servono il numero oppure data, partenza e arrivo.');
  const norm = (v) => String(v ?? '').trim().toLocaleLowerCase('it-IT');
  const matches = sortedStages().map((stage, numero) => ({ stage, numero })).filter(({ stage, numero }) => {
    if (raw.numero !== undefined && Number(raw.numero) !== numero) return false;
    if (raw.data !== undefined && norm(raw.data) !== norm(stage.date)) return false;
    if (raw.partenza !== undefined && norm(raw.partenza) !== norm(stage.from)) return false;
    if (raw.passandoDa !== undefined && norm(raw.passandoDa) !== norm(stage.via)) return false;
    if (raw.arrivo !== undefined && norm(raw.arrivo) !== norm(stage.to)) return false;
    if (raw.km !== undefined && Number(raw.km) !== stageKm(stage)) return false;
    if (raw.note !== undefined && norm(raw.note) !== norm(stage.notes)) return false;
    return true;
  });
  if (!matches.length) throw new Error('Una tappa indicata nel file non corrisponde più al percorso attuale. Esporta di nuovo le tappe e fai preparare un file aggiornato.');
  if (matches.length > 1) throw new Error('Una tappa indicata nel file corrisponde a più tappe: servono data, partenza e arrivo più precisi.');
  return matches[0];
}

function normalizeStageImportGpx(raw, numero) {
  if (raw === undefined) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`I GPX della tappa ${numero} non sono validi.`);
  if (String(raw.azione || '').trim().toLowerCase() !== 'sostituisci') throw new Error(`Per i GPX della tappa ${numero} è supportata solo la sostituzione.`);
  if (!Array.isArray(raw.file) || !raw.file.length || raw.file.length > 3) throw new Error(`La tappa ${numero} deve contenere da 1 a 3 file GPX.`);
  const files = raw.file.map((entry, index) => {
    const name = String(entry?.nome || '').trim().replace(/\.gpx$/i, '');
    const text = String(entry?.testo || '');
    if (!name || name.length > 120) throw new Error(`Nome GPX non valido nella tappa ${numero}.`);
    if (!text || text.length > 900000) throw new Error(`Il GPX “${name}” è vuoto o troppo grande.`);
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (!/<gpx[\s>]/i.test(text) || doc.querySelector('parsererror')) throw new Error(`Il file “${name}” non è un GPX valido.`);
    const pts = [...doc.querySelectorAll('trkpt, rtept')]
      .map((n) => [parseFloat(n.getAttribute('lat')), parseFloat(n.getAttribute('lon'))])
      .filter((p) => p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);
    if (pts.length < 2) throw new Error(`Il GPX “${name}” non contiene una traccia valida.`);
    let km = 0;
    for (let i = 1; i < pts.length; i++) km += hav(pts[i - 1], pts[i]);
    return { name, text, km: Math.round(km), points: pts.length, wpts: doc.querySelectorAll('wpt').length, simplified: false, order: index };
  });
  return { files };
}

async function importStagesPreview(file) {
  S.msg = '';
  try {
    if (file.size > 8 * 1024 * 1024) throw new Error('Il file delle modifiche è troppo grande.');
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('Questo file non è un JSON valido.'); }
    const validV1 = data?.tipoImportazione === 'modifiche-tappe' && data?.versione === 1;
    const validV2 = data?.tipoImportazione === 'modifiche-tappe-e-gpx' && data?.versione === 2;
    if (!data || data.app !== 'viaggi-moto' || (!validV1 && !validV2) || !Array.isArray(data.modifiche)) {
      throw new Error('Questo non è un file di modifiche tappe preparato per questa app.');
    }
    if (!data.modifiche.length || data.modifiche.length > 100) throw new Error('Il file deve contenere da 1 a 100 modifiche.');
    const usedTargets = new Set();
    const ops = data.modifiche.map((raw, index) => {
      const type = String(raw?.operazione || '').trim().toLowerCase();
      if (!['aggiungi', 'modifica', 'elimina'].includes(type)) throw new Error(`Operazione ${index + 1} non riconosciuta.`);
      if (type === 'aggiungi') {
        const values = normalizeStageImportValues(raw.valori);
        if (!values.date || !values.from || !values.to) throw new Error(`La nuova tappa ${index + 1} deve avere data, partenza e arrivo.`);
        const item = { status: 'prevista', sleep: '', notes: '', ...values };
        return { type, item, gpx: normalizeStageImportGpx(raw.gpx, index + 1), oldGpxCount: 0, changes: stageFields(item).filter(([, v]) => v) };
      }
      const { stage: old, numero } = findStageImportTarget(raw.tappa);
      if (usedTargets.has(old.id)) throw new Error(`La tappa ${numero} compare più volte nel file.`);
      usedTargets.add(old.id);
      if (type === 'elimina') {
        if (raw.gpx !== undefined) throw new Error(`La tappa ${numero} da eliminare non può contenere nuovi GPX.`);
        return { type, old, numero, gpxCount: stageGpx(old.id).length, changes: stageFields(old).filter(([, v]) => v) };
      }
      const values = normalizeStageImportValues(raw.valori || {});
      const item = { ...old, ...values };
      if (!item.date || !item.from || !item.to) throw new Error(`La tappa ${numero} deve mantenere data, partenza e arrivo.`);
      const changes = diffFields(stageFields(old), stageFields(item));
      const gpx = normalizeStageImportGpx(raw.gpx, numero);
      if (!changes.length && !gpx) throw new Error(`La modifica della tappa ${numero} non cambia nessun campo e non contiene GPX.`);
      return { type, old, numero, item, changes, gpx, oldGpxCount: stageGpx(old.id).length };
    });
    const gpxTotal = ops.reduce((sum, op) => sum + (op.gpx?.files.length || 0), 0);
    if (gpxTotal > 30) throw new Error('Il file contiene troppi GPX.');
    S.form = { descrizione: String(data.descrizione || '').trim().slice(0, 500), ops, gpxTotal };
    S.modal = 'importstages';
    renderModal();
  } catch (e) {
    stageImportFail(e.message || 'Non riesco a leggere il file delle modifiche.');
  }
}

function modalImportStages() {
  const ops = S.form?.ops || [];
  const title = (op) => op.type === 'aggiungi'
    ? `➕ Aggiungi: ${esc(op.item.from)} → ${esc(op.item.to)}`
    : op.type === 'elimina'
      ? `🗑️ Sposta nel cestino tappa ${op.numero}: ${esc(op.old.from || '?')} → ${esc(op.old.to || '?')}`
      : `✏️ Modifica tappa ${op.numero}: ${esc(op.old.from || '?')} → ${esc(op.old.to || '?')}`;
  const rows = ops.map((op) => `<div class="card hist"><b>${title(op)}</b>
    ${op.type === 'modifica'
      ? op.changes.map((c) => `<div class="small">${esc(c.f)}: <span class="muted"><s>${esc(c.from || '—')}</s></span> → <b>${esc(c.to || '—')}</b></div>`).join('')
      : op.changes.map(([f, v]) => `<div class="small">${esc(f)}: <b>${esc(v)}</b></div>`).join('')}
    ${op.gpx ? `<div class="small">🗺️ GPX: sostituisci ${op.oldGpxCount || 0} file esistenti con ${op.gpx.files.map((g) => `<b>${esc(g.name)}</b> (${g.km} km)`).join(', ')}. I vecchi andranno nel cestino condiviso.</div>` : ''}
    ${op.type === 'elimina' ? `<p class="small muted">La tappa andrà nel cestino condiviso e si potrà ripristinare.${op.gpxCount ? ` I ${op.gpxCount} file GPX collegati resteranno tra gli altri file GPX e si ricollegheranno se la tappa viene ripristinata.` : ''}</p>` : ''}
  </div>`).join('');
  return `<div class="sheet">
    <header class="top"><button class="back" data-a="close">✕</button><h1>Modifiche tappe</h1></header>
    <main class="pad">
      <p><b>Controlla bene:</b> finora non è stato cambiato niente.</p>
      ${S.form?.descrizione ? `<p class="muted">${esc(S.form.descrizione)}</p>` : ''}
      ${rows}
      <button class="btn" data-a="apply-import-stages">✅ Applica ${ops.length === 1 ? 'la modifica' : `le ${ops.length} modifiche`}</button>
      <button class="btn ghost" data-a="close">Annulla</button>
      <p class="muted small">Dopo la conferma, le modifiche verranno sincronizzate anche con gli altri partecipanti.</p>
    </main></div>`;
}

function applyImportStages() {
  const ops = S.form?.ops || [];
  const gpxTotal = S.form?.gpxTotal || 0;
  if (!ops.length || S.savingAction) return;
  S.savingAction = 'apply-import-stages';
  S.modal = null;
  S.form = null;
  ops.forEach((op) => {
    if (op.type === 'elimina') {
      moveToTrash([{ collection: 'stages', item: op.old }], 'Importazione modifiche tappe', false);
      return;
    }
    const now = Date.now();
    const item = op.type === 'aggiungi'
      ? { ...op.item, id: rid(16), createdAt: now, createdBy: myName(), createdById: me(), updatedAt: now, updatedBy: myName(), updatedById: me() }
      : { ...op.item, updatedAt: now, updatedBy: myName(), updatedById: me() };
    const toSave = op.type === 'modifica' ? withHistory(op.old, item, stageFields) : item;
    if (toSave) S.db.saveItem(S.tripId, 'stages', toSave);
    if (op.gpx) {
      const replaced = stageGpx(item.id);
      if (replaced.length) moveToTrash(replaced.map((g) => ({ collection: 'gpx', item: g })), 'GPX sostituiti da importazione', false);
      op.gpx.files.forEach((g, index) => S.db.saveItem(S.tripId, 'gpx', {
        id: rid(16), name: g.name, text: g.text, km: g.km, points: g.points, wpts: g.wpts, simplified: g.simplified,
        uploadedBy: myName(), uploadedById: me(), createdAt: now + index, stageId: item.id,
      }));
    }
  });
  S.form = {
    title: '✅ Modifiche tappe applicate',
    msg: `🧭 ${myName()} ha aggiornato il percorso (${ops.length === 1 ? '1 modifica' : `${ops.length} modifiche`}${gpxTotal ? `, ${gpxTotal} GPX` : ''})\n👉 ${tripLink()}`,
  };
  S.savingAction = '';
  S.modal = 'share';
  renderModal();
}

// Esportazione leggera per organizzare il percorso con Muse: sole tappe e
// metadati GPX. Non contiene spese, partecipanti, link o codice del viaggio.
function exportStages() {
  const cleanText = (v) => String(v ?? '').trim();
  const gpxSummary = (g) => {
    const pts = gpxCoords(g);
    const coord = (p) => (p ? { lat: Number(p[0].toFixed(6)), lon: Number(p[1].toFixed(6)) } : null);
    return {
      nome: cleanText(g.name),
      km: Number(g.km) || 0,
      punti: Number(g.points) || pts.length,
      waypoint: Number(g.wpts) || 0,
      alleggerito: !!g.simplified,
      inizio: coord(pts[0]),
      fine: coord(pts[pts.length - 1]),
      limiti: pts.length ? {
        latMin: Math.min(...pts.map((p) => p[0])),
        latMax: Math.max(...pts.map((p) => p[0])),
        lonMin: Math.min(...pts.map((p) => p[1])),
        lonMax: Math.max(...pts.map((p) => p[1])),
      } : null,
    };
  };
  const stages = sortedStages();
  const data = {
    app: 'viaggi-moto',
    tipoEsportazione: 'sole-tappe',
    versione: 1,
    esportatoIl: new Date().toISOString(),
    viaggio: {
      nome: cleanText(S.trip?.name),
      dataPartenza: S.trip?.startDate || '',
      oraPartenza: S.trip?.startTime || '',
    },
    riepilogo: {
      numeroTappe: stages.length,
      kmTappeFatte: stages.filter((s) => s.status !== 'prevista').reduce((sum, s) => sum + stageKm(s), 0),
      kmTappePreviste: stages.filter((s) => s.status === 'prevista').reduce((sum, s) => sum + stageKm(s), 0),
    },
    tappe: stages.map((s, numero) => ({
      numero,
      stato: s.status === 'prevista' ? 'prevista' : 'fatta',
      data: s.date || '',
      partenza: cleanText(s.from),
      passandoDa: cleanText(s.via),
      arrivo: cleanText(s.to),
      oraPartenza: s.depTime || '',
      oraArrivo: s.arrTime || '',
      km: stageKm(s),
      contakmInizio: Number(s.odoStart) || null,
      contakmFine: Number(s.odoEnd) || null,
      doveSiDorme: s.sleep ? sleepLabel(s.sleep).replace(/^\S+\s+/, '') : '',
      note: cleanText(s.notes),
      gpx: stageGpx(s.id).map(gpxSummary),
    })),
    gpxNonCollegati: S.gpx
      .filter((g) => !g.stageId || !S.stages.some((s) => s.id === g.stageId))
      .map(gpxSummary),
  };
  const safeName = cleanText(S.trip?.name).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-') || 'viaggio';
  download(`${safeName}-tappe.json`, JSON.stringify(data, null, 2), 'application/json');
}

function exportBackup() {
  const data = {
    app: 'viaggi-moto', version: 1, savedAt: new Date().toISOString(), tripId: S.tripId,
    trip: S.trip, expenses: S.expenses, stages: S.stages, posts: S.posts, gpx: S.gpx, trash: S.trash,
  };
  const clean = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === '_pending' ? undefined : v)));
  download(`${S.trip.name}-backup.json`, JSON.stringify(clean(data), null, 1), 'application/json');
}

async function restoreBackup(file) {
  S.msg = '';
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (!data || !data.trip || !Array.isArray(data.expenses)) { S.msg = 'Questo file non è un backup dell\'app.'; render(); return; }
  // Se il viaggio originale esiste ancora (e non è eliminato), ne facciamo una copia con un codice nuovo.
  let id = data.tripId, name = data.trip.name;
  let existing = null;
  if (id) { try { existing = await S.db.getTrip(id); } catch { existing = { unknown: true }; } }
  if (!id || (existing && !existing.deleted)) { id = rid(20); if (existing) name = `${name} (copia)`; }
  const { deleted, deletedAt, ...trip } = data.trip;
  await S.db.createTrip(id, { ...trip, name, deleted: false, restoredAt: Date.now() });
  ['expenses', 'stages', 'posts', 'gpx', TRASH_COLLECTION].forEach((c) => (Array.isArray(data[c]) ? data[c] : []).forEach((x) => { if (x?.id) S.db.saveItem(id, c, x); }));
  S.joinCode = id; S.joinTrip = { ...trip, name }; S.view = 'join'; render();
}

function expensesCsv() {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Data', 'Tipo', 'Descrizione', 'Categoria', 'Valuta', 'Totale', 'Totale €', 'Pagato da', ...members().map((m) => `Saldo ${m.name} €`)];
  const rows = [...S.expenses].sort(sortExp).reverse().map((e) => {
    const eff = expenseEffect(e, rate());
    return [e.date, e.kind, e.description || '', catOf(e.category)[2], e.currency, (e.total / 100).toFixed(2).replace('.', ','),
      (eff.totalEur / 100).toFixed(2).replace('.', ','), nameOf(e.payer), ...members().map((m) => ((eff.net[m.id] || 0) / 100).toFixed(2).replace('.', ','))].map(q).join(';');
  });
  return `﻿${[head.map(q).join(';'), ...rows].join('\n')}`;
}

async function download(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
