// Archivio dei contributi.
//
// Ogni contributo viene prima salvato sul telefono (IndexedDB, "outbox") e poi
// inviato: così non si perde niente se in strada la rete va e viene.
// La destinazione è Firebase (Firestore + Storage) se configurato, altrimenti
// il browser stesso (modalità demo).

import { firebaseConfig, FIREBASE_SDK } from './firebase-config.js';

export const DEMO = !firebaseConfig.apiKey;

// ---------- IndexedDB ----------

let dbPromise;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('walkabout', 1);
    req.onupgradeneeded = () => {
      for (const s of ['outbox', 'entries', 'notes']) {
        req.result.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idb(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
const idbAll = (s) => idb(s, 'readonly', (o) => o.getAll());
const idbPut = (s, v) => idb(s, 'readwrite', (o) => o.put(v));
const idbDel = (s, k) => idb(s, 'readwrite', (o) => o.delete(k));

// ---------- Firebase (caricato solo se configurato) ----------

let fbPromise;
function fb() {
  fbPromise ??= (async () => {
    const [app, fs, st] = await Promise.all([
      import(`${FIREBASE_SDK}/firebase-app.js`),
      import(`${FIREBASE_SDK}/firebase-firestore.js`),
      import(`${FIREBASE_SDK}/firebase-storage.js`),
    ]);
    const a = app.initializeApp(firebaseConfig);
    return { fs, st, db: fs.getFirestore(a), storage: st.getStorage(a) };
  })();
  return fbPromise;
}

// ---------- canale per aggiornare le altre schede (demo) ----------

const canale = 'BroadcastChannel' in self ? new BroadcastChannel('walkabout') : null;
const ascoltatori = new Set();
function avvisa() {
  canale?.postMessage('cambio');
  ascoltatori.forEach((f) => f());
}
canale?.addEventListener('message', () => ascoltatori.forEach((f) => f()));

// ---------- API ----------

export function nuovoId() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
}

const ESTENSIONI = { 'image/jpeg': 'jpg', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' };

async function invia(item) {
  const { blob, ...entry } = item;
  if (DEMO) {
    await idbPut('entries', item);
    return;
  }
  const { fs, st, db: fdb, storage } = await fb();
  if (blob && !entry.mediaUrl) {
    const tipo = blob.type.split(';')[0];
    const est = ESTENSIONI[tipo] || 'bin';
    const r = st.ref(storage, `walks/${entry.walkId}/${entry.id}.${est}`);
    await st.uploadBytes(r, blob, { contentType: tipo });
    entry.mediaUrl = await st.getDownloadURL(r);
  }
  await fs.setDoc(fs.doc(fdb, 'walks', entry.walkId, 'entries', entry.id), entry);
}

let sincronizzando = null;
/** Invia tutto ciò che è in attesa. Restituisce quanti contributi restano da inviare. */
export function sincronizza() {
  sincronizzando ??= (async () => {
    try {
      for (const item of await idbAll('outbox')) {
        try {
          await invia(item);
          await idbDel('outbox', item.id);
        } catch (e) {
          console.warn('Invio rimandato', e);
        }
      }
      avvisa();
      return (await idbAll('outbox')).length;
    } finally {
      sincronizzando = null;
    }
  })();
  return sincronizzando;
}

export async function inAttesa() {
  return (await idbAll('outbox')).length;
}

/** Salva un contributo sul dispositivo e prova a inviarlo. */
export async function salvaContributo(entry, blob) {
  await idbPut('outbox', { ...entry, blob: blob || null });
  return sincronizza();
}

/** Chiama `cb(contributi)` a ogni cambiamento. Restituisce la funzione per smettere. */
export function ascoltaContributi(walkId, cb) {
  return ascolta('entries', walkId, cb);
}
export function ascoltaNote(walkId, cb) {
  return ascolta('notes', walkId, cb);
}

const urlLocali = new Map();
function conUrl(item) {
  const { blob, ...e } = item;
  if (blob && !e.mediaUrl) {
    if (!urlLocali.has(e.id)) urlLocali.set(e.id, URL.createObjectURL(blob));
    e.mediaUrl = urlLocali.get(e.id);
  }
  return e;
}

function ascolta(raccolta, walkId, cb) {
  const ordina = (a) => a.sort((x, y) => x.createdAt - y.createdAt);
  if (DEMO) {
    const leggi = async () => {
      const tutti = await idbAll(raccolta);
      cb(ordina(tutti.filter((e) => e.walkId === walkId).map(conUrl)));
    };
    ascoltatori.add(leggi);
    leggi();
    return () => ascoltatori.delete(leggi);
  }
  let stop = () => {};
  let annullato = false;
  fb().then(({ fs, db: fdb }) => {
    if (annullato) return;
    stop = fs.onSnapshot(
      fs.collection(fdb, 'walks', walkId, raccolta),
      (snap) => cb(ordina(snap.docs.map((d) => d.data()))),
      (err) => console.error('Lettura non riuscita', err),
    );
  });
  return () => {
    annullato = true;
    stop();
  };
}

export async function salvaNota(nota) {
  if (DEMO) {
    await idbPut('notes', nota);
    avvisa();
    return;
  }
  const { fs, db: fdb } = await fb();
  await fs.setDoc(fs.doc(fdb, 'walks', nota.walkId, 'notes', nota.id), nota);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => sincronizza());
}
