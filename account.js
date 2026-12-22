/* Account e salvataggio nel cloud con Firebase (email e password + Firestore).
   Si attiva solo se config.js contiene i dati del progetto. */
(function(){
  var cfg=window.YUYE_FIREBASE, A={enabled:false,ready:false,user:null,handlers:[]};
  window.YuyeAccount=A;
  if(!cfg||!cfg.apiKey) return;
  A.enabled=true;
  var base="https://www.gstatic.com/firebasejs/10.12.2/";
  function load(src){return new Promise(function(res,rej){var s=document.createElement("script");s.src=src;s.async=false;s.onload=res;s.onerror=function(){rej(new Error("load failed: "+src))};document.head.appendChild(s);});}
  function fire(u,err){A.handlers.forEach(function(h){try{h(u,err)}catch(e){}});}
  A.init=function(){
    if(A.ready) return Promise.resolve();
    // i tre file si scaricano insieme (async=false li esegue comunque in ordine)
    return Promise.all([load(base+"firebase-app-compat.js"),load(base+"firebase-auth-compat.js"),load(base+"firebase-firestore-compat.js")])
      .then(function(){
        firebase.initializeApp(cfg);
        A.auth=firebase.auth(); A.db=firebase.firestore(); A.ready=true;
        try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist(); }catch(e){}
        var first=true;
        A.auth.onAuthStateChanged(function(u){
          var wasRem=false; try{wasRem=localStorage.getItem("yuye-rem")==="1";}catch(e){}
          A.lost=first&&!u&&wasRem;                 // era ricordato ma il browser ha perso la sessione
          first=false; A.user=u; fire(u);
          if(u&&!u.emailVerified) A.refresh().catch(function(){});   // email confermata da poco: aggiorna lo stato
        });
      })
      .catch(function(e){A.error=e;fire(null,e);});
  };
  // rem=false: l'accesso dura solo finché la scheda resta aperta; altrimenti resta salvato su questo dispositivo
  function persist(rem){
    try{localStorage.setItem("yuye-rem",rem===false?"0":"1");}catch(e){}
    var P=firebase.auth.Auth.Persistence;return A.auth.setPersistence(rem===false?P.SESSION:P.LOCAL).catch(function(){});}
  A.signUp=function(e,p,rem){return A.init().then(function(){return persist(rem);}).then(function(){return A.auth.createUserWithEmailAndPassword(e,p);});};
  A.signIn=function(e,p,rem){return A.init().then(function(){return persist(rem);}).then(function(){return A.auth.signInWithEmailAndPassword(e,p);});};
  A.signOut=function(){try{localStorage.removeItem("yuye-rem");}catch(e){} return A.auth.signOut();};
  A.token=function(){var u=A.auth&&A.auth.currentUser; return u?u.getIdToken():Promise.resolve(null);};
  var NS="usernames";
  A.nameOwner=function(n){return A.db.collection(NS).doc(String(n).toLowerCase()).get().then(function(d){return d.exists?String(d.data().uid):null;});};
  // salva il profilo e, se serve, prenota il nome utente nello stesso momento (tutto o niente)
  A.saveNick=function(uid,data,name,claim){
    var ts=firebase.firestore.FieldValue.serverTimestamp(), b=A.db.batch();
    b.set(A.db.collection("players").doc(uid),Object.assign({},data,{updated:ts}),{merge:true});
    if(claim) b.set(A.db.collection(NS).doc(String(name).toLowerCase()),{uid:uid});
    return b.commit();
  };
  A.sendVerify=function(u){return (u||A.user).sendEmailVerification();};
  A.refresh=function(){
    var u=A.auth.currentUser; if(!u) return Promise.resolve();
    return u.reload().then(function(){return u.getIdToken(true);}).then(function(){A.user=A.auth.currentUser;fire(A.user);});
  };
  A.reset=function(e){return A.init().then(function(){return A.auth.sendPasswordResetEmail(e);});};
  A.load=function(uid){return A.db.collection("players").doc(uid).get().then(function(d){return d.exists?d.data():null;});};
  A.deleteMe=function(pw){
    var u=A.auth.currentUser, uid=u.uid;
    return u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email,pw))
      .then(function(){return A.db.collection("players").doc(uid).get();})
      .then(function(d){var nick=d.exists?String(d.data().nick||""):"", b=A.db.batch();
        b.delete(A.db.collection("players").doc(uid)); if(nick) b.delete(A.db.collection(NS).doc(nick.toLowerCase())); return b.commit();})
      .then(function(){return u.delete();});
  };
  A.listPlayers=function(){return A.db.collection("players").get().then(function(q){var o=[];q.forEach(function(d){var x=d.data();o.push({uid:d.id,nick:x.nick||"",pts:x.pts|0,xp:x.xp|0,owned:x.owned||[],inv:x.inv||{},bx:x.bx||{},banned:x.banned===true,bio:x.bio||"",upd:x.updated&&x.updated.toMillis?x.updated.toMillis():0});});return o;});};
  A.adminSet=function(uid,data){var d=Object.assign({},data,{op:"adminx",updated:firebase.firestore.FieldValue.serverTimestamp()});return A.db.collection("players").doc(uid).set(d,{merge:true});};
  A.save=function(uid,data){var d=Object.assign({},data,{updated:firebase.firestore.FieldValue.serverTimestamp()});return A.db.collection("players").doc(uid).set(d,{merge:true});};
})();
