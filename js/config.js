// Testi e impostazioni comuni.
//
// I walkabout (titolo, tappe) si creano e si modificano dalla pagina di
// gestione (gestione.html) e stanno nel database. Qui resta solo quello di
// prova, che esiste sempre: serve per fare pratica senza sporcare i dati veri.

export const WALKS = {
  prova: {
    titolo: 'Walkabout di prova',
    luogo: 'Prova',
    tappe: [
      { id: 'uno', nome: 'Tappa 1' },
      { id: 'due', nome: 'Tappa 2' },
    ],
  },
};

// Dove si apre la mappa quando non c'è ancora nessun punto (Firenze ovest).
export const CENTRO_MAPPA = [43.778, 11.222];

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
  mipiace: 'Qualcosa che ti piace di questo posto',
  nonmipiace: 'Qualcosa che non ti piace di questo posto',
  cambio: 'Qualcosa che cambieresti di questo posto',
};

// Etichette dei contributi arrivati prima che la consegna fosse divisa in tre.
export const CONSEGNE_VECCHIE = {
  piace: 'Qualcosa che ti piace o non ti piace di questo posto',
};

export function codiceWalk() {
  return new URLSearchParams(location.search).get('w');
}
