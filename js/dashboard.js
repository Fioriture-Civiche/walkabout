// Dashboard per la restituzione: si aggiorna da sola a ogni nuovo contributo.

import { codiceWalk, DOMANDE, COLORI, CONSEGNE, CENTRO_MAPPA } from './config.js';
import { ascoltaContributi, ascoltaNote, salvaNota, caricaMedia, caricaWalk, nuovoId, DEMO } from './store.js';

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
$('sottotitolo').textContent = `${walk.luogo} · Fioriture Civiche`;
$('demo').hidden = !DEMO;
$('vai-strumento').href = `index.html?w=${encodeURIComponent(walk.id)}`;
$('vai-note').href = `dashboard.html?w=${encodeURIComponent(walk.id)}&note=1#sez-note`;
$('sez-note').hidden = !params.has('note');
$('vai-note').hidden = params.has('note');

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

function disegnaMappa() {
  strato.clearLayers();
  const punti = [];
  for (const t of walk.tappe) {
    if (t.lat == null) continue;
    punti.push([t.lat, t.lng]);
    L.marker([t.lat, t.lng], {
      icon: L.divIcon({ className: '', html: `<div style="font-weight:700;white-space:nowrap;text-shadow:0 0 3px #fff,0 0 3px #fff">◆ ${esc(t.nome)}</div>` }),
      interactive: false,
    }).addTo(strato);
  }
  for (const e of contributi) {
    if (e.lat == null) continue;
    punti.push([e.lat, e.lng]);
    L.circleMarker([e.lat, e.lng], {
      radius: 10,
      color: '#fff',
      weight: 2,
      fillColor: TINTE[e.feel] || '#888',
      fillOpacity: 0.9,
    })
      .bindPopup(() => {
        const el = document.createElement('div');
        el.innerHTML =
          `<b>${esc(e.stopName)}</b><br>${esc(DOMANDE.feel.opzioni[e.feel]?.etichetta)} · ${esc(DOMANDE.change.opzioni[e.change]?.etichetta)}` +
          (e.text ? `<br><i>“${esc(e.text)}”</i>` : '');
        if (e.mediaType === 'photo') {
          const img = document.createElement('img');
          img.style.cssText = 'display:block;width:180px;height:135px;object-fit:cover;border-radius:6px;margin-top:6px';
          el.append(img);
          caricaMedia(e).then((u) => u && (img.src = u));
        }
        return el;
      })
      .addTo(strato);
  }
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
        <div class="meta">${ora(e.createdAt)}${e.prompt && CONSEGNE[e.prompt] ? ` · ${esc(CONSEGNE[e.prompt])}` : ''}</div>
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
  disegnaMappa();
  disegnaTappe(elenco);
  disegnaFiltri(elenco);
  disegnaGalleria();
}

ascoltaContributi(walk.id, (lista) => {
  contributi = lista;
  disegna();
});

// ---------- appunti dei facilitatori ----------

if (params.has('note')) {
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

// ---------- esportazione ----------

$('csv').onclick = () => {
  const colonne = ['createdAt', 'stopName', 'feel', 'change', 'prompt', 'mediaType', 'text', 'lat', 'lng', 'acc', 'deviceId', 'id'];
  const cella = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const righe = contributi.map((e) =>
    colonne.map((c) => cella(c === 'createdAt' ? new Date(e.createdAt).toISOString() : e[c])).join(','),
  );
  const blob = new Blob(['﻿' + [colonne.join(','), ...righe].join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `walkabout-${walk.id}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
};
