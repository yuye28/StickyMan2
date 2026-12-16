/* Collegamento al server delle stanze (WebSocket). Si attiva solo se config.js contiene serverUrl.
   Espone le stesse funzioni di una "stanza": presence(), peers(), onPeers(), leave(), connected(). */
(function(){
  var base=String(window.YUYE_SERVER||"").replace(/\/+$/,"");
  if(!base){window.YuyeNet=null;return;}
  var wsUrl=base.replace(/^http/i,"ws");
  var ws=null, openP=null, hb=null, cur=null, retry=0, retryT=null, statusCb=null;

  function send(o){ if(ws&&ws.readyState===1){try{ws.send(JSON.stringify(o));}catch(e){}} }
  function status(t){ if(statusCb){try{statusCb(t);}catch(e){}} }
  function wake(){ try{fetch(base+"/health",{mode:"no-cors",cache:"no-store"}).catch(function(){});}catch(e){} }

  function open(){
    if(ws&&ws.readyState===1) return Promise.resolve();
    if(openP) return openP;
    openP=new Promise(function(res,rej){
      var w, done=false, to=setTimeout(function(){ if(!done){done=true;try{w.close();}catch(e){} openP=null; rej(new Error("timeout")); } },75000);
      try{ w=new WebSocket(wsUrl); }catch(e){ clearTimeout(to); openP=null; return rej(e); }
      w.onopen=function(){ if(done){try{w.close();}catch(e){} return;} done=true; clearTimeout(to); ws=w; openP=null; retry=0;
        clearInterval(hb); hb=setInterval(function(){send({t:"ping"});},20000); res(); };
      w.onmessage=onMsg;
      w.onclose=w.onerror=function(){
        if(ws===w||!done){ if(ws===w){ws=null;} clearInterval(hb); openP=null; if(!done){done=true;clearTimeout(to);rej(new Error("closed"));}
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
    if(this.kind==="quick"&&!this.code) send({t:"quick",lvl:this.arg});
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
    quick:function(lvl,cb){return enter("quick",lvl,cb);}
  };
})();
