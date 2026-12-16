// Il walkabout sul telefono di ragazze e ragazzi: una tappa alla volta, cinque passi.

import { codiceWalk, DOMANDE, CONSEGNE, COLORI, AUDIO_MAX_SEC } from './config.js';
import { salvaContributo, sincronizza, inAttesa, nuovoId, caricaWalk, DEMO, MAX_MEDIA } from './store.js';

const $ = (id) => document.getElementById(id);
const schermata = $('schermata');

const walk = await caricaWalk(codiceWalk() || (DEMO ? 'prova' : null));
if (!walk) {
  schermata.innerHTML = `
    <div class="grande">🧭</div>
    <h1 class="centro">Walkabout non trovato</h1>
    <p class="centro">Controlla il link o inquadra di nuovo il codice QR che ti hanno dato i facilitatori.</p>`;
  throw new Error('Walkabout non trovato');
}
const FACCE = { verde: '😊', giallo: '😐', rosso: '🙁' };
const PASSI = ['luogo', 'feel', 'change', 'media', 'testo'];

// Identificativo casuale del telefono: serve solo a contare i partecipanti.
const chiaveDisp = 'walkabout.dispositivo';
let dispositivo = localStorage.getItem(chiaveDisp);
if (!dispositivo) {
  dispositivo = nuovoId();
  localStorage.setItem(chiaveDisp, dispositivo);
}

const chiaveFatte = `walkabout.fatte.${walk.id}`;
const fatte = new Set(JSON.parse(localStorage.getItem(chiaveFatte) || '[]'));

let bozza = null; // il contributo in corso
let posizione = null; // ultima posizione nota
let pulizia = null; // da chiamare quando si lascia una schermata (es. fermare il microfono)

$('titolo-walk').innerHTML = `<strong>${esc(walk.titolo)}</strong>`;

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function mostra(html, passo) {
  pulizia?.();
  pulizia = null;
  schermata.innerHTML = html;
  const i = PASSI.indexOf(passo);
  $('passi').hidden = i < 0;
  $('indietro').hidden = i < 0;
  $('marchio').hidden = i >= 0;
  if (i >= 0) {
    $('passi').innerHTML = PASSI.map((_, n) => `<span class="${n <= i ? 'fatto' : ''}"></span>`).join('');
    $('indietro').onclick = () => (i === 0 ? home() : VAI[PASSI[i - 1]]());
  }
  scriviPosizione();
  window.scrollTo(0, 0);
}

async function aggiornaStato() {
  const n = await inAttesa();
  $('stato-invio').textContent = n ? `⏳ ${n} da inviare` : '';
}

// ---------- posizione ----------

// Si ascolta il GPS per tutta la compilazione e si tiene il rilevamento più
// preciso: il primo che arriva è spesso sbagliato di centinaia di metri.
let osserva = null;

function scriviPosizione(errore) {
  const el = $('pos');
  if (!el) return;
  if (posizione) el.textContent = `📍 Posizione rilevata (±${posizione.acc} m)`;
  else if (errore) el.textContent = '📍 Posizione non disponibile: va bene lo stesso';
}

function fermaPosizione() {
  if (osserva != null) navigator.geolocation.clearWatch(osserva);
  osserva = null;
}

function chiediPosizione() {
  fermaPosizione();
  posizione = null; // mai riusare quella della tappa precedente
  if (!navigator.geolocation) return;
  osserva = navigator.geolocation.watchPosition(
    (p) => {
      const acc = Math.round(p.coords.accuracy);
      if (posizione && posizione.acc <= acc) return;
      posizione = { lat: p.coords.latitude, lng: p.coords.longitude, acc };
      scriviPosizione();
    },
    () => scriviPosizione(true),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
  );
}

// ---------- schermate ----------

function home() {
  fermaPosizione();
  bozza = null;
  const voci = walk.tappe
    .map(
      (t, i) => `
      <button class="scelta ${fatte.has(t.id) ? 'fatta' : ''}" data-tappa="${esc(t.id)}">
        <span class="numero">${fatte.has(t.id) ? '✓' : i + 1}</span>
        <span>${esc(t.nome)}${fatte.has(t.id) ? '<small>Già raccontata: puoi aggiungere altro</small>' : ''}</span>
      </button>`,
    )
    .join('');
  mostra(`
    <h1>Dove sei?</h1>
    <p>Scegli la tappa in cui ti trovi.</p>
    ${DEMO ? '<div class="avviso">Modalità demo: i dati restano solo su questo dispositivo.</div>' : ''}
    <div class="elenco">
      ${voci}
      <button class="scelta" data-tappa="">
        <span class="numero">＋</span>
        <span>Un altro posto<small>Una tappa aggiunta lungo il percorso</small></span>
      </button>
    </div>
    <div class="fondo">
      <a class="link" href="dashboard.html?w=${encodeURIComponent(walk.id)}">Guarda cosa abbiamo raccolto →</a>
    </div>`);
  schermata.querySelectorAll('[data-tappa]').forEach((b) => {
    b.onclick = () => {
      const t = walk.tappe.find((x) => x.id === b.dataset.tappa);
      bozza = {
        id: nuovoId(),
        walkId: walk.id,
        deviceId: dispositivo,
        stopId: t ? t.id : 'altro',
        stopName: t ? t.nome : '',
        consegna: t?.consegna || null,
      };
      chiediPosizione();
      t ? VAI.feel() : VAI.luogo();
    };
  });
  aggiornaStato();
}

const VAI = {
  luogo() {
    mostra(
      `
      <h1>Che posto è?</h1>
      <p>Dagli un nome, come lo chiamate voi.</p>
      <input class="campo" id="nome" maxlength="60" placeholder="Es. il muretto dietro la scuola" value="${esc(bozza.stopName)}">
      <div class="posizione" id="pos">📍 Rilevo la posizione…</div>
      <div class="fondo"><button class="primario" id="avanti">Avanti</button></div>`,
      'luogo',
    );
    const nome = $('nome');
    const avanti = $('avanti');
    const controlla = () => (avanti.disabled = !nome.value.trim());
    nome.oninput = controlla;
    controlla();
    avanti.onclick = () => {
      bozza.stopName = nome.value.trim();
      VAI.feel();
    };
  },

  feel: () => domanda('feel', () => VAI.change()),
  change: () => domanda('change', () => VAI.media()),

  media() {
    if (bozza.blob) return anteprima();
    const consegne = bozza.consegna
      ? `<p>${esc(bozza.consegna)}</p>`
      : `<p>Scatta una foto o registra un suono per raccontarci:</p>
         <div class="elenco">
           ${Object.entries(CONSEGNE)
             .map(
               ([k, v]) => `
             <label class="scelta" style="font-size:16px;font-weight:500;min-height:0">
               <input type="radio" name="consegna" value="${k}" ${bozza.prompt === k ? 'checked' : ''}>
               <span>${esc(v)}</span>
             </label>`,
             )
             .join('')}
         </div>`;
    mostra(
      `
      <div class="luogo-corrente">${esc(bozza.stopName)}</div>
      <h1>Foto o suono?</h1>
      ${consegne}
      <div class="due">
        <button class="scelta mezzo" id="foto"><span class="faccia">📷</span>Foto</button>
        <button class="scelta mezzo" id="audio"><span class="faccia">🎙️</span>Suono</button>
      </div>
      <input type="file" id="file" accept="image/*" capture="environment" hidden>
      <p style="font-size:14px">Per favore non inquadrare persone.</p>
      <div id="errore"></div>
      <div class="fondo"><button class="secondario" id="salta">Salta questo passo</button></div>`,
      'media',
    );
    const leggiConsegna = () => {
      const r = schermata.querySelector('input[name=consegna]:checked');
      bozza.prompt = r ? r.value : null;
    };
    // Senza una consegna scelta non si scatta né si registra (saltare resta possibile).
    const radio = schermata.querySelectorAll('input[name=consegna]');
    const abilita = () => {
      const pronto = !radio.length || !!schermata.querySelector('input[name=consegna]:checked');
      $('foto').disabled = $('audio').disabled = !pronto;
    };
    radio.forEach((r) => (r.onchange = abilita));
    abilita();
    $('foto').onclick = () => {
      leggiConsegna();
      $('file').click();
    };
    $('file').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        bozza.blob = await rimpicciolisci(f);
        bozza.mediaType = 'photo';
        anteprima();
      } catch {
        $('errore').innerHTML = '<div class="avviso">Non riesco a leggere questa foto. Riprova.</div>';
      }
    };
    $('audio').onclick = () => {
      leggiConsegna();
      registra();
    };
    $('salta').onclick = () => {
      leggiConsegna();
      bozza.blob = null;
      bozza.mediaType = null;
      VAI.testo();
    };
  },

  testo() {
    const haMedia = !!bozza.mediaType;
    mostra(
      `
      <div class="luogo-corrente">${esc(bozza.stopName)}</div>
      <h1>Raccontaci qualcosa in poche parole</h1>
      <p>${
        haMedia
          ? `Perché hai scelto ${bozza.mediaType === 'photo' ? 'questa foto' : 'questo suono'}?`
          : 'Una parola o una frase su questo posto.'
      } Se non ti va, puoi lasciare vuoto.</p>
      <textarea class="campo" id="testo" maxlength="280" placeholder="Scrivi qui…">${esc(bozza.text || '')}</textarea>
      <div class="fondo"><button class="primario" id="invia">Invia</button></div>`,
      'testo',
    );
    $('testo').oninput = (e) => (bozza.text = e.target.value);
    $('invia').onclick = invia;
  },
};

function domanda(chiave, poi) {
  const d = DOMANDE[chiave];
  mostra(
    `
    <div class="luogo-corrente">${esc(bozza.stopName)}</div>
    <h1>${esc(d.titolo)}</h1>
    <div class="elenco">
      ${COLORI.map(
        (c) => `
        <button class="scelta colore ${c}" data-c="${c}">
          <span class="faccia" aria-hidden="true">${FACCE[c]}</span>
          <span>${esc(d.opzioni[c].etichetta)}<small>“${esc(d.opzioni[c].frase)}”</small></span>
        </button>`,
      ).join('')}
    </div>
    ${chiave === 'feel' ? '<div class="posizione" id="pos"></div>' : ''}`,
    chiave,
  );
  schermata.querySelectorAll('[data-c]').forEach((b) => {
    b.onclick = () => {
      bozza[chiave] = b.dataset.c;
      poi();
    };
  });
}

function anteprima() {
  const url = URL.createObjectURL(bozza.blob);
  mostra(
    `
    <div class="luogo-corrente">${esc(bozza.stopName)}</div>
    <h1>${bozza.mediaType === 'photo' ? 'Ecco la tua foto' : 'Ecco il tuo suono'}</h1>
    ${bozza.mediaType === 'photo' ? `<div class="anteprima"><img src="${url}" alt="La foto scattata"></div>` : `<audio controls src="${url}"></audio>`}
    <div class="fondo">
      <button class="primario" id="ok">Va bene, avanti</button>
      <button class="secondario" id="rifai">Rifai</button>
    </div>`,
    'media',
  );
  pulizia = () => URL.revokeObjectURL(url);
  $('ok').onclick = () => VAI.testo();
  $('rifai').onclick = () => {
    bozza.blob = null;
    bozza.mediaType = null;
    VAI.media();
  };
}

// ---------- foto ----------

async function rimpicciolisci(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  // Ridisegnare la foto toglie anche i metadati (posizione, modello del telefono).
  for (const lato of [1280, 960, 720, 480]) {
    const scala = Math.min(1, lato / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scala);
    canvas.height = Math.round(img.height * scala);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.78));
    if (blob && blob.size <= MAX_MEDIA) return blob;
  }
  throw new Error('Foto troppo grande');
}

// ---------- audio ----------

async function registra() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    $('errore').innerHTML =
      '<div class="avviso">Non riesco a usare il microfono. Controlla i permessi del browser, oppure scatta una foto.</div>';
    return;
  }
  const tipo = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, { ...(tipo && { mimeType: tipo }), audioBitsPerSecond: 48000 });
  const pezzi = [];
  let annullato = false;
  let timer;
  const inizio = Date.now();

  mostra(
    `
    <div class="luogo-corrente">${esc(bozza.stopName)}</div>
    <h1>Sto registrando…</h1>
    <div class="registra">
      <div class="tempo" id="tempo">0:00</div>
      <div class="barra"><i id="barra"></i></div>
      <span>Massimo ${AUDIO_MAX_SEC} secondi</span>
    </div>
    <div class="fondo"><button class="primario" id="stop">Ferma</button></div>`,
    'media',
  );

  const ferma = () => rec.state !== 'inactive' && rec.stop();
  pulizia = () => {
    annullato = true;
    clearInterval(timer);
    ferma();
    stream.getTracks().forEach((t) => t.stop());
  };
  rec.ondataavailable = (e) => e.data.size && pezzi.push(e.data);
  rec.onstop = () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    if (annullato) return;
    pulizia = null;
    const blob = new Blob(pezzi, { type: (rec.mimeType || tipo || 'audio/webm').split(';')[0] });
    if (!blob.size || blob.size > MAX_MEDIA) {
      VAI.media();
      $('errore').innerHTML = '<div class="avviso">La registrazione non è riuscita. Riprova, oppure scatta una foto.</div>';
      return;
    }
    bozza.blob = blob;
    bozza.mediaType = 'audio';
    anteprima();
  };
  timer = setInterval(() => {
    const s = (Date.now() - inizio) / 1000;
    $('tempo').textContent = `0:${String(Math.floor(s)).padStart(2, '0')}`;
    $('barra').style.width = `${Math.min(100, (s / AUDIO_MAX_SEC) * 100)}%`;
    if (s >= AUDIO_MAX_SEC) ferma();
  }, 200);
  $('stop').onclick = ferma;
  rec.start();
}

// ---------- invio ----------

async function invia() {
  $('invia').disabled = true;
  const { blob, consegna, ...entry } = bozza;
  Object.assign(entry, {
    text: (entry.text || '').trim(),
    mediaType: entry.mediaType || null,
    prompt: entry.prompt || null,
    lat: posizione?.lat ?? null,
    lng: posizione?.lng ?? null,
    acc: posizione?.acc ?? null,
    createdAt: Date.now(),
  });
  fermaPosizione();
  let restano;
  try {
    restano = await salvaContributo(entry, blob);
  } catch (e) {
    console.error(e);
    $('invia').disabled = false;
    alert('Non sono riuscito a salvare. Riprova.');
    return;
  }
  if (entry.stopId !== 'altro') {
    fatte.add(entry.stopId);
    localStorage.setItem(chiaveFatte, JSON.stringify([...fatte]));
  }
  bozza = null;
  mostra(`
    <div class="grande">🎉</div>
    <h1 class="centro">Fatto, grazie!</h1>
    <p class="centro">${
      restano
        ? 'Salvato sul telefono: lo invio appena torna la rete. Non chiudere questa pagina.'
        : 'Il tuo contributo è nella mappa di tutti.'
    }</p>
    <div class="fondo"><button class="primario" id="prossima">Prossima tappa</button></div>`);
  $('prossima').onclick = home;
  aggiornaStato();
}

// Ritenta l'invio di ciò che è rimasto in attesa.
setInterval(async () => {
  if (await inAttesa()) {
    await sincronizza();
    aggiornaStato();
  }
}, 20000);
sincronizza().then(aggiornaStato);

home();
