# Stickyman2

Corsa di stickman a ragnatela. Fatto da Yuye.

Tieni premuto lo schermo (o la barra spaziatrice) per lanciare la ragnatela, lascia per volare.
Gioca contro l'IA, scegli mappa e difficoltà, guadagna punti e compra le skin nel negozio.

## 1. Pubblicarlo su GitHub Pages

1. Crea su GitHub un repository pubblico (per esempio `stickyman2`).
2. Carica tutti i file di questa cartella nella radice del repository (compreso `.nojekyll`).
3. Vai in **Settings → Pages**, scegli **Deploy from a branch**, branch `main`, cartella `/ (root)`, poi **Save**.
4. Dopo uno o due minuti il gioco è online su `https://TUO-NOME.github.io/stickyman2/`.

Senza altri passaggi il gioco funziona già: punti, skin e record si salvano nel browser di chi gioca.

## 2. Account e salvataggio nel cloud (facoltativo)

Con un account (email e password) punti, skin e record restano salvati anche cambiando telefono.
Usa Firebase di Google, che ha un piano gratuito.

1. Vai su https://console.firebase.google.com e crea un progetto.
2. **Aggiungi app → Web** (icona `</>`). Copia i valori `apiKey`, `authDomain`, `projectId`, `appId`.
3. **Authentication → Metodo di accesso**: attiva **Email/password**.
4. **Authentication → Impostazioni → Domini autorizzati**: aggiungi `TUO-NOME.github.io`.
5. **Firestore Database → Crea database** (modalità produzione), poi nella scheda **Regole** incolla:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function prices() {
      return {'classic':0, 'ninja':100, 'robot':150, 'alien':150, 'flame':250, 'gold':400,
              'santa':120, 'elf':120, 'snowman':160, 'reindeer':180, 'ginger':140};
    }
    match /players/{uid} {
      function ok()      { return request.auth != null && request.auth.uid == uid
                                  && request.auth.token.email_verified == true; }
      function n()       { return request.resource.data; }
      function o()       { return resource.data; }
      function stamped() { return n().updated == request.time; }
      function only(keys) {
        return n().diff(o()).affectedKeys().hasOnly(keys.concat(['op','rev','updated']));
      }
      function validInit() {
        return n().op == 'init' && n().pts is int && n().pts >= 0 && n().pts <= 400
          && n().owned == ['classic'] && n().eq == 'classic' && n().best == 0
          && n().keys().hasOnly(['op','pts','owned','eq','best','nick','rev','updated'])
          && (!('nick' in n()) || (n().nick is string && n().nick.size() <= 14));
      }
      function validWin() {
        return only(['pts','best']) && n().op == 'win' && n().pts is int
          && n().pts - o().pts >= 1 && n().pts - o().pts <= 90
          && request.time > o().updated + duration.value(10, 's')
          && (n().best == o().best
              || (n().best is int && n().best >= 5000 && (o().best == 0 || n().best < o().best)));
      }
      function validBuy() {
        return only(['pts','owned','eq','bought']) && n().op == 'buy'
          && n().bought in prices() && !(n().bought in o().owned)
          && n().owned == o().owned.concat([n().bought])
          && n().pts is int && n().pts >= 0
          && n().pts == o().pts - prices()[n().bought]
          && n().eq == n().bought;
      }
      function validProfile() {
        return only(['nick','bio','avatar']) && n().op == 'profile'
          && n().nick is string && n().nick.size() >= 3 && n().nick.size() <= 14
          && (!('bio' in n()) || (n().bio is string && n().bio.size() <= 120))
          && (!('avatar' in n()) || (n().avatar is string && n().avatar.size() <= 12000
              && (n().avatar == '' || n().avatar.matches('data:image/jpeg;base64,.*'))));
      }
      function validEquip() { return only(['eq']) && n().op == 'equip' && n().eq in o().owned; }
      function validNick()  { return only(['nick']) && n().op == 'nick'
                                     && n().nick is string && n().nick.size() <= 14; }

      allow read:   if ok();
      allow create: if ok() && stamped() && validInit();
      allow update: if ok() && stamped()
                    && (validWin() || validBuy() || validEquip() || validNick() || validProfile());
    }
  }
}
```

Con queste regole il server accetta solo mosse possibili nel gioco: una vittoria (al massimo +90 punti e non più di una
ogni 10 secondi), un acquisto al prezzo esatto, il cambio di skin tra quelle possedute, il cambio nome, il salvataggio del profilo (nome, bio, foto piccola).
Se qualcuno cambia i punti dalla console del browser, il salvataggio viene rifiutato dal server e il gioco ripristina i
dati veri dell'account. Il record (`best`) può solo migliorare e non scende sotto 5 secondi.

Se dopo aver incollato le regole il salvataggio non funziona (le regole non sono state provate su un vero progetto Firebase),
usa temporaneamente quelle semplici: `allow read, write: if request.auth != null && request.auth.uid == uid && request.auth.token.email_verified == true;`
e scrivimi il messaggio di errore che vedi.

6. Apri `config.js` nel tuo repository e scrivi i quattro valori copiati al punto 2. Salva (commit).
7. Ricarica il gioco: nel menu compare il pulsante **Account e salvataggio**.

Verifica email: dopo la registrazione Firebase invia un link di conferma. Finché non lo apri, il salvataggio nel cloud
resta spento (le regole sopra lo bloccano anche sul server). Le email partono da Firebase e a volte finiscono nello spam.
Puoi cambiare testo e mittente in **Authentication → Modelli**.

Come funziona la sincronizzazione: i punti, le skin e il record del tuo account stanno nel cloud. Alla prima registrazione
il gioco regala **100 punti di benvenuto** e trasferisce i progressi fatti sul dispositivo fino a un massimo di altri 300 punti (le skin comprate vengono riconvertite
in punti). Se accedi a un account che esiste già, valgono i dati dell'account. Il gioco invia una richiesta a ogni vittoria,
acquisto, cambio skin o cambio nome.

## 3. Multiplayer online con il server su Render

Il server delle stanze è nella cartella `server/` (nessuna dipendenza, solo Node). Dà tre modalità:
**contro i bot** (nessun server), **partita veloce** (il server mette insieme giocatori con la stessa difficoltà, parte da sola
dopo qualche secondo, mappa a caso) e **stanza privata** (codice di 4 lettere da dare agli amici).

1. Su Render: **New → Web Service**, scegli lo stesso repository.
2. Compila così:
   - **Root Directory:** `server`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
   - **Instance Type:** Free
3. In **Environment** aggiungi la variabile `ALLOWED_ORIGINS` con l'indirizzo del tuo sito (quello dello Static Site, per esempio
   `https://stickyman2-xxxx.onrender.com`, senza `/` finale). Così solo il tuo gioco può usare il server.
4. Crea il servizio. Quando è **Live**, copia il suo indirizzo (tipo `https://stickyman2-server.onrender.com`).
5. Apri `config.js` e scrivi quell'indirizzo in `window.YUYE_SERVER = "..."`. Salva (commit).
6. Apri il gioco: nel menu compare **Partita veloce**. Per provare serve un secondo telefono o una finestra anonima.

Nota sul piano gratuito: dopo 15 minuti senza giocatori Render mette il server a dormire. La prima connessione dopo la pausa
può richiedere fino a un minuto: il gioco lo sveglia appena apri la pagina e mostra un messaggio mentre aspetta.
Per tenerlo sempre pronto serve un piano a pagamento.

## Limiti da conoscere

- **Barare:** modificare i punti dalla console non funziona più sull'account, perché le regole sopra controllano ogni
  salvataggio. Resta possibile, per chi sa programmare, inviare a Firestore finte vittorie a mano: ogni vittoria vale
  al massimo 90 punti e deve distanziarsi di 10 secondi dalla precedente, quindi è lento, ma non impossibile. Un blocco
  totale richiede che la gara sia verificata dal server (Cloud Functions, piano Blaze). Finché non c'è una classifica
  pubblica, chi bara danneggia solo se stesso. I progressi salvati solo sul dispositivo (senza account) si possono
  sempre modificare.
- **Online:** lo stato delle gare passa dal server delle stanze senza controlli: un giocatore esperto potrebbe teletrasportarsi nella
  propria gara. I punti però restano protetti dalle regole di Firestore (massimo 90 per vittoria, una ogni 10 secondi).
- **Bonus di benvenuto:** i 100 punti si ricevono una volta per account. Chi crea tanti account con email diverse può ripetere il bonus.
- I nomi utente non sono unici.
- Per aggiungerlo alla Home del telefono: apri il link nel browser e scegli "Aggiungi a Home".
