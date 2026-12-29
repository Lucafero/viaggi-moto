import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CHANGELOG, LATEST_CHANGELOG_ID, compareChangelogIds,
  decideChangelog, isSafeToShowChangelog,
} from '../src/changelog.js';

const entry = (id) => ({ id, dateLabel: id, items: [{ icon: '✨', title: id, text: id }] });
const fakeEntries = ['2027-01-10', '2027-01-03', '2026-12-29', '2026-12-20'].map(entry);

test('confronto versioni elenco: date e voci multiple lo stesso giorno', () => {
  assert.equal(compareChangelogIds('2026-12-29', '2026-12-29'), 0);
  assert.equal(compareChangelogIds('2026-12-28', '2026-12-29'), -1);
  assert.equal(compareChangelogIds('2027-01-01', '2026-12-29'), 1);
  assert.equal(compareChangelogIds('2026-12-29.4', '2026-12-29'), 1);
  assert.equal(compareChangelogIds('2026-12-29', '2026-12-29.4'), -1);
  assert.equal(compareChangelogIds(undefined, '2026-12-29'), null);
  assert.equal(compareChangelogIds('vecchia', '2026-12-29'), null);
});

test('aggiornamento: mostra solo le voci non viste, una sola volta', () => {
  const d = decideChangelog({ seen: '2026-12-29', hasExistingInstall: true, entries: fakeEntries });
  assert.equal(d.action, 'show');
  assert.deepEqual(d.entries.map((e) => e.id), ['2027-01-10', '2027-01-03']);
  // Dopo la chiusura viene salvata l'ultima voce: alla riapertura non ricompare.
  const again = decideChangelog({ seen: d.latest, hasExistingInstall: true, entries: fakeEntries });
  assert.equal(again.action, 'none');
  assert.deepEqual(again.entries, []);
});

test('chi salta molti aggiornamenti: al massimo 3 voci automatiche', () => {
  const d = decideChangelog({ seen: '2026-12-01', hasExistingInstall: true, entries: fakeEntries });
  assert.equal(d.action, 'show');
  assert.deepEqual(d.entries.map((e) => e.id), ['2027-01-10', '2027-01-03', '2026-12-29']);
  assert.equal(d.truncated, true);
});

test('prima transizione: app già usata, schermata mai esistita, solo ultima voce', () => {
  for (const seen of [undefined, '', 'non-valida']) {
    const d = decideChangelog({ seen, hasExistingInstall: true, entries: fakeEntries });
    assert.equal(d.action, 'show');
    assert.deepEqual(d.entries.map((e) => e.id), ['2027-01-10']);
    assert.equal(d.truncated, false);
  }
});

test('prima installazione/nuovo partecipante: segna vista senza mostrare storico', () => {
  const d = decideChangelog({ seen: undefined, hasExistingInstall: false, entries: fakeEntries });
  assert.equal(d.action, 'mark-seen');
  assert.equal(d.latest, '2027-01-10');
  assert.deepEqual(d.entries, []);
});

test('versione vista più recente dell\'elenco: niente schermata', () => {
  assert.equal(decideChangelog({ seen: '2027-02-01', hasExistingInstall: true, entries: fakeEntries }).action, 'none');
});

test('rimando: mai con modale aperto, in modifica/import o fuori da home/viaggio', () => {
  assert.equal(isSafeToShowChangelog({ view: 'trip' }), true);
  assert.equal(isSafeToShowChangelog({ view: 'home' }), true);
  assert.equal(isSafeToShowChangelog({ view: 'trip', modal: 'expense' }), false);
  assert.equal(isSafeToShowChangelog({ view: 'trip', modal: 'importstages' }), false);
  assert.equal(isSafeToShowChangelog({ view: 'trip', editing: true }), false);
  assert.equal(isSafeToShowChangelog({ view: 'trip', importing: true }), false);
  assert.equal(isSafeToShowChangelog({ view: 'trip', saving: true }), false);
  assert.equal(isSafeToShowChangelog({ view: 'trip', mapFullOpen: true }), false);
  assert.equal(isSafeToShowChangelog({ view: 'trip', toastOpen: true }), false);
  assert.equal(isSafeToShowChangelog({ view: 'join' }), false);
  assert.equal(isSafeToShowChangelog({ view: 'create' }), false);
});

test('voce corrente 29 dicembre 2026 completa e in ordine', () => {
  assert.equal(LATEST_CHANGELOG_ID, '2026-12-29.4');
  assert.equal(CHANGELOG[0].dateLabel, '29 dicembre 2026');
  const text = CHANGELOG.flatMap((e) => e.items).map((i) => `${i.title} ${i.text}`).join(' ');
  for (const word of ['Cestino condiviso', 'Annulla', 'rimborsi', 'tappe', 'GPX', 'messaggi',
    'Ricerca e filtri', 'totale delle spese filtrate', 'Duplica spesa', 'Maps più grandi',
    'Sincronizzazione più chiara', 'Link cliccabili', 'Park4Night', 'Barra inferiore sempre visibile']) {
    assert.ok(text.includes(word), `manca: ${word}`);
  }
  const ids = CHANGELOG.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (let i = 1; i < ids.length; i++) assert.equal(compareChangelogIds(ids[i - 1], ids[i]), 1);
});

test('integrazione app: titolo chiaro, rileggi in Dati, contatori partecipanti intatti', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('✨ Novità dell\'aggiornamento dell\'app'));
  assert.ok(app.includes('data-a="open-changelog"'));
  assert.ok(app.includes('elenco versioni'));
  assert.ok(app.includes('attività aggiunte o modificate dagli altri partecipanti'));
  assert.ok(app.includes('local.changelogSeen'));
  assert.ok(app.includes('changelog: modalChangelog'));
  // Il meccanismo dei contatori attività (novità degli altri) resta separato.
  assert.ok(app.includes('function novelties('));
  assert.ok(app.includes('local.known'));
});
