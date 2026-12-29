import test from 'node:test';
import assert from 'node:assert/strict';
import { balances } from '../src/calc.js';
import {
  makeTrashRecord, groupTrash, restorePlan, filterExpenses,
  duplicateExpenseData, syncLabel, trashIdFor,
} from '../src/features.js';

const members = [{ id: 'luca', name: 'Luca' }, { id: 'marco', name: 'Marco' }, { id: 'denny', name: 'Denny' }];
const expense = {
  id: 'exp1', kind: 'spesa', description: 'Benzina a Fès', category: 'benzina',
  date: '2027-10-07', currency: 'EUR', total: 3000, payer: 'luca',
  lines: [{ amount: 3000, users: ['luca', 'marco', 'denny'] }],
  createdAt: 1, createdBy: 'Luca', updatedAt: 2, updatedBy: 'Marco',
  history: [{ by: 'Marco', at: 2, changes: [] }],
};

test('cestino: record deterministico, campi e relazioni conservati', () => {
  const stage = { id: 'st1', from: 'Fès', to: 'Merzouga', date: '2027-10-07', _pending: true };
  const gpx = { id: 'g1', stageId: 'st1', name: 'traccia', text: '<gpx/>' };
  const meta = { groupId: 'grp1', deletedAt: 123, deletedBy: 'Luca', deletedById: 'luca' };
  const records = [makeTrashRecord('stages', stage, meta), makeTrashRecord('gpx', gpx, meta)];
  assert.equal(records[0].id, trashIdFor('stages', 'st1'));
  assert.equal(records[0].item._pending, undefined);
  assert.equal(records[1].item.stageId, 'st1');
  const groups = groupTrash(records);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].records.map((r) => r.originalCollection), ['stages', 'gpx']);
  const plan = restorePlan(groups[0].records, { stages: [], gpx: [] });
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.items.map((x) => x.item.id), ['st1', 'g1']);
});

test('cestino: conflitto impedisce ripristino parziale e sovrascrittura', () => {
  const records = [
    makeTrashRecord('stages', { id: 'st1', from: 'A', to: 'B' }, { groupId: 'g' }),
    makeTrashRecord('gpx', { id: 'g1', stageId: 'st1', name: 'x' }, { groupId: 'g' }),
  ];
  const plan = restorePlan(records, { stages: [{ id: 'st1', from: 'Nuova', to: 'C' }], gpx: [] });
  assert.equal(plan.ok, false);
  assert.equal(plan.conflicts.length, 1);
  assert.equal(plan.conflicts[0].originalId, 'st1');
});

test('cestino: spesa rimossa dalle attive non entra nei saldi', () => {
  const active = [expense, { ...expense, id: 'exp2', total: 6000, payer: 'marco', lines: [{ amount: 6000, users: ['luca', 'marco', 'denny'] }] }];
  const before = balances(active, members, 10.8);
  const afterTrash = balances(active.filter((e) => e.id !== 'exp1'), members, 10.8);
  assert.notDeepEqual(afterTrash, before);
  assert.equal(afterTrash.luca.net, -2000);
  assert.equal(afterTrash.marco.net, 4000);
});

test('ricerca e filtri spese: testo, categoria, pagatore, partecipante, mese e totali', () => {
  const expenses = [
    expense,
    { id: 'exp2', kind: 'spesa', description: 'Campeggio', category: 'dormire', date: '2027-10-08', currency: 'EUR', total: 4500, payer: 'marco', lines: [{ amount: 4500, users: ['luca', 'marco'] }] },
    { id: 'exp3', kind: 'rimborso', date: '2027-10-08', currency: 'EUR', total: 1000, payer: 'denny', lines: [{ amount: 1000, users: ['luca'] }] },
  ];
  const ctx = { memberName: (id) => members.find((m) => m.id === id)?.name || id, categoryLabel: (k) => k, rate: 10.8 };
  assert.deepEqual(filterExpenses(expenses, { q: 'benzina fes luca' }, ctx).items.map((e) => e.id), ['exp1']);
  assert.deepEqual(filterExpenses(expenses, { category: 'dormire', payer: 'marco', participant: 'luca', month: '2027-10' }, ctx).items.map((e) => e.id), ['exp2']);
  const all = filterExpenses(expenses, {}, ctx);
  assert.equal(all.active, false);
  assert.equal(all.expenseTotalEur, 7500);
  assert.equal(all.transferTotalEur, 1000);
  const transfers = filterExpenses(expenses, { category: 'rimborso' }, ctx);
  assert.equal(transfers.expenseTotalEur, 0);
  assert.equal(transfers.transferTotalEur, 1000);
});

test('duplica: copia non salvata senza ID/cronologia, data nuova e righe indipendenti', () => {
  const copy = duplicateExpenseData({ ...expense, currency: 'MAD', rate: 10.5, rateAt: 99 }, '2027-10-09');
  assert.equal(copy.id, undefined);
  assert.equal(copy.date, '2027-10-09');
  assert.equal(copy.createdAt, undefined);
  assert.equal(copy.history, undefined);
  assert.equal(copy.rate, undefined);
  copy.lines[0].users.pop();
  assert.deepEqual(expense.lines[0].users, ['luca', 'marco', 'denny']);
});

test('stato sync leggibile e senza stati inventati', () => {
  assert.equal(syncLabel({ online: false, pending: 2 }).text, 'Offline · salvato sul telefono · 2 da inviare');
  assert.equal(syncLabel({ online: false, pending: 0 }).text, 'Offline · dati sul telefono');
  assert.equal(syncLabel({ online: true, pending: 1 }).text, 'Invio 1 modifica…');
  assert.equal(syncLabel({ online: true, pending: 0 }).text, 'Sincronizzato');
  assert.match(syncLabel({ online: true, pending: 0, error: 'errore' }).text, /Errore/);
});
