/* Account e salvataggio nel cloud con Firebase (email e password + Firestore).
   Si attiva solo se config.js contiene i dati del progetto. */
(function(){
  var cfg=window.YUYE_FIREBASE, A={enabled:false,ready:false,user:null,handlers:[]};
  window.YuyeAccount=A;
  if(!cfg||!cfg.apiKey) return;
  A.enabled=true;
  var base="https://www.gstatic.com/firebasejs/10.12.2/";
  function load(src){return new Promise(function(res,rej){var s=document.createElement("script");s.src=src;s.onload=res;s.onerror=function(){rej(new Error("load failed: "+src))};document.head.appendChild(s);});}
  function fire(u,err){A.handlers.forEach(function(h){try{h(u,err)}catch(e){}});}
  A.init=function(){
    if(A.ready) return Promise.resolve();
    return load(base+"firebase-app-compat.js")
      .then(function(){return Promise.all([load(base+"firebase-auth-compat.js"),load(base+"firebase-firestore-compat.js")]);})
      .then(function(){
        firebase.initializeApp(cfg);
        A.auth=firebase.auth(); A.db=firebase.firestore(); A.ready=true;
        A.auth.onAuthStateChanged(function(u){A.user=u;fire(u);});
      })
      .catch(function(e){A.error=e;fire(null,e);});
  };
  // rem=false: l'accesso dura solo finché la scheda resta aperta; altrimenti resta salvato su questo dispositivo
  function persist(rem){var P=firebase.auth.Auth.Persistence;return A.auth.setPersistence(rem===false?P.SESSION:P.LOCAL).catch(function(){});}
  A.signUp=function(e,p,rem){return A.init().then(function(){return persist(rem);}).then(function(){return A.auth.createUserWithEmailAndPassword(e,p);});};
  A.signIn=function(e,p,rem){return A.init().then(function(){return persist(rem);}).then(function(){return A.auth.signInWithEmailAndPassword(e,p);});};
  A.signOut=function(){return A.auth.signOut();};
  A.sendVerify=function(u){return (u||A.user).sendEmailVerification();};
  A.refresh=function(){
    var u=A.auth.currentUser; if(!u) return Promise.resolve();
    return u.reload().then(function(){return u.getIdToken(true);}).then(function(){A.user=A.auth.currentUser;fire(A.user);});
  };
  A.reset=function(e){return A.init().then(function(){return A.auth.sendPasswordResetEmail(e);});};
  A.load=function(uid){return A.db.collection("players").doc(uid).get().then(function(d){return d.exists?d.data():null;});};
  A.save=function(uid,data){var d=Object.assign({},data,{updated:firebase.firestore.FieldValue.serverTimestamp()});return A.db.collection("players").doc(uid).set(d,{merge:true});};
})();
