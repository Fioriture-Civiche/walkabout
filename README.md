# Walkabout – Fioriture Civiche

Micro app per i walkabout con le ragazze e i ragazzi adolescenti (Quartiere 1 e Quartiere 4, Firenze).

Tre pagine, due tipi di persone:

**Chi partecipa** (ragazze e ragazzi) riceve un link o un QR:

- `index.html?w=CODICE` – il walkabout sul telefono: tappa → come ti fa sentire → cambieresti qualcosa → foto o suono → parola libera.
- `dashboard.html?w=CODICE` – la dashboard in tempo reale per la restituzione: mappa, colori per tappa, foto, suoni e parole.

**Chi organizza** entra con l'account Google in:

- `gestione.html` – creare un walkabout (ognuno ha il suo codice e quindi il suo link), aggiungere, togliere e riordinare le tappe, posizionarle sulla mappa, copiare link e QR, scaricare i dati in CSV, cancellare singoli contributi o tutto. Chi è entrato nella gestione vede nella dashboard anche gli appunti dei facilitatori e lo scarico dei dati.

Sito pubblicato con GitHub Pages: `https://fioriture-civiche.github.io/walkabout/`.

Ogni uscita è un walkabout a sé: per un'uscita nuova si crea un walkabout nuovo dalla gestione, così i dati non si mescolano. Il walkabout `prova` esiste sempre e serve per fare pratica.

Può gestire chi entra con un account `@agenzialama.eu`, più gli indirizzi aggiunti a mano nella raccolta `gestori` di Firestore (un documento per indirizzo, con l'email come nome). La regola è in `firestore.rules`.

## Dati raccolti

Per ogni contributo: tappa, due risposte a colori, consegna scelta, foto o audio (massimo 20 secondi), testo facoltativo, posizione del telefono (con la sua precisione in metri), ora, e un identificativo casuale del dispositivo (serve solo a contare i partecipanti). Non si chiedono nomi. Le foto vengono ridotte e ripulite dai metadati prima dell'invio.

Ogni contributo è salvato prima sul telefono e poi inviato: se la rete cade, parte da solo appena torna (la pagina deve restare aperta).

## Modalità demo e modalità reale

Finché `js/firebase-config.js` è vuoto l'app funziona in **modalità demo**: i dati restano nel browser del singolo dispositivo. Serve per provare, non per il walkabout.

Per la modalità reale serve un progetto Firebase sul **piano gratuito** (Spark, senza carta di credito). Si usano solo Firestore e Hosting: foto e suoni vengono salvati in Firestore, quindi non serve Storage.

1. Creare il progetto su console.firebase.google.com e attivare **Firestore** (regione europea, es. `eur3`).
2. In **Authentication** attivare l'accesso con Google e aggiungere il dominio del sito tra i domini autorizzati.
3. Registrare un'app web e incollare la configurazione in `js/firebase-config.js`.
4. Pubblicare il contenuto di `firestore.rules` (console → Firestore → Regole).

## Identità visiva

`css/identita.css` e `vendor/poppins/` sono una copia del repository `Fioriture-Civiche/identita`, che è la fonte unica di colori, carattere e marchio. Le modifiche si fanno lì e poi si ricopiano qui.

## Provare in locale

    python3 -m http.server 8000

poi aprire `http://localhost:8000/index.html?w=prova`. Fotocamera, microfono e posizione funzionano solo su `localhost` o in HTTPS.

## Attenzione

Con le regole incluse, chi conosce il link di un walkabout può leggere e aggiungere contributi; solo chi gestisce può cancellarli e può leggere o scrivere gli appunti dei facilitatori. Lo scarico in CSV è riservato a chi gestisce, ma i contributi restano leggibili da chi ha il link (sono quelli che la dashboard mostra). Trattandosi di foto e voci di minorenni, prima dell'uso vanno definiti informativa, consensi dei genitori e tempi di conservazione.

## Mappa della dashboard

Sulla mappa c'è un cerchio per luogo, non uno per contributo: il numero al centro dice quanti contributi, gli spicchi come ci si sente; toccandolo si aprono risposte, parole e foto. I contributi di una tappa prevista stanno dove i facilitatori hanno messo la tappa in gestione, perché il GPS dei telefoni può sbagliare di centinaia di metri. La posizione dei telefoni decide solo dove disegnare i luoghi aggiunti lungo il percorso (e le tappe non posizionate); resta comunque nel CSV.
