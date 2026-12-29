import { toEur } from './calc.js';

// Logica pura per cestino condiviso, ricerca spese, duplicazione e stato sync.
// Il cestino è una raccolta separata: le versioni vecchie dell'app non vedono
// più l'elemento nelle raccolte attive (quindi non lo contano), mentre la
// versione nuova può ripristinarlo con lo stesso ID e gli stessi campi.
export const TRASH_COLLECTION = 'trash';

const cleanItem = (item) => {
  const { _pending, ...rest } = item || {};
  return JSON.parse(JSON.stringify(rest));
};

export const trashIdFor = (collection, id) => `${collection}_${id}`;

export function makeTrashRecord(collection, item, meta = {}) {
  const originalId = item?.id;
  return {
    id: trashIdFor(collection, originalId),
    originalCollection: collection,
    originalId,
    item: cleanItem(item),
    groupId: meta.groupId || trashIdFor(collection, originalId),
    deletedAt: meta.deletedAt || Date.now(),
    deletedBy: meta.deletedBy || '',
    deletedById: meta.deletedById || '',
    reason: meta.reason || '',
  };
}

const recordOrder = (r) => ({ stages: 0, expenses: 1, gpx: 2, posts: 3 }[r.originalCollection] ?? 9);

export function groupTrash(records = []) {
  const groups = new Map();
  [...records]
    .filter((r) => r && r.originalCollection && r.originalId && r.item)
    .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0) || recordOrder(a) - recordOrder(b))
    .forEach((r) => {
      const key = r.groupId || r.id;
      if (!groups.has(key)) groups.set(key, { groupId: key, deletedAt: r.deletedAt || 0, deletedBy: r.deletedBy || '', reason: r.reason || '', records: [] });
      const g = groups.get(key);
      g.records.push(r);
      g.deletedAt = Math.max(g.deletedAt, r.deletedAt || 0);
      if (!g.deletedBy && r.deletedBy) g.deletedBy = r.deletedBy;
      if (!g.reason && r.reason) g.reason = r.reason;
    });
  return [...groups.values()]
    .map((g) => ({ ...g, records: g.records.sort((a, b) => recordOrder(a) - recordOrder(b)) }))
    .sort((a, b) => b.deletedAt - a.deletedAt);
}

// Piano di ripristino tutto-o-niente: se un ID è ricomparso attivo, non
// sovrascriviamo niente e segnaliamo il conflitto.
export function restorePlan(records = [], activeByCollection = {}) {
  const conflicts = [];
  const items = [];
  const seen = new Set();
  for (const r of records) {
    const key = `${r.originalCollection}:${r.originalId}`;
    const active = activeByCollection[r.originalCollection] || [];
    if (seen.has(key) || active.some((x) => x.id === r.originalId)) conflicts.push(r);
    seen.add(key);
    items.push({ collection: r.originalCollection, item: { ...cleanItem(r.item), id: r.originalId } });
  }
  return { ok: conflicts.length === 0, conflicts, items, trashIds: records.map((r) => r.id) };
}

export const normalizeSearch = (v) => String(v ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('it-IT')
  .trim();

export function filterExpenses(expenses = [], filters = {}, context = {}) {
  const q = normalizeSearch(filters.q);
  const memberName = context.memberName || ((id) => id || '');
  const categoryLabel = context.categoryLabel || ((k) => k || '');
  const rate = context.rate;
  const filtered = expenses.filter((e) => {
    if (filters.category) {
      if (filters.category === 'rimborso') { if (e.kind !== 'rimborso') return false; }
      else if (e.kind === 'rimborso' || (e.category || 'altro') !== filters.category) return false;
    }
    if (filters.payer && e.payer !== filters.payer) return false;
    if (filters.participant && !(e.lines || []).some((l) => (l.users || []).includes(filters.participant))) return false;
    if (filters.month && !(e.date || '').startsWith(filters.month)) return false;
    if (!q) return true;
    const users = [...new Set((e.lines || []).flatMap((l) => l.users || []))];
    const haystack = normalizeSearch([
      e.description,
      categoryLabel(e.category),
      e.kind === 'rimborso' ? 'rimborso' : '',
      memberName(e.payer),
      ...users.map(memberName),
      e.date,
      e.currency,
      e.total != null ? String(e.total / 100).replace('.', ',') : '',
    ].join(' '));
    return q.split(/\s+/).every((word) => haystack.includes(word));
  });
  const eur = (e) => toEur(e.total || 0, e.currency, e.rate || rate);
  return {
    items: filtered,
    count: filtered.length,
    expenseTotalEur: filtered.filter((e) => e.kind !== 'rimborso').reduce((s, e) => s + eur(e), 0),
    transferTotalEur: filtered.filter((e) => e.kind === 'rimborso').reduce((s, e) => s + eur(e), 0),
    active: !!(q || filters.category || filters.payer || filters.participant || filters.month),
  };
}

// Copia non salvata: niente ID, cronologia o cambio congelato. L'ID nuovo
// nasce solo al Salva, così chiudere la scheda non crea doppioni.
export function duplicateExpenseData(item, date) {
  const copy = cleanItem(item);
  delete copy.id;
  delete copy.createdAt;
  delete copy.createdBy;
  delete copy.createdById;
  delete copy.updatedAt;
  delete copy.updatedBy;
  delete copy.updatedById;
  delete copy.history;
  delete copy.rate;
  delete copy.rateAt;
  return {
    ...copy,
    date,
    lines: (copy.lines || []).map((l) => ({ ...l, users: [...(l.users || [])] })),
  };
}

export function syncLabel({ online = true, pending = 0, error = '' } = {}) {
  if (error) return { kind: 'error', text: pending ? `Errore di sincronizzazione · ${pending} da inviare` : 'Errore di sincronizzazione' };
  if (!online) return { kind: 'off', text: pending ? `Offline · salvato sul telefono · ${pending} da inviare` : 'Offline · dati sul telefono' };
  if (pending) return { kind: 'wait', text: `Invio ${pending} ${pending === 1 ? 'modifica' : 'modifiche'}…` };
  return { kind: 'ok', text: 'Sincronizzato' };
}
