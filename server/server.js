/* Stickyman2 - server delle stanze (WebSocket, nessuna dipendenza).
   Inoltra tra i giocatori della stessa stanza lo "stato" di ognuno (posizione, nome, skin...).
   Stanze private: si entra con un codice. Partita veloce: il server mette insieme giocatori con la stessa difficoltà. */
"use strict";
const http = require("http");
const crypto = require("crypto");
const https = require("https");

const PORT = process.env.PORT || 8080;
const ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean);
const MAX_PLAYERS = 8, MAX_FRAME = 32768, MAX_CONN = 400, MAX_CONN_PER_IP = 8;
/* Fondatore (admin): si riconosce dal token di accesso Firebase, controllato con le chiavi pubbliche di Google.
   Servono le variabili FIREBASE_PROJECT_ID (e, se vuoi cambiarla, ADMIN_EMAIL). Senza FIREBASE_PROJECT_ID l'admin è spento. */
const PROJECT = process.env.FIREBASE_PROJECT_ID || "";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "caielliandrea@gmail.com").toLowerCase();
const CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
let certCache = { exp: 0, certs: {} };
function getCerts(cb) {
  if (Date.now() < certCache.exp) return cb(null, certCache.certs);
  if (process.env.TEST_CERTS_FILE) { try { return cb(null, JSON.parse(require("fs").readFileSync(process.env.TEST_CERTS_FILE, "utf8"))); } catch (e) { return cb(e); } }   // solo per i test
  const req = https.get(CERTS_URL, res => {
    let d = ""; res.on("data", x => { d += x; if (d.length > 100000) req.destroy(); });
    res.on("end", () => {
      try {
        const certs = JSON.parse(d), m = /max-age=(\d+)/.exec(String(res.headers["cache-control"] || ""));
        certCache = { exp: Date.now() + Math.max(60, m ? +m[1] : 3600) * 1000, certs }; cb(null, certs);
      } catch (e) { cb(e); }
    });
  });
  req.on("error", cb); req.setTimeout(8000, () => req.destroy());
}
const b64u = s => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
function checkToken(tok, certs, project, now, info) {
  const no = w => { if (info) info.why = w; return null; };            // ritorna {email, uid} oppure null
  try {
    const parts = String(tok).split("."); if (parts.length !== 3) return no("sig");
    const head = JSON.parse(b64u(parts[0]).toString()), pay = JSON.parse(b64u(parts[1]).toString());
    if (head.alg !== "RS256" || !certs[head.kid]) return no("sig");
    const ok = crypto.createVerify("RSA-SHA256").update(parts[0] + "." + parts[1]).verify(certs[head.kid], b64u(parts[2]));
    if (!ok) return no("sig");
    const t = Math.floor((now || Date.now()) / 1000);
    if (pay.aud !== project || pay.iss !== "https://securetoken.google.com/" + project) { if (info) { info.got = pay.aud; info.want = project; } return no("aud"); }
    if (!(pay.exp > t) || !(pay.iat <= t + 120) || !pay.sub) return no("exp");
    if (pay.email_verified !== true || typeof pay.email !== "string") return no("unverified");
    return { email: pay.email.toLowerCase(), uid: pay.sub };
  } catch (e) { return no("sig"); }
}
const banned = new Set();                          // uid bannati (in memoria; il segno permanente sta nel database)
function checkBan(uid, tok, c) {                   // legge il documento del giocatore con il suo stesso token: il campo "banned"
  if (!PROJECT) return;
  const req = https.request({ host: "firestore.googleapis.com", path: "/v1/projects/" + PROJECT + "/databases/(default)/documents/players/" + encodeURIComponent(uid), headers: { authorization: "Bearer " + tok } }, res => {
    let d = ""; res.on("data", x => { if (d.length < 200000) d += x; });
    res.on("end", () => {
      try {
        const j = JSON.parse(d);
        if (j && j.fields && j.fields.banned && j.fields.banned.booleanValue === true) { banned.add(uid); if (!c.dead) { send(c, { t: "kicked", ban: 1 }); leave(c); } }
      } catch (e) { }
    });
  });
  req.on("error", () => { }); req.setTimeout(8000, () => req.destroy()); req.end();
}
function authAdmin(c, tok) {
  if (!PROJECT) return send(c, { t: "adm", ok: false, m: "no-project" });
  getCerts((err, certs) => {
    if (err || c.dead) { console.log("auth admin: certs error", err && err.message); return send(c, { t: "adm", ok: false, m: "certs" }); }
    const inf = {};
    const u = checkToken(tok, certs, PROJECT, undefined, inf);
    c.admin = !!(u && u.email === ADMIN_EMAIL);
    if (u) { c.uid = u.uid; c.email = u.email; c.tok = tok; } else { c.uid = null; }
    if (u && !c.admin) {
      if (banned.has(u.uid)) { send(c, { t: "kicked", ban: 1 }); leave(c); return; }
      checkBan(u.uid, tok, c);
    }
    if (c.admin) c.p.fd = 1; else delete c.p.fd;
    if (c.room && !c.spy) broadcast(c.room, { t: "pr", peer: c.id, p: { fd: c.admin ? 1 : null } }, c);
    console.log("auth admin:", c.admin ? "ok" : "no", u ? u.email : "-", inf.why || "", inf.got || "", inf.want || "");
    send(c, { t: "adm", ok: c.admin, m: c.admin ? undefined : (u ? "email" : inf.why), got: u ? u.email : inf.got, want: inf.want });
  });
}

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

const rooms = new Map();   // codice -> {code, quick, lvl, members:Set, busyUntil}
let nextId = 1, conns = 0;
const perIp = new Map();
const all = new Set();

const server = http.createServer((req, res) => {
  const h = { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "no-store" };
  if (req.url === "/" || req.url === "/health") { res.writeHead(200, h); return res.end("ok"); }
  if (req.url === "/stats") { res.writeHead(200, h); return res.end(JSON.stringify({ rooms: rooms.size, players: conns })); }
  res.writeHead(404, h); res.end("not found");
});

/* ---------- WebSocket minimale (RFC 6455) ---------- */
function frame(opcode, payload) {
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, payload]);
}
function sendRaw(c, buf) { if (!c.dead && c.sock.writable) { try { c.sock.write(buf); } catch (e) { } } }
function send(c, obj) { sendRaw(c, frame(1, Buffer.from(JSON.stringify(obj)))); }

server.on("upgrade", (req, sock) => {
  const ip = String(req.headers["x-forwarded-for"] || sock.remoteAddress || "").split(",")[0].trim();
  const origin = String(req.headers.origin || "").replace(/\/$/, "");
  const key = req.headers["sec-websocket-key"];
  const bad = (code) => { try { sock.write("HTTP/1.1 " + code + "\r\nConnection: close\r\n\r\n"); } catch (e) { } sock.destroy(); };
  if (String(req.headers.upgrade || "").toLowerCase() !== "websocket" || !key) return bad("400 Bad Request");
  if (ORIGINS.length && !ORIGINS.includes(origin)) return bad("403 Forbidden");
  if (conns >= MAX_CONN || (perIp.get(ip) || 0) >= MAX_CONN_PER_IP) return bad("429 Too Many Requests");
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
  sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
  sock.setNoDelay(true);
  const c = { sock, ip, id: "p" + String(nextId++).padStart(7, "0"), buf: Buffer.alloc(0), frag: null, room: null, p: {}, alive: true, dead: false, tokens: 200, tt: Date.now() };
  all.add(c); conns++; perIp.set(ip, (perIp.get(ip) || 0) + 1);
  sock.on("data", d => { c.buf = Buffer.concat([c.buf, d]); try { pump(c); } catch (e) { kill(c); } });
  sock.on("close", () => kill(c));
  sock.on("error", () => kill(c));
});

function kill(c) {
  if (c.dead) return;
  c.dead = true; conns--; all.delete(c);
  const n = (perIp.get(c.ip) || 1) - 1; if (n <= 0) perIp.delete(c.ip); else perIp.set(c.ip, n);
  leave(c);
  try { c.sock.destroy(); } catch (e) { }
}

function pump(c) {
  for (;;) {
    const b = c.buf;
    if (b.length < 2) return;
    const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f, off = 2;
    if (!masked) return kill(c);
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; const big = b.readBigUInt64BE(2); if (big > BigInt(MAX_FRAME)) return kill(c); len = Number(big); off = 10; }
    if (len > MAX_FRAME) return kill(c);
    if (b.length < off + 4 + len) return;
    const mask = b.subarray(off, off + 4), data = Buffer.from(b.subarray(off + 4, off + 4 + len));
    for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
    c.buf = b.subarray(off + 4 + len);
    if (op === 8) { sendRaw(c, frame(8, Buffer.alloc(0))); return kill(c); }
    if (op === 9) { sendRaw(c, frame(10, data)); continue; }
    if (op === 10) { c.alive = true; continue; }
    if (op === 1 || op === 2 || op === 0) {
      if (op !== 0) c.frag = { op, parts: [] };
      if (!c.frag) return kill(c);
      c.frag.parts.push(data);
      if (c.frag.parts.reduce((s, x) => s + x.length, 0) > MAX_FRAME) return kill(c);
      if (fin) { const full = Buffer.concat(c.frag.parts); const o = c.frag.op; c.frag = null; if (o === 1) onText(c, full.toString("utf8")); }
    }
  }
}

setInterval(() => {                      // chi non risponde ai ping viene tolto
  for (const c of [...all]) {
    if (!c.alive) { kill(c); continue; }
    c.alive = false; sendRaw(c, frame(9, Buffer.alloc(0)));
  }
}, 30000);

/* ---------- stanze ---------- */
const CODE_RE = /^[a-z0-9]{3,8}$/;
function randCode(n) { const a = "bcdfghklmnprstvz", r = crypto.randomBytes(n); let s = ""; for (let i = 0; i < n; i++) s += a[r[i] % a.length]; return s; }
function broadcast(room, obj, except) { const buf = frame(1, Buffer.from(JSON.stringify(obj))); for (const m of room.members) if (m !== except) sendRaw(m, buf); if (room.spies) for (const m of room.spies) if (m !== except) sendRaw(m, buf); }
function leave(c) {
  const room = c.room; if (!room) return;
  c.room = null; c.p = c.admin ? { fd: 1 } : {};
  if (c.spy) { c.spy = false; if (room.spies) room.spies.delete(c); if (!room.members.size && !(room.spies && room.spies.size)) rooms.delete(room.code); return; }
  room.members.delete(c);
  if (!room.members.size && !(room.spies && room.spies.size)) rooms.delete(room.code);
  else broadcast(room, { t: "out", peer: c.id });
}
function enter(c, room) {
  leave(c);
  c.room = room; c.p = c.admin ? { fd: 1 } : {}; room.members.add(c);
  const others = [...room.members].filter(m => m !== c).map(m => ({ peer: m.id, p: m.p }));
  send(c, { t: "joined", code: room.code, quick: room.quick, peer: c.id, rd: room.rd });
  send(c, { t: "snap", peers: others });
  if (c.admin) broadcast(room, { t: "pr", peer: c.id, p: { fd: 1 } }, c);
}
function watch(c, room) {                       // l'admin guarda senza comparire
  leave(c);
  c.room = room; c.spy = true; c.p = {};
  (room.spies || (room.spies = new Set())).add(c);
  send(c, { t: "joined", code: room.code, quick: room.quick, peer: c.id, rd: room.rd, spy: true });
  send(c, { t: "snap", peers: [...room.members].map(m => ({ peer: m.id, p: m.p })) });
}

const NUM = v => typeof v === "number" && isFinite(v);
const STR = (n) => v => typeof v === "string" && v.length <= n;
const NULLABLE = f => v => v === null || f(v);
const PRES = {
  nm: STR(14), code: NULLABLE(STR(8)), rd: v => Number.isInteger(v) && v >= 0 && v < 1e9, st: NULLABLE(STR(8)),
  x: NULLABLE(NUM), y: NULLABLE(NUM), ax: NULLABLE(NUM), f: NULLABLE(NUM), r: NULLABLE(NUM), d: NULLABLE(v => v === 0 || v === 1 || v === true || v === false),
  sk: NULLABLE(STR(12)), mp: NULLABLE(v => Number.isInteger(v) && v >= 0 && v < 50), lv: NULLABLE(v => Number.isInteger(v) && v >= 1 && v <= 3),
  el: NULLABLE(v => Number.isInteger(v) && v >= 0 && v <= 4000),
  ro: NULLABLE(STR(100)), nb: NULLABLE(v => Number.isInteger(v) && v >= 0 && v <= 8), av: NULLABLE(v => typeof v === "string" && (v === "" || (v.length <= 12000 && v.startsWith("data:image/")))),
};
function cleanPresence(p) {
  const out = {}; if (!p || typeof p !== "object") return out;
  for (const k of Object.keys(PRES)) if (k in p && PRES[k](p[k])) out[k] = p[k];
  return out;
}

function onText(c, text) {
  const now = Date.now();                                    // limite di velocità
  c.tokens = Math.min(200, c.tokens + (now - c.tt) * 0.2); c.tt = now;
  if (--c.tokens < 0) return;
  let m; try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m !== "object") return;
  switch (m.t) {
    case "ping": send(c, { t: "pong" }); break;
    case "join": {
      const code = String(m.code || "").toLowerCase();
      if (!CODE_RE.test(code) || (/^q\d/.test(code) && !c.admin)) return send(c, { t: "err", m: "code" });
      let room = rooms.get(code);
      if (!room) { room = { code, quick: false, lvl: 0, members: new Set(), busyUntil: 0, rd: 0 }; rooms.set(code, room); }
      if (room.members.size >= MAX_PLAYERS && !room.members.has(c) && !c.admin) return send(c, { t: "err", m: "full" });
      enter(c, room); break;
    }
    case "quick": {
      const lvl = (Number.isInteger(m.lvl) && m.lvl >= 0 && m.lvl < 30) ? m.lvl : 0;   // 0 = partita veloce; 9 = classificata aperta; 10-16 = classificata per lega
      let best = null;
      for (const r of rooms.values()) {
        if (!r.quick || r.lvl !== lvl || r.members.size >= MAX_PLAYERS || now < r.busyUntil) continue;
        if (!best || r.members.size > best.members.size) best = r;
      }
      if (!best) { let code; do { code = "q" + lvl + randCode(4); } while (rooms.has(code)); best = { code, quick: true, lvl, members: new Set(), busyUntil: 0, rd: 0 }; rooms.set(code, best); }
      enter(c, best); break;
    }
    case "pr": {
      const room = c.room; if (!room || c.spy) return;
      const p = cleanPresence(m.p); if (!Object.keys(p).length) return;
      for (const k in p) { if (p[k] === null) delete c.p[k]; else c.p[k] = p[k]; }
      if (p.rd !== undefined && p.rd > room.rd) { room.rd = p.rd; room.busyUntil = now + 150000; }   // nuova gara: la stanza non accetta nuovi giocatori veloci
      broadcast(room, { t: "pr", peer: c.id, p }, c);
      break;
    }
    case "leave": leave(c); break;
    case "auth": if (typeof m.token === "string" && m.token.length < 4000) authAdmin(c, m.token); break;
    case "adm_list": {
      if (!c.admin) return send(c, { t: "err", m: "admin" });
      const list = [...rooms.values()].map(r => ({
        code: r.code, quick: r.quick, lvl: r.lvl, rd: r.rd, spies: r.spies ? r.spies.size : 0,
        players: [...r.members].map(x => ({ id: x.id, nm: x.p.nm || "?", st: x.p.st || "", x: x.p.x == null ? null : Math.round(x.p.x), f: x.p.f == null ? null : x.p.f, mp: x.p.mp, lv: x.p.lv, fd: x.p.fd ? 1 : 0 }))
      }));
      send(c, { t: "adm_rooms", rooms: list, players: conns }); break;
    }
    case "adm_watch": {
      if (!c.admin) return send(c, { t: "err", m: "admin" });
      const room = rooms.get(String(m.code || "").toLowerCase());
      if (!room) return send(c, { t: "err", m: "noroom" });
      watch(c, room); break;
    }
    case "adm_players": {
      if (!c.admin) return send(c, { t: "err", m: "admin" });
      const list = [...all].filter(x => !x.dead && !x.admin).map(x => ({ id: x.id, uid: x.uid || null, nm: x.p.nm || "", room: x.room ? x.room.code : "", spy: 0, st: x.p.st || "" }));
      send(c, { t: "adm_players", list, banned: [...banned] }); break;
    }
    case "adm_ban": {
      if (!c.admin || typeof m.uid !== "string" || m.uid.length > 128) return;
      if (m.on) banned.add(m.uid); else banned.delete(m.uid);
      if (m.on) for (const x of all) if (x.uid === m.uid && !x.admin) { send(x, { t: "kicked", ban: 1 }); leave(x); }
      break;
    }
    case "adm_msg": {
      if (!c.admin) return send(c, { t: "err", m: "admin" });
      const text = String(m.text || "").slice(0, 160).trim(); if (!text) return;
      let n = 0;
      for (const x of all) {
        if (x.dead || x.admin) continue;
        if (m.all || (m.uid && x.uid === m.uid) || (m.id && x.id === m.id)) { send(x, { t: "amsg", text }); n++; }
      }
      send(c, { t: "adm_sent", n }); break;
    }
    case "adm_kick": {
      if (!c.admin) return send(c, { t: "err", m: "admin" });
      for (const x of all) if (x.id === m.peer && !x.admin) { send(x, { t: "kicked" }); leave(x); }
      break;
    }
  }
}

server.listen(PORT, () => console.log("Stickyman2 server su porta " + PORT));
module.exports = { server, checkToken };
