// Dashboard per la restituzione: si aggiorna da sola a ogni nuovo contributo.

import { codiceWalk, DOMANDE, COLORI, CONSEGNE, CONSEGNE_VECCHIE, CENTRO_MAPPA } from './config.js';
import { ascoltaContributi, ascoltaNote, salvaNota, caricaMedia, caricaWalk, suUtente, nuovoId, DEMO } from './store.js';
import { scaricaCsv } from './csv.js';

/* global L */

const $ = (id) => document.getElementById(id);

const walk = await caricaWalk(codiceWalk() || (DEMO ? 'prova' : null));
if (!walk) {
  document.querySelector('.dash').innerHTML =
    '<div class="marchio"><span>fioriture</span><br><span>civiche</span></div><div class="vuoto"><h2>Walkabout non trovato</h2><p>Controlla il link che ti hanno dato i facilitatori.</p></div>';
  throw new Error('Walkabout non trovato');
}
const params = new URLSearchParams(location.search);
const TINTE = { verde: '#2E8B57', giallo: '#f2b705', rosso: '#E63B4B' };

let contributi = [];
let filtro = 'tutte';

$('titolo').textContent = walk.titolo;
$('sottotitolo').textContent = [walk.luogo, 'Fioriture Civiche'].filter(Boolean).join(' · ');
$('demo').hidden = !DEMO;
$('vai-walk').href = `index.html?w=${encodeURIComponent(walk.id)}`;
$('vai-note').href = `dashboard.html?w=${encodeURIComponent(walk.id)}&note=1#sez-note`;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
const ora = (t) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

// Le tappe previste, più i luoghi aggiunti lungo il percorso (raggruppati per nome).
function chiaveLuogo(e) {
  return e.stopId === 'altro' ? `altro:${(e.stopName || '').trim().toLowerCase()}` : e.stopId;
}
function luoghi() {
  const mappa = new Map(walk.tappe.map((t) => [t.id, { chiave: t.id, nome: t.nome, lat: t.lat, lng: t.lng, voci: [] }]));
  for (const e of contributi) {
    const k = chiaveLuogo(e);
    if (!mappa.has(k)) mappa.set(k, { chiave: k, nome: e.stopName || 'Altro luogo', voci: [], extra: e.stopId === 'altro' });
    mappa.get(k).voci.push(e);
  }
  return [...mappa.values()];
}

// ---------- mappa ----------

const mappa = L.map('mappa', { scrollWheelZoom: false }).setView(walk.centro || CENTRO_MAPPA, 14);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(mappa);
const strato = L.layerGroup().addTo(mappa);
let inquadrata = false;
let aperto = null; // luogo con il fumetto aperto: si riapre quando la mappa si ridisegna
let ridisegno = false;

const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

// Dove disegnare un luogo. Una tappa prevista sta dove l'hanno messa i
// facilitatori: il GPS dei telefoni sbaglia anche di centinaia di metri e
// sparpaglierebbe i contributi della stessa tappa. La posizione dei telefoni
// serve solo per i luoghi aggiunti lungo il percorso (o per le tappe non
// ancora posizionate): lì si prende il punto di mezzo dei rilevamenti buoni.
function puntoLuogo(l) {
  if (l.lat != null) return [l.lat, l.lng];
  const con = l.voci.filter((e) => e.lat != null);
  const buoni = con.filter((e) => e.acc != null && e.acc <= 100);
  const usa = buoni.length ? buoni : con;
  return usa.length ? [mediana(usa.map((e) => e.lat)), mediana(usa.map((e) => e.lng))] : null;
}

// Un cerchio per luogo: il numero dice quanti contributi, gli spicchi come ci si sente.
function iconaLuogo(l) {
  const n = l.voci.length;
  const lato = Math.round(Math.min(64, 38 + 2 * n));
  let da = 0;
  const spicchi = [...COLORI, null]
    .map((c) => {
      const q = l.voci.filter((e) => (c ? e.feel === c : !TINTE[e.feel])).length;
      if (!q) return '';
      const parte = (q / n) * 100;
      const el = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${c ? TINTE[c] : '#888'}" stroke-width="8" stroke-dasharray="${parte} ${100 - parte}" stroke-dashoffset="${-da}" transform="rotate(-90 21 21)"/>`;
      da += parte;
      return el;
    })
    .join('');
  return L.divIcon({
    className: 'segno-luogo',
    iconSize: [lato, lato],
    iconAnchor: [lato / 2, lato / 2],
    popupAnchor: [0, -lato / 2],
    html: `<svg viewBox="0 0 42 42" width="${lato}" height="${lato}" aria-hidden="true"><circle cx="21" cy="21" r="20.5" fill="#fff"/>${spicchi}<text x="21" y="21" text-anchor="middle" dominant-baseline="central">${n}</text></svg><span>${esc(l.nome)}</span>`,
  });
}

function fumetto(l) {
  const el = document.createElement('div');
  el.className = 'fumetto';
  el.innerHTML = `
    <b>${esc(l.nome)}</b>
    <div class="quanti">${l.voci.length} contribut${l.voci.length === 1 ? 'o' : 'i'}</div>
    <h4>${esc(DOMANDE.feel.titolo)}</h4>${striscia(l.voci, 'feel')}
    <h4>${esc(DOMANDE.change.titolo)}</h4>${striscia(l.voci, 'change')}
    <div class="foto"></div>
    <ul>${l.voci
      .filter((e) => e.text)
      .map((e) => `<li><i class="pallino ${esc(e.feel)}"></i>“${esc(e.text)}”</li>`)
      .join('')}</ul>`;
  for (const e of l.voci.filter((v) => v.mediaType === 'photo')) {
    const img = document.createElement('img');
    img.alt = `Foto: ${e.stopName}`;
    el.querySelector('.foto').append(img);
    caricaMedia(e).then((u) => u && (img.src = u));
    img.onclick = () => {
      if (!img.src) return;
      $('zoom').querySelector('img').src = img.src;
      $('zoom').showModal();
    };
  }
  return el;
}

function disegnaMappa(elenco) {
  ridisegno = true;
  strato.clearLayers();
  const punti = [];
  let daRiaprire = null;
  for (const l of elenco) {
    const p = puntoLuogo(l);
    if (!p) continue;
    punti.push(p);
    if (!l.voci.length) {
      L.marker(p, {
        icon: L.divIcon({ className: '', html: `<div style="font-weight:700;white-space:nowrap;text-shadow:0 0 3px #fff,0 0 3px #fff">◆ ${esc(l.nome)}</div>` }),
        interactive: false,
      }).addTo(strato);
      continue;
    }
    const m = L.marker(p, { icon: iconaLuogo(l), title: l.nome, riseOnHover: true })
      .bindPopup(() => fumetto(l), { maxWidth: 280, minWidth: 220, autoPanPaddingTopLeft: [50, 10] })
      .on('popupopen', () => (aperto = l.chiave))
      .on('popupclose', () => !ridisegno && (aperto = null))
      .addTo(strato);
    if (l.chiave === aperto) daRiaprire = m;
  }
  ridisegno = false;
  if (daRiaprire) daRiaprire.openPopup();
  else aperto = null;
  if (punti.length && !inquadrata) {
    mappa.fitBounds(L.latLngBounds(punti).pad(0.25), { maxZoom: 17 });
    inquadrata = true;
  }
}

// ---------- tappe ----------

function striscia(voci, chiave) {
  const conta = Object.fromEntries(COLORI.map((c) => [c, voci.filter((e) => e[chiave] === c).length]));
  const descr = COLORI.map((c) => `${DOMANDE[chiave].opzioni[c].etichetta}: ${conta[c]}`).join(', ');
  return `<div class="striscia" role="img" aria-label="${esc(descr)}">${COLORI.filter((c) => conta[c])
    .map((c) => `<div class="seg ${c}" style="flex-grow:${conta[c]}" title="${esc(DOMANDE[chiave].opzioni[c].etichetta)}">${conta[c]}</div>`)
    .join('')}</div>`;
}

function disegnaTappe(elenco) {
  $('tappe').innerHTML = elenco
    .map((l) => {
      const parole = l.voci.filter((e) => e.text);
      return `
      <article class="pannello tappa">
        <h3>${esc(l.nome)}</h3>
        <div class="quanti">${l.voci.length ? `${l.voci.length} contribut${l.voci.length === 1 ? 'o' : 'i'}` : 'Ancora nessun contributo'}${l.extra ? ' · aggiunta lungo il percorso' : ''}</div>
        ${
          l.voci.length
            ? `<h4>${esc(DOMANDE.feel.titolo)}</h4>${striscia(l.voci, 'feel')}
               <h4>${esc(DOMANDE.change.titolo)}</h4>${striscia(l.voci, 'change')}
               <div class="parole">${parole.map((e) => `<span class="parola ${e.feel}">${esc(e.text)}</span>`).join('')}</div>`
            : ''
        }
      </article>`;
    })
    .join('');
}

// ---------- galleria ----------

function disegnaFiltri(elenco) {
  const voci = [{ chiave: 'tutte', nome: 'Tutte le tappe' }, ...elenco.filter((l) => l.voci.length)];
  if (!voci.some((v) => v.chiave === filtro)) filtro = 'tutte';
  $('filtri').innerHTML = voci
    .map((v) => `<button class="filtro ${v.chiave === filtro ? 'attivo' : ''}" data-f="${esc(v.chiave)}">${esc(v.nome)}</button>`)
    .join('');
  $('filtri').querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      filtro = b.dataset.f;
      disegna();
    };
  });
}

// La galleria aggiunge solo le schede nuove, così un audio in ascolto non si interrompe.
const schede = new Map();
function disegnaGalleria() {
  const g = $('galleria');
  const visibili = contributi.filter((e) => (e.mediaType || e.text) && (filtro === 'tutte' || chiaveLuogo(e) === filtro));
  const ids = new Set(visibili.map((e) => e.id));
  for (const [id, el] of schede) {
    if (!ids.has(id)) {
      el.remove();
      schede.delete(id);
    }
  }
  g.querySelector('.vuoto')?.remove();
  for (const e of visibili) {
    if (schede.has(e.id)) continue;
    const el = document.createElement('article');
    el.className = 'scheda';
    const media =
      e.mediaType === 'photo'
        ? `<img alt="Foto: ${esc(e.stopName)}">`
        : e.mediaType === 'audio'
          ? '<div class="suono"><audio controls preload="none"></audio></div>'
          : '';
    el.innerHTML = `
      ${media}
      <div class="corpo">
        <div class="dove"><i class="pallino ${esc(e.feel)}" title="${esc(DOMANDE.feel.opzioni[e.feel]?.etichetta)}"></i><i class="pallino ${esc(e.change)}" title="${esc(DOMANDE.change.opzioni[e.change]?.etichetta)}"></i>${esc(e.stopName)}</div>
        ${e.text ? `<p class="testo">“${esc(e.text)}”</p>` : ''}
        <div class="meta">${ora(e.createdAt)}${e.prompt && (CONSEGNE[e.prompt] || CONSEGNE_VECCHIE[e.prompt]) ? ` · ${esc(CONSEGNE[e.prompt] || CONSEGNE_VECCHIE[e.prompt])}` : ''}</div>
      </div>`;
    const m = el.querySelector('img, audio');
    if (m) caricaMedia(e).then((u) => u && (m.src = u));
    el.querySelector('img')?.addEventListener('click', (ev) => {
      $('zoom').querySelector('img').src = ev.target.src;
      $('zoom').showModal();
    });
    g.prepend(el); // i più recenti in alto
    schede.set(e.id, el);
  }
  if (!visibili.length) g.innerHTML = '<div class="vuoto">Foto, suoni e parole compariranno qui man mano che arrivano.</div>';
}
$('zoom').onclick = () => $('zoom').close();

// ---------- insieme ----------

function disegna() {
  const elenco = luoghi();
  $('n-contributi').textContent = contributi.length;
  $('n-partecipanti').textContent = new Set(contributi.map((e) => e.deviceId)).size;
  $('n-luoghi').textContent = elenco.filter((l) => l.voci.length).length;
  disegnaMappa(elenco);
  disegnaTappe(elenco);
  disegnaFiltri(elenco);
  disegnaGalleria();
}

ascoltaContributi(walk.id, (lista) => {
  contributi = lista;
  disegna();
});

// ---------- appunti dei facilitatori ----------

// Appunti e scarico dei dati sono solo per chi è entrato nell'area facilitatori
// (su questo dispositivo): per gli altri non si carica nemmeno l'accesso.
function avviaNote() {
  $('nota-tappa').innerHTML =
    '<option value="">Tutto il percorso</option>' + walk.tappe.map((t) => `<option>${esc(t.nome)}</option>`).join('') + '<option>Restituzione</option>';
  $('nota-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const testo = $('nota-testo').value.trim();
    if (!testo) return;
    await salvaNota({ id: nuovoId(), walkId: walk.id, tappa: $('nota-tappa').value, text: testo, createdAt: Date.now() });
    $('nota-testo').value = '';
  };
  ascoltaNote(walk.id, (note) => {
    $('note').innerHTML = note
      .map((n) => `<li><b>${ora(n.createdAt)} · ${esc(n.tappa || 'Tutto il percorso')}</b>${esc(n.text)}</li>`)
      .reverse()
      .join('');
  });
}

let riservatoAvviato = false;
if (DEMO || localStorage.getItem('walkabout.gestore')) {
  suUtente((u) => {
    $('csv').hidden = !u;
    $('vai-note').hidden = !u || params.has('note');
    $('sez-note').hidden = !u || !params.has('note');
    if (u && params.has('note') && !riservatoAvviato) {
      riservatoAvviato = true;
      avviaNote();
    }
  });
}

$('csv').onclick = () => scaricaCsv(walk.id, contributi);
