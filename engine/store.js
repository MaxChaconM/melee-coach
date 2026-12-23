// Game storage: one JSON file per game in <userData>/games, with an in-memory index.
const fs = require("fs");
const path = require("path");
const { findHighlights } = require("./highlights");

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.index = new Map(); // id -> summary
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith(".json")) continue;
      try { const g = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); this.index.set(g.id, summary(g)); } catch {}
    }
  }
  save(game) {
    fs.writeFileSync(path.join(this.dir, game.id + ".json"), JSON.stringify(game));
    this.index.set(game.id, summary(game));
    return game.id;
  }
  remove(id) { try { fs.unlinkSync(path.join(this.dir, id + ".json")); } catch {} this.index.delete(id); }
  has(id) { return this.index.has(id); }
  list() { return [...this.index.values()].sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)); }
  get(id) {
    const f = path.join(this.dir, path.basename(String(id)) + ".json");
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
  }
}

// The in-memory index keeps everything but the heavy per-frame lists, plus a few digests for
// the Matchups page (what kills you, what you kill with) and highlights for older games.
function summary(g) {
  const { stocks, conversions, ...rest } = g;
  let hl = g.highlights; if (!hl) { try { hl = findHighlights(g); } catch { hl = []; } }
  const killedBy = (stocks || []).filter((s) => s.lostBy === "ko").map((s) => s.killMove || "other");
  const killsWith = (conversions || []).filter((c) => c.side === "mine" && c.killed).map((c) => (c.moves && c.moves.length ? c.moves[c.moves.length - 1] : c.opener) || "other");
  // a light per-stock digest so the Games page can draw the stock gauges without loading the whole game
  const stockLite = (stocks || []).map((s) => ({ n: s.n, lcOk: (s.landings || []).filter((x) => x.ok).length, lcN: (s.landings || []).length,
    lostBy: s.lostBy, killMove: s.killMove, dmgDealt: s.dmgDealt, dmgTaken: s.dmgTaken }));
  // L-cancels per aerial: { dair: [ok, total, early, late, no press] } (for Practice today's per-move drills)
  const lcBy = {};
  for (const s of stocks || []) for (const x of s.landings || []) { const a = (lcBy[x.aerial || "aerial"] ||= [0, 0, 0, 0, 0]);
    a[1]++; if (x.ok) a[0]++; else if (x.timing === "early") a[2]++; else if (x.timing === "late") a[3]++; else a[4]++; }
  return { ...rest, highlights: hl, killedBy, killsWith, stockLite, lcBy };
}

module.exports = { Store };
