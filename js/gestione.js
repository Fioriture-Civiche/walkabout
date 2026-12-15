// Pagina di gestione: creare i walkabout, modificare le tappe, cancellare contributi.
// Vi accede solo chi è autorizzato (vedi firestore.rules).

import { DOMANDE } from './config.js';
import {
  DEMO, suUtente, accedi, esci, elencaWalks, salvaWalk, eliminaWalk, eliminaContributo, eliminaNota,
  ascoltaContributi, ascoltaNote, caricaMedia, nuovoId,
} from './store.js';

/* global qrcode */

const $ = (id) => document.getElementById(id);
const vista = $('vista');
const base = new URL('.', location.href).href;
let smetti = []; // ascolti da chiudere quando si cambia vista

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
const quando = (t) => new Date(t).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function pulisci() {
  smetti.forEach((f) => f());
  smetti = [];
}
function errore(e) {
  console.error(e);
  alert(/permission|insufficient/i.test(String(e?.message)) ? 'Questo account non è autorizzato a farlo.' : 'Operazione non riuscita. Controlla la rete e riprova.');
}

// ---------- accesso ----------

$('esci').onclick = () => esci();

suUtente((u) => {
  pulisci();
  $('utente').hidden = !u || DEMO;
  if (!u) {
    vista.innerHTML = `
      <div class="pannello centro">
        <h2 style="margin-top:0">Accesso riservato</h2>
        <p>Entra con l'account Google di lavoro.</p>
        <button class="primario" id="entra" style="max-width:320px">Accedi con Google</button>
      </div>`;
    $('entra').onclick = () => accedi().catch((e) => e?.code !== 'auth/popup-closed-by-user' && errore(e));
    return;
  }
  $('email').textContent = u.email;
  elenco();
});

// ---------- elenco ----------

async function elenco() {
  pulisci();
  vista.innerHTML = '<div class="vuoto">Carico…</div>';
  let walks;
  try {
    walks = await elencaWalks();
  } catch (e) {
    console.error(e);
    vista.innerHTML = `<div class="pannello"><h2 style="margin-top:0">Account non autorizzato</h2>
      <p>L'account con cui sei entrato non può gestire i walkabout. Esci e rientra con quello giusto, oppure chiedi di essere aggiunto.</p></div>`;
    return;
  }
  vista.innerHTML = `
    ${DEMO ? '<div class="avviso">Modalità demo: quello che fai qui resta solo su questo dispositivo.</div>' : ''}
    <div class="tappe" style="margin-top:14px">
      ${walks
        .map(
          (w) => `
        <button class="pannello tappa scheda-walk" data-id="${esc(w.id)}">
          <h3>${esc(w.titolo)}</h3>
          <div class="quanti">${esc(w.luogo || '')}</div>
          <div><span class="codice">${esc(w.id)}</span> · ${w.tappe.length} tapp${w.tappe.length === 1 ? 'a' : 'e'}</div>
        </button>`,
        )
        .join('')}
      <button class="pannello tappa scheda-walk nuovo" id="nuovo"><h3>＋ Nuovo walkabout</h3><div class="quanti">Un'uscita con il suo link e le sue tappe</div></button>
    </div>`;
  vista.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => scheda(walks.find((w) => w.id === b.dataset.id), walks)));
  $('nuovo').onclick = () => scheda(null, walks);
}

// ---------- scheda di un walkabout ----------

function scheda(walk, tutti) {
  pulisci();
  const nuovo = !walk;
  const diProva = walk?.id === 'prova';
  let tappe = (walk?.tappe || [{ id: nuovoId().slice(0, 8), nome: '' }]).map((t) => ({ ...t }));
  let contributi = [];
  let note = [];

  vista.innerHTML = `
    <button class="filtro" id="torna">‹ Tutti i walkabout</button>

    <h2>${nuovo ? 'Nuovo walkabout' : 'Impostazioni'}</h2>
    <form class="pannello modulo" id="modulo">
      <label>Titolo<input class="campo" id="f-titolo" required maxlength="60" value="${esc(walk?.titolo || '')}" placeholder="Es. Walkabout Isolotto"></label>
      <label>Quartiere o zona<input class="campo" id="f-luogo" maxlength="60" value="${esc(walk?.luogo || '')}" placeholder="Es. Isolotto"></label>
      <label>Codice (va nel link, non si può cambiare dopo)
        <input class="campo" id="f-id" required pattern="[a-z0-9\\-]{2,40}" value="${esc(walk?.id || '')}" ${nuovo ? '' : 'disabled'} placeholder="Es. q4-gennaio">
        <small>Solo lettere minuscole, numeri e trattini.</small>
      </label>
      <div>
        <div class="etichetta-campo">Tappe</div>
        <p class="nota-campo">Chi partecipa può sempre aggiungere “un altro posto” lungo il percorso. La consegna è la frase che compare al momento della foto o del suono: se la lasci vuota si usano le due standard.</p>
        <div id="tappe"></div>
        <button type="button" class="filtro" id="aggiungi">＋ Aggiungi tappa</button>
      </div>
      <div class="riga-azioni"><button class="primario" style="max-width:260px">${nuovo ? 'Crea walkabout' : 'Salva modifiche'}</button><span id="esito"></span></div>
    </form>

    <div id="resto" ${nuovo ? 'hidden' : ''}>
      <h2>Link da condividere</h2>
      <div class="pannello link-box">
        <div id="qr"></div>
        <div class="link-elenco" id="links"></div>
      </div>

      <h2>Contributi raccolti <span id="quanti"></span></h2>
      <div class="pannello">
        <div id="contributi"></div>
        <div class="riga-azioni" style="margin-top:14px">
          <button class="pericolo" id="svuota">Elimina tutti i contributi</button>
          ${diProva ? '' : '<button class="pericolo" id="elimina-walk">Elimina il walkabout</button>'}
        </div>
      </div>

      <h2>Appunti dei facilitatori</h2>
      <div class="pannello"><div id="note"></div></div>
    </div>`;

  $('torna').onclick = elenco;

  // --- tappe
  const disegnaTappe = () => {
    $('tappe').innerHTML = tappe
      .map(
        (t, i) => `
      <div class="riga-tappa">
        <span class="numero">${i + 1}</span>
        <input class="campo" data-i="${i}" data-k="nome" required maxlength="60" placeholder="Nome della tappa" value="${esc(t.nome)}">
        <input class="campo" data-i="${i}" data-k="consegna" maxlength="140" placeholder="Consegna (facoltativa)" value="${esc(t.consegna || '')}">
        <span class="mosse">
          <button type="button" data-su="${i}" ${i === 0 ? 'disabled' : ''} title="Sposta su" aria-label="Sposta su">↑</button>
          <button type="button" data-giu="${i}" ${i === tappe.length - 1 ? 'disabled' : ''} title="Sposta giù" aria-label="Sposta giù">↓</button>
          <button type="button" data-via="${i}" title="Togli la tappa" aria-label="Togli la tappa">✕</button>
        </span>
      </div>`,
      )
      .join('');
    $('tappe').querySelectorAll('input').forEach((el) => (el.oninput = () => (tappe[el.dataset.i][el.dataset.k] = el.value)));
    const sposta = (i, d) => {
      [tappe[i], tappe[i + d]] = [tappe[i + d], tappe[i]];
      disegnaTappe();
    };
    $('tappe').querySelectorAll('[data-su]').forEach((b) => (b.onclick = () => sposta(+b.dataset.su, -1)));
    $('tappe').querySelectorAll('[data-giu]').forEach((b) => (b.onclick = () => sposta(+b.dataset.giu, 1)));
    $('tappe').querySelectorAll('[data-via]').forEach((b) => {
      b.onclick = () => {
        const t = tappe[+b.dataset.via];
        const n = contributi.filter((e) => e.stopId === t.id).length;
        if (n && !confirm(`"${t.nome}" ha ${n} contribut${n === 1 ? 'o' : 'i'}. Restano nella dashboard, ma la tappa sparisce dall'elenco sul telefono. Tolgo la tappa?`)) return;
        tappe.splice(+b.dataset.via, 1);
        disegnaTappe();
      };
    });
  };
  disegnaTappe();
  $('aggiungi').onclick = () => {
    tappe.push({ id: nuovoId().slice(0, 8), nome: '' });
    disegnaTappe();
    $('tappe').querySelector('.riga-tappa:last-child input').focus();
  };

  $('modulo').onsubmit = async (ev) => {
    ev.preventDefault();
    const id = $('f-id').value.trim();
    if (nuovo && tutti.some((w) => w.id === id)) {
      alert('Esiste già un walkabout con questo codice: scegline un altro.');
      return;
    }
    const dati = {
      ...(walk || {}),
      id,
      titolo: $('f-titolo').value.trim(),
      luogo: $('f-luogo').value.trim(),
      tappe: tappe.map((t) => {
        const pulita = { ...t, nome: t.nome.trim() };
        if (t.consegna?.trim()) pulita.consegna = t.consegna.trim();
        else delete pulita.consegna;
        return pulita;
      }),
    };
    try {
      await salvaWalk(dati);
    } catch (e) {
      return errore(e);
    }
    if (nuovo) return scheda(dati, [...tutti, dati]);
    walk = dati;
    $('esito').textContent = '✓ Salvato';
    setTimeout(() => $('esito') && ($('esito').textContent = ''), 2500);
  };

  if (nuovo) return;

  // --- link e QR
  const q = `?w=${encodeURIComponent(walk.id)}`;
  const links = [
    ['Strumento per ragazze e ragazzi', `${base}${q}`],
    ['Dashboard per la restituzione', `${base}dashboard.html${q}`],
    ['Dashboard con appunti dei facilitatori', `${base}dashboard.html${q}&note=1`],
  ];
  $('links').innerHTML = links
    .map(([n, u]) => `<div><b>${n}</b><div class="link-riga"><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a><button class="filtro" data-copia="${esc(u)}">Copia</button></div></div>`)
    .join('');
  $('links').querySelectorAll('[data-copia]').forEach((b) => {
    b.onclick = async () => {
      await navigator.clipboard.writeText(b.dataset.copia);
      b.textContent = 'Copiato';
      setTimeout(() => (b.textContent = 'Copia'), 1500);
    };
  });
  const qr = qrcode(0, 'M');
  qr.addData(links[0][1]);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true }) + '<small>QR dello strumento: da proiettare o stampare</small>';

  // --- contributi
  const pallino = (c, d) => `<i class="pallino ${esc(c)}" title="${esc(DOMANDE[d].opzioni[c]?.etichetta)}"></i>`;
  const disegnaContributi = () => {
    $('quanti').textContent = `(${contributi.length})`;
    $('svuota').disabled = !contributi.length;
    $('contributi').innerHTML = contributi.length
      ? `<div class="tabella">${[...contributi]
          .reverse()
          .map(
            (e) => `
          <div class="riga-contributo">
            <span class="quando">${quando(e.createdAt)}</span>
            <span>${pallino(e.feel, 'feel')}${pallino(e.change, 'change')}<b>${esc(e.stopName)}</b>${e.text ? ` · “${esc(e.text)}”` : ''}</span>
            <span>${e.mediaType ? `<button class="filtro" data-apri="${esc(e.id)}">${e.mediaType === 'photo' ? '📷 Vedi' : '🎙️ Ascolta'}</button>` : ''}</span>
            <button class="pericolo piccolo" data-elimina="${esc(e.id)}">Elimina</button>
          </div>`,
          )
          .join('')}</div>`
      : '<div class="vuoto">Nessun contributo.</div>';
    $('contributi').querySelectorAll('[data-apri]').forEach((b) => {
      b.onclick = async () => {
        const u = await caricaMedia(contributi.find((e) => e.id === b.dataset.apri));
        if (u) window.open(u, '_blank');
      };
    });
    $('contributi').querySelectorAll('[data-elimina]').forEach((b) => {
      b.onclick = async () => {
        const e = contributi.find((x) => x.id === b.dataset.elimina);
        if (!confirm(`Elimino il contributo su "${e.stopName}" delle ${quando(e.createdAt)}? Non si può annullare.`)) return;
        b.disabled = true;
        eliminaContributo(e).catch(errore);
      };
    });
  };
  smetti.push(
    ascoltaContributi(walk.id, (lista) => {
      contributi = lista;
      disegnaContributi();
    }),
    ascoltaNote(walk.id, (lista) => {
      note = lista;
      $('note').innerHTML = note.length
        ? `<div class="tabella">${note
            .map(
              (n) => `<div class="riga-contributo"><span class="quando">${quando(n.createdAt)}</span><span><b>${esc(n.tappa || 'Tutto il percorso')}</b> · ${esc(n.text)}</span><span></span><button class="pericolo piccolo" data-nota="${esc(n.id)}">Elimina</button></div>`,
            )
            .join('')}</div>`
        : '<div class="vuoto">Nessun appunto. Si scrivono dalla dashboard con appunti.</div>';
      $('note').querySelectorAll('[data-nota]').forEach((b) => {
        b.onclick = () => confirm('Elimino questo appunto?') && eliminaNota(note.find((n) => n.id === b.dataset.nota)).catch(errore);
      });
    }),
  );

  const svuota = async () => {
    for (const e of [...contributi]) await eliminaContributo(e);
    for (const n of [...note]) await eliminaNota(n);
  };
  $('svuota').onclick = async () => {
    if (!confirm(`Elimino tutti i ${contributi.length} contributi e gli appunti di "${walk.titolo}"? Non si può annullare.`)) return;
    svuota().catch(errore);
  };
  if (!diProva) {
    $('elimina-walk').onclick = async () => {
      if (!confirm(`Elimino il walkabout "${walk.titolo}" con tutti i suoi contributi? Non si può annullare.`)) return;
      try {
        await svuota();
        await eliminaWalk(walk.id);
        elenco();
      } catch (e) {
        errore(e);
      }
    };
  }
}
