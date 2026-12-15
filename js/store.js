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
import { WALKS } from './config.js';

export const DEMO = !firebaseConfig.apiKey;

// Un documento Firestore non può superare 1 MB.
export const MAX_MEDIA = 900_000;

// ---------- IndexedDB ----------

let dbPromise;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('walkabout', 2);
    req.onupgradeneeded = () => {
      for (const s of ['outbox', 'entries', 'notes', 'walks']) {
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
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


// ---------- walkabout (titolo e tappe) ----------

/** Il walkabout con questo codice, o null se non esiste. */
export async function caricaWalk(id) {
  if (!id) return null;
  const chiave = `walkabout.walk.${id}`;
  let w = null;
  try {
    if (DEMO) {
      w = (await idb('walks', 'readonly', (o) => o.get(id))) || null;
    } else {
      const { fs, db: fdb } = await fb();
      const snap = await Promise.race([
        fs.getDoc(fs.doc(fdb, 'walks', id)),
        new Promise((_, no) => setTimeout(() => no(new Error('tempo scaduto')), 7000)),
      ]);
      w = snap.exists() ? snap.data() : null;
      // Copia sul telefono: se in strada manca la rete, le tappe ci sono lo stesso.
      if (w) localStorage.setItem(chiave, JSON.stringify(w));
      else localStorage.removeItem(chiave);
    }
  } catch (e) {
    console.warn('Walkabout letto dalla copia locale', e);
    w = JSON.parse(localStorage.getItem(chiave) || 'null');
  }
  if (!w && WALKS[id]) w = { id, ...WALKS[id] };
  return w;
}

// ---------- gestione (solo facilitatori) ----------

let authPromise;
function auth() {
  authPromise ??= (async () => {
    await fb();
    const [app, au] = await Promise.all([import(`${FIREBASE_SDK}/firebase-app.js`), import(`${FIREBASE_SDK}/firebase-auth.js`)]);
    return { au, auth: au.getAuth(app.getApp()) };
  })();
  return authPromise;
}

/** Chiama `cb(utente)` a ogni cambio di accesso (null se nessuno è entrato). */
export async function suUtente(cb) {
  if (DEMO) return cb({ email: 'modalità demo' });
  const { au, auth: a } = await auth();
  au.onAuthStateChanged(a, (u) => cb(u ? { email: u.email } : null));
}
export async function accedi() {
  const { au, auth: a } = await auth();
  await au.signInWithPopup(a, new au.GoogleAuthProvider());
}
export async function esci() {
  const { au, auth: a } = await auth();
  await au.signOut(a);
}

/** Tutti i walkabout, compreso quello di prova. Fallisce se l'account non è autorizzato. */
export async function elencaWalks() {
  let lista;
  if (DEMO) {
    lista = await idbAll('walks');
  } else {
    const { fs, db: fdb } = await fb();
    lista = (await fs.getDocs(fs.collection(fdb, 'walks'))).docs.map((d) => d.data());
  }
  for (const [id, w] of Object.entries(WALKS)) {
    if (!lista.some((x) => x.id === id)) lista.push({ id, ...w });
  }
  return lista.sort((a, b) => a.titolo.localeCompare(b.titolo, 'it'));
}

export async function salvaWalk(w) {
  const dati = { ...w, aggiornato: Date.now() };
  if (DEMO) {
    await idbPut('walks', dati);
    return;
  }
  const { fs, db: fdb } = await fb();
  await fs.setDoc(fs.doc(fdb, 'walks', w.id), dati);
}

export async function eliminaContributo(entry) {
  if (DEMO) {
    await idbDel('entries', entry.id);
    avvisa();
    return;
  }
  const { fs, db: fdb } = await fb();
  if (entry.mediaType) await fs.deleteDoc(fs.doc(fdb, 'walks', entry.walkId, 'media', entry.id));
  await fs.deleteDoc(fs.doc(fdb, 'walks', entry.walkId, 'entries', entry.id));
}

export async function eliminaNota(nota) {
  if (DEMO) {
    await idbDel('notes', nota.id);
    avvisa();
    return;
  }
  const { fs, db: fdb } = await fb();
  await fs.deleteDoc(fs.doc(fdb, 'walks', nota.walkId, 'notes', nota.id));
}

/** Cancella il walkabout (i contributi vanno eliminati prima). */
export async function eliminaWalk(id) {
  if (DEMO) {
    await idbDel('walks', id);
    return;
  }
  const { fs, db: fdb } = await fb();
  await fs.deleteDoc(fs.doc(fdb, 'walks', id));
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => sincronizza());
}
