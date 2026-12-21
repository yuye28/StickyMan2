# Stickyman2 → Google Play Store

Questa cartella impacchetta il tuo gioco (che è già su Render) in un'app Android con **Capacitor**.
Il gioco e il server restano su Render/Firebase: l'app è un "guscio" che li mostra a schermo intero.
Quando aggiorni il gioco su GitHub basta rifare `sync` e ricostruire l'app.

## 0. Cosa ti serve (una volta sola)
- Un PC (Windows/Mac/Linux). Dal telefono non si può.
- **Node.js LTS** (nodejs.org) e **Android Studio** (developer.android.com/studio).
- Account **Google Play Console**: 25 $ una tantum (play.google.com/console).
- Questo repo scaricato in locale (con il tuo `config.js` vero nella cartella principale, accanto a `index.html`).

## 1. Preparazione Firebase e Render (IMPORTANTE)
1. **Firebase → Authentication → Impostazioni → Domini autorizzati**: aggiungi `localhost`
   (l'app Android gira su `https://localhost`). Senza questo il login non funziona.
2. **Render → servizio StickyMan28 → Environment**: se hai la variabile `ALLOWED_ORIGINS`, aggiungi
   `https://localhost` alla lista (separata da virgola). Se non esiste, non fare nulla.
3. Il tuo `config.js` deve avere `window.YUYE_SERVER` con l'indirizzo completo `https://stickyman28.onrender.com`
   (non un indirizzo relativo).
4. Consiglio: il piano gratuito di Render si "addormenta": il primo giocatore aspetta ~50 s. Per un'app
   sullo store conviene il piano a pagamento del server Node (circa 7 $/mese).

## 2. Creare il progetto Android
Apri un terminale dentro la cartella `playstore`:

```
npm install
node sync.js
npx cap add android
npx cap sync android
npx cap open android
```
`node sync.js` copia i file del gioco in `www/`. Android Studio si apre e scarica da solo quello che manca (la prima volta è lenta).

## 3. Icona dell'app
In Android Studio: tasto destro su `app` → **New → Image Asset** → Launcher Icons (Adaptive and Legacy) →
Foreground layer: scegli `store-assets/icona-512.png` → Next → Finish.

## 4. Impostazioni da controllare
- `android/app/build.gradle`: `versionCode 1` e `versionName "1.0"`. **A ogni aggiornamento sullo store aumenta versionCode (2, 3, …).**
- `android/app/src/main/AndroidManifest.xml`: dentro `<activity>` aggiungi `android:screenOrientation="landscape"`
  se vuoi il gioco solo in orizzontale.
- Prova sul telefono: collega il telefono (Opzioni sviluppatore → Debug USB) e premi ▶ in Android Studio.
  Controlla: login, partita, shop, classificata, tasto indietro.

## 5. Creare il file da caricare (AAB firmato)
1. Android Studio → **Build → Generate Signed App Bundle / APK → Android App Bundle**.
2. **Create new…** keystore: scegli password e salva il file `.jks` in un posto sicuro **e fanne una copia**.
   Se lo perdi non potrai più aggiornare l'app! (Non metterlo su GitHub.)
3. Scegli `release` → Finish. Il file `app-release.aab` è in `android/app/release/`.
(Su Play Console lascia attiva "Play App Signing".)

## 6. Play Console
1. **Crea app**: nome Stickyman2, lingua Italiano, Gioco, Gratuita.
2. **Scheda dello store**: descrizione breve (80 caratteri) e completa; icona 512×512 = `store-assets/icona-512.png`;
   immagine in evidenza 1024×500 = `store-assets/immagine-in-evidenza-1024x500.png` (bozza: puoi rifarla in Canva);
   **screenshot**: almeno 2 veri dal telefono (fai screenshot di menu e partita).
3. **Privacy policy**: `https://TUO-SITO.onrender.com/privacy.html` (URL del sito statico su Render).
4. **Sicurezza dei dati (Data safety)**: raccogli email (account, verifica), ID utente, punteggi/progressi.
   Dati criptati in transito: Sì. **Eliminazione account: Sì**, si può fare dentro il gioco (Impostazioni) – indica anche l'URL
   della privacy page e l'email `eco123454@gmail.com`.
5. **Classificazione contenuti** (questionario): niente violenza realistica; c'è chat? no. Compila onestamente.
6. **Pubblico di destinazione**: scegli 13+ (o 18+) per evitare le regole extra dei bambini. Annunci: No (se non ne hai).
7. **Paese/prezzo**: gratuita, Italia (e altri se vuoi).

## 8. Test obbligatorio (account personali nuovi)
Se il tuo account sviluppatore è personale e creato dopo novembre 2023, Google richiede un **test chiuso con almeno 12 tester
per 14 giorni consecutivi** prima della produzione:
1. Release → Test → **Test chiuso** → crea release, carica l'`.aab`.
2. Aggiungi gli indirizzi Gmail di 12+ amici come tester e manda loro il link di iscrizione.
3. Dopo 14 giorni: **Richiedi accesso alla produzione**, poi crea la release di produzione con lo stesso `.aab`.
La revisione di Google dura da pochi giorni a circa una settimana.

## Aggiornare il gioco in futuro
1. Aggiorna i file del gioco nel repo (come già fai) e scaricali.
2. Nella cartella `playstore`: `npm run sync`
3. Aumenta `versionCode` in `build.gradle`, rifai l'AAB (punto 5) e caricalo in una nuova release.
(Cambiamenti solo lato server/regole Firestore NON richiedono un nuovo AAB.)

## Checklist finale
- [ ] `localhost` tra i domini autorizzati Firebase
- [ ] `ALLOWED_ORIGINS` su Render include `https://localhost` (se usata)
- [ ] `config.js` con server `https://…onrender.com` completo
- [ ] Testato su telefono vero (login, partita, classificata)
- [ ] Keystore salvato in 2 posti
- [ ] Privacy URL, Data safety, classificazione, screenshot reali
- [ ] 12 tester × 14 giorni (account personali)
