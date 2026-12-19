/* Collegamento al server delle stanze (WebSocket). Si attiva solo se config.js contiene serverUrl.
   Espone le stesse funzioni di una "stanza": presence(), peers(), onPeers(), leave(), connected(). */
(function(){
  var base=String(window.YUYE_SERVER||"").replace(/\/+$/,"");
  if(!base){window.YuyeNet=null;return;}
  var wsUrl=base.replace(/^http/i,"ws");
  var ws=null, openP=null, hb=null, cur=null, retry=0, retryT=null, statusCb=null, tokenFn=null, isAdm=false, admI=null, listW=null, kickCb=null, plW=null, msgCb=null, sentCb=null;

  function send(o){ if(ws&&ws.readyState===1){try{ws.send(JSON.stringify(o));}catch(e){}} }
  function status(t){ if(statusCb){try{statusCb(t);}catch(e){}} }
  function sendAuth(){
    if(!tokenFn) return;
    try{ Promise.resolve(tokenFn()).then(function(t){ if(t) send({t:"auth",token:t}); }).catch(function(){}); }catch(e){}
  }
  function wake(){ try{fetch(base+"/health",{mode:"no-cors",cache:"no-store"}).catch(function(){});}catch(e){} }

  function open(){
    if(ws&&ws.readyState===1) return Promise.resolve();
    if(openP) return openP;
    openP=new Promise(function(res,rej){
      var w, done=false, to=setTimeout(function(){ if(!done){done=true;try{w.close();}catch(e){} openP=null; rej(new Error("timeout")); } },75000);
      try{ w=new WebSocket(wsUrl); }catch(e){ clearTimeout(to); openP=null; return rej(e); }
      w.onopen=function(){ if(done){try{w.close();}catch(e){} return;} done=true; clearTimeout(to); ws=w; openP=null; retry=0;
        clearInterval(hb); hb=setInterval(function(){send({t:"ping"});},20000); sendAuth(); res(); };
      w.onmessage=onMsg;
      w.onclose=w.onerror=function(){
        if(ws===w||!done){ if(ws===w){ws=null;isAdm=false;} clearInterval(hb); openP=null; if(!done){done=true;clearTimeout(to);rej(new Error("closed"));}
          if(cur){cur.up=false;cur.fire();scheduleRetry();} }
      };
    });
    return openP;
  }
  function scheduleRetry(){
    if(retryT||!cur||retry>8) return;
    retry++; retryT=setTimeout(function(){
      retryT=null; if(!cur) return;
      open().then(function(){ if(cur) cur.rejoin(); }).catch(function(){ scheduleRetry(); });
    },Math.min(8000,1000*retry));
  }

  function Room(kind,arg){
    var r=this;
    r.kind=kind; r.arg=arg; r.code=null; r.quick=false; r.id=null; r.up=false; r.mine={}; r.others={}; r.hs=[]; r.pend=false; r.waiter=null;
  }
  Room.prototype.fire=function(){
    var r=this; if(r.pend) return; r.pend=true;
    setTimeout(function(){ r.pend=false; r.hs.slice().forEach(function(h){try{h();}catch(e){}}); },0);
  };
  Room.prototype.sendJoin=function(){
    if(this.kind==="watch") send({t:"adm_watch",code:this.code||this.arg});
    else if(this.kind==="quick"&&!this.code) send({t:"quick",lvl:this.arg});
    else send({t:"join",code:this.code||this.arg});
  };
  Room.prototype.rejoin=function(){ this.others={}; this.up=false; this.sendJoin(); };
  Room.prototype.presence=function(p){
    for(var k in p){ if(p[k]===null) delete this.mine[k]; else this.mine[k]=p[k]; }
    if(this.up) send({t:"pr",p:p});
  };
  Room.prototype.peers=function(){
    var out=[], o=this.others;
    if(this.id) out.push({peer:this.id,kind:"viewer",sameTab:true,presence:this.mine});
    for(var id in o) out.push({peer:id,kind:"viewer",sameTab:false,presence:o[id]});
    return out;
  };
  Room.prototype.onPeers=function(fn){ var hs=this.hs; hs.push(fn); return function(){var i=hs.indexOf(fn);if(i>=0)hs.splice(i,1);}; };
  Room.prototype.leave=function(){ if(cur===this){cur=null;send({t:"leave"});} this.hs=[]; };
  Room.prototype.connected=function(){ return this.up; };

  function onMsg(ev){
    var m; try{m=JSON.parse(ev.data);}catch(e){return;}
    if(m.t==="adm"){ isAdm=!!m.ok; admI={ok:isAdm,m:m.m,got:m.got,want:m.want}; if(!isAdm&&m.m&&window.console)console.log("admin:",m.m); return; }
    if(m.t==="adm_rooms"){ if(listW){var lw=listW;listW=null;lw(m);} return; }
    if(m.t==="adm_players"){ if(plW){var pw=plW;plW=null;pw(m);} return; }
    if(m.t==="adm_sent"){ if(sentCb){var sc=sentCb;sentCb=null;sc(m.n|0);} return; }
    if(m.t==="amsg"){ if(msgCb){try{msgCb(String(m.text||""));}catch(e){}} return; }
    if(m.t==="kicked"){ var kr=cur; cur=null; if(kr)kr.hs=[]; if(kickCb){try{kickCb();}catch(e){}} return; }
    var r=cur; if(!r) return;
    if(m.t==="joined"){
      var first=!r.code; r.code=m.code; r.quick=!!m.quick; r.id=m.peer; r.up=true;
      if(first||true){ var full={}; for(var k in r.mine) full[k]=r.mine[k]; full.code=m.code; r.mine.code=m.code; send({t:"pr",p:full}); }
      if(r.waiter){var w=r.waiter;r.waiter=null;w.res(r);}
      r.fire();
    }else if(m.t==="snap"){
      r.others={}; (m.peers||[]).forEach(function(p){ r.others[p.peer]=p.p||{}; }); r.fire();
    }else if(m.t==="pr"){
      var o=r.others[m.peer]||(r.others[m.peer]={});
      for(var k2 in m.p){ if(m.p[k2]===null) delete o[k2]; else o[k2]=m.p[k2]; }
      r.fire();
    }else if(m.t==="out"){ delete r.others[m.peer]; r.fire(); }
    else if(m.t==="err"){ if(r.waiter){var w2=r.waiter;r.waiter=null;w2.rej(new Error(m.m||"err"));} }
  }

  function enter(kind,arg,cb){
    statusCb=cb||null;
    if(cur){var old=cur;cur=null;old.hs=[];send({t:"leave"});}
    status("Collego al server... se è la prima volta può volerci fino a un minuto.");
    return open().then(function(){
      return new Promise(function(res,rej){
        var r=new Room(kind,arg); cur=r; r.waiter={res:res,rej:rej};
        setTimeout(function(){ if(r.waiter){r.waiter=null;rej(new Error("timeout"));} },15000);
        r.sendJoin();
      });
    });
  }
  window.YuyeNet={
    enabled:true,
    wake:wake,
    join:function(code,cb){return enter("join",code,cb);},
    quick:function(lvl,cb){return enter("quick",lvl,cb);},
    watch:function(code,cb){return enter("watch",code,cb);},
    setToken:function(fn){ tokenFn=fn; if(ws&&ws.readyState===1) sendAuth(); },
    isAdmin:function(){ return isAdm; },
    admInfo:function(){ return admI; },
    onKick:function(fn){ kickCb=fn; },
    kick:function(peer){ send({t:"adm_kick",peer:peer}); },
    onMessage:function(fn){ msgCb=fn; },
    ban:function(uid,on){ send({t:"adm_ban",uid:uid,on:!!on}); },
    sendMsg:function(target,text){          // target: {uid} | {id} | {all:true}
      return new Promise(function(res){
        sentCb=res; var o={t:"adm_msg",text:text}; for(var k in target) o[k]=target[k]; send(o);
        setTimeout(function(){ if(sentCb){sentCb=null;res(0);} },5000);
      });
    },
    players:function(){
      return open().then(function(){ return new Promise(function(res,rej){
        var done=false, tries=0;
        plW=function(m){done=true;res(m);};
        function go(){
          if(done) return;
          if(isAdm){ send({t:"adm_players"}); return; }
          if(++tries>40){ plW=null; rej(new Error("noadmin")); return; }
          if(tries%8===1) sendAuth();
          setTimeout(go,250);
        }
        go();
        setTimeout(function(){ if(!done){plW=null;rej(new Error("timeout"));} },14000);
      }); });
    },
    list:function(){
      return open().then(function(){ return new Promise(function(res,rej){
        var done=false, tries=0;
        listW=function(m){done=true;res(m);};
        function go(){
          if(done) return;
          if(isAdm){ send({t:"adm_list"}); return; }
          if(++tries>40){ listW=null; rej(new Error("noadmin")); return; }
          if(tries%8===1) sendAuth();
          setTimeout(go,250);
        }
        go();
        setTimeout(function(){ if(!done){listW=null;rej(new Error("timeout"));} },14000);
      }); });
    }
  };
})();
