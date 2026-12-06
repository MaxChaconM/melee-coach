// Moving games between PCs without any cloud: Export writes one .mcgames file (your analyzed games, and optionally
// the replay files), Import reads it on the other PC. Games already there are skipped, so importing twice is harmless.
//
// File layout: "MCGAMES1", then records of [u32 header length][u32 data length][header JSON][data]. Data is gzipped.
// Records are written and read one at a time, so even a few GB of replays never sits in memory at once.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const MAGIC = Buffer.from("MCGAMES1");
const tick = () => new Promise((r) => setImmediate(r));

async function exportGames({ store, out, withReplays, extra = {}, onProgress = () => {} }) {
  const tmp = out + ".part";
  const fd = fs.openSync(tmp, "w");
  try {
    fs.writeSync(fd, MAGIC);
    const rec = (hdr, data) => {
      const h = Buffer.from(JSON.stringify(hdr)), len = Buffer.alloc(8);
      len.writeUInt32LE(h.length, 0); len.writeUInt32LE(data.length, 4);
      fs.writeSync(fd, len); fs.writeSync(fd, h); fs.writeSync(fd, data);
    };
    const games = store.list().map((s) => store.get(s.id)).filter(Boolean);
    rec({ type: "games", count: games.length, extra, exportedAt: new Date().toISOString() }, zlib.gzipSync(JSON.stringify(games)));
    let replays = 0, missing = 0;
    if (withReplays) {
      for (let i = 0; i < games.length; i++) {
        const g = games[i];
        if (!g.file || !fs.existsSync(g.file)) { missing++; continue; }
        rec({ type: "slp", id: g.id, name: path.basename(g.file) }, zlib.gzipSync(fs.readFileSync(g.file)));
        replays++;
        if (i % 5 === 0) { onProgress({ done: i + 1, total: games.length }); await tick(); }
      }
    }
    rec({ type: "end" }, Buffer.alloc(0));
    fs.closeSync(fd);
    fs.renameSync(tmp, out);
    return { games: games.length, replays, missing, bytes: fs.statSync(out).size };
  } catch (e) { try { fs.closeSync(fd); } catch {} try { fs.unlinkSync(tmp); } catch {} throw e; }
}

async function importGames({ store, file, replayDir, onProgress = () => {} }) {
  const fd = fs.openSync(file, "r");
  const read = (n) => { const b = Buffer.alloc(n); let o = 0; while (o < n) { const r = fs.readSync(fd, b, o, n - o, null); if (!r) throw new Error("This file is cut short or damaged."); o += r; } return b; };
  try {
    if (fs.fstatSync(fd).size < 8 || !read(8).equals(MAGIC)) throw new Error("This isn't a Melee Coach games file.");
    let incoming = new Map(), skipped = 0, replays = 0, extra = {}, total = 0, n = 0;
    for (;;) {
      const len = read(8), hdr = JSON.parse(read(len.readUInt32LE(0)).toString("utf8")), data = read(len.readUInt32LE(4));
      if (hdr.type === "end") break;
      if (hdr.type === "games") {
        extra = hdr.extra || {};
        const list = JSON.parse(zlib.gunzipSync(data).toString("utf8")); total = list.length;
        for (const g of list) { if (!g?.id) continue; if (store.has(g.id)) skipped++; else incoming.set(g.id, g); }
      } else if (hdr.type === "slp") {
        const g = incoming.get(hdr.id); if (!g) continue; // only for games we're adding
        fs.mkdirSync(replayDir, { recursive: true });
        const dst = path.join(replayDir, path.basename(hdr.name || hdr.id + ".slp"));
        if (!fs.existsSync(dst)) fs.writeFileSync(dst, zlib.gunzipSync(data));
        g.file = dst; replays++;
        if (++n % 5 === 0) { onProgress({ done: n, total }); await tick(); }
      }
    }
    for (const g of incoming.values()) store.save(g);
    return { added: incoming.size, skipped, replays, total, extra };
  } finally { try { fs.closeSync(fd); } catch {} }
}

module.exports = { exportGames, importGames };
