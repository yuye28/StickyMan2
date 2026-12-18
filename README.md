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
      return {'classic':0, 'ninja':100, 'robot':150, 'alien':150, 'flame':250, 'gold':400, 'santa':120,
              'elf':120, 'snowman':160, 'reindeer':180, 'ginger':140, 'capblu':60, 'capverde':60,
              'cilindro':90, 'marinaio':80, 'punk':100, 'giardiniere':80, 'astronauta':160, 'festa':70,
              'gattino':90, 'coniglietto':90, 'mago':170, 'pirata':140, 'cuoco':90, 'cowboy':120,
              'vichingo':150, 'fiorellino':80, 'elica':80, 'dj':110, 'cool':100, 'bandana':70, 'lana':70,
              'afro':110, 'supereroe':130, 'marziano':120, 'principessa':130, 'incappucciato':100,
              'germoglio':70, 'fiocco':60, 'professore':100, 'baffone':80, 'stellina':110, 'ghiaccio':120,
              'magma':150, 'zombie':120, 'fantasma':140, 'vampiro':140, 'samurai':170, 'faraone':160,
              'scimmietta':100, 'orsetto':110, 'panda':130, 'volpe':110, 'unicorno':160, 'draghetto':170,
              'neon':150, 'pompiere':120, 'poliziotto':110, 'dottore':110, 'sportivo':90, 'hippie':100};
    }
    match /usernames/{name} {
      allow get: if request.auth != null && request.auth.token.email_verified == true;
      allow create: if request.auth != null && request.auth.token.email_verified == true
        && request.resource.data.keys().hasOnly(['uid'])
        && request.resource.data.uid == request.auth.uid
        && name.matches('^[a-z0-9_.-]{3,14}$')
        && getAfter(/databases/$(database)/documents/players/$(request.auth.uid)).data.nick.lower() == name;
      allow update, delete: if false;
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
      function isAdmin() { return request.auth.token.email == 'caielliandrea@gmail.com'; }
      function nc(d)     { return ('nickChanges' in d) ? d.nickChanges : 0; }
      function nameOk(s) { return s is string && s.matches('^[A-Za-z0-9_.-]{3,14}$'); }
      function claimedNew() {
        return existsAfter(/databases/$(database)/documents/usernames/$(n().nick.lower()))
          && getAfter(/databases/$(database)/documents/usernames/$(n().nick.lower())).data.uid == uid;
      }
      function claimedOld() {
        return 'nick' in o() && o().nick is string
          && exists(/databases/$(database)/documents/usernames/$(o().nick.lower()))
          && get(/databases/$(database)/documents/usernames/$(o().nick.lower())).data.uid == uid;
      }
      function xpOf(d)   { return ('xp' in d) ? d.xp : 0; }
      function chOf(d)   { return ('chests' in d) ? d.chests : 0; }
      function lvlOf(x)  { return math.floor((1 + math.sqrt(1 + x / 7.5)) / 2); }
      function xpStep()  { return n().xp is int && n().xp - xpOf(o()) >= 0 && n().xp - xpOf(o()) <= 150; }
      function sameNick() { return 'nick' in o() && n().nick == o().nick && nc(n()) == nc(o()); }
      function nickPolicy() {
        return sameNick()
          || (nameOk(n().nick) && claimedNew()
              && (claimedOld() ? (nc(o()) == 0 && nc(n()) == 1) : nc(n()) == nc(o())));
      }
      function validInit() {
        return n().op == 'init' && n().pts is int && n().pts >= 0 && n().pts <= 400
          && n().owned == ['classic'] && n().eq == 'classic' && n().best == 0
          && n().keys().hasOnly(['op','pts','owned','eq','best','nick','rev','updated'])
          && (!('nick' in n()) || (nameOk(n().nick) && claimedNew()));
      }
      function validWin() {
        return only(['pts','best','xp']) && n().op == 'win' && n().pts is int
          && n().pts - o().pts >= 1 && n().pts - o().pts <= 90
          && request.time > o().updated + duration.value(10, 's')
          && (!('xp' in n()) || xpStep())
          && (n().best == o().best
              || (n().best is int && n().best >= 5000 && (o().best == 0 || n().best < o().best)));
      }
      function validRace() {
        return only(['xp']) && n().op == 'race' && xpStep() && n().xp - xpOf(o()) >= 1
          && request.time > o().updated + duration.value(10, 's');
      }
      function validChest() {
        return only(['pts','chests']) && n().op == 'chest' && n().chests is int
          && n().chests == chOf(o()) + 1 && n().chests <= lvlOf(xpOf(o())) - 1
          && n().pts is int && (n().pts - o().pts == 100 || n().pts - o().pts == 1000);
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
        return only(['nick','bio','avatar','nickChanges']) && n().op == 'profile'
          && nickPolicy()
          && (!('bio' in n()) || (n().bio is string && n().bio.size() <= 120))
          && (!('avatar' in n()) || (n().avatar is string && n().avatar.size() <= 12000
              && (n().avatar == '' || n().avatar.matches('data:image/jpeg;base64,.*'))));
      }
      function validEquip() { return only(['eq']) && n().op == 'equip' && n().eq in o().owned; }
      function validClaim() {
        return only(['nick']) && n().op == 'claim' && 'nick' in o() && n().nick == o().nick && claimedNew();
      }
      function validAdmin() {
        return isAdmin() && only(['pts','owned','eq','best','xp']) && n().op == 'admin'
          && (!('xp' in n()) || (n().xp is int && n().xp >= 0 && n().xp <= 1000000))
          && n().pts is int && n().pts >= 0 && n().pts <= 1000000
          && n().owned is list && n().owned.hasAll(o().owned) && n().eq in n().owned
          && n().best is int && n().best >= 0;
      }

      allow read:   if ok();
      allow create: if ok() && stamped() && validInit();
      allow update: if ok() && stamped()
                    && (validWin() || validRace() || validChest() || validBuy() || validEquip() || validProfile() || validClaim() || validAdmin());
    }
  }
}
```

**Livelli e forzieri:** ogni gara dà esperienza (XP). Il livello L si raggiunge a 30·L·(L-1) XP; ogni livello sblocca un forziere
con 100 punti (1% di probabilità di trovarne 1000) e, ai livelli indicati, una nuova mappa. Mappe: livello 1 le prime due, poi una
nuova a ogni livello fino al 17. Le regole impediscono di aprire più forzieri dei livelli raggiunti e di ottenere premi diversi da
100 o 1000. Il sorteggio dell'1% è fatto dal gioco (le regole non possono generare numeri casuali).

Con queste regole il server accetta solo mosse possibili nel gioco: una vittoria (al massimo +90 punti e non più di una
ogni 10 secondi), un acquisto al prezzo esatto, il cambio di skin tra quelle possedute, il cambio nome, il salvataggio del profilo (nome, bio, foto piccola).
I nomi utente sono unici (si prenotano nella raccolta `usernames`) e ognuno si può cambiare una sola volta: il vecchio nome resta occupato.
L'unico account che può assegnarsi punti e skin a piacere è quello del fondatore (`caielliandrea@gmail.com`, con email confermata).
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

## 4. Fondatore (admin)

L'account `caielliandrea@gmail.com` (con email confermata) ha in più:
- la skin **Fondatore** (non si può comprare) e la stella ★ accanto al nome in gara;
- il **Pannello fondatore** nel menu: elenco delle partite in corso, **Guarda** (entri invisibile come spettatore, tocca lo schermo per cambiare giocatore),
  **Entra** (entri nella stanza anche se è piena), **Espelli** un giocatore, **+1000 punti**, **Sblocca tutte le skin**, **Invincibile**, **Super velocità** e il tasto **Avanti** in gara.
  Con gli strumenti attivi la gara non dà punti né record.

Il server delle stanze controlla davvero chi sei: il gioco gli manda il token di accesso Firebase e il server lo verifica con le chiavi pubbliche di Google
(un altro utente non può usare i comandi admin, nemmeno modificando il gioco nel browser). Perché funzioni, su Render aggiungi nel servizio **Environment**:
- `FIREBASE_PROJECT_ID` = il tuo `projectId` di Firebase (lo stesso di `config.js`).
- (facoltativa) `ADMIN_EMAIL` per cambiare l'indirizzo del fondatore. In quel caso cambia lo stesso indirizzo nelle regole Firestore (funzione `isAdmin`) e in `index.html` (`ADMIN_EMAIL`).

Dopo aver cambiato le regole Firestore e caricato i file, entra con l'account fondatore: la skin si sblocca da sola.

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
- Per aggiungerlo alla Home del telefono: apri il link nel browser e scegli "Aggiungi a Home".
