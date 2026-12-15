// Configurazione dei walkabout. È l'unico file da toccare per preparare un'uscita.
//
// Ogni walkabout ha un codice (la chiave qui sotto) che va nell'indirizzo:
//   index.html?w=q4       → strumento per ragazze e ragazzi
//   dashboard.html?w=q4   → dashboard per la restituzione
//
// Le tappe: `lat` e `lng` sono facoltativi (servono per mostrare la tappa sulla
// mappa anche quando il telefono non dà la posizione). `consegna` è la frase
// che compare al momento della foto o del suono; se manca si usano le due
// consegne standard.

export const WALKS = {
  q1: {
    titolo: 'Walkabout Quartiere 1',
    luogo: 'San Jacopino – Cascine',
    centro: [43.7842, 11.2345],
    // TAPPE DA CONFERMARE: riprese dal walkabout del 20/07/2026.
    tappe: [
      { id: 'maragliano', nome: 'Giardino di Maragliano' },
      { id: 'dallapiccola', nome: 'Piazza Dalla Piccola' },
      { id: 'grillo', nome: 'Centro "Il Grillo Parlante"' },
      { id: 'cascine', nome: 'Parco delle Cascine' },
    ],
  },
  q4: {
    titolo: 'Walkabout Quartiere 4',
    luogo: 'Isolotto',
    centro: [43.7722, 11.2085],
    // TAPPE DA CONFERMARE: riprese dal walkabout del 22/07/2026.
    tappe: [
      { id: 'kantiere', nome: 'Il Kantiere' },
      { id: 'gaber', nome: 'Piazza Gaber' },
      { id: 'biblioteca', nome: 'BiblioteCaNova Isolotto' },
      { id: 'argingrosso', nome: "Parco dell'Argingrosso" },
    ],
  },
  // Walkabout di prova: usalo per fare pratica, i dati non si mescolano agli altri.
  prova: {
    titolo: 'Walkabout di prova',
    luogo: 'Prova',
    centro: [43.7722, 11.2085],
    tappe: [
      { id: 'uno', nome: 'Tappa 1' },
      { id: 'due', nome: 'Tappa 2' },
    ],
  },
};

export const WALK_PREDEFINITO = 'prova';

// Durata massima di una registrazione, in secondi.
export const AUDIO_MAX_SEC = 20;

export const COLORI = ['verde', 'giallo', 'rosso'];

export const DOMANDE = {
  feel: {
    titolo: 'Come ti fa sentire questo posto?',
    opzioni: {
      verde: { etichetta: 'Sto bene', frase: 'Qui mi rilasso, mi piace starci' },
      giallo: { etichetta: 'Mi è indifferente', frase: 'Non mi dice niente, ci passo e basta' },
      rosso: { etichetta: 'Non mi piace', frase: 'Qui mi sento a disagio o mi annoio' },
    },
  },
  change: {
    titolo: 'Cambieresti qualcosa di questo posto?',
    opzioni: {
      verde: { etichetta: 'Va bene così', frase: 'Mi piace com’è, non lo cambierei' },
      giallo: { etichetta: 'Si può migliorare', frase: 'Mi piace, ma manca qualcosa' },
      rosso: { etichetta: 'Lo cambierei', frase: 'Ci sono tante cose che vorrei diverse' },
    },
  },
};

export const CONSEGNE = {
  piace: 'Qualcosa che ti piace o non ti piace di questo posto',
  cambio: 'Qualcosa che cambieresti o miglioreresti di questo posto',
};

export function walkCorrente() {
  const p = new URLSearchParams(location.search).get('w');
  const id = p && WALKS[p] ? p : WALK_PREDEFINITO;
  return { id, ...WALKS[id] };
}
