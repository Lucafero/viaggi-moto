import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  value: null,
  getItem() { return this.value; },
  setItem(_key, value) { this.value = value; },
};

const { db } = await import('../src/db-mock.js');
const { makeTrashRecord } = await import('../src/features.js');

test('batch mock: spostamento nel cestino e ripristino con stesso ID', async () => {
  await db.createTrip('demo', { name: 'Demo', members: [] });
  const item = { id: 'exp1', description: 'Benzina', total: 3000 };
  db.saveItem('demo', 'expenses', item);
  const record = makeTrashRecord('expenses', item, { groupId: 'g1', deletedBy: 'Luca' });
  db.batch('demo', [
    { type: 'set', collection: 'trash', id: record.id, item: record },
    { type: 'delete', collection: 'expenses', id: item.id },
  ]);

  let expenses; let trash;
  db.watchColl('demo', 'expenses', (items) => { expenses = items; });
  db.watchColl('demo', 'trash', (items) => { trash = items; });
  assert.deepEqual(expenses, []);
  assert.equal(trash[0].originalId, 'exp1');

  db.batch('demo', [
    { type: 'set', collection: 'expenses', id: trash[0].item.id, item: trash[0].item },
    { type: 'delete', collection: 'trash', id: trash[0].id },
  ]);
  assert.equal(expenses[0].id, 'exp1');
  assert.deepEqual(trash, []);
});
