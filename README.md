# Walkabout – Fioriture Civiche

Micro app per i walkabout con le ragazze e i ragazzi adolescenti (Quartiere 1 e Quartiere 4, Firenze).

- `index.html?w=CODICE` – lo strumento sul telefono: tappa → come ti fa sentire → cambieresti qualcosa → foto o suono → parola libera.
- `dashboard.html?w=CODICE` – la dashboard in tempo reale per la restituzione: mappa, colori per tappa, foto, suoni e parole, esportazione CSV.
- `dashboard.html?w=CODICE&note=1` – la stessa dashboard con gli appunti dei facilitatori.

Sito pubblicato con GitHub Pages: `https://fioriture-civiche.github.io/walkabout/` (strumento) e `https://fioriture-civiche.github.io/walkabout/dashboard.html` (dashboard), seguiti da `?w=CODICE`.

I codici dei walkabout (`q1`, `q4`, `prova`) e le tappe si definiscono in `js/config.js`.

## Dati raccolti

Per ogni contributo: tappa, due risposte a colori, consegna scelta, foto o audio (massimo 20 secondi), testo facoltativo, posizione del telefono, ora, e un identificativo casuale del dispositivo (serve solo a contare i partecipanti). Non si chiedono nomi. Le foto vengono ridotte e ripulite dai metadati prima dell'invio.

Ogni contributo è salvato prima sul telefono e poi inviato: se la rete cade, parte da solo appena torna (la pagina deve restare aperta).

## Modalità demo e modalità reale

Finché `js/firebase-config.js` è vuoto l'app funziona in **modalità demo**: i dati restano nel browser del singolo dispositivo. Serve per provare, non per il walkabout.

Per la modalità reale serve un progetto Firebase sul **piano gratuito** (Spark, senza carta di credito). Si usano solo Firestore e Hosting: foto e suoni vengono salvati in Firestore, quindi non serve Storage.

1. Creare il progetto su console.firebase.google.com e attivare **Firestore** (regione europea, es. `eur3`).
2. Registrare un'app web e incollare la configurazione in `js/firebase-config.js`.
3. Pubblicare regole e sito: `firebase deploy`.

## Identità visiva

`css/identita.css` e `vendor/poppins/` sono una copia del repository `Fioriture-Civiche/identita`, che è la fonte unica di colori, carattere e marchio. Le modifiche si fanno lì e poi si ricopiano qui.

## Provare in locale

    python3 -m http.server 8000

poi aprire `http://localhost:8000/index.html?w=prova`. Fotocamera, microfono e posizione funzionano solo su `localhost` o in HTTPS.

## Attenzione

Con le regole incluse, chi conosce l'indirizzo può leggere e aggiungere contributi; nessuno può modificarli o cancellarli dall'app (si fa dalla console Firebase). Trattandosi di foto e voci di minorenni, prima dell'uso vanno definiti informativa, consensi dei genitori e tempi di conservazione.
