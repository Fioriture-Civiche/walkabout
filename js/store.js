// Archivio dei contributi.
//
// Ogni contributo viene prima salvato sul telefono (IndexedDB, "outbox") e poi
// inviato: così non si perde niente se in strada la rete va e viene.
// La destinazione è Firebase (solo Firestore, piano gratuito) se configurato,
// altrimenti il browser stesso (modalità demo).
//
// Foto e suoni stanno in Firestore, in documenti separati dai contributi
// (walks/{walk}/media/{id}): per questo devono restare sotto MAX_MEDIA.

import { firebaseConfig, FIREBASE_SDK } from './firebase-config.js';

export const DEMO = !firebaseConfig.apiKey;

// Un documento Firestore non può superare 1 MB.
export const MAX_MEDIA = 900_000;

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
    const [app, fs] = await Promise.all([
      import(`${FIREBASE_SDK}/firebase-app.js`),
      import(`${FIREBASE_SDK}/firebase-firestore.js`),
    ]);
    return { fs, db: fs.getFirestore(app.initializeApp(firebaseConfig)) };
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

async function invia(item) {
  const { blob, ...entry } = item;
  if (DEMO) {
    await idbPut('entries', item);
    return;
  }
  const { fs, db: fdb } = await fb();
  if (blob) {
    await fs.setDoc(fs.doc(fdb, 'walks', entry.walkId, 'media', entry.id), {
      id: entry.id,
      walkId: entry.walkId,
      tipo: blob.type.split(';')[0],
      dati: fs.Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())),
    });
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

// Indirizzo (blob:) della foto o del suono di un contributo; null se non c'è.
const urlMedia = new Map();
export function caricaMedia(entry) {
  if (!entry.mediaType) return Promise.resolve(null);
  if (!urlMedia.has(entry.id)) {
    const p = (async () => {
      let blob;
      if (DEMO) {
        blob = (await idb('entries', 'readonly', (o) => o.get(entry.id)))?.blob;
      } else {
        const { fs, db: fdb } = await fb();
        const d = (await fs.getDoc(fs.doc(fdb, 'walks', entry.walkId, 'media', entry.id))).data();
        if (d) blob = new Blob([d.dati.toUint8Array()], { type: d.tipo });
      }
      return blob ? URL.createObjectURL(blob) : null;
    })();
    p.catch(() => urlMedia.delete(entry.id));
    urlMedia.set(entry.id, p);
  }
  return urlMedia.get(entry.id);
}

function ascolta(raccolta, walkId, cb) {
  const ordina = (a) => a.sort((x, y) => x.createdAt - y.createdAt);
  if (DEMO) {
    const leggi = async () => {
      const tutti = await idbAll(raccolta);
      cb(ordina(tutti.filter((e) => e.walkId === walkId).map(({ blob, ...e }) => e)));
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
