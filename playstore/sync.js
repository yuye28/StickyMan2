// Copia i file del gioco (cartella sopra) in www/ . NON modifica mai i file originali.
const fs = require("fs"), path = require("path");
const src = path.join(__dirname, "..");
const dst = path.join(__dirname, "www");
const files = ["index.html","account.js","net.js","config.js","privacy.html","manifest.webmanifest","favicon.svg","icon-192.png","icon-512.png","apple-touch-icon.png"];
fs.rmSync(dst, { recursive: true, force: true });
fs.mkdirSync(dst, { recursive: true });
for (const f of files) {
  const p = path.join(src, f);
  if (!fs.existsSync(p)) { console.error("MANCA: " + f + (f === "config.js" ? "  (serve il tuo config.js con i dati Firebase!)" : "")); if (f === "config.js" || f === "index.html") process.exit(1); continue; }
  if (f === "index.html" || f === "privacy.html") {
    // nell'app Android NON va caricato AdSense (vietato): lo tolgo dalla copia
    let h = fs.readFileSync(p, "utf8");
    h = h.replace(/<script async src="https:\/\/pagead2\.googlesyndication\.com[^>]*>\s*<\/script>\s*/g, "");
    fs.writeFileSync(path.join(dst, f), h);
  } else fs.copyFileSync(p, path.join(dst, f));
  console.log("ok", f);
}
