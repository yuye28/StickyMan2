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
      return {'classic':0, 'ninja':120, 'robot':200, 'alien':180, 'flame':300, 'gold':600, 'santa':100,
              'elf':100, 'snowman':140, 'reindeer':160, 'ginger':120, 'capblu':40, 'capverde':40,
              'cilindro':80, 'marinaio':70, 'punk':110, 'giardiniere':70, 'astronauta':220, 'festa':60,
              'gattino':80, 'coniglietto':80, 'mago':240, 'pirata':200, 'cuoco':80, 'cowboy':130,
              'vichingo':190, 'fiorellino':70, 'elica':90, 'dj':140, 'cool':100, 'bandana':60, 'lana':60,
              'afro':110, 'supereroe':200, 'marziano':150, 'principessa':170, 'incappucciato':120,
              'germoglio':60, 'fiocco':50, 'professore':110, 'baffone':70, 'stellina':130, 'ghiaccio':180,
              'magma':260, 'zombie':150, 'fantasma':210, 'vampiro':230, 'samurai':280, 'faraone':300,
              'scimmietta':90, 'orsetto':100, 'panda':160, 'volpe':120, 'unicorno':320, 'draghetto':400,
              'neon':250, 'pompiere':130, 'poliziotto':110, 'dottore':100, 'sportivo':80, 'hippie':90};
    }
    match /usernames/{name} {
      allow get: if request.auth != null && request.auth.token.email_verified == true;
      allow create: if request.auth != null && request.auth.token.email_verified == true
        && request.resource.data.keys().hasOnly(['uid'])
        && request.resource.data.uid == request.auth.uid
        && name.matches('^[a-z0-9_.-]{3,14}$')
        && getAfter(/databases/$(database)/documents/players/$(request.auth.uid)).data.nick.lower() == name;
      allow update: if false;
      allow delete: if request.auth != null && request.auth.token.email_verified == true
        && resource.data.uid == request.auth.uid;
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
      function xpStep()  { return n().xp is int && n().xp - xpOf(o()) >= 0 && n().xp - xpOf(o()) <= (bxOf(o(), 'x') > nowMs() ? 300 : 150); }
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
        return only(['pts','best','xp','elo','rg','st']) && eloOk() && stOk() && n().op == 'win' && n().pts is int
          && n().pts - o().pts >= 1 && n().pts - o().pts <= (bxOf(o(), 'p') > nowMs() ? 180 : 90)
          && request.time > o().updated + duration.value(10, 's')
          && (!('xp' in n()) || xpStep())
          && (n().best == o().best
              || (n().best is int && n().best >= 5000 && (o().best == 0 || n().best < o().best)));
      }
      function validRace() {
        return only(['xp','elo','rg','st']) && eloOk() && stOk() && n().op == 'race' && xpStep() && n().xp - xpOf(o()) >= 1
          && request.time > o().updated + duration.value(10, 's');
      }
      function cardIds() { return ['p1','p5','p12','p24','x1','x5','x12','x24']; }
      function gc(m, c)  { return (c in m) ? m[c] : 0; }
      function invOf(d)  { return ('inv' in d) ? d.inv : {}; }
      function invSum(m) { return gc(m,'p1')+gc(m,'p5')+gc(m,'p12')+gc(m,'p24')+gc(m,'x1')+gc(m,'x5')+gc(m,'x12')+gc(m,'x24'); }
      function invUp(m, b)   { return gc(m,'p1') >= gc(b,'p1') && gc(m,'p5') >= gc(b,'p5') && gc(m,'p12') >= gc(b,'p12') && gc(m,'p24') >= gc(b,'p24') && gc(m,'x1') >= gc(b,'x1') && gc(m,'x5') >= gc(b,'x5') && gc(m,'x12') >= gc(b,'x12') && gc(m,'x24') >= gc(b,'x24'); }
      function invDown(m, b) { return gc(m,'p1') <= gc(b,'p1') && gc(m,'p5') <= gc(b,'p5') && gc(m,'p12') <= gc(b,'p12') && gc(m,'p24') <= gc(b,'p24') && gc(m,'x1') <= gc(b,'x1') && gc(m,'x5') <= gc(b,'x5') && gc(m,'x12') <= gc(b,'x12') && gc(m,'x24') <= gc(b,'x24'); }
      function bxOf(d, k) { return ('bx' in d && k in d.bx) ? d.bx[k] : 0; }
      function nowMs()   { return request.time.toMillis(); }
      function baseOf(k) { return bxOf(o(), k) > nowMs() ? bxOf(o(), k) : nowMs(); }
      function bxGood(k, h) {
        return bxOf(n(), k) >= baseOf(k) + h * 3600000 - 600000 && bxOf(n(), k) <= baseOf(k) + h * 3600000 + 600000;
      }
      function used(c) { return gc(invOf(n()), c) == gc(invOf(o()), c) - 1; }
      function bchOf(d)  { return ('bch' in d) ? d.bch : 0; }
      function glOf(d)   { return ('gl' in d) ? d.gl : []; }
      function stOk()    { return !('st' in n()) || (n().st is map && n().st.size() <= 16); }
      function goals() {
        return {'r1':[30,10,0], 'r10':[80,40,0], 'r30':[150,80,1], 'r100':[300,200,2], 'w1':[40,20,0], 'w5':[100,50,1], 'w25':[250,150,2], 'w100':[500,400,3], 'p5':[60,30,0], 'p25':[150,100,1], 'e1':[40,20,0], 'e10':[150,80,1], 'c1':[20,10,0], 'c10':[80,40,0], 'c50':[200,100,1], 's3':[40,20,0], 's10':[120,60,1], 's25':[250,120,1], 'l5':[60,0,0], 'l10':[150,0,1], 'l20':[300,0,2], 'k5':[100,60,1], 'k25':[300,200,2], 'm1100':[200,100,1], 'm1300':[400,250,2], 'plat':[1000,0,3]};
      }
      function dgoals() {
        return {'d01':[15,10,0], 'd02':[20,10,0], 'd03':[30,15,0], 'd04':[45,25,0], 'd05':[70,35,0], 'd06':[35,20,0], 'd07':[20,10,0], 'd08':[35,20,0], 'd09':[50,30,0], 'd10':[70,40,1], 'd11':[90,50,1], 'd12':[25,15,0], 'd13':[35,20,0], 'd14':[45,25,0], 'd15':[70,35,1], 'd16':[25,15,0], 'd17':[40,25,0], 'd18':[55,30,0], 'd19':[75,40,1], 'd20':[25,15,0], 'd21':[35,20,0], 'd22':[45,25,0], 'd23':[80,45,1], 'd24':[25,10,0], 'd25':[45,20,0], 'd26':[55,25,0], 'd27':[80,40,1], 'd28':[30,20,0], 'd29':[60,40,0], 'd30':[100,60,1]};
      }
      function lastGoal() { return n().gl[n().gl.size() - 1]; }
      function validChest() {
        return n().op == 'chest' && n().chests is int && n().chests == chOf(o()) + 1
          && n().chests <= lvlOf(xpOf(o())) - 1 + bchOf(o()) && n().pts is int
          && (
            (n().diff(o()).affectedKeys().hasOnly(['pts','chests','op','rev','updated'])
              && n().pts - o().pts >= 0 && (n().pts - o().pts <= 100 || n().pts - o().pts == 1000))
            || (n().diff(o()).affectedKeys().hasOnly(['owned','chests','op','rev','updated'])
              && n().owned is list && n().owned.size() == o().owned.size() + 1
              && n().owned.hasAll(o().owned)
              && n().owned[n().owned.size() - 1] in prices()
              && !(n().owned[n().owned.size() - 1] in o().owned))
            || (n().diff(o()).affectedKeys().hasOnly(['inv','chests','op','rev','updated'])
              && n().inv is map && n().inv.keys().hasOnly(cardIds())
              && invSum(invOf(n())) == invSum(invOf(o())) + 1 && invUp(invOf(n()), invOf(o())))
          );
      }
      function cardInfo() { return {'p1':['p',1], 'p5':['p',5], 'p12':['p',12], 'p24':['p',24], 'x1':['x',1], 'x5':['x',5], 'x12':['x',12], 'x24':['x',24]}; }
      function otherK(k) { return k == 'p' ? 'x' : 'p'; }
      function validUse() {
        return only(['inv','bx','use']) && n().use in cardInfo()
          && n().inv is map && n().inv.keys().hasOnly(cardIds())
          && n().bx is map && n().bx.keys().hasOnly(['p','x'])
          && invSum(invOf(n())) == invSum(invOf(o())) - 1 && invDown(invOf(n()), invOf(o()))
          && used(n().use)
          && useOk(cardInfo()[n().use]);
      }
      function useOk(ci) {
        return bxGood(ci[0], ci[1]) && bxOf(n(), otherK(ci[0])) == bxOf(o(), otherK(ci[0]));
      }
      function validGoal() {
        return only(['pts','xp','bch','gl','owned'])
          && n().gl is list && n().gl.size() == glOf(o()).size() + 1
          && n().gl.hasAll(glOf(o())) && !(lastGoal() in glOf(o()))
          && n().pts is int && n().xp is int && n().bch is int
          && goalOk(goals()[lastGoal()]);
      }
      function goalOk(r) {
        return n().pts - o().pts == r[0]
          && n().xp - xpOf(o()) == r[1]
          && n().bch - bchOf(o()) == r[2]
          && (lastGoal() == 'plat'
              ? (lvlOf(xpOf(o())) >= 75 && n().owned is list && n().owned.size() == o().owned.size() + 1
                 && n().owned.hasAll(o().owned) && n().owned[n().owned.size() - 1] == 'platino')
              : n().owned == o().owned);
      }
      function dayNow() { return math.floor(nowMs() / 86400000); }
      function dcOf(d)  { return ('dc' in d) ? d.dc : {'d': 0, 'i': []}; }
      function lastDaily() { return n().dc.i[n().dc.i.size() - 1]; }
      function validDaily() {
        return only(['pts','xp','bch','dc'])
          && n().dc is map && n().dc.keys().hasOnly(['d','i'])
          && n().dc.d is int && n().dc.i is list
          && n().dc.d >= dayNow() - 1 && n().dc.d <= dayNow() + 1
          && n().dc.i.size() >= 1 && n().dc.i.size() <= 3
          && n().pts is int && n().xp is int && n().bch is int
          && (dcOf(o()).d == n().dc.d
              ? (n().dc.i.size() == dcOf(o()).i.size() + 1 && n().dc.i.hasAll(dcOf(o()).i) && !(lastDaily() in dcOf(o()).i))
              : (n().dc.d > dcOf(o()).d && n().dc.i.size() == 1))
          && dailyOk(dgoals()[lastDaily()]);
      }
      function dailyOk(r) {
        return n().pts - o().pts == r[0] && n().xp - xpOf(o()) == r[1] && n().bch - bchOf(o()) == r[2];
      }
      function validProbe() { return only(['pr']) && n().pr == 1; }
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
      function notBanned() { return !('banned' in o()) || o().banned != true; }
      function eloOf(d)  { return ('elo' in d) ? d.elo : 1000; }
      function rgOf(d)   { return ('rg' in d) ? d.rg : 0; }
      function eloOk() {
        return !('elo' in n()) || (n().elo is int && n().elo >= 0 && n().elo <= 4000
          && n().elo - eloOf(o()) <= 40 && eloOf(o()) - n().elo <= 40
          && n().rg is int && n().rg - rgOf(o()) >= 0 && n().rg - rgOf(o()) <= 1);
      }
      function validRank() {
        return only(['elo','rg']) && n().op == 'rank'
          && n().elo is int && n().elo >= 0 && n().elo <= 4000
          && n().elo - eloOf(o()) <= 40 && eloOf(o()) - n().elo <= 40
          && n().rg is int && n().rg == rgOf(o()) + 1
          && request.time > o().updated + duration.value(10, 's');
      }
      allow read:   if ok() || (request.auth != null && request.auth.token.email_verified == true && isAdmin());
      allow create: if ok() && stamped() && validInit();
      allow delete: if ok() && notBanned();
      allow update: if request.auth != null && request.auth.token.email_verified == true && isAdmin() && stamped()
                    && (n().op == 'admin' || n().op == 'adminx')
                    && n().diff(o()).affectedKeys().hasOnly(['pts','owned','eq','best','xp','banned','inv','bx','op','rev','updated']);
      allow update: if ok() && stamped() && notBanned()
                    && ((n().op == 'win' && validWin()) || (n().op == 'race' && validRace())
                        || (n().op == 'chest' && validChest()) || (n().op == 'use' && validUse())
                        || (n().op == 'goal' && validGoal()) || (n().op == 'daily' && validDaily())
                        || (n().op == 'buy' && validBuy()) || (n().op == 'equip' && validEquip())
                        || (n().op == 'profile' && validProfile()) || (n().op == 'claim' && validClaim())
                        || (n().op == 'rank' && validRank()) || (n().op == 'probe' && validProbe()));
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
