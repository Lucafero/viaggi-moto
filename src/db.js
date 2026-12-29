// Accesso a Firebase. L'interfaccia è la stessa del finto db usato per i test (db-mock.js).
import { initializeApp } from 'firebase/app';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, setDoc, getDoc, getDocFromCache, deleteDoc, onSnapshot, writeBatch,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyA8O1yktVgans0148h63o7kmRlFwkexBeI',
  authDomain: 'viaggi-in-moto-be45b.firebaseapp.com',
  projectId: 'viaggi-in-moto-be45b',
  storageBucket: 'viaggi-in-moto-be45b.firebasestorage.app',
  messagingSenderId: '1017066358983',
  appId: '1:1017066358983:web:1e7e590a31776ba71d16e2',
};

const app = initializeApp(firebaseConfig);
// Cache locale persistente: i dati restano sul telefono e funzionano senza rete.
const fs = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// Contatore delle scritture non ancora arrivate al server.
const pending = new Map();
let syncCb = () => {};
let syncError = '';
const reportSync = () => {
  let n = 0;
  pending.forEach((v) => { n += v; });
  syncCb(n, syncError);
};
const writeFailed = (e) => { console.error(e); syncError = 'errore'; reportSync(); };
const writeOk = () => { if (syncError) { syncError = ''; reportSync(); } };

export const db = {
  // Nessun login: l'accesso è protetto dal codice lungo e casuale del viaggio.
  // Così l'app parte subito anche senza rete.
  async init() { return { uid: 'local' }; },

  onSync(cb) { syncCb = cb; },

  async createTrip(id, data) {
    // Non aspettiamo il server: con rete scarsa la promessa arriva solo a sync avvenuta.
    setDoc(doc(fs, 'trips', id), data).then(writeOk).catch(writeFailed);
  },

  async getTrip(id) {
    try {
      const s = await getDoc(doc(fs, 'trips', id));
      return s.exists() ? s.data() : null;
    } catch (e) {
      try {
        const s = await getDocFromCache(doc(fs, 'trips', id));
        return s.exists() ? s.data() : null;
      } catch { throw e; }
    }
  },

  watchTrip(id, cb) {
    return onSnapshot(doc(fs, 'trips', id), { includeMetadataChanges: true }, (s) => {
      pending.set(`trip:${id}`, s.metadata.hasPendingWrites ? 1 : 0);
      reportSync();
      if (s.exists()) cb(s.data());
    }, writeFailed);
  },

  updateTrip(id, data) {
    setDoc(doc(fs, 'trips', id), data, { merge: true }).then(writeOk).catch(writeFailed);
  },

  watchColl(tripId, name, cb) {
    return onSnapshot(collection(fs, 'trips', tripId, name), { includeMetadataChanges: true }, (s) => {
      let n = 0;
      const items = s.docs.map((d) => {
        if (d.metadata.hasPendingWrites) n++;
        return { ...d.data(), id: d.id, _pending: d.metadata.hasPendingWrites };
      });
      pending.set(`${tripId}:${name}`, n);
      reportSync();
      cb(items, { fromCache: s.metadata.fromCache });
    }, writeFailed);
  },

  saveItem(tripId, name, item) {
    const { id, _pending, ...data } = item;
    setDoc(doc(fs, 'trips', tripId, name, id), data).then(writeOk).catch(writeFailed);
  },

  mergeItem(tripId, name, id, data) {
    setDoc(doc(fs, 'trips', tripId, name, id), data, { merge: true }).then(writeOk).catch(writeFailed);
  },

  deleteItem(tripId, name, id) {
    deleteDoc(doc(fs, 'trips', tripId, name, id)).then(writeOk).catch(writeFailed);
  },

  // Scritture collegate (cestino/ripristino): Firestore le applica insieme,
  // anche se sono state preparate senza rete e partono alla riconnessione.
  batch(tripId, ops) {
    const b = writeBatch(fs);
    ops.forEach((op) => {
      const ref = doc(fs, 'trips', tripId, op.collection, op.id);
      if (op.type === 'delete') b.delete(ref);
      else {
        const { id, _pending, ...data } = op.item || {};
        b.set(ref, data, op.merge ? { merge: true } : undefined);
      }
    });
    b.commit().then(writeOk).catch(writeFailed);
  },
};
