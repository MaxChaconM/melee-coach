/* Melee Coach — renderer. Views: home, games, review, progress, settings. */
window.__errs = []; window.addEventListener("error", (e) => window.__errs.push(e.message)); window.addEventListener("unhandledrejection", (e) => window.__errs.push(String(e.reason)));
const api = window.coach;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ------------------------------------------------------------------ helpers
const CHIP = { Falcon:"#e85d3a", Fox:"#d8a24a", Falco:"#5b8def", Marth:"#6c74d9", Sheik:"#8aa6c8", Puff:"#f2a7c9", Peach:"#f5b3c8",
  "Ice Climbers":"#8ecdf2", Samus:"#e0864a", Zelda:"#c79bd8", Ganon:"#8a6aa8", Doc:"#e9e9e9", Mario:"#e95d5d", Luigi:"#5ec26a",
  Pikachu:"#f4d44d", Yoshi:"#7ed46c", DK:"#a67445", Link:"#79b86a", "Young Link":"#9ad08a", Roy:"#d9645a", Mewtwo:"#b49ad6",
  "Game & Watch":"#bbbbbb", Ness:"#e06b6b", Kirby:"#f4a8c8", Bowser:"#8fbf5a", Pichu:"#f6dd73" };
const initials = (n) => (n || "?").split(/[\s&]+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
// character head: Slippi Launcher's stock icon (in that costume) when it's installed, otherwise a colored letter badge
const CHAR_IDS = ["Falcon","DK","Fox","Game & Watch","Kirby","Bowser","Link","Luigi","Mario","Marth","Mewtwo","Ness","Peach","Pikachu","Ice Climbers","Puff","Samus","Yoshi","Zelda","Sheik","Falco","Young Link","Doc","Roy","Pichu","Ganon"];
let ICONS = {};
const chip = (name, size = 30, costume) => { const id = CHAR_IDS.indexOf(name); const src = id >= 0 && cfg.stockIcons !== false && (ICONS[`${id}-${costume ?? 0}`] || ICONS[`${id}-0`]);
  return src ? `<span class="chip ico" style="width:${size}px;height:${size}px" title="${esc(name)}"><img src="${src}" alt="${esc(name)}" draggable="false"></span>`
    : `<span class="chip" style="width:${size}px;height:${size}px;background:${CHIP[name] || "#999"}">${esc(initials(name))}</span>`; };
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
const fmt = (v, unit = "") => (v === null || v === undefined || Number.isNaN(v) ? "–" : `${v}${unit}`);
const dur = (f) => { const s = Math.round(f / 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const when = (iso) => new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const day = (iso) => new Date(iso).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const maxShare = (o) => { const v = Object.values(o || {}); const t = v.reduce((a, b) => a + b, 0); return t >= 3 ? Math.round((100 * Math.max(...v)) / t) : null; };
const topKey = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
const mergeObj = (list) => list.reduce((a, o) => { for (const [k, v] of Object.entries(o || {})) a[k] = (a[k] || 0) + v; return a; }, {});
const toneColor = { good: "var(--teal)", mid: "var(--yellow)", bad: "var(--red)", muted: "var(--muted)" };
const sevTag = (m) => (m.severity >= 3 ? "red" : m.severity === 2 ? "yellow" : "teal");

// ------------------------------------------------------------------ metrics
// Aggregated over game summaries (s.totals), or over raw stocks/conversions for one game.
const METRICS = [
  { key: "lc", name: "L-cancel rate", unit: "%", good: "up", get: (t) => pct(t.lcOk, t.lcTotal), min: (t) => t.lcTotal >= 3,
    why: "Missed L-cancels double your landing lag — that's what gets you grabbed and punished on shield.",
    drill: "Lab: bair onto Battlefield's side platform and aim for 5 L-cancels in a row." },
  { key: "tech", name: "Missed techs", unit: "%", good: "down", get: (t) => pct(t.missedTechs, t.techs), min: (t) => t.techs >= 3,
    why: "Every missed tech gives the opponent a free tech-chase or jab reset.",
    drill: "Lab: set the CPU to throw you and tech every landing — mix in place, left and right." },
  { key: "opk", name: "Openings per kill", unit: "", good: "down", get: (t) => (t.kills ? +(t.openings / t.kills).toFixed(1) : null), min: (t) => t.kills >= 1,
    why: "How many times you have to win neutral to take a stock. Lower means your punishes convert.",
    drill: "Lab: practice uthrow/dthrow → knee follow-ups on a DI-ing CPU at 60–100%." },
  { key: "dpo", name: "Damage per opening", unit: "%", good: "up", get: (t) => (t.openings ? Math.round(t.dmgOpen / t.openings) : null), min: (t) => t.openings >= 3,
    why: "How much each won interaction is worth. Short punishes leave stocks on the table.",
    drill: "Lab: nair → grab and uair strings on a CPU; extend each opening by one more hit." },
  { key: "neutral", name: "Neutral win rate", unit: "%", good: "up", get: (t) => pct(t.openings, t.openings + t.oppOpenings), min: (t) => t.openings + t.oppOpenings >= 6,
    why: "Share of all openings in the game that were yours.",
    drill: "Unranked: play for first hit only — reset to center after every opening." },
  { key: "gent", name: "Gentleman rate", unit: "%", good: "up", get: (t) => pct(t.gentlemen, t.jab3), min: (t) => t.jab3 >= 2,
    why: "Jab strings that finished as a gentleman instead of turning into rapid jab.",
    drill: "Lab: 20 gentlemen in a row, slow third press, no mashing." },
  { key: "knee", name: "Knee sweetspot rate", unit: "%", good: "up", get: (t) => pct(t.sweetKnees, t.knees), min: (t) => t.knees >= 2,
    why: "Sweetspot knees kill; sourspots are 6% and leave you open.",
    drill: "Lab: knee a standing CPU and only count sweetspots (big hit, lightning sound)." },
  { key: "ledge", name: "Ledge predictability", unit: "%", good: "down", get: (t) => maxShare(t.ledge), min: (t) => Object.values(t.ledge || {}).reduce((a, b) => a + b, 0) >= 3,
    why: "Share of your ledge options that were the same one. High = easy to read.",
    drill: "Lab: ledgedash 10 times in a row, then mix getup / jump / ledgedash." },
  { key: "getup", name: "Getup predictability", unit: "%", good: "down", get: (t) => maxShare(t.getups), min: (t) => Object.values(t.getups || {}).reduce((a, b) => a + b, 0) >= 3,
    why: "Share of your getups (after a missed tech) that were the same option.",
    drill: "Be honest with yourself: roll, stand and getup attack — never the same one twice." },
];
const metric = (k) => METRICS.find((m) => m.key === k);
const target = (m) => cfg.targets?.[m.key];
const score = (m, v) => { const t = target(m); return v === null || v === undefined ? null : m.good === "up" ? (v - t) / t : (t - v) / Math.max(t, 1); };
const tone = (m, v) => { const s = score(m, v); return s === null ? "muted" : s >= 0 ? "good" : s > -0.35 ? "mid" : "bad"; };
const metricVals = (t) => Object.fromEntries(METRICS.map((m) => [m.key, m.min(t) ? m.get(t) : null]));

function aggSummaries(list) {
  const t = { lcOk: 0, lcTotal: 0, lcEarly: 0, lcLate: 0, lcNone: 0, techs: 0, missedTechs: 0, jab3: 0, gentlemen: 0, knees: 0, sweetKnees: 0,
    openings: 0, oppOpenings: 0, kills: 0, deaths: 0, dmgOpen: 0,
    recovN: 0, recovBack: 0, recovLedge: 0, recovHit: 0, recovHitDied: 0, recovNear: 0, deathRecovery: 0, deathLaunched: 0, deathOnstage: 0,
    edgeN: 0, edgeKills: 0, edgeHit: 0, edgeWent: 0, edgeWentKills: 0, edgeTracked: 0 };
  for (const g of list) { const x = g.totals; for (const k of Object.keys(t)) if (k !== "dmgOpen") t[k] += x[k] || 0;
    t.dmgOpen += (x.dmgPerOpening || 0) * (x.openings || 0); }
  t.ledge = mergeObj(list.map((g) => g.totals.ledge)); t.getups = mergeObj(list.map((g) => g.totals.getups));
  return t;
}
function totalsFrom(stocks, conv) {
  const land = stocks.flatMap((s) => s.landings);
  const sum = (k) => stocks.reduce((a, s) => a + (s[k] || 0), 0);
  const mine = conv.filter((c) => c.side === "mine"), theirs = conv.filter((c) => c.side === "theirs");
  return { land, lcOk: land.filter((x) => x.ok).length, lcTotal: land.length, techs: sum("techs"), missedTechs: sum("missedTechs"),
    jab3: sum("jab3"), gentlemen: sum("gentlemen"), rapid: sum("rapid"), knees: sum("knees"), sweetKnees: sum("sweetKnees"),
    dmgDealt: sum("dmgDealt"), dmgTaken: sum("dmgTaken"), openings: mine.length, oppOpenings: theirs.length,
    kills: sum("kills"), deaths: stocks.filter((s) => s.lostBy === "ko").length, convKills: mine.filter((c) => c.killed).length,
    dmgOpen: mine.reduce((a, c) => a + c.damage, 0), mine, theirs,
    getups: mergeObj(stocks.map((s) => s.getups)), ledge: mergeObj(stocks.map((s) => s.ledge)), tech: mergeObj(stocks.map((s) => s.tech)) };
}
function sessions(list) {
  const asc = [...list].sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
  const out = [];
  for (const g of asc) {
    const last = out[out.length - 1];
    if (last && Date.parse(g.startedAt) - Date.parse(last.games[last.games.length - 1].startedAt) < 2 * 3600e3) last.games.push(g);
    else out.push({ games: [g] });
  }
  for (const s of out) { s.start = s.games[0].startedAt; s.end = s.games[s.games.length - 1].startedAt; }
  return out; // oldest first
}
const record = (list) => ({ w: list.filter((g) => g.result === "win").length, l: list.filter((g) => g.result === "loss").length });

function gauge(v, color, w = 96) {
  const c = Math.PI * 34, f = v === null ? 0 : Math.max(0.02, Math.min(1, v / 100));
  return `<svg width="${w}" height="${w * 0.6}" viewBox="0 0 96 58" role="img" aria-label="${v === null ? "no data" : v + " percent"}">
    <path d="M14 50 A34 34 0 0 1 82 50" fill="none" stroke="#2e2f35" stroke-width="9" stroke-linecap="round"/>
    <path d="M14 50 A34 34 0 0 1 82 50" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c * f} ${c}"/>
    <text x="48" y="53" text-anchor="middle" font-size="19" font-weight="700" fill="${color}" font-family="Segoe UI, sans-serif">${v === null ? "–" : v + "%"}</text></svg>`;
}
function bars(obj) {
  const tot = Object.values(obj || {}).reduce((a, b) => a + b, 0);
  if (!tot) return '<div class="sub">None yet.</div>';
  return `<div class="bars">${Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
    `<div class="row"><span>${esc(k)}</span><div class="track"><div class="fill" style="width:${(100 * v) / tot}%"></div></div><span class="sub">${v}</span></div>`).join("")}</div>`;
}

// ------------------------------------------------------------------ state
// games = what the current page counts. Every tracker (records, matchups, progress, highlights, focus, scouting)
// sees matches only; games vs a CPU are training and live in their own view on the Games and Review pages.
let allGames = [], matchGames = [], trainGames = [];
let cfg = {}, games = [], status = { connected: false, inGame: false }, liveSnap = null;
let view = "home";
const ui = { gameId: null, stock: "all", tab: "improve", metric: null, open: {}, momentKey: null, filter: "all", progMetric: "lc" };
const cache = new Map();
async function loadGame(id) { if (!cache.has(id)) cache.set(id, await api.game(id)); return cache.get(id); }

async function refresh() { allGames = await api.games(); matchGames = allGames.filter((g) => !g.vsCpu); trainGames = allGames.filter((g) => g.vsCpu); applyScope(); checkStaleDrill(); render(); updateStatusBar();
  if (games[0] && !cache.has(games[0].id)) setTimeout(() => loadGame(games[0].id).catch(() => {}), 400); } // so the Games tab opens instantly
// Matches / Training switch on the Games and Review pages
const scopeSeg = () => `<div class="seg scopeseg" role="tablist" aria-label="Which games">
  <button role="tab" class="${ui.scope !== "training" ? "on" : ""}" aria-selected="${ui.scope !== "training"}" data-scope="matches">Matches <small>${matchGames.length}</small></button>
  <button role="tab" class="${ui.scope === "training" ? "on" : ""}" aria-selected="${ui.scope === "training"}" data-scope="training">Training · vs CPU <small>${trainGames.length}</small></button></div>`;
const trainingScope = () => ui.scope === "training" && (view === "games" || view === "review");
function applyScope() { games = trainingScope() ? trainGames : matchGames; }
function go(v, opts = {}) { const same = v === view; view = v; Object.assign(ui, opts); $$(".rail button").forEach((b) => b.classList.toggle("on", b.dataset.view === v)); render(); if (!same) $("#content").scrollTop = 0; }
// side menu: the current page fades out while the next one's data loads, then the new page rises in
let navTimer = null;
function navigate(v) {
  if (v === view && !navTimer) return;
  const el = $("#content"), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || cfg.theme === "classic";
  $$(".rail button").forEach((b) => b.classList.toggle("on", b.dataset.view === v)); // the menu answers right away
  if (v === "games" && cfg.game !== "rivals") { const id = ui.gameId || byOpp(games)[0]?.id; if (id && !cache.has(id)) loadGame(id).catch(() => {}); }
  if (reduce) return go(v);
  clearTimeout(navTimer); el.classList.remove("enter", "swap"); el.classList.add("leaving");
  navTimer = setTimeout(() => { navTimer = null; go(v); setTimeout(() => el.classList.remove("leaving"), 400); }, 130); // bind() clears it as soon as the new page is drawn
}
$$(".rail button").forEach((b) => b.addEventListener("click", () => navigate(b.dataset.view)));
$(".rail [data-view=games]")?.addEventListener("pointerenter", () => { if (cfg.game === "rivals") return; const id = ui.gameId || byOpp(games)[0]?.id; if (id && !cache.has(id)) loadGame(id).catch(() => {}); });

function liveStrip() {
  if (!status.inGame || !liveSnap) return "";
  const s = liveSnap; const lc = pct(s.lcStock.ok, s.lcStock.total), lcg = pct(s.lcGame.ok, s.lcGame.total);
  return `<div class="live"><span class="t">LIVE</span>
    <div><label>${esc(s.meta.myChar)} vs ${esc(s.meta.oppChar)}</label><b>${s.me?.stocks ?? "–"} – ${s.opp?.stocks ?? "–"}</b> <span class="sub">${s.me?.percent ?? 0}% / ${s.opp?.percent ?? 0}%</span></div>
    <div><label>L-cancels this stock</label><b>${s.lcStock.ok}/${s.lcStock.total}</b> <span class="sub">${fmt(lc, "%")}</span></div>
    <div><label>This game</label><b>${fmt(lcg, "%")}</b></div>
    <div><label>Missed techs</label><b>${s.missedTechs}/${s.techs}</b></div>
    <div><label>Gentlemen</label><b>${s.gentlemen}/${s.jab3}</b></div></div>`;
}
const statusPill = () => `<span class="pill ${status.connected ? "on" : ""}"><span class="dot"></span>${status.connected ? (status.inGame ? "Live" : "Connected") : "Waiting for game"}</span>`;

function applyRail() {
  const c = !!cfg.railCollapsed; document.body.classList.toggle("rail-min", c);
  const b = $("#burger"); if (b) { b.setAttribute("aria-expanded", String(!c)); b.setAttribute("aria-label", c ? "Expand menu" : "Collapse menu"); b.title = (c ? "Expand menu" : "Collapse menu") + " (Ctrl+B)"; }
  $$(".rail button").forEach((x) => { x.title = c ? x.textContent.trim() : ""; });
}
async function toggleRail() { cfg = await api.setConfig({ railCollapsed: !cfg.railCollapsed }); applyRail(); }
document.addEventListener("click", (e) => { if (e.target.closest("#burger")) toggleRail(); });
document.addEventListener("keydown", (e) => { if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); toggleRail(); } });
function applyGame() {
  applyRail(); try { localStorage.setItem("mcGame", cfg.game || "melee"); } catch {}
  const rv = cfg.game === "rivals";
  $$(".gswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.game === (cfg.game || "melee"))));
  $$('.rail [data-view="review"], .rail [data-view="progress"], .rail [data-view="highlights"]').forEach((b) => (b.hidden = false));
  $(".titlebar b").textContent = rv ? "Rivals Coach" : "Melee Coach";
  document.body.classList.toggle("is-rivals", rv);
  // each game has its own look; "Classic" turns both off
  const styled = (cfg.theme || "melee") !== "classic";
  document.body.classList.toggle("theme-melee", styled && !rv);
  document.body.classList.toggle("theme-rivals", styled && rv);
  $("#sbConn").hidden = rv;
  if (rv && r2) $("#sbGames").textContent = `${r2.games.length} Rivals 2 game${r2.games.length === 1 ? "" : "s"}`;

}
// ---- soft redraws: when something changes on the page you're already on, update only what changed instead of
// rebuilding the page. Scroll positions, images, videos, open menus and running animations stay put.
const MORPH_KEEP = (n) => n.nodeType === 1 && (n.classList.contains("seg-ind") || n.classList.contains("splitter"));
const MORPH_KEEP_CLASS = ["has-ind", "has-banner"];
function morph(from, html) { const t = document.createElement("template"); t.innerHTML = html; morphKids(from, t.content); }
function morphKids(a, b) {
  const an = [...a.childNodes].filter((n) => !MORPH_KEEP(n)), bn = [...b.childNodes];
  for (let i = 0; i < bn.length; i++) { const x = an[i], y = bn[i];
    if (!x) a.appendChild(y);
    else if (x.nodeType === y.nodeType && (x.nodeType !== 1 || (x.tagName === y.tagName && (x.id || "") === (y.id || "")))) morphNode(x, y);
    else a.replaceChild(y, x); }
  for (let i = bn.length; i < an.length; i++) an[i].remove();
}
function morphNode(x, y) {
  if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
  // a box that's filled in after drawing (portrait, clip, recap) stays as it is while it's for the same thing
  if (x.dataset.filled && x.dataset.filled === y.dataset.fillkey) return;
  for (const at of [...x.attributes]) if (!y.hasAttribute(at.name) && !(at.name === "style" && x.dataset.keepstyle) && !at.name.startsWith("data-filled")) x.removeAttribute(at.name);
  for (const at of [...y.attributes]) { let v = at.value;
    if (at.name === "class") { const k = MORPH_KEEP_CLASS.filter((c) => x.classList.contains(c) && !y.classList.contains(c)); if (k.length) v = (v + " " + k.join(" ")).trim(); }
    if (at.name === "style" && x.dataset.keepstyle) continue;
    if (x.getAttribute(at.name) !== v) x.setAttribute(at.name, v); }
  const tag = x.tagName;
  if (tag === "TEXTAREA") { if (x !== document.activeElement && x.value !== y.value) x.value = y.value; return; }
  if (tag === "INPUT") { if (x !== document.activeElement && x.value !== y.value) x.value = y.value; if (x.checked !== y.checked) x.checked = y.checked; return; }
  if (tag === "VIDEO" || tag === "CANVAS" || tag === "IMG") return;
  morphKids(x, y);
  if (tag === "SELECT") { const o = y.querySelector("option[selected]"); const v = o ? o.value : y.value; if (x.value !== v) x.value = v; }
  if (tag === "DETAILS" && x.open !== y.open) x.open = y.open;
}
let softPaint = false;
const paint = (el, html) => { if (softPaint) morph(el, html); else el.innerHTML = html; };
let animClear = null;

function render() {
  applyScope();
  const el = $("#content");
  if ((view !== "games" || ui._drawerGame !== (cfg.game || "melee")) && $("#gdrawer") && !$("#gdrawer").hidden) closeDrawer();
  const entering = ui._lastView !== view + (cfg.game || "");
  // the entrance / swap animation plays once; the class comes off afterwards so later redraws don't replay it
  const anim = entering ? "enter" : ui._swap ? "swap" : null;
  if (anim) { clearTimeout(animClear); el.classList.remove("enter", "swap"); void el.offsetWidth; el.classList.add(anim); animClear = setTimeout(() => el.classList.remove("enter", "swap"), anim === "enter" ? 750 : 400); }
  if (entering) { ui._lastView = view + (cfg.game || ""); ui._countUp = true; }
  ui._swap = false;
  softPaint = !entering;
  applyGame();
  if (cfg.game === "rivals" && view !== "settings") {
    paint(el, view === "games" ? renderR2Games() : view === "matchups" ? renderR2Matchups() : view === "review" ? renderR2Review()
      : view === "highlights" ? renderR2Highlights() : view === "progress" ? renderR2Progress() : renderR2Home());
    bindR2(el); bind(el); return;
  }
  if (view === "home") paint(el, renderHome());
  else if (view === "games") { renderGames(el); return; }
  else if (view === "review") paint(el, renderReview());
  else if (view === "progress") paint(el, renderProgress());
  else if (view === "matchups") paint(el, renderMatchups());
  else if (view === "highlights") { paint(el, renderHighlights()); markHlClips(); }
  else if (view === "settings") paint(el, renderSettings());
  bind(el);
}

// ------------------------------------------------------------------ HOME
// ------------------------------------------------------------------ SESSION RECAP
function recapCard() {
  const ss = sessions(realGames()); if (ss.length < 1) return "";
  const last = ss[ss.length - 1], prev = ss[ss.length - 2];
  if (last.games.length < 3 || Date.now() - Date.parse(last.end) > 36 * 3600e3) return "";
  const r = record(last.games), v = metricVals(aggSummaries(last.games)), pv = prev ? metricVals(aggSummaries(prev.games)) : {};
  const keys = ["lc", "tech", "opk", "dpo", "neutral", "gent"];
  // biggest leak: stat furthest below target this session
  let leak = null; for (const m of METRICS) { const sf = shortfall(m, v[m.key]); if (sf != null && sf > 0 && (!leak || sf > leak.sf)) leak = { m, sf, v: v[m.key] }; }
  const hls = last.games.flatMap((g) => (g.highlights || []).map((h) => ({ ...h, g }))).sort((a, b) => b.score - a.score).slice(0, 3);
  const f = cfg.focus, fm = f ? metric(f.key) : null;
  return `<section class="card recap"><div class="card-head"><h2>Session recap</h2><span class="sub">${day(last.start)} · ${clock(last.start)}–${clock(last.end)} · ${last.games.length} games${prev ? ` · compared with ${day(prev.start)}` : ""}</span>
      <button class="linkbtn end" data-recapreview="${esc(last.start)}">Review this session →</button></div>
    <div class="recapgrid">
      <div class="rc-rec"><span class="sub">Record</span><b><span class="good">${r.w}</span><span class="muted">–</span><span class="bad">${r.l}</span></b><span class="sub">${fmt(pct(r.w, r.w + r.l), "%")} wins</span></div>
      ${keys.map((k) => { const m = metric(k), a = v[k], b = pv[k]; const d = a == null || b == null ? null : +(a - b).toFixed(1); const good = d == null || d === 0 ? null : (m.good === "up") === d > 0;
        return `<div class="rc"><span class="sub">${m.name}</span><b class="${tone(m, a)}">${fmt(a, m.unit)}</b><span class="d ${good == null ? "" : good ? "up" : "down"}">${d == null ? (prev ? "–" : "first session") : d === 0 ? "same as last time" : `${d > 0 ? "▲" : "▼"} ${Math.abs(d)}${m.unit} vs last`}</span></div>`; }).join("")}
    </div>
    <div class="grid2" style="margin-top:14px">
      <div><div class="eyebrow bad">BIGGEST LEAK</div>${leak ? `<p style="margin:6px 0 0;line-height:1.5"><b>${leak.m.name}: ${fmt(leak.v, leak.m.unit)}</b> <span class="sub">(target ${leak.m.good === "up" ? "≥" : "≤"} ${target(leak.m)}${leak.m.unit})</span><br><span class="sub">${esc(leak.m.drill || "")}</span></p>` : `<p class="sub">Everything at or above target. Nice session.</p>`}
        ${f ? `<p class="sub" style="margin:10px 0 0">This week's focus: <b style="color:var(--text)">${fm.name}</b> ${fmt(v[f.key], fm.unit)} this session (started at ${fmt(f.baseline, fm.unit)}).</p>` : ""}</div>
      <div><div class="eyebrow good">BEST PLAYS</div>${hls.length ? `<div class="wlist" style="margin-top:4px">${hls.map((h) => `<button class="wrow" data-hl="${esc(h.g.id)}|${h.frame}"><span class="tag good">${esc(hlTag(h))}</span><span style="min-width:0;flex:1"><b>${esc(h.title)}</b><span class="sub">vs ${esc(h.g.oppChar)} · ${esc(h.detail)}</span></span></button>`).join("")}</div>` : `<p class="sub">No highlights this session.</p>`}</div>
    </div></section>`;
}

// Home hero: your main's portrait (from your own texture pack), with record, latest match and highlights
function homeHero() {
  const mains = topCounts(games.map((g) => g.myChar), 1); const main = mains[0]?.[0] || "Your main";
  const mine = games.filter((g) => g.myChar === main); const done = mine.filter((g) => g.complete !== false);
  const all = record(done); const recent = record(done.slice(0, 50));
  const latest = games[0]; const lv = latest ? metricVals(aggSummaries([latest])) : {};
  const name = games.find((g) => g.myName)?.myName || cfg.connectCode || "Player";
  const hls = games.slice(0, 30).flatMap((g) => (g.highlights || []).map((h) => ({ ...h, g }))).filter((h) => h.kind === "string" || h.kind === "comeback" || h.kind === "4stock")
    .sort((a, b) => b.score - a.score).slice(0, 3);
  const winp = (r) => (r.w + r.l ? Math.round((100 * r.w) / (r.w + r.l)) : null);
  return `<section class="hero">
    <div class="hero-art" id="heroArt" data-char="${esc(main)}" data-fillkey="${esc(main)}:${(cfg.artCostume || {})[main] ?? "-"}:${esc((cfg.artCustom || {})[main] || "")}"><div class="hero-ph">${esc(main.split(" ").map((w) => w[0]).join("").slice(0, 2))}</div></div>
    <div class="hero-main">
      <div class="hero-top"><div><div class="eyebrow">Welcome back</div><h1>${esc(name)}</h1>
        <div class="sub">${cfg.connectCode ? esc(cfg.connectCode) + " · " : ""}${esc(main)} main · ${mine.length} games · last played ${day(games[0].startedAt)}</div></div>
        <div class="hero-act">${statusPill()}<button class="btn" data-act="import">Import replays</button></div></div>
      <div class="hero-grid">
        <div class="stat hero-rec"><label>Record as ${esc(main)}</label><b>${all.w}–${all.l}</b><span>${fmt(winp(all), "%")} wins · last 50: ${recent.w}–${recent.l}</span></div>
        ${latest ? `<button class="hero-card" data-game="${esc(latest.id)}"><div class="eyebrow">Latest match</div>
          <div class="hl-row">${chip(latest.oppChar, 34, latest.oppColor)}<div style="min-width:0"><b>vs ${esc(latest.oppChar)}</b> <span class="res ${latest.result}">${latest.result === "win" ? "W" : latest.result === "loss" ? "L" : "–"}</span>
            <div class="sub">${esc(latest.stage)} · ${dur(latest.durationFrames || 0)} · ${when(latest.startedAt)}</div></div></div>
          <div class="gmini"><span>L-cancels ${fmt(lv.lc, "%")}</span><span>Missed techs ${fmt(lv.tech, "%")}</span><span>Openings/kill ${fmt(lv.opk, "")}</span></div></button>` : ""}
        <div class="hero-card hero-hl"><div class="card-head"><div class="eyebrow">Highlights</div><button class="linkbtn end" data-go="highlights">All →</button></div>
          ${hls.length ? hls.map((h) => `<button class="hl-row" data-hlgo="${esc(h.g.id)}|${h.frame}">${chip(h.g.oppChar, 26, h.g.oppColor)}<span style="min-width:0;flex:1"><b>${esc(h.title)}</b><span class="sub" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">vs ${esc(h.g.oppChar)} · ${esc(h.detail || "")}</span></span></button>`).join("")
            : `<div class="sub" style="margin-top:6px">Your best plays show up here.</div>`}</div>
      </div>
    </div></section>`;
}
async function loadHeroArt(force) {
  const box = $("#heroArt"); if (!box) return; const ch = box.dataset.char;
  if (!force && box.dataset.filled === box.dataset.fillkey) return; box.dataset.filled = box.dataset.fillkey;
  // default costume: the one you play most with this character
  const usual = +(topCounts(games.filter((g) => g.myChar === ch && g.myColor != null).map((g) => g.myColor), 1)[0]?.[0] || 0);
  const idx = (cfg.artCostume || {})[ch] ?? usual;
  const r = await api.charArt(ch, idx); if (!box.isConnected) return;
  const pick = async () => { const c = await api.pickArt(ch); if (c) { cfg = c; loadHeroArt(true); } };
  if (!r.found) {
    // no texture pack (or no portrait for this character in it): offer to use any image instead
    box.innerHTML = `<div class="hero-ph">${esc(ch.split(" ").map((w) => w[0]).join("").slice(0, 2))}</div>
      <div class="hero-none"><b>${r.reason === "no-char" ? `No ${esc(ch)} portrait in ${esc(r.pack)}` : "No texture pack found"}</b>
        <span>${r.reason === "no-char" ? "Pick any image to show here." : "Install a pack like Melee HD or Animelee in Slippi, or pick any image to show here."}</span>
        <button class="btn" data-artpick>Choose image…</button></div>`;
    $("[data-artpick]", box).onclick = pick; return;
  }
  box.innerHTML = `<img src="${r.data}" alt="${esc(ch)}" class="${r.vanilla ? "px" : ""}"><span class="hero-pack">${esc(r.vanilla ? "Default art" : r.pack || "")}</span>
    <div class="hero-cost">${r.count > 1 ? `<button class="btn icon" data-cost="-1" aria-label="Previous costume">‹</button><span>${r.index + 1}/${r.count}</span><button class="btn icon" data-cost="1" aria-label="Next costume">›</button>` : ""}
      ${r.custom ? `<button class="btn icon" data-artclear aria-label="Go back to the texture pack" title="Go back to the texture pack">↺</button>` : `<button class="btn icon" data-artpick aria-label="Use my own image" title="Use my own image">🖼</button>`}</div>`;
  $$("[data-cost]", box).forEach((b) => b.onclick = async () => { const n = r.index + +b.dataset.cost; cfg = await api.setConfig({ artCostume: { ...(cfg.artCostume || {}), [ch]: n } }); loadHeroArt(true); });
  const pk = $("[data-artpick]", box); if (pk) pk.onclick = pick;
  const cl = $("[data-artclear]", box); if (cl) cl.onclick = async () => { cfg = await api.clearArt(ch); loadHeroArt(true); };
}
// ---------------------------------------------------------------- setup checklist + next step (Melee and Rivals)
function setupCard(items, game) {
  if ((cfg.setupHidden || {})[game] || items.every((i) => i.ok)) return "";
  const done = items.filter((i) => i.ok).length;
  return `<section class="card setupcard"><div class="card-head"><div><div class="eyebrow">Get set up · ${done} of ${items.length} done</div><h2 style="margin:2px 0 0">A few things to finish</h2></div>
      <button class="linkbtn end" data-setuphide="${game}">Hide</button></div>
    <div class="setupbar"><i style="width:${(100 * done) / items.length}%"></i></div>
    <ul class="setuplist">${items.map((i) => `<li class="${i.ok ? "ok" : ""}"><span class="chk" aria-hidden="true">${i.ok ? "✓" : ""}</span><span><b>${esc(i.label)}</b>${i.ok ? "" : `<span class="sub">${esc(i.why)}</span>`}</span>
      ${i.ok ? `<span class="sub end">${esc(i.done || "Done")}</span>` : `<button class="btn end" ${i.attr || `data-gotab="${i.tab}"`}>${esc(i.action)}</button>`}</li>`).join("")}</ul></section>`;
}
function nextStepCard(n) {
  if (!n) return "";
  return `<section class="nextstep"><div class="ns-icon" aria-hidden="true">${n.icon || "▶"}</div><div style="min-width:0;flex:1"><div class="eyebrow">Next step</div><b class="ns-title">${esc(n.title)}</b>${n.why ? `<div class="sub">${esc(n.why)}</div>` : ""}</div>
    <button class="btn primary" ${n.attr}>${esc(n.action)} →</button></section>`;
}
function meleeSetup() {
  return [
    { ok: games.length > 0, label: "Replays found", done: `${games.length} games`, why: "Point Melee Coach at your Slippi or Melee Unlocked replay folder.", action: "Add folder", tab: "replays" },
    { ok: !!cfg.connectCode, label: "Connect code", done: cfg.connectCode, why: "So the coach knows which player is you in online games.", action: "Add code", tab: "general" },
    { ok: ui.clipOk !== false, label: "Clip recording", done: "Slippi playback found", why: "Needed to watch your mistakes and highlights as video.", action: "Fix", tab: "replays" },
  ];
}
function meleeNextStep(moments, last) {
  if (moments.length) { const m = moments[0];
    return { icon: "▶", title: `Review last session: ${moments.length} punished mistake${moments.length === 1 ? "" : "s"}`, why: `Start with the worst: ${m.title.toLowerCase()} vs ${m.opp}.`, action: "Start review", attr: `data-moment="${esc(m.gameId)}|${m.frame}|${m.type}"` }; }
  if (cfg.focus) { const f = metric(cfg.focus.key); return { icon: "◎", title: `Practice this week's focus: ${f.name.toLowerCase()}`, why: f.drill || "Play a few games vs a CPU with the timing cues on.", action: "Open training plan", attr: `data-go="progress"` }; }
  return { icon: "▶", title: "Play a session with Melee Coach open", why: "You'll get live dings and a review of what to fix after.", action: "Open Aids", attr: `data-gotab="aids"` };
}
function renderHome() {
  if (!games.length) return `<div class="page">${liveStrip()}<div class="card empty">
    <h2 style="color:var(--text);margin-bottom:6px">No games yet</h2>
    Play with the coach open, or add your replay folders in Settings — Melee Unlocked and Slippi replays are imported automatically.
    <div style="margin-top:16px"><button class="btn primary" data-go="settings">Open settings</button></div></div></div>`;
  const ss = sessions(games); const last = ss[ss.length - 1]; const lg = last.games;
  const complete = lg.filter((g) => g.complete !== false);
  const t = aggSummaries(lg); const r = record(complete); const vals = metricVals(t);
  const scored = METRICS.filter((m) => vals[m.key] !== null).map((m) => ({ m, v: vals[m.key], s: score(m, vals[m.key]) })).sort((a, b) => a.s - b.s);
  const focus = scored[0];
  const allT = aggSummaries(games.slice(0, 200)); const allVals = metricVals(allT);
  const moments = lg.flatMap((g) => g.moments || []).sort((a, b) => b.severity - a.severity || b.damage - a.damage);
  const mu = {}; for (const g of complete) { const x = (mu[g.oppChar] ||= { w: 0, l: 0 }); if (g.result === "win") x.w++; else if (g.result === "loss") x.l++; }
  const muRows = Object.entries(mu).sort((a, b) => (b[1].w + b[1].l) - (a[1].w + a[1].l));
  const prog = ss.slice(-8).map((s) => ({ s, v: metricVals(aggSummaries(s.games))[ui.progMetric] }));
  const pm = metric(ui.progMetric);
  const fv = focus?.v, fm = focus?.m;
  const focusDetail = fm?.key === "lc"
    ? `Misses: <b style="color:var(--yellow)">${t.lcEarly} early</b>, ${t.lcLate} late, ${t.lcNone} with no press.${t.lcEarly > t.lcLate * 2 ? " Press L closer to touching the ground, not as the aerial comes out." : ""}`
    : fm?.why || "";
  return `<div class="page">${liveStrip()}
    ${homeHero()}
    ${setupCard(meleeSetup(), "melee")}
    ${cfg.practice ? "" : nextStepCard(meleeNextStep(moments, last))}
    ${practiceCard("melee")}
    ${recapCard()}

    <div class="grid2">
      <section class="card"><div class="card-head"><h2>Last session</h2>
        <span class="sub">${day(last.start)} · ${clock(last.start)}–${clock(last.end)} · ${lg.length} game${lg.length > 1 ? "s" : ""}</span></div>
        <div class="stats">
          <div class="stat"><label>Record</label><b><span class="good">${r.w}</span><span class="muted"> – </span><span class="bad">${r.l}</span></b><span>${fmt(pct(r.w, r.w + r.l), "% wins")}</span></div>
          <div class="stat" title="L-cancel rate"><label>L-cancels</label><b style="color:${toneColor[tone(metric("lc"), vals.lc)]}">${fmt(vals.lc, "%")}</b><span>${t.lcOk} of ${t.lcTotal}</span></div>
          <div class="stat"><label>Missed techs</label><b style="color:${toneColor[tone(metric("tech"), vals.tech)]}">${fmt(vals.tech, "%")}</b><span>${t.missedTechs} of ${t.techs}</span></div>
          <div class="stat" title="Openings per kill"><label>Per kill</label><b>${fmt(vals.opk)}</b><span>${t.openings} openings</span></div>
        </div>
        <div style="display:flex;gap:18px;margin-top:14px;color:#a3a5ad;font-size:13px;flex-wrap:wrap">
          <span>Gentlemen <b style="color:var(--text)">${t.gentlemen}/${t.jab3}</b></span>
          <span>Knee sweetspots <b style="color:var(--text)">${t.sweetKnees}/${t.knees}</b></span>
          <span>Moments found <b style="color:var(--text)">${moments.length}</b></span></div>
      </section>

      ${cfg.focus ? focusCard(true) : ""}
      ${trainingCard()}
    </div>

    <section class="card"><div class="card-head"><h2>Moments to review</h2><span class="sub">mistakes from last session that got punished</span>
      <button class="linkbtn end" data-go="review">Open review →</button></div>
      ${moments.length ? `<div class="grid3" style="margin-top:14px">${moments.slice(0, 3).map((m) => `
        <button class="moment" data-moment="${esc(m.gameId)}|${m.frame}|${m.type}">
          <span style="display:flex;justify-content:space-between;align-items:center"><span class="tag ${sevTag(m)}">${esc(m.tag.toUpperCase())}</span><span class="sub">${m.time}</span></span>
          <span class="t">${esc(m.title)}</span><p>${esc(m.detail)}</p><span class="sub">vs ${esc(m.opp)} · ${esc(m.stage)}</span></button>`).join("")}</div>`
        : '<div class="sub" style="margin-top:12px">Nothing punished to review — clean session.</div>'}
    </section>
    <div class="grid2">
      <section class="card"><div class="card-head"><h2>Progress</h2><span class="sub">by session</span>
        <div class="seg end">${["lc", "tech", "opk"].map((k) => `<button class="${ui.progMetric === k ? "on" : ""}" data-prog="${k}">${{ lc: "L-cancel", tech: "Techs", opk: "Openings/kill" }[k]}</button>`).join("")}</div></div>
        <div id="progChart" data-compact="1">${progressBars(prog, pm, true)}</div>
      </section>
      <section class="card"><div class="card-head"><h2>Matchups</h2><span class="sub">last session</span></div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:12px">
        ${muRows.slice(0, 5).map(([c, x]) => { const p = pct(x.w, x.w + x.l) ?? 0; const col = p >= 60 ? "var(--teal)" : p >= 40 ? "var(--yellow)" : "var(--red)";
          return `<div class="mu">${chip(c, 28)}<span>${esc(c)}</span><b style="color:${col}">${x.w} – ${x.l}</b><div class="meter"><div style="width:${p}%;background:${col}"></div></div></div>`; }).join("")}
        ${muRows.length > 5 ? `<div class="sub" style="margin-top:4px">+ ${muRows.slice(5).map(([c, x]) => `${esc(c)} ${x.w}–${x.l}`).join(" · ")}</div>` : ""}
        </div></section>
    </div>

    <section class="card"><div class="card-head"><h2>Recent games</h2><button class="linkbtn end" data-go="games">All games →</button></div>
      <div class="strip" style="margin-top:12px">${games.slice(0, 8).map((g) => `<button class="gchip" data-game="${esc(g.id)}">${chip(g.oppChar, 30, g.oppColor)}
        <span style="min-width:0"><span style="display:block">${esc(g.oppChar)} <span class="res ${g.result}">${g.result === "win" ? "W" : g.result === "loss" ? "L" : "–"}</span></span>
        <span class="sub" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.stage)} · LC ${fmt(pct(g.totals.lcOk, g.totals.lcTotal), "%")}</span></span></button>`).join("")}</div>
    </section>
  </div>`;
}
// Shared trend chart (Melee + Rivals): line per point, dashed 3-point moving average, goal line with the good zone shaded,
// hover a point for its value. points: [{ label, sub, v, tone }], opts: { unit, target, lowerBetter, max, name, fmt }
function trendChart(points, o = {}) {
  const pts = points.filter((p) => p.v != null); if (pts.length < 1) return '<div class="sub" style="margin-top:14px">Not enough data yet.</div>';
  const W = o.compact ? 560 : 1100, H = o.compact ? 270 : 250, L = 40, R = 16, T = 22, B = 34, pw = W - L - R, ph = H - T - B;
  const vmax = o.max ?? (o.unit === "%" ? 100 : Math.max(...pts.map((p) => p.v), o.target || 0) * 1.2 || 1);
  const n = points.length, x = (i) => L + (n === 1 ? pw / 2 : (i * pw) / (n - 1)), y = (v) => T + ph - (Math.min(v, vmax) / vmax) * ph;
  const f = o.fmt || ((v) => `${Math.round(v * 10) / 10}${o.unit || ""}`);
  const idx = points.map((p, i) => (p.v == null ? null : i)).filter((i) => i != null);
  const line = idx.map((i, k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(points[i].v).toFixed(1)}`).join(" ");
  const avg = idx.map((i, k) => { const w = idx.slice(Math.max(0, k - 2), k + 1).map((j) => points[j].v); return [i, w.reduce((a, b) => a + b, 0) / w.length]; });
  const avgPath = avg.length > 2 ? avg.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ") : "";
  const ticks = o.unit === "%" ? [0, 25, 50, 75, 100] : [0, vmax / 2, vmax].map((v) => Math.round(v * 10) / 10);
  const every = Math.ceil(n / 8);
  const good = o.target == null ? "" : o.lowerBetter ? `<rect x="${L}" y="${y(o.target)}" width="${pw}" height="${T + ph - y(o.target)}" class="tc-good"/>` : `<rect x="${L}" y="${T}" width="${pw}" height="${y(o.target) - T}" class="tc-good"/>`;
  return `<div class="tcwrap"><svg class="tc" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.name || "Trend")}: ${pts.map((p) => `${p.label} ${f(p.v)}`).join(", ")}">
    ${good}${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="tc-grid"/><text x="${L - 6}" y="${y(t) + 4}" class="tc-ax" text-anchor="end">${t}${o.unit === "%" ? "" : ""}</text>`).join("")}
    ${o.target != null ? `<line x1="${L}" x2="${W - R}" y1="${y(o.target)}" y2="${y(o.target)}" class="tc-goal"/><text x="${L + 6}" y="${y(o.target) - 6}" class="tc-goaltx" text-anchor="start">goal ${o.lowerBetter ? "≤" : "≥"} ${f(o.target)}</text>` : ""}
    ${avgPath ? `<path d="${avgPath}" class="tc-avg"/>` : ""}<path d="${line}" class="tc-line" pathLength="1"/>
    ${points.map((p, i) => (i % every === 0 || i === n - 1) ? `<text x="${x(i)}" y="${H - 12}" class="tc-ax" text-anchor="middle">${esc(p.label)}</text>` : "").join("")}
    ${points.map((p, i) => p.v == null ? "" : `<g class="tc-pt"><rect x="${x(i) - Math.max(8, pw / n / 2)}" y="${T}" width="${Math.max(16, pw / n)}" height="${ph}" class="tc-hit"/>
      <circle cx="${x(i)}" cy="${y(p.v)}" r="4.5" class="tc-dot ${p.tone || ""}" style="--d:${(0.25 + (i / Math.max(1, n - 1)) * 0.45).toFixed(2)}s"/>
      <g class="tc-tip"><rect x="${Math.min(W - R - 120, Math.max(L, x(i) - 60))}" y="${Math.max(2, y(p.v) - 44)}" width="120" height="34" rx="6"/>
        <text x="${Math.min(W - R - 60, Math.max(L + 60, x(i)))}" y="${Math.max(2, y(p.v) - 44) + 15}" text-anchor="middle" class="tc-tipv">${f(p.v)}</text>
        <text x="${Math.min(W - R - 60, Math.max(L + 60, x(i)))}" y="${Math.max(2, y(p.v) - 44) + 28}" text-anchor="middle" class="tc-tips">${esc(p.label)}${p.sub ? " · " + esc(p.sub) : ""}</text></g></g>`).join("")}
  </svg><div class="tc-legend"><span><i class="l1"></i>${esc(o.per || "per session")}</span>${avgPath ? `<span><i class="l2"></i>trend (3-point average)</span>` : ""}${o.target != null ? `<span><i class="l3"></i>goal</span>` : ""}</div></div>`;
}
function progressBars(prog, m, compact) {
  return trendChart(prog.map((p) => ({ label: new Date(p.s.start).toLocaleDateString([], { month: "short", day: "numeric" }), sub: `${p.s.games.length} game${p.s.games.length > 1 ? "s" : ""}`, v: p.v, tone: p.v == null ? "" : tone(m, p.v) })),
    { unit: m.unit, target: target(m), lowerBetter: m.good === "down", name: m.name, compact });
}
function progressBarsOld(prog, m) {
  const pts = prog.filter((p) => p.v !== null);
  if (!pts.length) return '<div class="sub" style="margin-top:14px">Not enough data yet.</div>';
  const max = m.unit === "%" ? 100 : Math.max(...pts.map((p) => p.v), target(m)) * 1.15;
  const plotH = 156; // .pchart height minus bottom padding
  return `<div class="pchart" role="img" aria-label="${m.name} by session">
    <div class="tline" style="bottom:${44 + (target(m) / max) * plotH}px"><span>target ${target(m)}${m.unit}</span></div>
    ${prog.map((p) => { const col = p.v === null ? "var(--line)" : toneColor[tone(m, p.v)];
      return `<div class="col">${p.v === null ? "" : `<span class="v" style="color:${col}">${p.v}${m.unit}</span>`}
        <div class="b" style="height:${p.v === null ? 0 : Math.max(3, (p.v / max) * (plotH - 22))}px;background:${col}"></div>
        <div class="x">${new Date(p.s.start).toLocaleDateString([], { month: "short", day: "numeric" })}<small>${p.s.games.length} game${p.s.games.length > 1 ? "s" : ""}</small></div></div>`; }).join("")}
  </div>`;
}

// ------------------------------------------------------------------ GAMES (sessions table + slide-in drawer)
// Every game is a row in a table grouped by session (a night of play); the numbers come from the game list, so the
// table never waits. Clicking a row slides the full breakdown in from the right; that motion covers the load.
const sessLabel = (s) => { const d = new Date(s.start), t = new Date(); const y = new Date(t); y.setDate(t.getDate() - 1);
  const ds = d.toDateString(); return ds === t.toDateString() ? "Today" : ds === y.toDateString() ? "Yesterday" : d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }); };
function spark(vals, color = "var(--acc, var(--teal))") {
  const pts = vals.map((v, i) => [i, v]).filter((p) => p[1] != null); if (pts.length < 2) return `<span class="spark"></span>`;
  const W = 86, H = 22, n = Math.max(1, vals.length - 1), lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), r = hi - lo || 1;
  const xy = pts.map(([i, v]) => `${(i / n) * (W - 4) + 2},${H - 3 - ((v - lo) / r) * (H - 6)}`);
  const last = xy[xy.length - 1].split(",");
  return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${xy.join(" ")}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last[0]}" cy="${last[1]}" r="2.6" fill="${color}"/></svg>`;
}
// shared table shell: cols = [{ k, label, cls }], rows already rendered; used by Melee and Rivals 2
function gamesTable({ head, cols, sess, flat, sortKey, sortDir, onSortAttr, empty }) {
  const th = cols.map((c) => c.sort ? `<button class="gth ${c.cls || ""} ${sortKey === c.k ? "on" : ""}" ${onSortAttr}="${c.k}" title="Sort by ${esc(c.label)}">${c.label}${sortKey === c.k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</button>` : `<span class="gth ${c.cls || ""}">${c.label}</span>`).join("");
  return `<div class="gtable" role="table"><div class="gthead" role="row">${th}</div>${flat || sess || `<div class="gempty sub">${empty || "No games yet."}</div>`}</div>`;
}
const MELEE_COLS = () => [{ k: "res", label: "" }, { k: "opp", label: "Opponent" }, { k: "stage", label: "Stage", cls: "hn" }, { k: "when", label: "Time", sort: true },
  { k: "len", label: "Length", cls: "hn", sort: true }, ...["lc", "tech", "opk", "dpo", "neutral"].map((k) => ({ k, label: { lc: "L-cancel", tech: "Missed techs", opk: "Openings / kill", dpo: "Dmg / opening", neutral: "Neutral" }[k], cls: "num", sort: true }))];
function meleeRow(x, dated) {
  const v = metricVals(aggSummaries([x]));
  const cell = (k) => { const m = metric(k), val = v[k]; return `<span class="num"><i class="gv ${val == null ? "muted" : tone(m, val)}">${fmt(val, m.unit)}</i></span>`; };
  return `<button class="grow2 ${ui.gameOpen && x.id === ui.gameId ? "sel" : ""}" data-grow="${esc(x.id)}" role="row">
    <span><b class="rpill ${x.result}">${x.result === "win" ? "W" : x.result === "loss" ? "L" : "–"}</b></span>
    <span class="gopp">${chip(x.oppChar, 28, x.oppColor)}<span class="who"><b>${esc(x.oppChar)}</b>${x.oppCode ? `<small>${esc(x.oppCode)}</small>` : ""}</span></span>
    <span class="hn sub ell">${esc(x.stage || "")}</span><span class="sub">${dated ? new Date(x.startedAt).toLocaleDateString([], { month: "short", day: "numeric" }) + ", " : ""}${clock(x.startedAt)}</span><span class="hn sub">${dur(x.durationFrames)}</span>
    ${["lc", "tech", "opk", "dpo", "neutral"].map(cell).join("")}</button>`;
}
function sessHead(s, open, attr, extra) {
  const r = record(s.games.filter((g) => g.complete !== false && !g.endedEarly)), opps = [...new Set(s.games.map((g) => g.oppChar || g.opp?.name).filter(Boolean))];
  return `<button class="gsess ${open ? "open" : ""}" ${attr}="${esc(s.start)}" aria-expanded="${open}">
    <span class="chev">›</span><span class="gsl"><b>${sessLabel(s)}</b><small>${clock(s.start)} – ${clock(s.end)}</small></span>
    <span class="gsr"><b class="${r.w > r.l ? "good" : r.w < r.l ? "bad" : ""}">${r.w}–${r.l}</b><small>${s.games.length} game${s.games.length === 1 ? "" : "s"}</small></span>
    <span class="gsopp">${opps.slice(0, 4).map((o) => extra.chip(o)).join("")}${opps.length > 4 ? `<small>+${opps.length - 4}</small>` : ""}</span>
    <span class="gstrend">${extra.trend}</span></button>`;
}
function renderGames(el) {
  if (!games.length) { paint(el, `<div class="page gpage"><div class="pagehead"><div><h1>Games</h1></div><span class="end">${scopeSeg()}</span></div>
    <div class="card empty">${ui.scope === "training" ? "No games against a CPU yet. Training games show up here, separate from your records." : "No games yet."}</div></div>`); bind(el); return; }
  const pool = byOpp(games);
  if (!pool.length) { ui.opp = null; return renderGames(el); }
  const r = record(pool.filter((x) => x.complete !== false));
  const ss = sessions(pool).reverse(); ui.gsShow ||= 12;
  if (!ui.gsOpen) ui.gsOpen = new Set(ss.slice(0, 2).map((s) => s.start));
  if (ui.gameOpen && ui.gameId) { const s = ss.find((x) => x.games.some((g) => g.id === ui.gameId)); if (s) ui.gsOpen.add(s.start); }
  let flat = "";
  if (ui.gsort) { const k = ui.gsort.k, dir = ui.gsort.d;
    const key = (g) => k === "when" ? Date.parse(g.startedAt) : k === "len" ? g.durationFrames : metricVals(aggSummaries([g]))[k];
    const l = pool.map((g) => [g, key(g)]).sort((a, b) => (a[1] == null) - (b[1] == null) || dir * ((a[1] ?? 0) - (b[1] ?? 0))).map((p) => p[0]);
    flat = `<div class="gsorted sub">Sorted by ${esc(MELEE_COLS().find((c) => c.k === k)?.label || k)} · all ${l.length} games <button class="linkbtn" data-gsortclear>Back to sessions</button></div>${l.slice(0, 300).map((g) => meleeRow(g, true)).join("")}`; }
  const sess = ss.slice(0, ui.gsShow).map((s) => { const open = ui.gsOpen.has(s.start); const desc = [...s.games].reverse();
    return sessHead(s, open, "data-gsess", { chip: (o) => chip(o, 20), trend: s.games.length > 1 ? `<small>L-cancel</small>${spark(s.games.map((g) => metricVals(aggSummaries([g])).lc))}` : "" })
      + (open ? `<div class="gsbody">${desc.map((g) => meleeRow(g)).join("")}</div>` : ""); }).join("")
    + (ss.length > ui.gsShow ? `<button class="gmore" data-gsmore>Show older sessions (${ss.length - ui.gsShow} more)</button>` : "");
  paint(el, `<div class="page gpage">${liveStrip()}
    <div class="pagehead"><div><h1>${ui.scope === "training" ? "Training" : "Games"}</h1><div class="sub">${pool.length} games${ui.scope === "training" ? " vs a CPU · not counted in your records" : ` · ${r.w}W – ${r.l}L`} · grouped by session</div></div><span class="end">${scopeSeg()}${oppSelect()}</span></div>
    ${gamesTable({ cols: MELEE_COLS(), sess, flat, sortKey: ui.gsort?.k, sortDir: ui.gsort?.d, onSortAttr: "data-gsort" })}</div>`);
  bind(el); bindGamesTable(el, { open: (id) => openGame(id), prefetch: (id) => { if (!cache.has(id)) loadGame(id).catch(() => {}); } });
  if (ui.gameOpen && ui.gameId) openGame(ui.gameId, { keepIfOpen: true });
}
function bindGamesTable(el, h) {
  $$("[data-grow], [data-r2row]", el).forEach((b) => { const id = b.dataset.grow || b.dataset.r2row; b.onclick = () => h.open(id); if (!b.dataset.pf) { b.dataset.pf = 1; b.addEventListener("pointerenter", () => h.prefetch && h.prefetch(b.dataset.grow || b.dataset.r2row), { once: true }); } });
  const keep = (fn) => { const y = $("#content").scrollTop; fn(); $("#content").scrollTop = y; };
  $$("[data-gsess]", el).forEach((b) => b.onclick = () => keep(() => { const k = b.dataset.gsess; ui.gsOpen.has(k) ? ui.gsOpen.delete(k) : ui.gsOpen.add(k); render(); }));
  $$("[data-gsmore]", el).forEach((b) => b.onclick = () => keep(() => { ui.gsShow += 12; render(); }));
  $$("[data-gsort]", el).forEach((b) => b.onclick = () => { const k = b.dataset.gsort; ui.gsort = ui.gsort?.k === k ? (ui.gsort.d < 0 ? { k, d: 1 } : null) : { k, d: -1 }; ui._swap = true; render(); });
  $$("[data-gsortclear]", el).forEach((b) => b.onclick = () => { ui.gsort = null; ui._swap = true; render(); });
}

// the drawer: lives beside the page (not inside it), so the table underneath never redraws while you browse
function drawerEl() {
  let d = $("#gdrawer"); if (d) return d;
  $(".shell").insertAdjacentHTML("beforeend", `<div id="gscrim" hidden></div><aside id="gdrawer" aria-label="Game details" hidden>
    <div class="gdbar"><button class="iconbtn" data-gdstep="-1" title="Newer game (↑)">↑</button><button class="iconbtn" data-gdstep="1" title="Older game (↓)">↓</button>
      <span class="gdtitle"></span><button class="iconbtn" data-gdclose title="Close (Esc)">✕</button></div><div class="gdbody"></div></aside>`);
  d = $("#gdrawer");
  $("#gscrim").onclick = closeDrawer; $("[data-gdclose]", d).onclick = closeDrawer;
  $$("[data-gdstep]", d).forEach((b) => b.onclick = () => stepDrawer(+b.dataset.gdstep));
  document.addEventListener("keydown", (e) => { if (d.hidden || !d.classList.contains("open") || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if (e.key === "Escape") { e.preventDefault(); closeDrawer(); } else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); stepDrawer(e.key === "ArrowUp" ? -1 : 1); } });
  return d;
}
function showDrawer(title, fill, { swap } = {}) {
  const d = drawerEl(), sc = $("#gscrim"), body = $(".gdbody", d); ui._drawerGame = cfg.game || "melee";
  sc.style.left = $("#content").offsetLeft + "px"; d.style.width = `min(820px, ${Math.round($("#content").clientWidth * 0.78)}px)`;
  $(".gdtitle", d).textContent = title;
  const wasOpen = !d.hidden && d.classList.contains("open");
  if (wasOpen && swap) { body.classList.remove("dswap"); void body.offsetWidth; body.classList.add("dswap"); }
  fill(body); if (!wasOpen) body.scrollTop = 0;
  if (!wasOpen) { d.hidden = false; sc.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.add("open"); sc.classList.add("open"); })); }
  $$("#content [data-grow], #content [data-r2row]").forEach((r) => r.classList.toggle("sel", (r.dataset.grow || r.dataset.r2row) === (cfg.game === "rivals" ? ui.r2game : ui.gameId)));
  const sel = $("#content .grow2.sel"); if (sel) sel.scrollIntoView({ block: "nearest" });
}
function closeDrawer() {
  const d = $("#gdrawer"); if (!d || d.hidden) return; ui.gameOpen = false; ui.r2open = false;
  d.classList.remove("open"); $("#gscrim").classList.remove("open"); $$("#content .grow2.sel").forEach((r) => r.classList.remove("sel"));
  setTimeout(() => { if (!d.classList.contains("open")) { d.hidden = true; $("#gscrim").hidden = true; } }, 260);
}
function stepDrawer(dir) {
  const ids = $$("#content [data-grow], #content [data-r2row]").map((r) => r.dataset.grow || r.dataset.r2row);
  const cur = cfg.game === "rivals" ? ui.r2game : ui.gameId; const i = ids.indexOf(cur) + dir;
  if (i < 0 || i >= ids.length) return; cfg.game === "rivals" ? openR2Game(ids[i]) : openGame(ids[i]);
}
function openGame(id, { keepIfOpen } = {}) {
  const g = games.find((x) => x.id === id); if (!g) return;
  const d = $("#gdrawer"); if (keepIfOpen && d && !d.hidden && ui.gameId === id) return showDrawer(`${g.myChar} vs ${g.oppChar}`, () => {}, {});
  const changed = ui.gameId !== id; ui.gameId = id; ui.gameOpen = true; if (changed) ui.stock = "all";
  showDrawer(`${g.myChar} vs ${g.oppChar}`, (body) => fillGame(body), { swap: changed });
}
function fillGame(body, soft) {
  const id = ui.gameId, g = games.find((x) => x.id === id), full = cache.get(id);
  const html = `${gameTop(g, full)}<div class="gdeep">${full ? gameDeep(full) : detailSkeleton()}</div>`; if (soft) morph(body, html); else body.innerHTML = html; bind(body);
  if (!full) loadGame(id).then((f) => { if (ui.gameId !== id || !ui.gameOpen || !f) return; const dp = $(".gdeep", body); if (!dp) return; dp.innerHTML = gameDeep(f); dp.classList.add("fillin"); bind(dp); }).catch(() => {});
}
// ghost for the deep panels while the full game loads: two card shapes below the stats
function detailSkeleton() {
  const line = (w, h = 12) => `<i class="gh" style="width:${w};height:${h}px"></i>`;
  return `<section class="card ghost">${line("130px", 15)}${line("45%", 10)}${Array.from({ length: 3 }, () => `<i class="gh" style="display:block;width:100%;height:34px;margin-top:10px"></i>`).join("")}</section>
    <section class="card ghost">${line("120px", 15)}<i class="gh" style="display:block;width:100%;height:150px;margin-top:14px"></i></section>`;
}

// the averages a game is compared with: your last 20 other games, and the other games that day
function gameBaselines(g) {
  const recent = games.filter((x) => x.id !== g.id && x.complete !== false).slice(0, 20);
  const avg = metricVals(aggSummaries(recent));
  const sameDay = metricVals(aggSummaries(recent.filter((x) => new Date(x.startedAt).toDateString() === new Date(g.startedAt).toDateString())));
  return { recent, avg, sameDay };
}
function stockFilter(full) {
  return { stocks: ui.stock === "all" ? full.stocks : full.stocks.filter((s) => s.n === ui.stock),
    conv: ui.stock === "all" ? full.conversions : full.conversions.filter((c) => c.stock === ui.stock) };
}

// slim stat strip: one row of numbers with the change vs your average; clicking one explains it underneath
function statStrip(cells, sel) {
  return `<div class="sstrip" style="--cols:${Math.ceil(cells.length / 2)}">${cells.map((c) => `<${c.key ? `button data-metric="${c.key}"` : "div"} class="sscell ${c.key && c.key === sel ? "sel" : ""}">
    <span class="n">${c.name}</span><b class="${c.cls || ""}">${c.val}</b>${c.d != null ? `<span class="d ${c.dCls || ""}">${c.d}</span>` : ""}</${c.key ? "button" : "div"}>`).join("")}</div>`;
}

function gameTop(g, full) {
  const { recent, avg, sameDay } = gameBaselines(g);
  const vals = ui.stock !== "all" && full ? (() => { const f = stockFilter(full); return metricVals(totalsFrom(f.stocks, f.conv)); })() : metricVals(aggSummaries([g]));
  if (!ui.metric || !METRICS.some((m) => m.key === ui.metric)) ui.metric = METRICS[0].key;
  const lite = g.stockLite || (full ? full.stocks.map((s) => ({ n: s.n, lcOk: s.landings.filter((x) => x.ok).length, lcN: s.landings.length, lostBy: s.lostBy, killMove: s.killMove, dmgDealt: s.dmgDealt, dmgTaken: s.dmgTaken })) : []);
  const sum = (k) => lite.reduce((a, s) => a + (s[k] || 0), 0);
  const cards = [{ n: "all", label: "Whole game", ok: lite.length ? sum("lcOk") : g.totals?.lcOk || 0, nl: lite.length ? sum("lcN") : g.totals?.lcTotal || 0, dd: sum("dmgDealt"), dt: sum("dmgTaken") }]
    .concat(lite.map((s) => ({ n: s.n, label: `Stock ${s.n}`, ok: s.lcOk, nl: s.lcN, lost: s.lostBy === "ko" ? s.killMove || "KO" : null, dd: s.dmgDealt, dt: s.dmgTaken })));
  const worst = Math.min(...lite.map((s) => pct(s.lcOk, s.lcN) ?? 101));
  const cells = METRICS.map((m) => { const v = vals[m.key], a = avg[m.key]; const d = v == null || a == null ? null : +(v - a).toFixed(1);
    const better = d == null || d === 0 ? null : (m.good === "up") === d > 0;
    return { key: m.key, name: m.name, val: fmt(v, m.unit), cls: tone(m, v), d: d == null ? "no data" : d === 0 ? "= avg" : `${d > 0 ? "▲" : "▼"} ${Math.abs(d)}${m.unit}`, dCls: better == null ? "" : better ? "up" : "down" }; });
  const m = METRICS.find((x) => x.key === ui.metric), v = vals[m.key];
  return `
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><span class="vsheads">${chip(g.myChar, 40, g.myColor)}<small>vs</small>${chip(g.oppChar, 40, g.oppColor)}</span><h1 style="margin:0;font-size:20px">${esc(g.myChar)} vs ${esc(g.oppChar)}</h1>
      <span class="res ${g.result}">${String(g.result || "").toUpperCase()}</span>
      <span class="sub">${esc(g.stage)} · ${dur(g.durationFrames)} · ${when(g.startedAt)}${g.oppCode ? " · " + esc(g.oppCode) : ""}${g.complete === false ? " · ended early" : ""}</span>
      ${g.file ? `<button class="linkbtn" style="margin-left:auto" data-replay="${esc(g.file)}">Show replay file</button>` : ""}</div>
    <div class="stocks">${cards.map((c) => { const p = pct(c.ok, c.nl);
      const tn = p === null ? "muted" : p >= 60 ? "good" : p >= 35 ? "mid" : "bad";
      return `<button class="scard ${ui.stock === c.n ? "sel" : ""}" data-stock="${c.n}">
        ${c.n !== "all" && p === worst && lite.length > 1 ? '<span style="position:absolute;top:8px;right:8px;width:16px;height:16px;border-radius:50%;background:rgba(239,100,97,.2);color:var(--red);font-size:11px;line-height:16px">!</span>' : ""}
        ${gauge(p, toneColor[tn])}<div class="t">${c.label}</div>
        <div class="d">${c.n === "all" ? `${c.nl} landings` : c.lost ? `Lost to ${esc(c.lost)}` : "Survived"}</div>
        <div class="d">+${c.dd}% / −${c.dt}%</div></button>`; }).join("")}</div>
    <section class="card sscard"><div class="card-head"><h2>${ui.stock === "all" ? "This game" : "Stock " + ui.stock}</h2><span class="sub">▲▼ vs your last ${recent.length} games · click a stat for details</span></div>
      ${statStrip(cells, ui.metric)}
      <div class="ssfocus"><b>${m.name}</b>
        <span>this ${ui.stock === "all" ? "game" : "stock"} <b class="${tone(m, v)}">${fmt(v, m.unit)}</b></span><span>your average <b>${fmt(avg[m.key], m.unit)}</b></span>
        <span>same day <b>${fmt(sameDay[m.key], m.unit)}</b></span><span>target <b>${m.good === "up" ? "≥" : "≤"} ${target(m)}${m.unit}</b></span>
        <div class="why">${m.why}${m.drill ? ` <span class="sub">${m.drill}</span>` : ""}</div></div></section>
    ${g.oppCode && !g.vsCpu ? `<section class="card">${noteBox(g.oppCode, g.oppName || g.oppCode)}</section>` : ""}`;
}

function gameDeep(g) {
  const f = stockFilter(g); const t = totalsFrom(f.stocks, f.conv);
  return `
    ${ui.stock === "all" ? stockStory(g) : ""}
    ${(g.moments || []).length && ui.stock === "all" ? `<section class="card"><h3 class="ptitle">Moments in this game</h3><div class="why">Mistakes the opponent punished.</div>
      ${g.moments.map((m) => `<button class="story" data-moment="${esc(m.gameId)}|${m.frame}|${m.type}"><span class="tag ${sevTag(m)}">${esc(m.tag)}</span><span><b>${esc(m.title)}</b> <span class="sub">· ${m.time}</span></span></button>`).join("")}</section>` : ""}
    ${lcPanel(t)}
    <details ${ui.open.conv ? "open" : ""} data-k="conv"><summary><span class="chev">›</span><span>Openings &amp; conversions<small>who won neutral, and what it was worth</small></span>
      <span><small>You</small><b class="good">${t.openings} openings</b></span><span><small>Opponent</small><b class="mid">${t.oppOpenings} openings</b></span></summary>
      <div class="dbody">${convBody(t)}</div></details>
    <details ${ui.open.habits ? "open" : ""} data-k="habits"><summary><span class="chev">›</span><span>Habits<small>techs, getups and ledge options</small></span>
      <span><small>Missed techs</small><b>${t.missedTechs}/${t.techs}</b></span><span><small>Top ledge option</small><b>${esc(topKey(t.ledge) || "–")}</b></span></summary>
      <div class="dbody"><div class="cols3"><div><div class="sub" style="margin-bottom:4px">Techs</div>${bars({ ...t.tech, "missed tech": t.missedTechs })}</div>
        <div><div class="sub" style="margin-bottom:4px">Getups after a missed tech</div>${bars(t.getups)}</div>
        <div><div class="sub" style="margin-bottom:4px">Ledge options</div>${bars(t.ledge)}</div></div></div></details>`;
}

function stockStory(g) {
  const lines = g.stocks.map((s) => {
    const land = s.landings, ok = land.filter((x) => x.ok).length, by = {};
    for (const x of land) if (!x.ok) { const a = (by[x.aerial] ||= { n: 0, early: [], late: [], none: 0 }); a.n++;
      if (x.timing === "early") a.early.push(x.frames); else if (x.timing === "late") a.late.push(x.frames); else a.none++; }
    const worst = Object.entries(by).sort((a, b) => b[1].n - a[1].n)[0];
    const avg = (a) => Math.round(a.reduce((p, c) => p + c, 0) / a.length);
    let lc = land.length ? `L-cancels <b>${ok}/${land.length}</b>` : "No aerial landings";
    if (worst) { const [name, a] = worst; const kind = a.early.length >= a.late.length && a.early.length >= a.none ? `${avg(a.early)} frame${avg(a.early) === 1 ? "" : "s"} early`
        : a.late.length >= a.none ? `${avg(a.late)} frames late` : "no L/R/Z press";
      lc += ` — missed ${a.n} on ${esc(name)}, ${a.n > 1 ? "mostly " : ""}${kind}`; }
    const bits = [lc];
    if (s.missedTechs) bits.push(`missed ${s.missedTechs} tech${s.missedTechs > 1 ? "s" : ""}`);
    if (s.jab3) bits.push(`gentlemen ${s.gentlemen}/${s.jab3}`);
    bits.push(s.lostBy === "ko" ? `lost it to ${esc(s.killMove || "a KO")} (dealt ${s.dmgDealt}%, took ${s.dmgTaken}%)` : `survived (dealt ${s.dmgDealt}%)`);
    return `<button class="story" data-stock="${s.n}"><span class="n">${s.n}</span><span>${bits.join(" · ")}</span></button>`;
  });
  return `<section class="card"><h3 class="ptitle">Stock by stock</h3><div class="why">Click a stock to see its full breakdown.</div>${lines.join("")}</section>`;
}

function lcPanel(t) {
  if (!t.land.length) return "";
  const bins = [];
  for (let e = 10; e >= 1; e--) bins.push({ k: "e" + e, lab: e === 10 ? "10+" : String(e), col: "var(--yellow)" });
  bins.push({ k: "ok", lab: "✓", col: "var(--teal)" });
  for (let l = 1; l <= 6; l++) bins.push({ k: "l" + l, lab: l === 6 ? "6+" : String(l), col: "var(--blue)" });
  bins.push({ k: "none", lab: "none", col: "var(--red)" });
  const cnt = {};
  for (const x of t.land) { const k = x.timing === "ok" ? "ok" : x.timing === "early" ? "e" + Math.min(10, x.frames) : x.timing === "late" ? "l" + Math.min(6, x.frames) : "none"; cnt[k] = (cnt[k] || 0) + 1; }
  const max = Math.max(...Object.values(cnt)); const by = {};
  for (const x of t.land) { const a = (by[x.aerial] ||= { ok: 0, n: 0, early: [], late: [], none: 0 }); a.n++;
    if (x.ok) a.ok++; else if (x.timing === "early") a.early.push(x.frames); else if (x.timing === "late") a.late.push(x.frames); else a.none++; }
  const avg = (a) => (a.length ? (a.reduce((p, c) => p + c, 0) / a.length).toFixed(1) : null);
  const early = t.land.filter((x) => x.timing === "early"), late = t.land.filter((x) => x.timing === "late");
  const tip = early.length > late.length * 2 && early.length >= 3 ? `Most misses are <b>early</b>, on average ${avg(early.map((x) => x.frames))} frames. Press L a little later, closer to touching the ground.`
    : late.length > early.length && late.length >= 3 ? "Most misses are <b>late</b>. Press as your aerial finishes, not on landing." : "When you pressed L/R/Z relative to the 7-frame window before landing.";
  return `<section class="card"><h3 class="ptitle">L-cancel timing</h3><div class="why">${tip}</div>
    <div class="hist">${bins.map((b) => `<div style="height:${((cnt[b.k] || 0) / max) * 100}%;background:${b.col}">${cnt[b.k] ? `<span>${cnt[b.k]}</span>` : ""}</div>`).join("")}</div>
    <div class="histx">${bins.map((b) => `<div>${b.lab}</div>`).join("")}</div>
    <div class="legend"><span><i style="background:var(--yellow)"></i>frames too early</span><span><i style="background:var(--teal)"></i>L-cancelled</span><span><i style="background:var(--blue)"></i>frames too late</span><span><i style="background:var(--red)"></i>no press</span></div>
    <div class="tablewrap"><table style="margin-top:14px"><tr><th>Aerial</th><th>L-cancelled</th><th>Too early</th><th>Too late</th><th>No press</th></tr>
    ${Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, a]) => `<tr><td>${esc(k)}</td><td class="${a.ok / a.n >= .6 ? "good" : a.ok / a.n >= .35 ? "mid" : "bad"}"><b>${a.ok}/${a.n}</b></td>
      <td>${a.early.length ? `${a.early.length} <span class="sub">· avg ${avg(a.early)}f early</span>` : "–"}</td><td>${a.late.length ? `${a.late.length} <span class="sub">· avg ${avg(a.late)}f late</span>` : "–"}</td><td>${a.none || "–"}</td></tr>`).join("")}</table></div></section>`;
}

function convBody(t) {
  const d = (l) => (l.length ? Math.round(l.reduce((a, c) => a + c.damage, 0) / l.length) : null);
  const openers = mergeObj(t.mine.map((c) => ({ [c.opener]: 1 }))), killers = mergeObj(t.mine.filter((c) => c.killed).map((c) => ({ [c.opener]: 1 })));
  return `<div class="tablewrap"><table><tr><th></th><th>You</th><th>Opponent</th></tr>
    <tr><td>Openings</td><td><b>${t.openings}</b></td><td>${t.oppOpenings}</td></tr>
    <tr><td>Damage per opening</td><td><b>${fmt(d(t.mine), "%")}</b></td><td>${fmt(d(t.theirs), "%")}</td></tr>
    <tr><td>Openings that took a stock</td><td><b>${t.convKills}</b></td><td>${t.theirs.filter((c) => c.killed).length}</td></tr>
    <tr><td>Openings per kill</td><td><b>${fmt(t.kills ? (t.openings / t.kills).toFixed(1) : null)}</b></td><td>${fmt(t.deaths ? (t.oppOpenings / t.deaths).toFixed(1) : null)}</td></tr>
    <tr><td>Knee sweetspots</td><td><b>${t.sweetKnees}/${t.knees}</b></td><td class="muted">–</td></tr></table></div>
    <div class="grid2" style="margin-top:14px;gap:24px"><div><div class="sub" style="margin-bottom:4px">Your openings started with</div>${bars(openers)}</div>
      <div><div class="sub" style="margin-bottom:4px">Openings that ended in a kill</div>${bars(killers)}</div></div>`;
}

// ------------------------------------------------------------------ REVIEW
// ------------------------------------------------------------------ REVIEW (match by match)
// Each match is recorded once as a video; every missed L-cancel, missed tech, stock and habit in it
// becomes a marker on that video's timeline.
const EV = {
  lcancel: { label: "L-cancels", color: "var(--yellow)" },
  tech: { label: "Missed techs", color: "#f0883e" },
  habit: { label: "Habits", color: "#b48cf2" },
  death: { label: "Stocks lost", color: "var(--red)" },
  kill: { label: "Stocks taken", color: "var(--teal)" },
  good: { label: "Highlights", color: "#5fd38d" },
};
const hlTag = (h) => ({ string: h.killed ? "KILL" : "COMBO", lcancel: "EXECUTION", tech: "EXECUTION", mixup: "MIXUP", gentleman: "EXECUTION", comeback: "COMEBACK", "4stock": "4-STOCK" }[h.kind] || "NICE");
const LEAD = 120, TAIL = 90; // frames shown before / after each event
const evKey = (e) => `${e.type}|${e.frame}`;
const ftime = (f) => dur(Math.max(0, f + 123));
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function gameEvents(g) {
  const ev = [], mom = new Map((g.moments || []).map((m) => [`${m.type}|${m.frame}`, m]));
  for (const st of g.stocks || []) {
    for (const l of st.landings || []) if (!l.ok) ev.push({ type: "lcancel", frame: l.frame, stock: st.n, aerial: l.aerial, timing: l.timing, frames: l.frames,
      label: `${l.timing === "no press" ? "Missed" : cap(l.timing)} ${l.aerial} L-cancel`,
      sub: l.timing === "early" ? `pressed ${l.frames} frame${l.frames === 1 ? "" : "s"} too early` : l.timing === "late" ? `pressed ${l.frames} frame${l.frames === 1 ? "" : "s"} late` : "no L/R/Z press" });
    for (const f of st.missedTechFrames || []) ev.push({ type: "tech", frame: f, stock: st.n, label: "Missed tech", sub: "hit the ground without teching" });
    if (st.lostBy === "ko") ev.push({ type: "death", frame: st.endFrame, stock: st.n, label: `Lost stock ${st.n}`, sub: st.killMove ? `killed by ${st.killMove}` : "KO" });
  }
  for (const c of g.conversions || []) if (c.side === "mine" && c.killed)
    ev.push({ type: "kill", frame: c.last, stock: c.stock, label: "Took a stock", sub: `${c.hits}-hit string from ${c.opener}, ${Math.round(c.damage)}%` });
  for (const m of g.moments || []) if (m.type === "habit") ev.push({ type: "habit", frame: m.frame, stock: m.stock, label: m.title, sub: m.tag });
  // highlights: a combo that took a stock replaces the plain "Took a stock" event
  for (const h of g.highlights || []) {
    if (h.kind === "string" && h.killed) { const i = ev.findIndex((e) => e.type === "kill" && Math.abs(e.frame - h.end) < 400); if (i >= 0) ev.splice(i, 1); }
    if (!h.end && h.kind !== "comeback") continue; // stock/game-wide notes live in "What went well", not on the timeline
    ev.push({ type: "good", frame: h.frame, end: h.end, stock: h.stock, label: h.title, sub: h.detail, hl: h });
  }
  for (const e of ev) e.moment = mom.get(evKey(e)) || null;
  return ev.sort((x, y) => x.frame - y.frame);
}
function evTip(e) {
  if (e.type === "good") return goodNote(e.hl);
  if (e.moment) return tryInstead(e.moment);
  if (e.type === "lcancel") return tryInstead({ type: "lcancel", timing: e.timing === "no press" ? "none" : e.timing });
  if (e.type === "tech") return tryInstead({ type: "tech" });
  if (e.type === "death") return "Watch the few seconds before: how did they get the opening, and was there a moment you could have escaped or teched?";
  if (e.type === "kill") return "This worked. Note the opener and the follow-ups so you can look for the same setup again.";
  return tryInstead({ type: "habit" });
}

function goodNote(h) {
  if (!h) return "";
  if (h.tags?.includes("zero-to-death")) return "One opening, one stock. Watch how you kept them in the air; that route is worth repeating.";
  if (h.tags?.includes("falcon punch")) return "Show me your moves! A Falcon Punch kill is a hard read; remember what told you it was coming.";
  if (h.tags?.includes("gimp")) return "You sent them offstage and they never made it back. Edgeguards like this take stocks at low percent.";
  if (h.tags?.includes("early kill")) return "Taking a stock this early means you found the kill confirm. Note the percent and the setup.";
  if (h.tags?.includes("creative")) return "Varied strings are hard to DI. Mixing moves like this keeps your punishes unpredictable.";
  if (h.tags?.includes("long string")) return "Long combo: you kept your opponent in hitstun. This is the kind of punish that wins neutral exchanges back.";
  if (h.kind === "lcancel") return "Clean landings all stock long: that's what keeps you safe on shield.";
  if (h.kind === "tech") return "No free tech chases given away. Keep mixing your tech options like this.";
  if (h.kind === "mixup") return "Your tech and getup options were hard to read. That's exactly what makes tech chases fail.";
  if (h.kind === "comeback") return "You stayed composed when behind. Look at what changed in the stocks you won back.";
  if (h.kind === "4stock") return "Didn't drop a stock. Rewatch your neutral: what were they unable to deal with?";
  if (h.kind === "gentleman") return "Clean gentleman timing without a rapid jab.";
  return "Nice.";
}

// Opponent filter shared by Review, Games and Highlights
function oppList() { const c = {}; for (const g of games) c[g.oppChar] = (c[g.oppChar] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]); }
const byOpp = (list) => (ui.opp ? list.filter((g) => g.oppChar === ui.opp) : list);
function oppSelect() {
  const opts = [["", "All characters"], ...oppList().map(([k, n]) => [k, `${k} (${n})`])];
  return `<label class="oppsel"><span class="sub">Opponent</span><select data-opp aria-label="Filter by opponent">${opts.map(([v, l]) => `<option value="${esc(v)}" ${(ui.opp || "") === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
}

function renderReview() {
  const sessList = sessions(byOpp(games)).slice().reverse();
  if (ui.rGame && !(sessList.find((x) => x.start === ui.session)?.games || []).some((x) => x.id === ui.rGame)) {
    const owner = sessList.find((x) => x.games.some((y) => y.id === ui.rGame)); if (owner) ui.session = owner.start; }
  if (!ui.session || !sessList.some((x) => x.start === ui.session)) ui.session = sessList[0]?.start;
  const sess = sessList.find((x) => x.start === ui.session);
  const gs = (sess?.games || []).slice().sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)); // play order (numbers, ‹ ›)
  const newestFirst = gs.slice().reverse();
  if (!ui.rGame || !gs.some((x) => x.id === ui.rGame)) { ui.rGame = gs[gs.length - 1]?.id; ui.rEvent = null; }
  const sum = gs.find((x) => x.id === ui.rGame);
  const g = sum ? cache.get(sum.id) : null;
  if (sum && !g) loadGame(sum.id).then(() => { if (view === "review" && ui.rGame === sum.id) render(); });
  ui.evOn ||= { lcancel: true, tech: true, habit: true, death: true, kill: true, good: true };
  const all = g ? gameEvents(g) : [], shown = all.filter((e) => ui.evOn[e.type]);
  const sel = shown.find((e) => evKey(e) === ui.rEvent) || null;
  const counts = Object.fromEntries(Object.keys(EV).map((k) => [k, all.filter((e) => e.type === k).length]));
  const stocksOf = [...new Set(shown.map((e) => e.stock))];
  const idx = gs.indexOf(sum);
  const total = sessList.reduce((n, x) => n + x.games.length, 0);
  return `<div class="games-layout rv-layout">
    <aside class="glist"><div class="head"><b>Review</b><span class="sub" style="margin-left:auto">${total} ${ui.scope === "training" ? "training game" : "match"}${total === 1 ? "" : ui.scope === "training" ? "s" : "es"}</span></div>
      <div style="padding:0 10px 8px">${scopeSeg()}</div><div style="padding:0 10px 8px">${oppSelect()}</div>
      <div class="rows">${reviewNav(sessList, sum)}</div></aside>
    <div class="gdetail"><div class="page rvpage">${liveStrip()}
    ${!sum ? `<div class="card empty">No matches yet.</div>` : `
      <section class="card rvplayer">
        <div class="card-head">${chip(sum.oppChar, 30, sum.oppColor)}<div style="min-width:0"><b style="font-size:15px">Match ${idx + 1} of ${gs.length} · vs ${esc(sum.oppChar)}</b>
            <div class="sub">${day(sum.startedAt)}, ${clock(sum.startedAt)} · ${esc(sum.stage)} · ${dur(sum.durationFrames || 0)} · ${sum.result === "win" ? "won" : sum.result === "loss" ? "lost" : "unfinished"} ${sum.endStocks ? `${sum.endStocks.me ?? "–"}–${sum.endStocks.opp ?? "–"}` : ""}</div></div>
          <span class="end" style="display:flex;gap:6px;align-items:center">
            <button class="btn icon" data-gstep="-1" ${idx <= 0 ? "disabled" : ""} aria-label="Previous match" title="Previous match in this session">‹</button>
            <button class="btn icon" data-gstep="1" ${idx >= gs.length - 1 ? "disabled" : ""} aria-label="Next match" title="Next match in this session">›</button>
            <button class="btn" data-game="${esc(sum.id)}">Stats</button>
            <button class="btn" data-act="recordSession" title="Record every match in this session that doesn't have a video yet">Record session</button></span></div>
        <div class="clipbox" id="clipBox" data-gid="${esc(sum.id)}" data-fillkey="${esc(sum.id)}" style="margin-top:14px"><div class="viewer-ph"><div class="sub">Loading…</div></div></div>
        <div class="evchips" role="group" aria-label="Show events">${Object.entries(EV).map(([k, v]) => `<button class="evchip ${ui.evOn[k] ? "on" : ""}" data-evt="${k}" aria-pressed="${!!ui.evOn[k]}">
          <i style="background:${v.color}"></i>${v.label}<b>${counts[k]}</b></button>`).join("")}</div>
      </section>
      <div class="rvbelow">
      <section class="card evlist">${!g ? `<div class="sub">Loading match…</div>` : !shown.length ? `<div class="sub">Nothing to show for the selected event types. Clean match.</div>` :
        stocksOf.map((n) => { const st = g.stocks.find((x) => x.n === n);
          return `<div class="evstock"><span>Stock ${n}</span><span class="sub">${st ? `${ftime(st.startFrame)}–${ftime(st.endFrame ?? g.durationFrames)}` : ""}</span></div>
          ${shown.filter((e) => e.stock === n).map((e) => `<button class="evrow ${evKey(e) === ui.rEvent ? "sel" : ""}" data-ev="${esc(evKey(e))}">
            <span class="t">${ftime(e.frame)}</span><i class="evdot" style="background:${EV[e.type].color}"></i>
            <span style="min-width:0;flex:1"><b>${esc(e.label)}</b> <span class="sub">${esc(e.sub)}</span></span>
            ${e.moment && e.type !== "habit" ? `<span class="tag ${sevTag(e.moment)}">${esc(e.moment.tag)}</span>` : e.type === "good" ? `<span class="tag good">${esc(hlTag(e.hl))}</span>` : ""}</button>`).join("")}`; }).join("")}</section>
      <div class="rvside">${evDetailHtml(sel)}
        <section class="card"><div class="card-head"><h2>What went well</h2></div>
          ${(g?.highlights || sum.highlights || []).length ? `<div class="wlist">${(g?.highlights || sum.highlights).slice().sort((a, b) => b.score - a.score).slice(0, 6).map((h) => `
            ${h.end || h.kind === "comeback" ? `<button class="wrow" data-ev="good|${h.frame}">` : `<div class="wrow static">`}<span class="tag good">${esc(hlTag(h))}</span><span style="min-width:0;flex:1"><b>${esc(h.title)}</b><span class="sub">${h.end || h.kind === "comeback" ? ftime(h.frame) + " · " : ""}${esc(h.detail)}</span></span>${h.end || h.kind === "comeback" ? "</button>" : "</div>"}`).join("")}</div>`
            : `<div class="sub" style="margin-top:8px">Nothing stood out this match. Highlights show up for long strings, early kills, gimps, clean stocks and comebacks.</div>`}</section>
        ${muCard(sum.oppChar, true)}
      </div></div>`}
    </div></div></div>`;
}

// Review navigator: months (collapsible, like Games) → a divider per session → its matches, newest first.
function reviewNav(sessList, sum) {
  const monthOf = (iso) => new Date(iso).toLocaleDateString([], { month: "long", year: "numeric" });
  const months = [];
  for (const s of sessList) { const m = monthOf(s.start); let M = months[months.length - 1];
    if (!M || M.m !== m) months.push(M = { m, sess: [], n: 0, l: [] }); M.sess.push(s); M.n += s.games.length; M.l.push(...s.games); }
  ui.rmonOpen ||= new Set();
  const selMon = sum ? monthOf(sum.startedAt) : null;
  if (selMon && ui._rCloseMon !== selMon) ui.rmonOpen.add(selMon);
  const rec = (l) => { const r = record(l.filter((x) => x.complete !== false)); return `${r.w}–${r.l}`; };
  return months.map(({ m, sess, n, l }) => { const open = ui.rmonOpen.has(m);
    return `<button class="gmon ${open ? "open" : ""}" data-rmon="${esc(m)}" aria-expanded="${open}"><span class="chev">›</span><span>${esc(m)}</span>
      <span class="gdmeta">${n} match${n === 1 ? "" : "es"} · ${rec(l)}</span></button>
      ${!open ? "" : sess.map((x) => { const gs = x.games.slice().sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
        return `<div class="rsess ${x.start === ui.session ? "cur" : ""}"><span>${day(x.start)} · ${clock(x.start)}</span><span class="sub">${gs.length} · ${rec(gs)}</span></div>
          ${gs.slice().reverse().map((g) => { const t = g.totals || {}; const lcm = (t.lcTotal || 0) - (t.lcOk || 0);
            return `<button class="grow ${sum && g.id === sum.id ? "sel" : ""}" data-rgame="${esc(g.id)}" data-rsess="${esc(x.start)}">
              ${chip(g.oppChar, 34, g.oppColor)}
              <span class="who"><div>vs ${esc(g.oppChar)}${g.oppCode ? ` <span class="sub">${esc(g.oppCode)}</span>` : ""}</div>
                <div class="sub">#${gs.indexOf(g) + 1} · ${clock(g.startedAt)} · ${esc(g.stage)}</div>
                <div class="gcounts"><span title="Missed L-cancels"><i style="background:${EV.lcancel.color}"></i>${lcm}</span><span title="Missed techs"><i style="background:${EV.tech.color}"></i>${t.missedTechs || 0}</span><span class="vid" data-vid="${esc(g.id)}" title="Full match recorded"></span></div></span>
              <span class="res ${g.result}">${g.result === "win" ? "W" : g.result === "loss" ? "L" : "–"}</span></button>`; }).join("")}`; }).join("")}`; }).join("");
}

// ------------------------------------------------------------------ match video
const clipState = {}; // key -> { state: "queued"|"rendering"|"encoding"|"error", pct, error }
let player = null; // { v, events, meta, gid, select(e) }
async function loadMatch() {
  const box = $("#clipBox"); if (!box) return; const gid = box.dataset.gid;
  // the video box stays as it is while you're on the same match; switching matches stops the old video first
  if (player && player.gid !== gid) { try { player.v.pause(); } catch {} player = null; }
  box.dataset.filled = gid;
  const sum = games.find((x) => x.id === gid); const fullKey = `${gid}_full`;
  const stale = () => !box.isConnected || box.dataset.gid !== gid;
  const info = await api.clipInfo({ gameId: gid, frame: "full" });
  if (stale()) return;
  if (info.has) { if (!(player && player.key === fullKey)) mountPlayer(box, gid, info, null); return; }
  const g = cache.get(gid);
  const sel = g && ui.rEvent ? gameEvents(g).find((e) => evKey(e) === ui.rEvent) : null;
  const len = dur(sum?.durationFrames || 0), fst = clipState[fullKey];
  const recordBtn = (primary) => fst && fst.state !== "error"
    ? `<div class="sub" style="margin-top:10px">${fst.state === "rendering" ? `Recording full match… ${fst.pct ?? 0}%` : fst.state === "paused" ? "Full match recording paused while you play" : "Full match recording queued"}</div>`
    : `<button class="btn ${primary ? "primary" : ""}" style="margin-top:12px" data-record="1">Record full match (${len})</button>`;
  const ph = (inner) => `<div class="viewer-ph"><div style="max-width:460px"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/></svg><div style="margin-top:8px">${inner}</div></div></div>`;
  if (sel) {
    const ck = `${gid}_${sel.frame}`;
    if (player && player.key === ck) return;
    const ci = await api.clipInfo({ gameId: gid, frame: sel.frame });
    if (stale()) return;
    if (ci.has) { mountPlayer(box, gid, ci, sel); return; }
    if (!clipState[ck]) {
      clipState[ck] = { state: "queued" };
      api.renderClip({ gameId: gid, frame: sel.frame, end: sel.end ?? sel.frame }).then((r) => { if (!r.ok) { clipState[ck] = { state: "error", error: r.error }; loadMatch(); } });
    }
    const st = clipState[ck]; player = null;
    box.innerHTML = ph(st.state === "error"
      ? `<div class="bad" style="margin-bottom:8px">Couldn't make this clip: ${esc(st.error)}</div><button class="btn primary" data-retry="${esc(ck)}">Try again</button>${recordBtn(false)}`
      : `<div style="font-weight:600;color:var(--soft)">${st.state === "rendering" ? `Making a clip of this moment… ${st.pct ?? 0}%` : st.state === "encoding" ? "Saving clip…" : st.state === "paused" ? "Paused while you play" : "Making a clip of this moment…"}</div>
        <div class="rbar"><span style="width:${st.state === "encoding" ? 100 : st.pct || 0}%"></span></div>
        <div class="sub">About 10 seconds. Slippi's Dolphin plays just this part in a small window in the corner.</div>${recordBtn(false)}`);
  } else {
    player = null;
    box.innerHTML = ph(`<div style="font-weight:600;color:var(--soft)">Pick an event below to watch it.</div>
      <div class="sub" style="margin-top:6px">A short clip of that moment is made in about 10 seconds. Or record the whole match once and every event plays from it.</div>${recordBtn(true)}`);
  }
  const b = $("[data-record]", box);
  if (b) b.onclick = async () => { clipState[fullKey] = { state: "queued" }; loadMatch(); const r = await api.renderClip({ gameId: gid, frame: "full" });
    if (!r.ok) { clipState[fullKey] = { state: "error", error: r.error }; loadMatch(); } };
  const rt = $("[data-retry]", box); if (rt) rt.onclick = () => { delete clipState[rt.dataset.retry]; loadMatch(); };
}
function mountPlayer(box, gid, info, clipEv) {
  const g = cache.get(gid); const meta = info.meta || { start: -123, end: (g?.durationFrames || 0) };
  const allEvs = g ? gameEvents(g).filter((e) => ui.evOn[e.type]) : [];
  const evs = clipEv ? allEvs.filter((e) => e.frame >= meta.start && e.frame <= meta.end) : allEvs;
  const fullKey = `${gid}_full`, fst = clipState[fullKey];
  const len = meta.end - meta.start + 1, at = (f) => `${Math.max(0, Math.min(100, (100 * (f - meta.start)) / len))}%`;
  const stitched = !clipEv && info.meta && !info.meta.seamless;
  box.innerHTML = `${stitched ? `<div class="clipbar"><span class="sub">${fst && fst.state !== "error" ? (fst.state === "rendering" ? `Re-recording in one pass… ${fst.pct ?? 0}%` : "Re-recording queued") : "Recorded in pieces, so the music restarts about every minute."}</span>
      ${fst && fst.state !== "error" ? "" : `<button class="btn end" data-rerecord="1">Re-record without cuts (${dur(g?.durationFrames || 0)})</button>`}</div>` : ""}${clipEv ? `<div class="clipbar"><span class="tag teal">CLIP</span><span class="sub">${ftime(meta.start)}–${ftime(meta.end)} of this match</span>
      ${fst && fst.state !== "error" ? `<span class="sub end">${fst.state === "rendering" ? `Recording full match… ${fst.pct ?? 0}%` : "Full match recording queued"}</span>` : `<button class="btn end" data-record="1">Record full match (${dur(g?.durationFrames || 0)})</button>`}</div>` : ""}
    <div class="player" style="--player-h:${cfg.playerH || 60}vh"><video src="${info.url}" preload="auto" playsinline></video><div class="pnote" hidden></div></div>
    <div class="vresize" role="separator" aria-orientation="horizontal" aria-label="Video size" tabindex="0" title="Drag to make the video bigger or smaller (double-click to reset)"><span></span></div>
    <div class="scrub" data-scrub>
      ${(g?.stocks || []).slice(1).map((st) => `<span class="stk" style="left:${at(st.startFrame)}" title="Stock ${st.n}"></span>`).join("")}
      ${evs.map((e) => `<span class="mk ${evKey(e) === ui.rEvent ? "on" : ""}" data-mk="${esc(evKey(e))}" style="left:${at(e.frame)};background:${EV[e.type].color}" title="${ftime(e.frame)} ${esc(e.label)}"></span>`).join("")}
      <span class="played" style="width:0"></span><span class="head" style="left:0"></span><span class="tip" hidden></span></div>
    <div class="pctrl">
      <button class="btn icon" data-p="prevEv" aria-label="Previous event" title="Previous event">⏮</button>
      <button class="btn icon" data-p="back" aria-label="Back one frame" title="Back one frame (←)"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
      <button class="btn primary icon" data-p="play" aria-label="Play or pause" title="Play / pause (space)"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></button>
      <button class="btn icon" data-p="fwd" aria-label="Forward one frame" title="Forward one frame (→)"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button>
      <button class="btn icon" data-p="nextEv" aria-label="Next event" title="Next event">⏭</button>
      <span class="readout" data-readout>–</span>
      <div class="seg" role="group" aria-label="Speed">${[0.25, 0.5, 1].map((r) => `<button data-rate="${r}" class="${r === (ui.rate || 1) ? "on" : ""}">${r === 0.25 ? "¼×" : r === 0.5 ? "½×" : "1×"}</button>`).join("")}</div>
      <label class="switch" style="font-size:12.5px" title="Skip the parts between events"><input type="checkbox" data-evonly ${ui.evOnly ? "checked" : ""}> Events only</label>
      <label class="switch" style="font-size:12.5px"><input type="checkbox" data-stop ${ui.stopAt !== false ? "checked" : ""}> Pause on event</label>
      <span class="vol fsbtn"><button class="btn icon" data-p="mute" aria-label="Mute" title="Mute (M)"></button>
        <input type="range" min="0" max="1" step="0.05" data-vol aria-label="Volume" value="${cfg.clipMuted ? 0 : cfg.clipVolume ?? 1}"></span>
      <button class="btn icon" data-p="fs" aria-label="Full screen" title="Full screen (F)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
    </div>
    <div class="itl-wrap"><canvas class="itl" height="150" aria-label="Your inputs frame by frame around the playhead"></canvas>
      <div class="itl-legend"><span><i style="background:#21d0bf55"></i>L-cancel window (7 frames)</span><span><i style="background:#f1c23255"></i>tech window (20 frames)</span><span><i style="background:#ef6461"></i>landing / ground hit</span><span class="sub">one column = one frame · centre line = current frame</span></div></div>`;
  const v = $("video", box), head = $(".head", box), ro = $("[data-readout]", box), note = $(".pnote", box), scrub = $("[data-scrub]", box);
  const tOf = (f) => Math.max(0, (f - meta.start) / 60), fOf = () => Math.round(v.currentTime * 60) + meta.start;
  const itl = inputTimeline($("canvas.itl", box), gid, meta, g, allEvs);
  let target = null; // event we're heading to (pause when reached)
  v.playbackRate = ui.rate || 1;
  const near = (f) => evs.find((e) => Math.abs(e.frame - f) <= 40) || null;
  const played = $(".played", scrub), tip = $(".tip", scrub);
  const tick = () => {
    const f = fOf(); head.style.left = at(f); played.style.width = at(f); itl.draw(f);
    const e = near(f);
    const total = clipEv ? ftime(meta.end) : dur(meta.end + 123);
    if (e) { const rel = f - e.frame; ro.innerHTML = `<b>${ftime(f)}</b> / ${total} · ${rel === 0 ? "on" : `${rel > 0 ? "+" : ""}${rel}f`} ${esc(e.label)}`; note.hidden = false; note.innerHTML = `<i class="evdot" style="background:${EV[e.type].color}"></i><b>${esc(e.label)}</b> ${esc(e.sub)}`; }
    else { ro.innerHTML = `<b>${ftime(f)}</b> / ${total}`; note.hidden = true; }
    if (!v.paused) {
      if (target && target.type !== "good" && ui.stopAt !== false && f >= target.frame) { v.pause(); v.currentTime = tOf(target.frame); target = null; }
      else if (ui.evOnly) {
        const cur = evs.filter((x) => f >= x.frame - LEAD && f <= (x.end || x.frame) + TAIL);
        if (!cur.length) { const nx = evs.find((x) => x.frame - LEAD > f); if (nx) { v.currentTime = tOf(nx.frame - LEAD); target = nx; } else v.pause(); }
      }
      requestAnimationFrame(tick);
    }
  };
  const select = (e, play = true) => {
    if (!evs.includes(e)) { ui.rEvent = evKey(e); $$(".evrow").forEach((r) => r.classList.toggle("sel", r.dataset.ev === ui.rEvent)); renderEvDetail(); loadMatch(); return; }
    ui.rEvent = evKey(e); target = e;
    $$(".evrow").forEach((r) => r.classList.toggle("sel", r.dataset.ev === ui.rEvent));
    $$(".mk", box).forEach((m) => m.classList.toggle("on", m.dataset.mk === ui.rEvent));
    v.currentTime = tOf(e.frame - LEAD); if (play) v.play();
    renderEvDetail();
  };
  v.addEventListener("play", () => requestAnimationFrame(tick));
  v.addEventListener("seeked", tick); v.addEventListener("loadeddata", () => { tick(); const e = evs.find((x) => evKey(x) === ui.rEvent); if (e) select(e, !!clipEv); });
  const step = (n) => { v.pause(); target = null; v.currentTime = Math.max(0, Math.min(v.duration || 1e4, v.currentTime + n / 60)); };
  const jump = (dir) => {
    const f = fOf(), i = evs.findIndex((x) => evKey(x) === ui.rEvent);
    const list = clipEv ? allEvs : evs, j = list.findIndex((x) => evKey(x) === ui.rEvent);
    const e = j >= 0 && Math.abs(list[j].frame - f) <= LEAD + TAIL + 60 ? list[j + dir] : dir > 0 ? list.find((x) => x.frame > f) : [...list].reverse().find((x) => x.frame < f);
    if (e) select(e);
  };
  const pb = $("[data-p=play]", box);
  const syncPlay = () => { const playing = !v.paused && !v.ended; $("svg", pb).innerHTML = playing ? '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>' : '<path d="M7 4v16l13-8z"/>';
    pb.setAttribute("aria-label", playing ? "Pause" : "Play"); pb.title = (playing ? "Pause" : "Play") + " (space)"; };
  v.addEventListener("play", syncPlay); v.addEventListener("pause", syncPlay); v.addEventListener("ended", syncPlay); syncPlay();
  pb.onclick = () => (v.paused ? v.play() : v.pause());
  $("[data-p=back]", box).onclick = () => step(-1);
  $("[data-p=fwd]", box).onclick = () => step(1);
  $("[data-p=nextEv]", box).onclick = () => jump(1);
  $("[data-p=prevEv]", box).onclick = () => jump(-1);
  $$("[data-rate]", box).forEach((b) => b.onclick = () => { ui.rate = +b.dataset.rate; v.playbackRate = ui.rate; $$("[data-rate]", box).forEach((x) => x.classList.toggle("on", x === b)); });
  $("[data-evonly]", box).onchange = (e) => { ui.evOnly = e.target.checked; };
  $("[data-stop]", box).onchange = (e) => { ui.stopAt = e.target.checked; };
  $$(".mk", box).forEach((m) => m.onclick = (ev) => { ev.stopPropagation(); const e = evs.find((x) => evKey(x) === m.dataset.mk); if (e) select(e); });
  // YouTube-style scrubbing: press anywhere on the bar and drag; the video follows the mouse
  const xToT = (x) => { const r = scrub.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * (len / 60); };
  const showAt = (t) => { const f = Math.round(t * 60) + meta.start; head.style.left = at(f); played.style.width = at(f); itl.draw(f); };
  let dragging = false, resume = false, seekT = null, seeking = false;
  const seek = (t) => { seekT = t; showAt(t); if (seeking) return; seeking = true;
    const go = () => { const t2 = seekT; seekT = null; v.currentTime = t2; v.addEventListener("seeked", () => { if (seekT != null) go(); else seeking = false; }, { once: true }); }; go(); };
  scrub.onpointerdown = (e) => { if (e.button !== 0 || e.target.closest(".mk")) return; e.preventDefault(); dragging = true; target = null;
    resume = !v.paused; v.pause(); scrub.classList.add("drag"); try { scrub.setPointerCapture(e.pointerId); } catch {} seek(xToT(e.clientX)); };
  scrub.onpointermove = (e) => { const t = xToT(e.clientX), r = scrub.getBoundingClientRect();
    tip.hidden = false; tip.textContent = ftime(Math.round(t * 60) + meta.start); tip.style.left = `${Math.max(0, Math.min(r.width, e.clientX - r.left))}px`;
    if (dragging) seek(t); };
  scrub.onpointerleave = () => { if (!dragging) tip.hidden = true; };
  scrub.onpointerup = scrub.onpointercancel = (e) => { if (!dragging) return; dragging = false; scrub.classList.remove("drag"); tip.hidden = true; seek(xToT(e.clientX ?? 0)); if (resume) v.play(); };
  // volume
  const vol = $("[data-vol]", box), mb = $("[data-p=mute]", box);
  const icon = () => { const m = v.muted || v.volume === 0; mb.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${m ? '<path d="M17 9l5 6M22 9l-5 6"/>' : v.volume < 0.5 ? '<path d="M16.5 9.5a3.5 3.5 0 0 1 0 5"/>' : '<path d="M16.5 9.5a3.5 3.5 0 0 1 0 5M19 7a7 7 0 0 1 0 10"/>'}</svg>`;
    mb.setAttribute("aria-label", m ? "Unmute" : "Mute"); mb.title = (m ? "Unmute" : "Mute") + " (M)"; vol.value = m ? 0 : v.volume; vol.style.setProperty("--v", (m ? 0 : v.volume) * 100 + "%"); };
  let volSave = null; const saveVol = () => { clearTimeout(volSave); volSave = setTimeout(() => api.setConfig({ clipVolume: v.volume, clipMuted: v.muted }).then((c) => (cfg = c)), 400); };
  v.volume = cfg.clipVolume ?? 1; v.muted = !!cfg.clipMuted; icon();
  vol.oninput = () => { const x = +vol.value; if (x === 0) v.muted = true; else { v.muted = false; v.volume = x; } icon(); saveVol(); };
  const toggleMute = () => { if (v.muted || v.volume === 0) { v.muted = false; if (v.volume === 0) v.volume = 0.5; } else v.muted = true; icon(); saveVol(); };
  mb.onclick = toggleMute;
  const fs = () => { if (document.fullscreenElement) document.exitFullscreen(); else box.requestFullscreen().then(() => box.focus()).catch(() => {}); };
  $("[data-p=fs]", box).onclick = fs;
  v.ondblclick = fs;
  // drag the bar under the video to resize it; the size is remembered
  const vr = $(".vresize", box), pl = $(".player", box);
  const setH = (vh, save) => { vh = Math.max(25, Math.min(85, Math.round(vh))); pl.style.setProperty("--player-h", vh + "vh"); if (save) api.setConfig({ playerH: vh }).then((c) => (cfg = c)); return vh; };
  vr.onpointerdown = (e) => { e.preventDefault(); try { vr.setPointerCapture(e.pointerId); } catch {} const y0 = e.clientY, h0 = pl.getBoundingClientRect().height; let vh = cfg.playerH || 60;
    vr.onpointermove = (m) => { vh = setH(((h0 + m.clientY - y0) / innerHeight) * 100); };
    vr.onpointerup = () => { vr.onpointermove = vr.onpointerup = null; setH(vh, true); }; };
  vr.ondblclick = () => setH(60, true);
  vr.onkeydown = (e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); setH((cfg.playerH || 60) + (e.key === "ArrowDown" ? 5 : -5), true); } };
  box.tabIndex = -1;
  box.onkeydown = (e) => { if (e.target.matches("input")) return; if (e.key === "f" || e.key === "F") { fs(); e.preventDefault(); return; } if (e.key === "m" || e.key === "M") { toggleMute(); e.preventDefault(); return; } if (e.key === "," || e.key === "ArrowLeft") { step(-1); e.preventDefault(); } else if (e.key === "." || e.key === "ArrowRight") { step(1); e.preventDefault(); } else if (e.key === " ") { v.paused ? v.play() : v.pause(); e.preventDefault(); } };
  const rb = $("[data-record]", box);
  if (rb) rb.onclick = async () => { clipState[fullKey] = { state: "queued" }; rb.outerHTML = `<span class="sub end">Full match recording queued</span>`;
    const r = await api.renderClip({ gameId: gid, frame: "full" }); if (!r.ok) clipState[fullKey] = { state: "error", error: r.error }; };
  const rr = $("[data-rerecord]", box); if (rr) rr.onclick = async () => { clipState[fullKey] = { state: "queued" }; rr.disabled = true; rr.textContent = "Queued…";
    const r = await api.renderClip({ gameId: gid, frame: "full", force: true }); if (!r.ok) clipState[fullKey] = { state: "error", error: r.error }; else { delete clipState[fullKey]; if (player) player.key = null; loadMatch(); } };
  player = { gid, key: clipEv ? `${gid}_${clipEv.frame}` : fullKey, select: (k) => { const e = allEvs.find((x) => evKey(x) === k); if (e) select(e); } };
}
function evDetailHtml(sel) {
  if (!sel) return "";
  const good = sel.type === "good";
  return `<section class="card evdetail ${good ? "is-good" : ""}"><div class="card-head"><i class="evdot" style="background:${EV[sel.type].color}"></i><b>${esc(sel.label)}</b>
      <span class="sub">${ftime(sel.frame)} · stock ${sel.stock} · ${esc(sel.sub)}</span>${sel.moment ? `<span class="tag ${sevTag(sel.moment)} end">${esc(sel.moment.tag.toUpperCase())}</span>` : good ? `<span class="tag good end">${esc(hlTag(sel.hl))}</span>` : ""}</div>
    <div class="grid2" style="margin-top:10px">${sel.moment ? `<div><div class="eyebrow bad">WHAT HAPPENED</div><p>${esc(sel.moment.detail)}</p></div>` : ""}
      <div><div class="eyebrow good">${good ? "WHY IT WORKED" : "TRY INSTEAD"}</div><p>${evTip(sel)}</p></div></div></section>`;
}
// ------------------------------------------------------------------ input timeline
// Lanes of your own inputs and action state, 3 seconds around the playhead, one column per frame.
const LANES = [
  ["State", null], ["L / R", (d, i) => (d.btn[i] & 0x60 ? 2 : Math.max(d.lt[i], d.rt[i]) >= 30 ? 1 : 0)], ["Z", (d, i) => (d.btn[i] & 0x10 ? 2 : 0)],
  ["A", (d, i) => (d.btn[i] & 0x100 ? 2 : 0)], ["B", (d, i) => (d.btn[i] & 0x200 ? 2 : 0)], ["Jump", (d, i) => (d.btn[i] & 0xc00 ? 2 : 0)],
  ["Stick ↓", (d, i) => (d.sy[i] <= -66 ? 2 : 0)],
];
function stateColor(a, air) {
  if (a >= 65 && a <= 69) return "#f0883e";          // aerial attack
  if (a >= 70 && a <= 74) return "#ef6461";          // aerial landing lag
  if (a >= 75 && a <= 91) return "#b03a48";          // hitstun
  if (a >= 183 && a <= 197) return "#7a2a33";        // missed tech, lying, getup
  if (a >= 199 && a <= 201) return "#21d0bf";        // tech
  if (a >= 44 && a <= 47) return "#b48cf2";          // jabs
  if (a >= 178 && a <= 182) return "#5b7cfa";        // shield
  if (a >= 236 && a <= 236) return "#9fd3f0";        // airdodge
  if (a < 0) return "transparent";
  return air ? "#3b4150" : "#2c2e35";
}
const STATE_NAMES = (a) => (a >= 65 && a <= 69 ? "aerial" : a >= 70 && a <= 74 ? "landing lag" : a >= 75 && a <= 91 ? "hitstun" : a >= 199 && a <= 201 ? "tech"
  : a >= 183 && a <= 197 ? "missed tech / getup" : a >= 44 && a <= 47 ? "jab" : a >= 178 && a <= 182 ? "shield" : a === 236 ? "airdodge" : "");
function inputTimeline(cv, gid, meta, g, evs) {
  const W = 180, ctx = cv.getContext("2d"); let data = null, loading = false, lastF = null;
  const fetch = async (f) => {
    if (loading) return; loading = true;
    const a = Math.max(meta.start, f - 400), b = Math.min(meta.end, f + 400);
    const d = await api.inputs({ gameId: gid, start: a, end: b }); loading = false;
    if (d) { data = d; draw(lastF ?? f, true); }
  };
  const marks = (evs || []).filter((e) => e.type === "lcancel" || e.type === "tech");
  function draw(f, force) {
    if (!cv.isConnected) return;
    if (f === lastF && !force) return; lastF = f;
    if (!data || f - 100 < data.start || f + 100 > data.start + data.n - 1) fetch(f);
    const dpr = window.devicePixelRatio || 1, cw = cv.clientWidth; if (!cw) return;
    if (cv.width !== Math.round(cw * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(150 * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, 150);
    const labelW = 58, gw = cw - labelW, colW = gw / W, f0 = f - Math.floor(W / 2), rowH = 17, top = 14;
    const x = (fr) => labelW + (fr - f0) * colW;
    // windows and landings
    for (const e of marks) {
      if (e.frame < f0 - 25 || e.frame > f0 + W + 1) continue;
      const len = e.type === "lcancel" ? 7 : 20;
      ctx.fillStyle = e.type === "lcancel" ? "rgba(33,208,191,.18)" : "rgba(241,194,50,.16)";
      ctx.fillRect(x(e.frame - len), top, len * colW, rowH * LANES.length);
      ctx.fillStyle = "#ef6461"; ctx.fillRect(x(e.frame), top, Math.max(2, colW * 0.35), rowH * LANES.length);
    }
    ctx.font = "11px Inter, system-ui, sans-serif"; ctx.textBaseline = "middle";
    LANES.forEach(([name, fn], li) => {
      const y = top + li * rowH;
      ctx.fillStyle = "#8b8d96"; ctx.fillText(name, 4, y + rowH / 2);
      ctx.fillStyle = "rgba(255,255,255,.035)"; ctx.fillRect(labelW, y + 1, gw, rowH - 2);
      if (!data) return;
      for (let k = 0; k < W; k++) {
        const fr = f0 + k, i = fr - data.start; if (i < 0 || i >= data.n) continue;
        if (!fn) { const c = stateColor(data.act[i], data.air[i]); if (c === "transparent") continue; ctx.fillStyle = c; ctx.fillRect(x(fr), y + 2, Math.ceil(colW), rowH - 4); continue; }
        const v = fn(data, i); if (!v) continue;
        ctx.fillStyle = v === 2 ? "#e9eaee" : "rgba(233,234,238,.4)";
        ctx.fillRect(x(fr) + (colW > 3 ? 0.5 : 0), y + 4, Math.max(1, colW - (colW > 3 ? 1 : 0)), rowH - 8);
      }
    });
    // ruler (frames from the playhead) and playhead
    ctx.fillStyle = "#5c5f68";
    for (let k = -90; k <= 90; k += 10) { const xx = x(f + k); if (xx < labelW) continue; ctx.fillRect(xx, top + rowH * LANES.length + 2, 1, 4);
      if (k % 30 === 0) { ctx.fillStyle = "#8b8d96"; ctx.fillText(k === 0 ? "0" : (k > 0 ? "+" : "") + k, xx - 8, top + rowH * LANES.length + 14); ctx.fillStyle = "#5c5f68"; } }
    ctx.fillStyle = "#e9eaee"; ctx.fillRect(x(f) + colW / 2 - 0.5, 4, 1.5, rowH * LANES.length + 12);
    // what you're doing on this frame
    if (data) { const i = f - data.start; const nm = i >= 0 && i < data.n ? STATE_NAMES(data.act[i]) : "";
      ctx.fillStyle = "#c9cad1"; ctx.fillText(nm, x(f) + 6, 6); }
  }
  return { draw };
}

function renderEvDetail() {
  // re-render only the detail card without rebuilding the player
  const g = cache.get(ui.rGame); if (!g) return;
  const sel = gameEvents(g).find((e) => evKey(e) === ui.rEvent); const old = $(".evdetail");
  const html = evDetailHtml(sel);
  if (old) old.outerHTML = html || ""; else if (html) $(".rvside")?.insertAdjacentHTML("afterbegin", html);
}
async function markRecorded() {
  for (const el of $$("[data-vid]")) { const i = await api.clipInfo({ gameId: el.dataset.vid, frame: "full" }); el.classList.toggle("on", i.has); }
}

// Sessions grouped by month, with a divider for each day (newest first).
function sessionNav(sessList) {
  const months = [];
  for (const s of sessList) {
    const d = new Date(s.start); const mk = `${d.getFullYear()}-${d.getMonth()}`;
    let m = months[months.length - 1];
    if (!m || m.key !== mk) months.push(m = { key: mk, label: d.toLocaleDateString([], { month: "long", year: "numeric" }), days: [], games: 0 });
    const dk = d.toDateString();
    let dd = m.days[m.days.length - 1];
    if (!dd || dd.key !== dk) m.days.push(dd = { key: dk, label: d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }), sessions: [] });
    dd.sessions.push(s); m.games += s.games.length;
  }
  const selMonth = (() => { const d = new Date(ui.session); return `${d.getFullYear()}-${d.getMonth()}`; })();
  return `<nav class="snav" aria-label="Sessions">${months.map((m) => `
    <details ${m.key === selMonth || ui.openMonths?.[m.key] ? "open" : ""} data-month="${m.key}">
      <summary><span class="chev">›</span><span class="mname">${esc(m.label)}</span><span class="sub">${m.games} games</span></summary>
      ${m.days.map((d) => `<div class="sday"><span>${esc(d.label)}</span></div>
        ${d.sessions.map((s) => { const r = record(s.games.filter((g) => g.complete !== false)); const n = s.games.reduce((a, g) => a + (g.moments?.length || 0), 0);
          return `<button class="srow ${s.start === ui.session ? "sel" : ""}" data-sess="${esc(s.start)}">
            <span class="st">${clock(s.start)}${s.games.length > 1 ? `–${clock(s.end)}` : ""}</span>
            <span class="sub">${s.games.length} game${s.games.length > 1 ? "s" : ""} · ${r.w}–${r.l} · ${n} moment${n === 1 ? "" : "s"}</span></button>`; }).join("")}`).join("")}
    </details>`).join("")}</nav>`;
}

function currentMoment() {
  if (!ui.momentKey) return null; const [gid, f, type] = ui.momentKey.split("|");
  const g = games.find((x) => x.id === gid); return g?.moments?.find((m) => String(m.frame) === f && m.type === type) || null;
}
async function renderClipCheck() {
  const el = $("#clipCheck"); if (!el) return;
  const c = await api.clipCheck();
  el.innerHTML = c.ok ? `<span class="good">● Ready</span> <span class="sub">· ${c.count} clip${c.count === 1 ? "" : "s"} saved · ISO: ${esc(c.iso)}${c.fastOk ? "" : " · fast recording didn't check out on this PC, so recordings run at normal speed"}</span>`
    : `<span class="bad">● Not ready</span><div class="sub" style="margin-top:4px">${c.problems.map(esc).join("<br>")}</div>`;
}

function tryInstead(m) {
  if (m.type === "lcancel") return m.timing === "early" ? "Press L as you're about to touch the ground, not as the aerial comes out. A cancelled landing halves the lag."
    : m.timing === "late" ? "Press L a hair sooner: the press has to come in the 7 frames before you land." : "Build the habit of pressing L on every aerial that lands, even when it feels safe.";
  if (m.type === "tech") return "Tech the landing: press L/R just before you hit the ground, and mix in place, left and right.";
  return "Break the pattern: after two of the same option, pick a different one.";
}

// ------------------------------------------------------------------ HIGHLIGHTS
const HL_KINDS = [["all", "All"], ["kill", "Kills"], ["combo", "Combos"], ["exec", "Execution"], ["clutch", "Comebacks & 4-stocks"]];
const hlKind = (h) => (h.kind === "string" ? (h.killed ? "kill" : "combo") : h.kind === "comeback" || h.kind === "4stock" ? "clutch" : "exec");
const hlWatchable = (h) => !!h.end || h.kind === "comeback";
// Highlights: best plays up top, then day by day (top 6 each, more on request). Same layout for Rivals 2.
const HL_PERIODS = [["week", "This week", 7], ["month", "This month", 31], ["all", "All time", 0]];
const HL_COLOR = { kill: "var(--red)", combo: "var(--yellow)", exec: "var(--teal)", clutch: "#b98cff" };
// collapse repeats from one game (e.g. "Teched everything on stock 1/2/3") into a single card
function mergeHl(list) {
  const out = [], seen = new Map();
  for (const h of list) {
    const k = h.kind === "tech" || /^Teched everything/.test(h.title || "") ? `${h.g.id}|tech` : h.kind === "lcancel" ? `${h.g.id}|lc` : null;
    if (!k) { out.push(h); continue; }
    const m = seen.get(k); if (!m) { const c = { ...h, merged: 1 }; seen.set(k, c); out.push(c); continue; }
    m.merged++; m.score = Math.max(m.score, h.score);
    const n = (d) => (String(d || "").match(/(\d+) for (\d+)/) || []).slice(1).map(Number);
    const [a1, b1] = n(m.detail), [a2, b2] = n(h.detail); if (b1 && b2) m.detail = `${a1 + a2} for ${b1 + b2}`;
    m.title = m.title.replace(/ on stock \d+$/, "") + ` (${m.merged} stocks)`;
  }
  return out;
}
function hlItem(h, big) {
  const k = hlKind(h), watch = hlWatchable(h);
  return `<article class="hlitem ${big ? "big" : ""}" style="--k:${HL_COLOR[k] || "var(--teal)"}">
    <div class="hlmeta"><span class="hlkind">${esc(hlTag(h))}</span><span class="hlclip" data-hlclip="${esc(h.g.id)}|${h.frame}" ${hlClipKnown.get(`${h.g.id}|${h.frame}`) ? "" : "hidden"}>● clip ready</span><span class="sub end">${big ? day(h.g.startedAt) + " · " : ""}${clock(h.g.startedAt)}</span></div>
    <b class="hlt">${esc(h.title)}</b>${h.detail ? `<p class="sub">${esc(h.detail)}</p>` : ""}
    <div class="hlfoot">${chip(h.g.oppChar, 22, h.g.oppColor)}<span class="sub">vs ${esc(h.g.oppChar)} · ${esc(h.g.stage)}${watch ? ` · ${ftime(h.frame)}` : ""}</span>
      ${watch ? `<button class="btn primary end" data-hl="${esc(h.g.id)}|${h.frame}">▶ Watch</button>` : `<button class="btn end" data-hlgame="${esc(h.g.id)}">Open match</button>`}</div></article>`;
}
function hlToolbar(counts, kinds) {
  return `<div class="hltools">
    <div class="evchips" role="group" aria-label="Kind">${kinds.map(([k, l]) => `<button class="evchip ${ui.hlKind === k ? "on" : ""}" data-hlk="${k}" aria-pressed="${ui.hlKind === k}">${k !== "all" ? `<i style="background:${HL_COLOR[k] || "var(--teal)"}"></i>` : ""}${l}<b>${counts[k] ?? 0}</b></button>`).join("")}</div>
    <div class="seg end" role="group" aria-label="Period">${HL_PERIODS.map(([k, l]) => `<button class="${ui.hlPeriod === k ? "on" : ""}" data-hlp="${k}" aria-pressed="${ui.hlPeriod === k}">${l}</button>`).join("")}</div></div>`;
}
function renderHighlights() {
  ui.hlKind ||= "all"; ui.hlPeriod ||= "month"; ui.hlMore ||= {};
  const days = HL_PERIODS.find((p) => p[0] === ui.hlPeriod)[2], since = days ? Date.now() - days * 864e5 : 0;
  const all = mergeHl(byOpp(games).filter((g) => Date.parse(g.startedAt) >= since).flatMap((g) => (g.highlights || []).map((h) => ({ ...h, g })))
    .sort((a, b) => b.g.startedAt.localeCompare(a.g.startedAt) || b.score - a.score));
  const counts = Object.fromEntries(HL_KINDS.map(([k]) => [k, k === "all" ? all.length : all.filter((h) => hlKind(h) === k).length]));
  const list = all.filter((h) => ui.hlKind === "all" || hlKind(h) === ui.hlKind);
  const best = list.slice().sort((a, b) => b.score - a.score).slice(0, 3); const bestSet = new Set(best);
  const byDay = []; for (const h of list) { if (bestSet.has(h)) continue; const d = day(h.g.startedAt); const last = byDay[byDay.length - 1]; if (last && last.d === d) last.l.push(h); else byDay.push({ d, l: [h] }); }
  return `<div class="page">${liveStrip()}
    <div class="pagehead"><div><h1>Highlights</h1><div class="sub">What you did well · ${list.length} in ${HL_PERIODS.find((p) => p[0] === ui.hlPeriod)[1].toLowerCase()}</div></div><span class="end">${oppSelect()}</span></div>
    ${hlToolbar(counts, HL_KINDS)}
    ${!list.length ? `<div class="card empty">No highlights${ui.opp ? ` vs ${esc(ui.opp)}` : ""} ${ui.hlPeriod === "all" ? "yet" : "in this period. Try All time"}.</div>` : `
    <section><div class="hlhead"><b>Best plays</b><span class="sub">your top ${best.length}</span></div><div class="hlbest">${best.map((h) => hlItem(h, true)).join("")}</div></section>
    ${byDay.map(({ d, l }) => { const sorted = l.slice().sort((a, b) => b.score - a.score), open = ui.hlMore[d], shown = open ? sorted : sorted.slice(0, 6);
      return `<section class="hlday"><div class="hlhead"><b>${esc(d)}</b><span class="sub">${l.length} highlight${l.length === 1 ? "" : "s"}</span></div>
        <div class="hlgrid2">${shown.map((h) => hlItem(h)).join("")}</div>
        ${l.length > 6 ? `<button class="linkbtn hlmore" data-hlmore="${esc(d)}">${open ? "Show fewer" : `Show ${l.length - 6} more`}</button>` : ""}</section>`; }).join("")}`}
  </div>`;
}
const hlClipKnown = new Map();
async function markHlClips() {
  for (const el of $$("[data-hlclip]").slice(0, 80)) { const [gid, f] = el.dataset.hlclip.split("|");
    const [a, b] = await Promise.all([api.clipInfo({ gameId: gid, frame: +f }), api.clipInfo({ gameId: gid, frame: "full" })]);
    hlClipKnown.set(el.dataset.hlclip, !!(a.has || b.has)); el.hidden = !(a.has || b.has); }
}

// ------------------------------------------------------------------ MATCHUPS
// the written tips are for Captain Falcon players; everyone else gets the general notes
const myMain = () => topCounts(games.filter((g) => g.complete !== false).map((g) => g.myChar), 1)[0]?.[0];
const muNotes = (c) => (myMain() === "Falcon" && window.MATCHUPS?.[c]) || window.MATCHUP_GENERIC;
function muCard(c, compact) {
  const n = muNotes(c);
  if (compact) return `<section class="card"><div class="card-head">${chip(c, 26)}<h2>Vs ${esc(c)}</h2><button class="linkbtn end" data-mu="${esc(c)}">All notes →</button></div>
    <p class="sub" style="margin:6px 0 8px;line-height:1.5">${esc(n.feel)}</p>
    <ul class="tips">${n.plan.slice(0, 2).map((t) => `<li>${esc(t)}</li>`).join("")}<li class="avoid">${esc(n.avoid[0])}</li></ul></section>`;
  const sec = (title, list, cls = "") => list?.length ? `<div class="musec ${cls}"><div class="eyebrow">${title}</div><ul class="tips">${list.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : "";
  return `<section class="card"><div class="card-head"><h2>Tips & tricks</h2><span class="sub">general Falcon game plan vs ${esc(c)}</span></div>
    <p style="margin:8px 0 4px;line-height:1.55;color:#d4d5da">${esc(n.feel)}</p>
    <div class="mugrid">${sec("GAME PLAN", n.plan)}${sec("PUNISHES & KILLS", n.punish)}${sec("EDGEGUARDING", n.edge)}${sec("AVOID", n.avoid, "bad")}</div>
    ${n.drill ? `<div class="drill"><span class="sub">Drill</span><span>${esc(n.drill)}</span></div>` : ""}</section>`;
}
function topCounts(list, k = 4) { const o = {}; for (const x of list) o[x] = (o[x] || 0) + 1; return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, k); }
// ---- opponents by connect code
function playerList() {
  const by = {}; for (const g of games) { if (!g.oppCode || g.vsCpu) continue; (by[g.oppCode] ||= []).push(g); }
  return Object.entries(by).map(([code, l]) => ({ code, l, name: l.find((g) => g.oppName)?.oppName || "", r: record(l.filter((g) => g.complete !== false)) })).sort((a, b) => b.l.length - a.l.length);
}
function mergeCounts(objs) { const o = {}; for (const x of objs) for (const [k, v] of Object.entries(x || {})) o[k] = (o[k] || 0) + v; return o; }
// plain-language tendencies of one opponent, from your games against them (Players view + scouting)
function oppReads(l) {
  const H = { techs: l.reduce((a, g) => a + (g.oppHabits?.techs || 0), 0), missed: l.reduce((a, g) => a + (g.oppHabits?.missedTechs || 0), 0),
    tech: mergeCounts(l.map((g) => g.oppHabits?.tech)), getups: mergeCounts(l.map((g) => g.oppHabits?.getups)), ledge: mergeCounts(l.map((g) => g.oppHabits?.ledge)) };
  const tracked = l.filter((g) => g.oppHabits).length;
  const killedBy = topCounts(l.flatMap((g) => g.killedBy || [])), killsWith = topCounts(l.flatMap((g) => g.killsWith || []));
  const deaths = l.reduce((a, g) => a + (g.killedBy || []).length, 0), kills = l.reduce((a, g) => a + (g.killsWith || []).length, 0);
  const share = (o, k) => { const t = Object.values(o).reduce((a, b) => a + b, 0); return t ? Math.round((100 * (o[k] || 0)) / t) : 0; };
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
  // reads: plain-language tendencies worth exploiting
  const reads = [];
  const techTotal = H.techs + H.missed;
  if (techTotal >= 5 && H.missed / techTotal >= 0.4) reads.push(`Misses ${Math.round((100 * H.missed) / techTotal)}% of techs (${H.missed} of ${techTotal}). Tech-chase them: knockdowns are free follow-ups.`);
  const tt = top(H.tech); if (tt && H.techs >= 4 && share(H.tech, tt[0]) >= 60) reads.push(`When they tech, it's usually ${tt[0]} (${share(H.tech, tt[0])}%).`);
  const tg = top(H.getups); if (tg && Object.values(H.getups).reduce((a, b) => a + b, 0) >= 4 && share(H.getups, tg[0]) >= 50) reads.push(`From the ground they pick ${tg[0]} ${share(H.getups, tg[0])}% of the time. Cover that first.`);
  const tl = top(H.ledge); if (tl && Object.values(H.ledge).reduce((a, b) => a + b, 0) >= 4 && share(H.ledge, tl[0]) >= 50) reads.push(`On ledge they go for ${tl[0]} ${share(H.ledge, tl[0])}% of the time.`);
  if (killedBy[0] && deaths >= 3) reads.push(`${killedBy[0][1]} of your ${deaths} deaths to them were ${killedBy[0][0]}. Respect its range at high percent.`);
  if (killsWith[0] && kills >= 3) reads.push(`Your best finisher on them: ${killsWith[0][0]} (${killsWith[0][1]} of ${kills} kills).`);
  return { H, tracked, killedBy, killsWith, deaths, kills, reads, techTotal };
}
function renderPlayers() {
  const ps = playerList();
  if (!ui.player || !ps.some((p) => p.code === ui.player)) ui.player = ps[0]?.code;
  const p = ps.find((x) => x.code === ui.player);
  const head = muToggle();
  if (!p) return `<div class="page">${head}<div class="card empty">No online opponents yet.</div></div>`;
  const l = p.l, wr = pct(p.r.w, p.r.w + p.r.l);
  const chars = topCounts(l.map((g) => g.oppChar), 6);
  const { H, tracked, killedBy, killsWith, deaths, kills, reads, techTotal } = oppReads(l);
  const hls = l.flatMap((g) => (g.highlights || []).map((h) => ({ ...h, g }))).sort((a, b) => b.score - a.score).slice(0, 5);
  const note = (cfg.playerNotes || {})[p.code] || "";
  const bars = (rows, total, color) => rows.length ? rows.map(([k, n]) => `<div class="kbar"><span>${esc(k)}</span><span class="track"><i style="width:${(100 * n) / Math.max(1, total)}%;background:${color}"></i></span><b>${n}</b></div>`).join("") : `<div class="sub">No data yet.</div>`;
  const obars = (o) => { const e = Object.entries(o).sort((a, b) => b[1] - a[1]); return bars(e, e.reduce((a, [, n]) => a + n, 0), "var(--yellow)"); };
  return `<div class="page">${liveStrip()}${head}
    <div class="review">
      <nav class="mulist" aria-label="Players">${ps.map((x) => { const w = pct(x.r.w, x.r.w + x.r.l);
        return `<button class="murow ${x.code === p.code ? "sel" : ""}" data-player="${esc(x.code)}">${chip(topCounts(x.l.map((g) => g.oppChar), 1)[0]?.[0] || "?", 26)}
          <span style="flex:1;min-width:0"><b>${esc(x.name || x.code)}</b><span class="sub">${esc(x.code)} · ${x.l.length} game${x.l.length === 1 ? "" : "s"} · ${x.r.w}–${x.r.l}</span></span>
          <span class="wr" style="color:${w == null ? "var(--muted)" : w >= 50 ? "var(--teal)" : "var(--red)"}">${w == null ? "–" : w + "%"}</span></button>`; }).join("")}</nav>
      <div class="mdetail">
        <section class="card"><div class="card-head">${chip(chars[0]?.[0] || "?", 40)}<div><h2 style="margin:0">${esc(p.name || p.code)}</h2>
          <span class="sub">${esc(p.code)} · ${l.length} game${l.length === 1 ? "" : "s"} · last played ${day(l[0].startedAt)} · plays ${chars.map(([c, n]) => `${esc(c)} (${n})`).join(", ")}</span></div>
          <div class="end murec"><b style="color:${(wr ?? 0) >= 50 ? "var(--teal)" : "var(--red)"}">${p.r.w}–${p.r.l}</b><span class="sub">${wr ?? "–"}% wins</span></div></div></section>
        ${reads.length ? `<section class="card"><div class="card-head"><h2>Reads on ${esc(p.name || p.code)}</h2><span class="sub">from ${tracked} analysed game${tracked === 1 ? "" : "s"}</span></div><ul class="tips mine">${reads.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></section>` : ""}
        <div class="grid2">
          <section class="card"><div class="card-head"><h2>Their tech &amp; getups</h2><span class="sub">${techTotal} hard knockdowns</span></div><div style="margin-top:10px">${obars({ ...H.tech, "missed tech": H.missed })}</div>
            <div class="eyebrow" style="margin-top:12px">GETUPS</div>${obars(H.getups)}</section>
          <section class="card"><div class="card-head"><h2>Their ledge options</h2></div><div style="margin-top:10px">${obars(H.ledge)}</div></section>
          <section class="card"><div class="card-head"><h2>How you lose stocks</h2><span class="sub">${deaths} deaths</span></div><div style="margin-top:10px">${bars(killedBy, deaths, "var(--red)")}</div></section>
          <section class="card"><div class="card-head"><h2>How you take stocks</h2><span class="sub">${kills} kills</span></div><div style="margin-top:10px">${bars(killsWith, kills, "var(--teal)")}</div></section>
        </div>
        <section class="card"><div class="card-head"><h2>Your notes</h2><span class="sub">anything to remember for next time</span></div>
          <textarea class="r2notes" data-pnote="${esc(p.code)}" placeholder="e.g. Always shields after landing. Rolls in from ledge at high percent.">${esc(note)}</textarea></section>
        ${hls.length ? `<section class="card"><div class="card-head"><h2>Your best plays vs ${esc(p.name || p.code)}</h2></div><div class="wlist">${hls.map((h) => `
          <button class="wrow" data-hl="${esc(h.g.id)}|${h.frame}"><span class="tag good">${esc(hlTag(h))}</span><span style="min-width:0;flex:1"><b>${esc(h.title)}</b><span class="sub">${day(h.g.startedAt)} · ${esc(h.g.oppChar)} · ${esc(h.detail)}</span></span><span class="sub">Watch →</span></button>`).join("")}</div></section>` : ""}
      </div></div></div>`;
}
function muToggle() {
  return `<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><div><h1 style="margin:0;font-size:22px">Matchups</h1><div class="sub">${ui.muMode === "players" ? "Players you've faced online, by connect code" : "Your record, your numbers and Falcon notes for every character"}</div></div>
    <div class="seg end" role="group" aria-label="View"><button class="${ui.muMode !== "players" ? "on" : ""}" data-mumode="chars">Characters</button><button class="${ui.muMode === "players" ? "on" : ""}" data-mumode="players">Players</button></div></div>`;
}

// ---- recovery & edgeguards in a matchup, next to your average across all matchups
function recoveryCard(c, list) {
  const tracked = (l) => l.filter((g) => g.totals?.edgeTracked);
  const L = tracked(list); if (!L.length) return list.length ? `<section class="card"><div class="card-head"><h2>Recovery &amp; edgeguards</h2></div><div class="sub" style="margin-top:6px">Being worked out from your replays. These numbers fill in shortly (games whose replay file isn't on this PC can't be analysed for this).</div></section>` : "";
  const t = aggSummaries(L), a = aggSummaries(tracked(games));
  const p = (n, d) => (d ? Math.round((100 * n) / d) : null);
  const back = p(t.recovBack, t.recovN), backAll = p(a.recovBack, a.recovN), eg = p(t.edgeKills, t.edgeN), egAll = p(a.edgeKills, a.edgeN);
  const cmp = (v, avg, goodUp = true) => v == null || avg == null || L.length === tracked(games).length ? "" : `<span class="sub">your average ${avg}%</span>`;
  const tn = (v, avg, goodUp = true) => v == null || avg == null ? "" : (goodUp ? v >= avg : v <= avg) ? "good" : v >= avg - 8 && goodUp ? "mid" : "bad";
  const outs = t.edgeWent ? p(t.edgeWentKills, t.edgeWent) : null, stay = t.edgeN - t.edgeWent ? p(t.edgeKills - t.edgeWentKills, t.edgeN - t.edgeWent) : null;
  const deaths = t.deathRecovery + t.deathLaunched + t.deathOnstage;
  const tips = [];
  if (back != null && backAll != null && t.recovN >= 6 && back < backAll - 8) tips.push(`You make it back less vs ${c} (${back}%) than usual (${backAll}%). Mix up your recovery: ledge, high, and when you use up-B.`);
  if (deaths >= 3 && t.deathRecovery / deaths >= 0.6) tips.push(`${t.deathRecovery} of your ${deaths} deaths vs ${c} came while you were recovering, not from the hit itself. Your recovery is where this matchup takes stocks.`);
  if (t.recovHit >= 3 && t.recovHitDied / t.recovHit >= 0.6) tips.push(`When ${c} hits you during a recovery, you die ${p(t.recovHitDied, t.recovHit)}% of the time. Avoid predictable timing on the way back.`);
  if (outs != null && stay != null && t.edgeWent >= 3 && t.edgeN - t.edgeWent >= 3 && outs > stay + 15) tips.push(`Going out after ${c} takes the stock ${outs}% of the time, vs ${stay}% when you stay in. Go out more.`);
  if (eg != null && t.edgeN >= 6 && eg < 15) tips.push(`${c} gets back ${100 - eg}% of the time from offstage. Edgeguards are free stocks you're leaving.`);
  const row = (label, val, sub) => `<div class="rcrow"><span>${label}</span><b class="${val.cls || ""}">${val.v}</b>${sub || ""}</div>`;
  return `<section class="card"><div class="card-head"><h2>Recovery &amp; edgeguards</h2><span class="sub">${L.length} game${L.length === 1 ? "" : "s"}</span></div>
    <div class="grid2 rcgrid">
      <div><div class="eyebrow">Your recovery</div>
        ${row("Made it back", { v: back == null ? "–" : `${back}%`, cls: tn(back, backAll) }, `<span class="sub">${t.recovBack} of ${t.recovN}</span>${cmp(back, backAll)}`)}
        ${row("Back to the ledge", { v: t.recovBack ? `${p(t.recovLedge, t.recovBack)}%` : "–" }, `<span class="sub">of times you made it</span>`)}
        ${row("Hit on the way back", { v: t.recovN ? `${p(t.recovHit, t.recovN)}%` : "–" }, `<span class="sub">died ${t.recovHitDied} of ${t.recovHit}</span>`)}
        ${row("Deaths", { v: `${deaths}` }, `<span class="sub">${t.deathRecovery} recovering · ${t.deathLaunched} straight off the hit · ${t.deathOnstage} onstage</span>`)}</div>
      <div><div class="eyebrow">Your edgeguards</div>
        ${row("Took the stock", { v: eg == null ? "–" : `${eg}%`, cls: tn(eg, egAll) }, `<span class="sub">${t.edgeKills} of ${t.edgeN} times they were offstage</span>${cmp(eg, egAll)}`)}
        ${row("When you went out", { v: outs == null ? "–" : `${outs}%` }, `<span class="sub">${t.edgeWentKills} of ${t.edgeWent}</span>`)}
        ${row("When you stayed in", { v: stay == null ? "–" : `${stay}%` }, `<span class="sub">${t.edgeKills - t.edgeWentKills} of ${t.edgeN - t.edgeWent}</span>`)}</div>
    </div>${tips.length ? `<ul class="tips mine" style="margin-top:12px">${tips.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</section>`;
}
function renderMatchups() {
  if (ui.muMode === "players") return renderPlayers();
  const by = {}; for (const g of games) (by[g.oppChar] ||= []).push(g);
  const played = Object.entries(by).sort((a, b) => b[1].length - a[1].length);
  const others = Object.keys(CHIP).filter((c) => !by[c] && c !== "Falcon" || (c === "Falcon" && !by[c])).sort();
  if (!ui.mu || (!by[ui.mu] && !CHIP[ui.mu])) ui.mu = played[0]?.[0] || "Fox";
  const c = ui.mu, list = by[c] || [], done = list.filter((g) => g.complete !== false);
  const r = record(done), wr = pct(r.w, r.w + r.l);
  const mine = metricVals(aggSummaries(list)), all = metricVals(aggSummaries(games));
  const keys = ["lc", "tech", "neutral", "opk", "dpo"];
  const oppOpk = (() => { const t = aggSummaries(list); return t.deaths ? +(t.oppOpenings / t.deaths).toFixed(1) : null; })();
  const killedBy = topCounts(list.flatMap((g) => g.killedBy || [])), killsWith = topCounts(list.flatMap((g) => g.killsWith || []));
  const deaths = list.reduce((a, g) => a + (g.killedBy || []).length, 0), kills = list.reduce((a, g) => a + (g.killsWith || []).length, 0);
  const hls = list.flatMap((g) => (g.highlights || []).map((h) => ({ ...h, g }))).sort((a, b) => b.score - a.score).slice(0, 6);
  // personal notes from the numbers
  const notes = [];
  for (const k of keys) { const m = metric(k), a = mine[k], b = all[k]; if (a == null || b == null || list.length < 3) continue;
    const better = m.good === "up" ? a > b : a < b, gap = Math.abs(a - b);
    if (gap >= (m.unit === "%" ? 6 : 1)) notes.push({ good: better, text: `${m.name} vs ${c}: ${a}${m.unit} (${b}${m.unit} overall).` }); }
  if (killedBy[0] && deaths >= 3 && killedBy[0][1] / deaths >= 0.35) notes.push({ good: false, text: `${killedBy[0][1]} of your ${deaths} deaths vs ${c} were to ${killedBy[0][0]}. Learn its range and stay out of it at high percent.` });
  if (killsWith[0] && kills >= 3) notes.push({ good: true, text: `Your go-to finisher vs ${c} is ${killsWith[0][0]} (${killsWith[0][1]} of ${kills} kills).` });
  const bars = (rows, total, color) => rows.length ? rows.map(([k, n]) => `<div class="kbar"><span>${esc(k)}</span><span class="track"><i style="width:${(100 * n) / Math.max(1, total)}%;background:${color}"></i></span><b>${n}</b></div>`).join("") : `<div class="sub">No data yet.</div>`;
  return `<div class="page">${liveStrip()}
    ${muToggle()}
    <div class="review">
      <nav class="mulist" aria-label="Characters">
        <div class="sub" style="text-transform:uppercase;letter-spacing:.6px">Played</div>
        ${played.map(([k, l]) => { const rr = record(l.filter((g) => g.complete !== false)); const w = pct(rr.w, rr.w + rr.l);
          return `<button class="murow ${k === c ? "sel" : ""}" data-mu="${esc(k)}">${chip(k, 26)}<span style="flex:1;min-width:0"><b>${esc(k)}</b><span class="sub">${l.length} game${l.length === 1 ? "" : "s"} · ${rr.w}–${rr.l}</span></span>
            <span class="wr" style="color:${w == null ? "var(--muted)" : w >= 50 ? "var(--teal)" : "var(--red)"}">${w == null ? "–" : w + "%"}</span></button>`; }).join("")}
        <details ${by[c] ? "" : "open"}><summary class="sub" style="text-transform:uppercase;letter-spacing:.6px;margin-top:10px">Not played yet</summary>
          ${others.map((k) => `<button class="murow ${k === c ? "sel" : ""}" data-mu="${esc(k)}">${chip(k, 22)}<span style="flex:1"><b>${esc(k)}</b></span></button>`).join("")}</details>
      </nav>
      <div class="mdetail">
        <section class="card"><div class="card-head">${chip(c, 40)}<div><h2 style="margin:0">Falcon vs ${esc(c)}</h2>
          <span class="sub">${list.length ? `${list.length} game${list.length === 1 ? "" : "s"} · last played ${day(list[0].startedAt)}` : "No games yet"}</span></div>
          ${list.length ? `<div class="end murec"><b style="color:${wr >= 50 ? "var(--teal)" : "var(--red)"}">${r.w}–${r.l}</b><span class="sub">${wr ?? "–"}% wins</span></div>` : ""}</div>
          ${list.length ? `<div class="mustats">${keys.map((k) => { const m = metric(k), v = mine[k], o = all[k]; const tn = tone(m, v);
            return `<div class="stat"><span>${m.name}</span><b style="color:${toneColor[tn]}">${fmt(v, m.unit)}</b><span class="sub">${fmt(o, m.unit)} overall</span></div>`; }).join("")}
            <div class="stat"><span>Their openings per kill</span><b>${fmt(oppOpk)}</b><span class="sub">higher is better for you</span></div></div>` : ""}
        </section>
        ${notes.length ? `<section class="card"><div class="card-head"><h2>From your games</h2></div><ul class="tips mine">${notes.map((n) => `<li class="${n.good ? "good" : "bad"}">${esc(n.text)}</li>`).join("")}</ul></section>` : ""}
        ${list.length ? `<div class="grid2">
          <section class="card"><div class="card-head"><h2>How you lose stocks</h2><span class="sub">${deaths} deaths</span></div><div style="margin-top:10px">${bars(killedBy, deaths, "var(--red)")}</div></section>
          <section class="card"><div class="card-head"><h2>How you take stocks</h2><span class="sub">${kills} kills</span></div><div style="margin-top:10px">${bars(killsWith, kills, "var(--teal)")}</div></section></div>` : ""}
        ${recoveryCard(c, list)}
        ${muCard(c, false)}
        ${hls.length ? `<section class="card"><div class="card-head"><h2>Your best plays vs ${esc(c)}</h2></div><div class="wlist">${hls.map((h) => `
          <button class="wrow" data-hl="${esc(h.g.id)}|${h.frame}"><span class="tag good">${esc(hlTag(h))}</span><span style="min-width:0;flex:1"><b>${esc(h.title)}</b><span class="sub">${day(h.g.startedAt)} · ${esc(h.g.stage)} · ${esc(h.detail)}</span></span><span class="sub">Watch →</span></button>`).join("")}</div></section>` : ""}
      </div></div></div>`;
}

// ------------------------------------------------------------------ PROGRESS
// ------------------------------------------------------------------ TRAINING PLAN
// One focus per week, picked from the stat furthest below its target. Practice games vs a CPU count separately.
const realGames = () => games.filter((g) => !g.vsCpu && g.complete !== false);
function shortfall(m, v) { const t = target(m); if (v == null || t == null) return null; return m.good === "up" ? (t - v) / Math.max(1, t) : (v - t) / Math.max(1, t); }
function pickFocus(list) {
  const t = aggSummaries(list), vals = metricVals(t);
  let best = null;
  for (const m of METRICS) { if (!m.min(t)) continue; const sf = shortfall(m, vals[m.key]); if (sf != null && (!best || sf > best.sf)) best = { key: m.key, sf, v: vals[m.key] }; }
  return best;
}
async function ensureFocus() {
  const now = Date.now(), f = cfg.focus;
  if (f && (!f.auto || now - Date.parse(f.since) < 7 * 864e5)) return f;
  const recent = realGames().slice(0, 30); if (recent.length < 5) return f || null;
  const p = pickFocus(recent); if (!p) return f || null;
  const hist = (cfg.focusHistory || []).slice(-20);
  if (f) hist.push({ ...f, until: new Date().toISOString(), end: focusValue(f).v });
  const nf = { key: p.key, since: new Date().toISOString(), baseline: p.v, auto: true };
  cfg = await api.setConfig({ focus: nf, focusHistory: hist });
  return nf;
}
// Home: your games vs a CPU in the last 2 weeks, next to the same numbers in your matches (does practice carry over?)
function trainingCard() {
  const since = Date.now() - 14 * 864e5, tr = trainGames.filter((g) => Date.parse(g.startedAt) >= since && g.complete !== false); if (!tr.length) return "";
  const mt = matchGames.filter((g) => Date.parse(g.startedAt) >= since && g.complete !== false);
  const tt = aggSummaries(tr), tm = aggSummaries(mt), vt = metricVals(tt), vm = metricVals(tm);
  const rows = ["lc", "tech", "gent"].map((k) => { const m = metric(k); if (!m || !m.min(tt)) return "";
    return `<div class="trrow"><span>${m.name}</span><b class="${tone(m, vt[k])}">${fmt(vt[k], m.unit)}</b><span class="sub">${m.min(tm) ? `matches ${fmt(vm[k], m.unit)}` : "no matches yet"}</span></div>`; }).join("");
  return `<section class="card trcard"><div class="card-head"><h2>Training</h2><span class="sub">${tr.length} game${tr.length === 1 ? "" : "s"} vs a CPU · last 2 weeks · not in your records</span>
    <button class="linkbtn end" data-scopego="training">Open →</button></div>${rows ? `<div class="trrows">${rows}</div>` : `<div class="sub" style="margin-top:8px">Not enough landings or techs yet to compare.</div>`}</section>`;
}
// ---- controllers: you note when you switched; every game is matched to the controller in use that day
const ctrlList = () => (cfg.controllers || []).slice().sort((a, b) => a.from.localeCompare(b.from));
function controllerOf(g) { const d = new Date(g.startedAt), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  let name = "Usual controller"; for (const c of ctrlList()) if (c.from <= day) name = c.name; return name; }
const shortDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
function controllerCard() {
  const cl = ctrlList(); if (!cl.length) return `<section class="card"><div class="card-head"><h2>By controller</h2></div>
    <div class="sub" style="margin-top:6px">Playing on a different controller? Note when you switched in Settings → You, and your timing is compared per controller here.</div>
    <button class="btn" style="margin-top:10px" data-gotab="general">Set up</button></section>`;
  const by = new Map(); for (const g of matchGames.filter((g) => g.complete !== false)) { const c = controllerOf(g); if (!by.has(c)) by.set(c, []); by.get(c).push(g); }
  const names = [...new Set(["Usual controller", ...cl.map((c) => c.name)])].filter((n) => by.has(n) || n !== "Usual controller");
  const col = (n) => { const l = by.get(n) || []; const t = aggSummaries(l), v = metricVals(t);
    const miss = t.lcEarly + t.lcLate + t.lcNone, early = miss ? Math.round((100 * t.lcEarly) / miss) : null, late = miss ? Math.round((100 * t.lcLate) / miss) : null;
    const cell = (k) => { const m = metric(k); return m.min(t) ? `<b class="${tone(m, v[k])}">${fmt(v[k], m.unit)}</b>` : `<span class="sub">–</span>`; };
    const per = cl.find((c) => c.name === n);
    return { n, l, html: `<div class="ctrlcol"><div class="ctrlname"><b>${esc(n)}</b><span class="sub">${per ? `since ${shortDate(per.from)}` : "before you switched"} · ${l.length} game${l.length === 1 ? "" : "s"}</span></div>
      <div class="ctrlrow"><span>L-cancel</span>${cell("lc")}</div>
      <div class="ctrlrow"><span>Missed L-cancels</span>${miss ? `<b class="ctrlmiss">${early}% early · ${late}% late · ${100 - early - late}% no press</b>` : `<span class="sub">–</span>`}</div>
      <div class="ctrlrow"><span>Missed techs</span>${cell("tech")}</div><div class="ctrlrow"><span>Gentleman rate</span>${cell("gent")}</div>
      <div class="ctrlrow"><span>Neutral</span>${cell("neutral")}</div></div>` }; };
  const cols = names.map(col), withData = cols.filter((c) => c.l.length);
  const note = withData.length < 2 ? `<div class="sub" style="margin-top:10px">${withData.length ? `All your tracked games so far are on ${esc(withData[0].n)}. Play some on another controller and the numbers line up side by side.` : "No games yet."}</div>` : "";
  return `<section class="card"><div class="card-head"><h2>By controller</h2><span class="sub">matches only · misses that lean late can mean input delay</span><button class="linkbtn end" data-gotab="general">Edit</button></div>
    <div class="ctrlcols">${cols.filter((c) => c.l.length || withData.length < 2).map((c) => c.html).join("")}</div>${note}</section>`;
}
function focusValue(f) {
  const since = Date.parse(f.since), m = metric(f.key);
  const after = realGames().filter((g) => Date.parse(g.startedAt) >= since), prac = trainGames.filter((g) => Date.parse(g.startedAt) >= since);
  const t = aggSummaries(after);
  return { m, v: m.min(t) ? metricVals(t)[f.key] : null, n: after.length, prac: prac.length, pracV: prac.length ? metricVals(aggSummaries(prac))[f.key] : null, after };
}
function focusCard(compact) {
  const f = cfg.focus; if (!f) return compact ? "" : `<section class="card"><h2>Training plan</h2><div class="sub" style="margin-top:6px">Play a few games and a weekly focus will be picked from your stats.</div></section>`;
  const { m, v, n, prac, pracV, after } = focusValue(f);
  const tgt = target(m), base = f.baseline, delta = v != null && base != null ? +(v - base).toFixed(1) : null;
  const better = delta == null ? null : (m.good === "up") === delta > 0;
  const prog = v == null || base == null || tgt == null ? null : Math.max(0, Math.min(100, Math.round((100 * (m.good === "up" ? v - base : base - v)) / Math.max(0.1, Math.abs(tgt - base)))));
  const days = Math.max(0, 7 - Math.floor((Date.now() - Date.parse(f.since)) / 864e5));
  if (compact) return `<section class="card focus"><div class="card-head"><h2>This week's focus</h2><span class="sub">${f.auto ? `new focus in ${days} day${days === 1 ? "" : "s"}` : "pinned"}</span><button class="linkbtn end" data-go="progress">Training plan →</button></div>
    <div class="fx"><b>${m.name}</b><span class="fv ${tone(m, v)}">${fmt(v ?? base, m.unit)}</span><span class="sub">started at ${fmt(base, m.unit)} · target ${m.good === "up" ? "≥" : "≤"} ${tgt}${m.unit}</span></div>
    ${prog != null ? `<div class="rbar wide"><span style="width:${prog}%"></span></div>` : ""}<p class="sub" style="margin:8px 0 0">${esc(m.drill || "")}</p></section>`;
  // per day since the focus started
  const byDay = []; for (const g of after.slice().reverse()) { const d = day(g.startedAt); const l = byDay[byDay.length - 1]; if (l && l.d === d) l.g.push(g); else byDay.push({ d, g: [g] }); }
  const bars = byDay.map(({ d, g }) => ({ label: d, v: metricVals(aggSummaries(g))[f.key], n: g.length }));
  const max = Math.max(tgt || 0, ...bars.map((b) => b.v || 0), base || 0) || 1;
  return `<section class="card focus"><div class="card-head"><h2>Training plan</h2><span class="sub">one focus a week, picked from the stat furthest below its target</span></div>
    <div class="fgrid">
      <div><div class="eyebrow">THIS WEEK</div><div class="fx"><b style="font-size:20px">${m.name}</b></div><p class="sub" style="margin:4px 0 10px;line-height:1.5">${m.why}</p>
        <div class="mustats" style="margin-top:0">
          <div class="stat"><span>When this focus started</span><b>${fmt(base, m.unit)}</b><span class="sub">${day(f.since)}</span></div>
          <div class="stat"><span>Since then</span><b class="${tone(m, v)}">${fmt(v, m.unit)}</b><span class="sub">${n} game${n === 1 ? "" : "s"}${delta != null ? ` · <span class="${better ? "good" : "bad"}">${delta > 0 ? "▲" : "▼"} ${Math.abs(delta)}${m.unit}</span>` : ""}</span></div>
          <div class="stat"><span>Target</span><b>${m.good === "up" ? "≥" : "≤"} ${tgt}${m.unit}</b><span class="sub">${prog != null ? `${prog}% of the way` : "–"}</span></div>
          <div class="stat"><span>Practice vs CPU</span><b>${prac}</b><span class="sub">${prac ? `${fmt(pracV, m.unit)} in practice` : "games in training mode count here"}</span></div></div></div>
      <div><div class="eyebrow">DRILL · 10 MINUTES</div><p style="margin:6px 0 12px;line-height:1.55">${esc(m.drill || "")}</p>
        <div class="eyebrow">DURING GAMES</div><p class="sub" style="margin:6px 0 12px;line-height:1.55">${cfg.focusVoice !== false ? `At the start of each game you'll hear "Focus: ${esc(m.name.toLowerCase())}".` : "Game-start reminder is off."}${f.key === "lc" || f.key === "tech" ? " The miss sounds you already have are your live feedback for this one." : ""}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <label class="oppsel"><span class="sub">Focus</span><select data-focus>${METRICS.map((x) => `<option value="${x.key}" ${x.key === f.key ? "selected" : ""}>${x.name}</option>`).join("")}</select></label>
          ${f.auto ? "" : `<button class="btn" data-focusauto="1">Let the app pick weekly</button>`}
          <label class="switch" style="font-size:12.5px"><input type="checkbox" data-focusvoice ${cfg.focusVoice !== false ? "checked" : ""}> Game-start reminder</label></div></div>
    </div>
    ${bars.length ? `<div class="eyebrow" style="margin-top:16px">DAY BY DAY</div><div class="fbars">${bars.map((b) => `<div class="fbar"><div class="col"><i style="height:${b.v == null ? 0 : Math.max(3, (100 * b.v) / max)}%;background:${toneColor[tone(m, b.v)]}"></i>
      ${tgt != null ? `<span class="tl" style="bottom:${(100 * tgt) / max}%"></span>` : ""}</div><b>${fmt(b.v, m.unit)}</b><span class="sub">${esc(b.label.replace(/^\w+, /, ""))}</span></div>`).join("")}</div>` : ""}
    ${(cfg.focusHistory || []).length ? `<div class="eyebrow" style="margin-top:16px">PAST WEEKS</div><div class="wlist">${cfg.focusHistory.slice().reverse().map((h) => { const hm = metric(h.key); const d = h.end != null && h.baseline != null ? +(h.end - h.baseline).toFixed(1) : null; const ok = d == null ? null : (hm.good === "up") === d > 0;
      return `<div class="wrow static"><span class="tag ${ok ? "good" : ""}">${day(h.since).replace(/^\w+, /, "")}</span><span style="flex:1"><b>${hm.name}</b><span class="sub">${fmt(h.baseline, hm.unit)} → ${fmt(h.end, hm.unit)}${d != null ? ` (${d > 0 ? "+" : ""}${d}${hm.unit})` : ""}</span></span></div>`; }).join("")}</div>` : ""}
  </section>`;
}

function renderProgress() {
  const ss = sessions(games);
  if (!ss.length) return `<div class="page"><div class="card empty">No games yet.</div></div>`;
  const m = metric(ui.progMetric);
  const rows = ss.slice().reverse().map((s) => { const t = aggSummaries(s.games); const v = metricVals(t); const r = record(s.games.filter((g) => g.complete !== false)); return { s, v, r }; });
  const chart = ss.slice(-24).map((s) => ({ s, v: metricVals(aggSummaries(s.games))[m.key] }));
  return `<div class="page">${liveStrip()}
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><h1 style="margin:0;font-size:22px">Training & progress</h1>
      <span class="sub">${games.length} games · ${ss.length} sessions</span>
      <div class="seg" style="margin-left:auto;flex-wrap:wrap">${METRICS.map((x) => `<button class="${x.key === m.key ? "on" : ""}" data-prog="${x.key}">${x.name}</button>`).join("")}</div></div>
    ${focusCard(false)}
    ${practiceLogCard(false)}
    <section class="card"><div class="card-head"><h2 id="progTitle">${m.name}</h2><span class="sub">last ${chart.length} sessions</span></div><div id="progChart" data-n="24">${progressBars(chart, m)}</div></section>
    ${controllerCard()}
    <section class="card"><h2>Sessions</h2><div class="tablewrap"><table style="margin-top:10px"><tr><th>Session</th><th>Games</th><th>Record</th>
      ${["lc", "tech", "opk", "dpo", "gent", "knee"].map((k) => `<th>${metric(k).name}</th>`).join("")}</tr>
      ${rows.map(({ s, v, r }) => `<tr><td>${day(s.start)} <span class="sub">${clock(s.start)}</span></td><td>${s.games.length}</td><td>${r.w}–${r.l}</td>
        ${["lc", "tech", "opk", "dpo", "gent", "knee"].map((k) => `<td class="${tone(metric(k), v[k])}">${fmt(v[k], metric(k).unit)}</td>`).join("")}</tr>`).join("")}</table></div></section>
  </div>`;
}

// ------------------------------------------------------------------ SETTINGS
// Settings: tabs on the left + search; each card is tagged with the tab it belongs to
const SET_TABS = [["general", "General"], ["aids", "Aids"], ["replays", "Replays & clips"], ["goals", "Goals"], ["rivals", "Rivals 2"], ["help", "Help"]];
const SET_OF = { "Help &amp; feedback": "help", You: "general", App: "general", Updates: "general", Aids: "aids", "Melee sounds": "aids", Replays: "replays", "Move games to another PC": "replays", Clips: "replays", Targets: "goals",
  "Rivals of Aether II": "rivals", "Rivals character icons": "rivals", "OBS (Rivals 2 clips)": "rivals" };
function settingsShell(html) {
  const body = html.replace(/^<div class="page"><h1[^>]*>Settings<\/h1>/, "").replace(/<\/div>$/, "");
  const tagged = body.replace(/<section class="card([^"]*)">([\s\S]*?)<h2([^>]*)>([^<]+)<\/h2>/g, (m, cls, pre, h2a, title) =>
    `<section class="card${cls}" data-sec="${SET_OF[title.trim()] || "general"}">${pre}<h2${h2a}>${title}</h2>`);
  ui.setTab ||= cfg.game === "rivals" ? "rivals" : "general";
  const tabs = cfg.game === "rivals" ? [SET_TABS[4], ...SET_TABS.filter((t) => t[0] !== "rivals")] : SET_TABS;
  return `<div class="page setpage"><div class="pagehead"><h1>Settings</h1><input class="setsearch end" type="search" placeholder="Search settings…" aria-label="Search settings" value="${esc(ui.setQ || "")}"></div>
    <div class="setwrap"><nav class="setnav" aria-label="Settings sections">${tabs.map(([k, l]) => `<button class="${ui.setTab === k ? "on" : ""}" data-settab="${k}" aria-current="${ui.setTab === k ? "page" : "false"}">${l}</button>`).join("")}</nav>
      <div class="setbody">${tagged}<div class="card empty setnone" hidden>No settings match that search.</div></div></div></div>`;
}
function applySettingsView(el) {
  const q = (ui.setQ || "").trim().toLowerCase(); let any = false;
  for (const sec of $$(".setbody section[data-sec]", el)) {
    const grid = $(".set", sec), title = ($("h2", sec)?.textContent || "").toLowerCase();
    if (!q) { sec.hidden = sec.dataset.sec !== ui.setTab; if (grid) [...grid.children].forEach((c) => (c.hidden = false)); continue; }
    let hits = title.includes(q);
    if (grid && !hits) { const kids = [...grid.children]; for (let i = 0; i < kids.length; i += 2) { const t = (kids[i].textContent + " " + (kids[i + 1]?.textContent || "")).toLowerCase(); const m = t.includes(q);
        kids[i].hidden = !m; if (kids[i + 1]) kids[i + 1].hidden = !m; hits ||= m; } }
    else if (grid) [...grid.children].forEach((c) => (c.hidden = false));
    if (!grid && !hits) hits = sec.textContent.toLowerCase().includes(q);
    sec.hidden = !hits; any ||= hits;
  }
  const none = $(".setnone", el); if (none) none.hidden = !q || any;
  $$("[data-settab]", el).forEach((b) => b.classList.toggle("dim", !!q));
}
// every Rivals character: the base cast plus any (Workshop) character that shows up in your games
function r2IconChars() { const seen = new Set(Object.keys(R2COL)); for (const g of r2?.games || []) for (const c of [g.me, g.opp]) if (c?.name) seen.add(c.name); return [...seen]; }
function renderSettings() { return infoize(settingsShell(renderSettingsInner())); }
// Settings explanations live behind a small ⓘ next to each setting's name (hover, focus or click to read), so the page
// shows just the controls. Status lines (anything with an id, like "Checking…") stay visible.
function infoize(html) {
  const t = document.createElement("template"); t.innerHTML = html;
  for (const set of t.content.querySelectorAll(".set")) {
    for (const cell of [...set.children]) {
      const k = cell.previousElementSibling; if (cell.classList.contains("k") || !k || !k.classList.contains("k")) continue;
      let text = [];
      if (k.classList.contains("aid-group") && cell.matches(".sub, .h") && !cell.id) { text.push(cell.innerHTML); cell.innerHTML = ""; cell.className = ""; }
      else for (const h of cell.querySelectorAll(":scope > .h:not([id]), :scope > div > .h:not([id])")) { if (h.dataset.keep) continue; text.push(h.innerHTML); h.remove(); }
      if (!text.length) continue;
      k.insertAdjacentHTML("beforeend", ` <button type="button" class="info" aria-label="More about this"><span aria-hidden="true">i</span><span class="infotext" role="tooltip">${text.join("<br><br>")}</span></button>`);
    }
  }
  return t.innerHTML;
}
function renderSettingsInner() {
  const sw = (key, label, val) => `<label class="switch"><input type="checkbox" data-set="${key}" ${val ? "checked" : ""}> ${label}</label>`;
  return `<div class="page"><h1 style="margin:0;font-size:22px">Settings</h1>
    <section class="card helpcard"><div class="card-head"><div><h2 style="margin:0">Help &amp; feedback</h2><div class="sub">Something not working, or an idea? Send a report: it saves one text file you can share.</div></div>
      <div class="end" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="report">Report a problem</button><button class="btn" data-act="issues">Suggest an idea</button></div></div></section>
    <section class="card"><h2>You</h2><div class="set" style="margin-top:14px">
      <label class="k" for="cc">Connect code</label><div><input id="cc" type="text" data-set="connectCode" value="${esc(cfg.connectCode)}" placeholder="ABCD#123"><div class="h">How the coach finds you in online games.</div></div>
      <label class="k" for="mp">Your port in local games</label><div><select id="mp" data-set="myPort"><option value="">Automatic (your main if only one player has it, else port 1)</option>${[1, 2, 3, 4].map((p) => `<option value="${p}" ${cfg.myPort === p ? "selected" : ""}>Port ${p}</option>`).join("")}</select></div>
      <span class="k">Controller</span><div class="ctrlset"><div class="h">Note the day you switched controllers, and Progress compares your timing per controller. Games before the first entry count as your usual controller.</div>
        ${ctrlList().map((c) => `<div class="ctrlitem"><b>${esc(c.name)}</b><span class="sub">since ${shortDate(c.from)}</span><button class="btn icon" data-ctrldel="${esc(c.from)}|${esc(c.name)}" aria-label="Remove ${esc(c.name)}" data-tip="Remove">✕</button></div>`).join("")}
        <div class="ctrladd"><input type="text" id="ctrlName" placeholder="Controller name, e.g. 8BitDo" maxlength="40"><input type="date" id="ctrlFrom" value="${(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })()}"><button class="btn" data-ctrladd>Add</button></div></div>
    </div></section>
    <section class="card"><h2>Aids</h2><div class="sub" style="margin:4px 0 12px">Sounds that help while you play. Pick the ones you want; training-only aids play just in games against a CPU.</div>
      <div class="set">
        <span class="k">Practice mode</span><div>${sw("practiceMode", "Training-only aids play in every offline match", !!cfg.practiceMode)}<div class="h">For drilling with a friend, or with a CPU set up any way you like. Online games are never affected.<br><br>Melee's Training mode and UnclePunch's training mode don't send live game data to Melee Coach, so no aid can play there. Use a VS match against a CPU instead (for example infinite time, high stock count).</div></div>
        <span class="k aid-group">Success</span><div class="sub">A bright ding when you get it right.</div>
        <label class="k" for="aid-lcDing">Ding on a clean L-cancel</label><div><select id="aid-lcDing" data-aid="lcDing">
          <option value="off" ${(cfg.aids?.lcDing || "off") === "off" ? "selected" : ""}>Off</option>
          <option value="training" ${cfg.aids?.lcDing === "training" ? "selected" : ""}>Training only (vs CPU)</option>
          <option value="always" ${cfg.aids?.lcDing === "always" ? "selected" : ""}>Always</option></select> <button class="btn icon aidbtn" data-test="ding" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="ding">${!(cfg.aidSounds || {}).ding && meleeDefault("ding") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("ding") + 1}</span> ` : ""}${(cfg.aidSounds || {}).ding ? `<span class="sub" title="${esc(cfg.aidSounds.ding)}">${esc(sndLabel(cfg.aidSounds.ding))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="ding"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="ding"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span></div>
        <label class="k" for="aid-techDing">Ding on a tech</label><div><select id="aid-techDing" data-aid="techDing">
          <option value="off" ${(cfg.aids?.techDing || "off") === "off" ? "selected" : ""}>Off</option>
          <option value="training" ${cfg.aids?.techDing === "training" ? "selected" : ""}>Training only (vs CPU)</option>
          <option value="always" ${cfg.aids?.techDing === "always" ? "selected" : ""}>Always</option></select> <button class="btn icon aidbtn" data-test="ding_tech" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="ding_tech">${!(cfg.aidSounds || {}).ding_tech && meleeDefault("ding_tech") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("ding_tech") + 1}</span> ` : ""}${(cfg.aidSounds || {}).ding_tech ? `<span class="sub" title="${esc(cfg.aidSounds.ding_tech)}">${esc(sndLabel(cfg.aidSounds.ding_tech))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="ding_tech"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="ding_tech"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span></div>
        <label class="k" for="aid-gentDing">Ding on a Gentleman <span class="sub">(Falcon)</span></label><div><select id="aid-gentDing" data-aid="gentDing">
          <option value="off" ${(cfg.aids?.gentDing || "off") === "off" ? "selected" : ""}>Off</option>
          <option value="training" ${cfg.aids?.gentDing === "training" ? "selected" : ""}>Training only (vs CPU)</option>
          <option value="always" ${cfg.aids?.gentDing === "always" ? "selected" : ""}>Always</option></select> <button class="btn icon aidbtn" data-test="ding_gent" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="ding_gent">${!(cfg.aidSounds || {}).ding_gent && meleeDefault("ding_gent") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("ding_gent") + 1}</span> ` : ""}${(cfg.aidSounds || {}).ding_gent ? `<span class="sub" title="${esc(cfg.aidSounds.ding_gent)}">${esc(sndLabel(cfg.aidSounds.ding_gent))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="ding_gent"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="ding_gent"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span>
          <div class="h">Three rising notes when the jab ends on the knee. Rapid jab comes out when Melee counts a 4th A press; presses during the hit freeze don't count.</div></div>
        <span class="k aid-group">Timing</span><div class="sub">A soft cue right before the window opens, so you learn the rhythm. It's predicted from your fall speed and the stage, so it's a guide, not frame-perfect.</div>
        <label class="k" for="aid-lcTiming">When to press L (L-cancel)</label><div><select id="aid-lcTiming" data-aid="lcTiming">
          <option value="off" ${(cfg.aids?.lcTiming || "off") === "off" ? "selected" : ""}>Off</option>
          <option value="training" ${cfg.aids?.lcTiming === "training" ? "selected" : ""}>Training only (vs CPU)</option>
          <option value="always" ${cfg.aids?.lcTiming === "always" ? "selected" : ""}>Always</option></select> <button class="btn icon aidbtn" data-test="cue_lc" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="cue_lc">${!(cfg.aidSounds || {}).cue_lc && meleeDefault("cue_lc") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("cue_lc") + 1}</span> ` : ""}${(cfg.aidSounds || {}).cue_lc ? `<span class="sub" title="${esc(cfg.aidSounds.cue_lc)}">${esc(sndLabel(cfg.aidSounds.cue_lc))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="cue_lc"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="cue_lc"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span></div>
        <label class="k" for="aid-techTiming">When to tech</label><div><select id="aid-techTiming" data-aid="techTiming">
          <option value="off" ${(cfg.aids?.techTiming || "off") === "off" ? "selected" : ""}>Off</option>
          <option value="training" ${cfg.aids?.techTiming === "training" ? "selected" : ""}>Training only (vs CPU)</option>
          <option value="always" ${cfg.aids?.techTiming === "always" ? "selected" : ""}>Always</option></select> <button class="btn icon aidbtn" data-test="cue_tech" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="cue_tech">${!(cfg.aidSounds || {}).cue_tech && meleeDefault("cue_tech") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("cue_tech") + 1}</span> ` : ""}${(cfg.aidSounds || {}).cue_tech ? `<span class="sub" title="${esc(cfg.aidSounds.cue_tech)}">${esc(sndLabel(cfg.aidSounds.cue_tech))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="cue_tech"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="cue_tech"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span></div>
        <label class="k" for="aid-gentRhythm">Gentleman rhythm <span class="sub">(Falcon · test)</span></label><div><select id="aid-gentRhythm" data-aid="gentRhythm">
          <option value="off" ${(cfg.aids?.gentRhythm || "off") === "off" ? "selected" : ""}>Off</option>
          <option value="training" ${cfg.aids?.gentRhythm === "training" ? "selected" : ""}>Training only (vs CPU)</option>
          </select> <button class="btn icon aidbtn" data-test="cue_gent2" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="cue_gent2">${!(cfg.aidSounds || {}).cue_gent2 && meleeDefault("cue_gent2") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("cue_gent2") + 1}</span> ` : ""}${(cfg.aidSounds || {}).cue_gent2 ? `<span class="sub" title="${esc(cfg.aidSounds.cue_gent2)}">${esc(sndLabel(cfg.aidSounds.cue_gent2))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="cue_gent2"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="cue_gent2"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span>
          <div class="h">Experimental, and only in games vs a CPU. A tick for your 2nd A and a higher one for your 3rd, timed from when jab 1 and jab 2 start. Hold the 1st A a few frames: Melee also counts releases, and one let go during the hit freeze isn't counted. The ticks start from a default rhythm and move to the timing of your own clean gentlemen. Uses Cue timing below. The compact view shows your hold and how early or late each press was.</div></div>
        <label class="k" for="aid-lead">Cue timing</label><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><input id="aid-lead" type="range" min="0" max="150" step="10" data-aid="leadMs" value="${cfg.aids?.leadMs ?? 50}"><b>${cfg.aids?.leadMs ?? 50} ms earlier</b>
          <div class="h" style="flex-basis:100%">If the cue sounds late (after you've already landed), raise this. Bluetooth headphones usually need 150.</div></div>
        <span class="k aid-group">Mistakes</span><div class="sub">Optional, in case you prefer to hear misses.</div>
        <span class="k">Missed L-cancel</span><div>${sw("callouts.lcancel", "Low buzz", cfg.callouts?.lcancel)} <button class="btn icon aidbtn" data-test="lcancel_miss" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="lcancel_miss">${!(cfg.aidSounds || {}).lcancel_miss && meleeDefault("lcancel_miss") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("lcancel_miss") + 1}</span> ` : ""}${(cfg.aidSounds || {}).lcancel_miss ? `<span class="sub" title="${esc(cfg.aidSounds.lcancel_miss)}">${esc(sndLabel(cfg.aidSounds.lcancel_miss))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="lcancel_miss"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="lcancel_miss"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span></div>
        <span class="k">Missed tech</span><div>${sw("callouts.missedTech", "Two-note sound", cfg.callouts?.missedTech)} <button class="btn icon aidbtn" data-test="tech_miss" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="tech_miss">${!(cfg.aidSounds || {}).tech_miss && meleeDefault("tech_miss") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("tech_miss") + 1}</span> ` : ""}${(cfg.aidSounds || {}).tech_miss ? `<span class="sub" title="${esc(cfg.aidSounds.tech_miss)}">${esc(sndLabel(cfg.aidSounds.tech_miss))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="tech_miss"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="tech_miss"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span></div>
        <span class="k">Rapid jab instead of Gentleman</span><div>${sw("callouts.gentMiss", "Low falling notes", cfg.callouts?.gentMiss)} <button class="btn icon aidbtn" data-test="gent_miss" aria-label="Play this sound" data-tip="Play this sound"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button> <span class="sndpick" data-sndkey="gent_miss">${!(cfg.aidSounds || {}).gent_miss && meleeDefault("gent_miss") != null ? `<span class="sub" title="Melee sound from your ISO (default)">Melee ${meleeDefault("gent_miss") + 1}</span> ` : ""}${(cfg.aidSounds || {}).gent_miss ? `<span class="sub" title="${esc(cfg.aidSounds.gent_miss)}">${esc(sndLabel(cfg.aidSounds.gent_miss))}</span> <button class="btn icon aidbtn" data-tip="Go back to the built-in sound" aria-label="Use the built-in sound" data-sndclear="gent_miss"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : `<button class="btn icon aidbtn" data-tip="Use your own sound file (WAV, MP3, OGG…)" aria-label="Use your own sound file" data-sndpick="gent_miss"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></button>`}</span></div>
        <span class="k aid-group">Scouting</span><div class="sub">When an online game starts against someone you've played, show your record and their habits.</div>
        <span class="k">Scouting card</span><div>${sw("scout.on", "Show it in Melee Coach", cfg.scout?.on !== false)}</div>
        <span class="k">Notification</span><div>${sw("scout.notify", "Also send a Windows notification", cfg.scout?.notify !== false)}</div>
        <span class="k">Voice</span><div>${sw("scout.voice", "Read the record and top read out loud", !!cfg.scout?.voice)}</div>
        <span class="k aid-group">General</span><div class="h">Any aid can use your own sound file instead of the built-in tone, for example sounds you've extracted from your own copy of Melee with a tool like MeleeSsm.</div>
        <label class="k" for="vol">Volume</label><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><input id="vol" type="range" min="0" max="2" step="0.05" data-set="cueVolume" value="${cfg.cueVolume}"><b class="volpct">${Math.round((cfg.cueVolume ?? 1) * 100)}%</b>
          <button class="btn" data-playall>▶ Play all aid sounds</button><span class="sub" id="playallNow" aria-live="polite"></span>
          <div class="h" style="flex-basis:100%">Above 100% makes the aids louder than the game. Tip: turning Melee's music down in Dolphin (or in Melee's sound options) helps the most.</div></div>
        <span class="k">Voice</span><div>${sw("voice", "Say “Coach connected” when the game is found", cfg.voice)}</div>
      </div></section>
    ${meleeSoundsCard()}
    <section class="card"><h2>App</h2><div class="set" style="margin-top:14px">
      <label class="k" for="artsrc">Character art</label><div><select id="artsrc" data-set="artSource">
          <option value="auto" ${(cfg.artSource || "auto") === "auto" ? "selected" : ""}>Texture pack if installed, otherwise default Melee art</option>
          <option value="pack" ${cfg.artSource === "pack" ? "selected" : ""}>Texture pack only</option>
          <option value="default" ${cfg.artSource === "default" ? "selected" : ""}>Default Melee art</option></select>
        <div id="artStatus" class="h">Checking…</div>
        <div style="display:flex;gap:10px;margin-top:6px"><button class="linkbtn" data-act="artRescan">Check again</button><button class="linkbtn" data-act="isoPick">Choose ISO…</button></div>
        <div class="h">Default art is read from your own Melee ISO (the one Slippi uses); nothing from the game ships with the app. You can also pick your own image from the portrait on Home.</div></div>
      <span class="k">Compact view</span><div>${sw("miniAuto", "Open the compact view automatically when a game starts", !!cfg.miniAuto)}<div class="h">A small always-on-top window with your live numbers. Toggle it anytime with the button in the title bar or from the tray. Works over borderless fullscreen; not over exclusive fullscreen.</div></div>
      <label class="k" for="theme">Look</label><div><select id="theme" data-set="theme">
        <option value="melee" ${(cfg.theme || "melee") !== "classic" ? "selected" : ""}>Game themes: Melee look for Melee, Rivals look for Rivals 2</option>
        <option value="classic" ${cfg.theme === "classic" ? "selected" : ""}>Classic: plain dark for both</option></select></div>
      <label class="k" for="sc">Interface scale</label><div style="display:flex;gap:12px;align-items:center"><input id="sc" type="range" min="0.7" max="1.6" step="0.1" data-set="uiScale" value="${cfg.uiScale}">
        <b>${Math.round(cfg.uiScale * 100)}%</b><span class="h">Ctrl + / Ctrl − / Ctrl 0</span></div>
      <span class="k">Window</span><div style="display:flex;flex-direction:column;gap:10px">
        ${sw("closeToTray", "Closing the window keeps the coach running in the tray", cfg.closeToTray)}
        ${sw("startWithWindows", "Start with Windows (in the tray)", cfg.startWithWindows)}</div>
    </div></section>
    <section class="card"><h2>Replays</h2><div class="sub" style="margin:4px 0 12px">New replays in these folders are added automatically.</div>
      ${(cfg.importFolders || []).map((f, i) => `<div class="folder"><span title="${esc(f)}">${esc(f)}</span><button class="linkbtn" data-rmfolder="${i}" style="color:var(--red)">Remove</button></div>`).join("")}
      <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap"><button class="btn" data-act="addfolder">Add folder…</button><button class="btn primary" data-act="import">Import now</button></div></section>
    <section class="card"><h2>Rivals of Aether II</h2><div class="set" style="margin-top:14px">
      <span class="k">Game data</span><div>${r2 ? (r2.available ? `<span class="good">● Found</span> <span class="sub">· tag ${esc(r2.tag || "–")} · ${r2.games.length} games</span>` : `<span class="bad">● Not found</span> <span class="sub">· looked in ${esc(r2.root)}</span>`) : '<span class="sub">Switch to Rivals 2 at the top to load it.</span>'}</div>
      <span class="k">Characters you play</span><div class="sub">${r2?.myChars?.length ? r2.myChars.slice(0, 6).map((k) => esc(r2charName(k).name)).join(", ") : "–"}<div class="h">Used to tell which player is you in each replay. Comes from your playtime per character.</div></div>
    </div></section>
    <section class="card"><h2>Rivals character icons</h2><div class="sub" style="margin:4px 0 12px">Rivals keeps its art packed inside the game, so pick an image for each character yourself (a screenshot, fan art, anything). It's cropped to a square from the top and shown everywhere in the Rivals pages.</div>
      <div class="r2icons">${r2IconChars().map((n) => `<div class="r2icon"><button class="r2iconpick" data-r2icon="${esc(n)}" aria-label="Choose an icon for ${esc(n)}">${r2chip({ name: n }, 48)}<span>${esc(n)}</span></button>
        ${R2ICONS[n] ? `<button class="r2iconclear" data-r2iconclear="${esc(n)}" aria-label="Remove the icon for ${esc(n)}" data-tip="Remove">✕</button>` : ""}</div>`).join("")}</div></section>
    <section class="card"><h2>Updates</h2><div class="set" style="margin-top:14px">
      <label class="k" for="urepo">GitHub repository</label><div><input id="urepo" type="text" data-set="updateRepo" value="${esc(cfg.updateRepo || "")}" placeholder="owner/melee-coach" style="width:260px">
        <div class="h">Melee Coach checks this repository's releases every few hours and installs app updates by itself (you'll still see the restart pop-up). Leave empty to turn it off.</div></div>
      <span class="k">Status</span><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span id="updStatus" class="sub">${cfg.updateRepo ? "–" : "Off"}</span><button class="btn" data-act="checkUpdate" ${cfg.updateRepo ? "" : "disabled"}>Check now</button></div>
      <label class="k" for="updLaunch">When the app starts</label><div><label class="switch"><input id="updLaunch" type="checkbox" data-set="updateOnLaunch" ${cfg.updateOnLaunch !== false ? "checked" : ""}> Install updates and restart into them</label>
        <div class="h">Checked while the intro plays. If the check takes longer, you'll get the restart pop-up instead.</div></div>
      <span class="k">Setup</span><div><button class="btn" data-act="replayGuide">Run setup guide again</button></div></div></section>
    <section class="card"><h2>OBS (Rivals 2 clips)</h2><div class="sub" style="margin:4px 0 12px">After each Rivals 2 game, Melee Coach asks OBS to save its replay buffer and attaches the video to that game. In OBS: turn on Tools → WebSocket Server Settings → Enable WebSocket server, and set Settings → Output → Replay Buffer to the length you want (e.g. 300 s for whole games).</div>
      <div class="set">
        <span class="k">Use OBS</span><div><label class="switch"><input type="checkbox" data-obs="enabled" ${cfg.obs?.enabled ? "checked" : ""}> Save a clip after every Rivals 2 game</label></div>
        <label class="k" for="obsh">Address</label><div><input id="obsh" type="text" data-obs="host" value="${esc(cfg.obs?.host || "127.0.0.1")}" style="width:160px"> <span class="sub">port</span> <input type="number" data-obs="port" value="${cfg.obs?.port || 4455}" style="width:90px"></div>
        <label class="k" for="obsp">Password</label><div><input id="obsp" type="password" data-obs="password" value="${esc(cfg.obs?.password || "")}" placeholder="from OBS's WebSocket settings" style="width:260px"></div>
        <span class="k">Status</span><div id="obsStatus" class="sub">–</div>
      </div>
      <div style="display:flex;gap:10px;margin-top:12px"><button class="btn" data-act="obsTest">Test connection</button></div></section>
    <section class="card"><h2>Move games to another PC</h2><div class="sub" style="margin:4px 0 12px">Export your games to one file, carry it over (USB drive, email, anything), and import it on the other PC. Nothing goes online. Games already there are skipped.</div>
      <div class="set">
        <span class="k">Export</span><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><button class="btn" data-xfer="export">Export ${matchGames.length + trainGames.length} games…</button>
          <label class="switch"><input type="checkbox" id="xferSlp"> Include replay files</label>
          <div class="h" style="flex-basis:100%">Without replays the file is small and has all your stats. Include them to watch videos and make clips of these games on the other PC (2–5 MB per game).</div></div>
        <span class="k">Import</span><div><button class="btn" data-xfer="import">Import games…</button></div>
        <span class="k">Status</span><div id="xferStatus" class="sub">–</div>
      </div></section>
    <section class="card"><h2>Clips</h2><div class="sub" style="margin:4px 0 12px">Clips and match videos are made with Slippi's playback Dolphin and your own Melee ISO. Click any event in Review to make its clip on the spot (about 10 seconds, ~3 MB), or record a whole match (30–60 MB). Everything stays on this PC.</div>
      <div class="set">
        <span class="k">Status</span><div id="clipCheck" class="sub">Checking…</div>
        <span class="k">Fast recording</span><div>${sw("clipsFast", "Record faster than real time", cfg.clipsFast !== false)}<div class="h">Only when your PC can keep up. Each recording is checked, and redone at normal speed if it doesn't come out right.</div></div>
        <span class="k">Prepare clips</span><div>${sw("clipsPrep", "Highlights and costly mistakes, last 10 games", cfg.clipsPrep !== false)}<div class="h">Made while you take a break, so they're ready in Review and Highlights.</div></div>
        <span class="k">Record full matches</span><div>${sw("clipsAuto", "Your last 5 games, in full", cfg.clipsAuto)}<div class="h">Recorded while you take a break. Each one takes about as long as the match.</div></div>
        <label class="k" for="cim">Break length</label><div><input id="cim" type="number" min="1" max="60" data-set="clipsIdleMin" value="${cfg.clipsIdleMin ?? 5}"> <span class="sub">minutes with no new game (recording stops the moment a game starts)</span></div>
        <label class="k" for="ckd">Delete clips older than</label><div><input id="ckd" type="number" min="0" data-set="clipsKeepDays" value="${cfg.clipsKeepDays}"> <span class="sub">days (0 = keep forever)</span></div>
        <label class="k" for="iso">Melee ISO</label><div><input id="iso" type="text" data-set="isoPath" value="${esc(cfg.isoPath)}" placeholder="Using Slippi Launcher's ISO setting" style="width:min(100%,460px)"></div>
      </div>
      <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap"><button class="btn" data-act="openClips">Open clips folder</button><button class="btn" data-act="clipCheck">Check again</button></div></section>
    <section class="card"><h2>Targets</h2><div class="sub" style="margin:4px 0 12px">What counts as “good” on the dashboard. Raise them as you improve.</div>
      <div class="set">${METRICS.map((m) => `<label class="k" for="t-${m.key}">${m.name} <span class="sub">(${m.good === "up" ? "at least" : "at most"})</span></label>
        <div><input id="t-${m.key}" type="number" data-target="${m.key}" value="${target(m)}"> <span class="sub">${m.unit}</span></div>`).join("")}</div></section>
  </div>`;
}

// ------------------------------------------------------------------ events
// ------------------------------------------------------------------ resizable side lists
const PANES = [[".games-layout:not(.rv-layout) > .glist", "games", 300], [".rv-layout > .glist", "review", 300], [".review > .mulist", "matchups", 240]];
function addSplitters(el) {
  for (const [sel, key, def] of PANES) {
    const pane = $(sel, el); if (!pane) continue;
    const w0 = (cfg.panes || {})[key]; if (w0) { pane.style.flex = `0 0 ${w0}px`; pane.style.width = `${w0}px`; }
    if (pane.nextElementSibling?.classList.contains("splitter")) continue;
    const sp = document.createElement("div"); sp.className = "splitter"; sp.tabIndex = 0;
    sp.setAttribute("role", "separator"); sp.setAttribute("aria-orientation", "vertical"); sp.setAttribute("aria-label", `Resize the ${key} list`);
    sp.title = "Drag to resize (double-click to reset)"; pane.after(sp);
    const set = (w, save) => { w = Math.max(180, Math.min(640, Math.round(w))); pane.style.flex = `0 0 ${w}px`; pane.style.width = w + "px";
      if (save) api.setConfig({ panes: { ...(cfg.panes || {}), [key]: w } }).then((c) => (cfg = c)); return w; };
    sp.onpointerdown = (e) => { e.preventDefault(); try { sp.setPointerCapture(e.pointerId); } catch {} sp.classList.add("drag"); const x0 = e.clientX, w0 = pane.getBoundingClientRect().width; let w = w0;
      sp.onpointermove = (m) => { w = set(w0 + m.clientX - x0); };
      sp.onpointerup = () => { sp.onpointermove = sp.onpointerup = null; sp.classList.remove("drag"); set(w, true); }; };
    sp.ondblclick = () => set(def, true);
    sp.onkeydown = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); set(pane.getBoundingClientRect().width + (e.key === "ArrowRight" ? 20 : -20), true); } };
  }
}
// sliding highlight under the active button of every segmented control (and the settings tabs);
// remembers where it was, so it slides even when the page re-renders
function slideSegs(el) {
  ui._seg ||= {}; const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  $$(".seg, .setnav, .gswitch", el.closest ? document : el).forEach((seg, i) => {
    const on = seg.querySelector("button.on, button[aria-pressed=true]"); let ind = seg.querySelector(":scope > .seg-ind");
    if (!on) { if (ind) ind.style.opacity = 0; return; }
    if (!ind) { ind = document.createElement("span"); ind.className = "seg-ind"; seg.prepend(ind); seg.classList.add("has-ind"); }
    const key = `${view}:${seg.className.split(" ")[0]}:${i}`, prev = ui._seg[key];
    const r = { left: on.offsetLeft, top: on.offsetTop, width: on.offsetWidth, height: on.offsetHeight };
    const place = (p) => { ind.style.left = p.left + "px"; ind.style.top = p.top + "px"; ind.style.width = p.width + "px"; ind.style.height = p.height + "px"; ind.style.opacity = 1; };
    if (prev && !reduce && (prev.left !== r.left || prev.top !== r.top)) { ind.style.transition = "none"; place(prev); void ind.offsetWidth; ind.style.transition = ""; requestAnimationFrame(() => place(r)); }
    else place(r);
    ui._seg[key] = r;
  });
}
// numbers count up when a page opens (stat tiles and hero numbers)
function countUp(el) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const b of $$(".stat > b, .hero-rec b", el)) {
    const t = b.textContent.trim(), m = /^(\d+(?:\.\d+)?)(%?)$/.exec(t); if (!m) continue;
    const end = +m[1], dec = (m[1].split(".")[1] || "").length, unit = m[2], t0 = performance.now(), dur = 520;
    const step = (now) => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); b.textContent = (end * e).toFixed(dec) + unit; if (k < 1) requestAnimationFrame(step); };
    b.textContent = (0).toFixed(dec) + unit; requestAnimationFrame(step);
  }
}
function bind(el) {
  if (el.id === "content") el.classList.remove("leaving");
  requestAnimationFrame(() => { slideSegs(el); if (ui._countUp) { ui._countUp = false; countUp(el); } });
  addSplitters(el);
  $$("[data-go]", el).forEach((b) => b.onclick = () => go(b.dataset.go));
  bindPractice(el);
  $$("[data-game]", el).forEach((b) => b.onclick = () => { if (view === "games" && cfg.game !== "rivals") return openGame(b.dataset.game); go("games", { gameId: b.dataset.game, stock: "all", metric: null, gameOpen: true, scope: allGames.find((x) => x.id === b.dataset.game)?.vsCpu ? "training" : "matches", opp: null }); });
  $$("[data-moment]", el).forEach((b) => b.onclick = () => { const [gid] = b.dataset.moment.split("|");
    const cpu = !!allGames.find((x) => x.id === gid)?.vsCpu; if (cpu !== (ui.scope === "training")) { ui.scope = cpu ? "training" : "matches"; ui.opp = null; } applyScope();
    const s = sessions(games).find((s) => s.games.some((x) => x.id === gid)); const [, f, type] = b.dataset.moment.split("|");
    go("review", { session: s?.start, rGame: gid, rEvent: `${type}|${f}` }); });
  $$("[data-rgame]", el).forEach((b) => b.onclick = () => { ui.rGame = b.dataset.rgame; if (b.dataset.rsess) ui.session = b.dataset.rsess; ui.rEvent = null;
    const y = $(".glist .rows", el)?.scrollTop; ui._rScrolled = true; render(); const n = $(".glist .rows"); if (n && y != null) n.scrollTop = y; });
  $$("[data-rmon]", el).forEach((b) => b.onclick = () => { const m = b.dataset.rmon; ui.rmonOpen ||= new Set();
    if (ui.rmonOpen.has(m)) { ui.rmonOpen.delete(m); ui._rCloseMon = m; } else { ui.rmonOpen.add(m); if (ui._rCloseMon === m) ui._rCloseMon = null; }
    const y = $(".glist .rows", el)?.scrollTop; render(); const n = $(".glist .rows"); if (n && y != null) n.scrollTop = y; });
  $$("[data-gstep]", el).forEach((b) => b.onclick = () => { const s = sessions(byOpp(games)).find((x) => x.start === ui.session); const gs = (s?.games || []).slice().sort((a, c) => Date.parse(a.startedAt) - Date.parse(c.startedAt));
    const i = gs.findIndex((x) => x.id === ui.rGame) + +b.dataset.gstep; if (gs[i]) { ui.rGame = gs[i].id; ui.rEvent = null; render(); } });
  $$("[data-ev]", el).forEach((b) => b.onclick = () => { if (player && player.gid === ui.rGame) player.select(b.dataset.ev); else { ui.rEvent = b.dataset.ev; $$(".evrow").forEach((r) => r.classList.toggle("sel", r.dataset.ev === ui.rEvent)); renderEvDetail(); loadMatch(); } });
  $$("[data-gmon]", el).forEach((b) => b.onclick = () => { const m = b.dataset.gmon; ui.gmonOpen ||= new Set();
    if (ui.gmonOpen.has(m)) { ui.gmonOpen.delete(m); ui._closeSelMon = m; } else { ui.gmonOpen.add(m); if (ui._closeSelMon === m) ui._closeSelMon = null; }
    const y = $(".glist .rows")?.scrollTop; render(); setTimeout(() => { const r = $(".glist .rows"); if (r && y != null) r.scrollTop = y; }); });
  $$("[data-gday]", el).forEach((b) => b.onclick = () => { const d = b.dataset.gday; ui.gdayOpen ||= new Set();
    if (ui.gdayOpen.has(d)) { ui.gdayOpen.delete(d); ui._closeSel = d; } else { ui.gdayOpen.add(d); if (ui._closeSel === d) ui._closeSel = null; }
    const y = $(".glist .rows")?.scrollTop; render(); setTimeout(() => { const r = $(".glist .rows"); if (r && y != null) r.scrollTop = y; }); });
  $$("[data-focus]", el).forEach((sel) => sel.onchange = async () => { const m = metric(sel.value), v = metricVals(aggSummaries(realGames().slice(0, 30)))[sel.value];
    cfg = await api.setConfig({ focus: { key: sel.value, since: new Date().toISOString(), baseline: v, auto: false } }); render(); });
  $$("[data-focusauto]", el).forEach((b) => b.onclick = async () => { cfg = await api.setConfig({ focus: { ...cfg.focus, auto: true, since: new Date(Date.now() - 8 * 864e5).toISOString() } }); await ensureFocus(); render(); });
  $$("[data-focusvoice]", el).forEach((c) => c.onchange = async () => { cfg = await api.setConfig({ focusVoice: c.checked }); render(); });
  $$("[data-mumode]", el).forEach((b) => b.onclick = () => { ui.muMode = b.dataset.mumode; ui._swap = true; render(); });
  $$("[data-player]", el).forEach((b) => b.onclick = () => { ui.player = b.dataset.player; ui._swap = true; render(); });
  bindNotes(el);
  $$("[data-recapreview]", el).forEach((b) => b.onclick = () => { ui.opp = null; const s = sessions(games).find((x) => x.games.some((g) => Date.parse(g.startedAt) >= Date.parse(b.dataset.recapreview))); go("review", { session: s?.start, rGame: null, rEvent: null }); });
  $$("[data-aid]", el).forEach((i) => { const ev = i.type === "range" ? "oninput" : "onchange"; i[ev] = async () => { const k = i.dataset.aid; const v = i.type === "range" ? +i.value : i.value;
    if (i.type === "range") { const b = i.parentElement.querySelector("b"); if (b) b.textContent = `${v} ms earlier`; }
    cfg = await api.setConfig({ aids: { ...(cfg.aids || {}), [k]: v } }); }; });
  $$("[data-sndpick]", el).forEach((b) => b.onclick = async () => { const c = await api.pickSound(b.dataset.sndpick); if (c) { cfg = c; await loadCustomSound(b.dataset.sndpick); render(); } });
  $$("[data-sndclear]", el).forEach((b) => b.onclick = async () => { cfg = await api.clearSound(b.dataset.sndclear); soundBufs.delete(b.dataset.sndclear); render(); });
  $$("[data-obs]", el).forEach((i) => i.onchange = async () => { const k = i.dataset.obs; const v = i.type === "checkbox" ? i.checked : k === "port" ? +i.value : i.value;
    cfg = await api.setConfig({ obs: { ...(cfg.obs || {}), [k]: v } }); });
  const artLine = async (rescan) => { const o = $("#artStatus", el); if (!o) return; const st = await api.artStatus(rescan); const n = Object.keys(st.custom || {}).length;
    const d = st.def || {};
    o.innerHTML = (st.pack ? `<span class="good">●</span> Texture pack: ${esc(st.pack)} (${st.characters} characters)` : `<span class="bad">●</span> No texture pack found`)
      + `<br>${d.ready ? `<span class="good">●</span> Default art: ${d.total} portraits from your ISO` : d.error ? `<span class="bad">●</span> Default art: ${esc(d.error)}` : d.iso ? `<span class="mid">●</span> Default art: ISO found, portraits are read the first time they're needed` : `<span class="bad">●</span> Default art: no ISO found in Slippi's settings`}`
      + (n ? `<br>Your own image for ${n} character${n > 1 ? "s" : ""}` : ""); };
  $$("[data-act=isoPick]", el).forEach((b) => b.onclick = async () => { const o = $("#artStatus", el); o.textContent = "Reading portraits…"; await api.pickIso(); artLine(false); });
  if ($("#artStatus", el)) artLine(false);
  $$("[data-act=artRescan]", el).forEach((b) => b.onclick = () => artLine(true));
  $$("[data-act=report]", el).forEach((b) => b.onclick = () => showReport());
  $$(".info", el).forEach((b) => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const was = b.classList.contains("open"); $$(".info.open").forEach((x) => x.classList.remove("open")); if (!was) b.classList.add("open"); });
  $$("[data-scopego]", el).forEach((b) => b.onclick = () => go("games", { scope: b.dataset.scopego, opp: null, gsOpen: null, gsort: null, gameOpen: false }));
  $$("[data-scope]", el).forEach((b) => b.onclick = () => { if ((ui.scope || "matches") === b.dataset.scope) return;
    ui.scope = b.dataset.scope; ui.opp = null; ui.session = null; ui.rGame = null; ui.rEvent = null; ui.gsOpen = null; ui.gsort = null; ui.gameOpen = false; closeDrawer(); ui._swap = true; render(); });
  $$("[data-ctrladd]", el).forEach((b) => b.onclick = async () => { const n = $("#ctrlName", el).value.trim(), d = $("#ctrlFrom", el).value; if (!n || !d) return $("#ctrlName", el).focus();
    cfg = await api.setConfig({ controllers: [...(cfg.controllers || []).filter((c) => c.from !== d), { name: n, from: d }] }); render(); });
  $$("[data-ctrldel]", el).forEach((b) => b.onclick = async () => { const [d, n] = b.dataset.ctrldel.split("|"); cfg = await api.setConfig({ controllers: (cfg.controllers || []).filter((c) => !(c.from === d && c.name === n)) }); render(); });
  $$("[data-xfer]", el).forEach((b) => b.onclick = async () => {
    const st = $("#xferStatus"), kind = b.dataset.xfer; $$("[data-xfer]").forEach((x) => (x.disabled = true));
    if (st) st.textContent = kind === "export" ? "Exporting…" : "Importing…";
    try {
      const r = kind === "export" ? await api.exportGames({ withReplays: $("#xferSlp")?.checked }) : await api.importGames();
      const out = $("#xferStatus"); if (!out) return;
      if (!r) out.textContent = "–";
      else if (r.error) out.innerHTML = `<span class="bad">Didn't work: ${esc(r.error)}</span>`;
      else if (kind === "export") out.innerHTML = `<span class="good">Exported ${r.games} games${r.replays ? ` with ${r.replays} replays` : ""}</span> · ${(r.bytes / 1048576).toFixed(r.bytes > 10485760 ? 0 : 1)} MB${r.missing ? ` · ${r.missing} replay files weren't found on this PC` : ""}`;
      else { if (r.cfg) cfg = r.cfg; out.innerHTML = r.added ? `<span class="good">Added ${r.added} games</span>${r.replays ? ` with ${r.replays} replays` : ""}${r.skipped ? ` · ${r.skipped} were already here` : ""}${r.controllersAdded ? ` · controller history added` : ""}` : `Nothing new: all ${r.skipped} games were already here.`; }
    } finally { $$("[data-xfer]").forEach((x) => (x.disabled = false)); }
  });
  $$("[data-act=replayGuide]", el).forEach((b) => b.onclick = () => Intro.replay(true));
  $$("[data-gotab]", el).forEach((b) => b.onclick = () => { ui.setTab = b.dataset.gotab; ui.setQ = ""; go("settings"); });
  $$("[data-setuphide]", el).forEach((b) => b.onclick = async () => { cfg = await api.setConfig({ setupHidden: { ...(cfg.setupHidden || {}), [b.dataset.setuphide]: true } }); render(); });
  if ($(".setpage", el)) { applySettingsView(el);
    $$("[data-settab]", el).forEach((b) => b.onclick = () => { ui.setTab = b.dataset.settab; ui.setQ = ""; $(".setsearch", el).value = "";
      $$("[data-settab]", el).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-current", x === b ? "page" : "false"); }); applySettingsView(el); $("#content").scrollTop = 0;
      const body = $(".setbody", el); body.classList.remove("swapin"); void body.offsetWidth; body.classList.add("swapin"); slideSegs(el); });
    $(".setsearch", el).oninput = (e) => { ui.setQ = e.target.value; applySettingsView(el); }; }
  $$("[data-act=issues]", el).forEach((b) => b.onclick = () => api.openExternal("https://github.com/MaxChaconM/melee-coach/issues/new"));
  $$("[data-act=checkUpdate]", el).forEach((b) => b.onclick = async () => { const o = $("#updStatus"); o.textContent = "Checking…"; const r = await api.checkUpdate();
    o.textContent = r.state === "current" ? `Up to date (v${r.version})` : r.state === "applied" ? `v${r.version} installed.`  : r.state === "installer" ? `v${r.version} needs the full installer` : r.state === "error" ? `Couldn't check: ${r.error}` : "Off"; });
  $$("[data-act=checkUpdate]", el).forEach((b) => { const orig = b.onclick; b.onclick = async () => { await orig(); const o = $("#updStatus");
    if (/installed/.test(o.textContent)) { o.insertAdjacentHTML("beforeend", ' <button class="btn primary" data-act="restartNow">Restart now</button>'); $("[data-act=restartNow]", o).onclick = () => api.restartApp(); } }; });
  $$("[data-act=obsTest]", el).forEach((b) => b.onclick = async () => { const o = $("#obsStatus"); o.textContent = "Connecting…"; const r = await api.obsStatus();
    o.innerHTML = r.ok ? `<span class="good">● Connected</span> · OBS ${esc(r.version)} · replay buffer ${r.replayBuffer ? "running" : "<span class='bad'>off</span> (it's started automatically on the first save)"}` : `<span class="bad">● ${esc(r.error)}</span>`; });
  $$("[data-act=obsSave]", el).forEach((b) => b.onclick = async () => { b.disabled = true; b.textContent = "Saving…"; const r = await api.obsSaveNow(); b.textContent = r.ok ? "Saved" : "Save clip now"; b.disabled = false; if (!r.ok) alertBar(r.error); r2Refresh(); });
  $$("[data-clipfile]", el).forEach((b) => b.onclick = async () => { const url = await api.clipUrl(b.dataset.clipfile); if (!url) return alertBar("That clip file isn't there anymore."); showVideo(url, b.dataset.title || "Clip"); });
  $$("[data-hlk]", el).forEach((b) => b.onclick = () => { ui.hlKind = b.dataset.hlk; ui._swap = true; render(); });
  $$("[data-hlp]", el).forEach((b) => b.onclick = () => { ui.hlPeriod = b.dataset.hlp; ui._swap = true; render(); });
  $$("[data-hlmore]", el).forEach((b) => b.onclick = () => { ui.hlMore[b.dataset.hlmore] = !ui.hlMore[b.dataset.hlmore]; const y = $("#content").scrollTop; render(); $("#content").scrollTop = y; });
  $$("[data-hlgame]", el).forEach((b) => b.onclick = () => { const gid = b.dataset.hlgame; const s = sessions(games).find((x) => x.games.some((y) => y.id === gid)); ui.opp = null; go("review", { session: s?.start, rGame: gid, rEvent: null }); });
  $$("[data-opp]", el).forEach((sel) => sel.onchange = () => { ui.opp = sel.value || null; ui.session = null; ui.rGame = null; ui.rEvent = null; ui.gameId = null; ui._swap = true; render(); });
  $$("[data-mu]", el).forEach((b) => b.onclick = () => { go("matchups", { mu: b.dataset.mu, _swap: view === "matchups" }); });
  $$("[data-hl]", el).forEach((b) => b.onclick = () => { const [gid, f] = b.dataset.hl.split("|"); const s = sessions(byOpp(games)).find((x) => x.games.some((y) => y.id === gid));
    go("review", { session: s?.start, rGame: gid, rEvent: `good|${f}` }); });
  $$("[data-evt]", el).forEach((b) => b.onclick = () => { ui.evOn[b.dataset.evt] = !ui.evOn[b.dataset.evt]; render(); });
  $$("[data-sess]", el).forEach((b) => b.onclick = () => { ui.session = b.dataset.sess; ui.rGame = null; ui.rEvent = null; const y = $(".snav", el)?.scrollTop; render(); const n = $(".snav"); if (n && y) n.scrollTop = y; });
  $$("[data-month]", el).forEach((d) => d.ontoggle = () => { (ui.openMonths ||= {})[d.dataset.month] = d.open; });
  // switching the metric only redraws the chart (Home and Progress), not the whole page
  $$("[data-prog]", el).forEach((b) => b.onclick = () => {
    ui.progMetric = b.dataset.prog; const box = $("#progChart", el); if (!box) return render();
    const m = metric(ui.progMetric), n = +(box.dataset.n || 8);
    box.innerHTML = progressBars(sessions(games).slice(-n).map((s) => ({ s, v: metricVals(aggSummaries(s.games))[m.key] })), m, !!box.dataset.compact);
    $$("[data-prog]", el).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    const t = $("#progTitle", el); if (t) t.textContent = m.name; slideSegs(el); });
  $$("[data-stock]", el).forEach((b) => b.onclick = async () => { ui.stock = b.dataset.stock === "all" ? "all" : +b.dataset.stock;
    const body = b.closest(".gdbody"); if (!body) return render(); if (ui.stock !== "all") await loadGame(ui.gameId).catch(() => {}); fillGame(body, true); });
  $$("[data-tab]", el).forEach((b) => b.onclick = () => { ui.tab = b.dataset.tab; ui.metric = null; render(); });
  $$("[data-metric]", el).forEach((b) => b.onclick = () => { ui.metric = b.dataset.metric; const card = b.closest(".sscard"), body = b.closest(".gdbody");
    if (!body) return render(); const g = games.find((x) => x.id === ui.gameId); const tmp = document.createElement("div"); tmp.innerHTML = gameTop(g, cache.get(ui.gameId));
    const nc = $(".sscard", tmp); if (card && nc) { card.replaceWith(nc); bind(nc); } });
  $$("details", el).forEach((d) => d.ontoggle = () => { ui.open[d.dataset.k] = d.open; });
  $$("[data-replay]", el).forEach((b) => b.onclick = () => api.openReplay(b.dataset.replay));
  $$("[data-act=import]", el).forEach((b) => b.onclick = () => { b.dataset.label ||= b.textContent; b.disabled = true; b.textContent = "Importing…"; api.import().catch(() => {}).finally(() => { b.disabled = false; b.textContent = b.dataset.label; }); });
  $$("[data-act=recordSession]", el).forEach((b) => b.onclick = async () => {
    const sess = sessions(games).find((s) => s.start === ui.session); if (!sess) return;
    const todo = [];
    for (const g of sess.games) if (!(await api.clipInfo({ gameId: g.id, frame: "full" })).has) todo.push(g);
    for (const g of todo) { clipState[`${g.id}_full`] ||= { state: "queued" }; api.renderClip({ gameId: g.id, frame: "full" }).then((r) => { if (!r.ok) clipState[`${g.id}_full`] = { state: "error", error: r.error }; }); }
    b.textContent = todo.length ? `Recording ${todo.length} match${todo.length === 1 ? "" : "es"}…` : "All matches recorded"; b.disabled = true; loadMatch();
  });
  $$("[data-act=openClips]", el).forEach((b) => b.onclick = () => api.openClips());
  $$("[data-act=clipCheck]", el).forEach((b) => b.onclick = () => renderClipCheck());
  if (view === "home" && cfg.game !== "rivals") loadHeroArt();
  $$("[data-hlgo]", el).forEach((b) => b.onclick = () => { const [gid, f] = b.dataset.hlgo.split("|"); const sess = sessions(games).find((x) => x.games.some((y) => y.id === gid));
    go("review", { session: sess?.start, rGame: gid, rEvent: `good|${f}` }); });
  if (view === "review" && cfg.game !== "rivals") { loadMatch(); markRecorded(); if (!ui._rScrolled) $(".rv-layout .grow.sel", el)?.scrollIntoView({ block: "nearest" }); ui._rScrolled = false; }
  if (view === "settings") renderClipCheck();
  $$("[data-act=addfolder]", el).forEach((b) => b.onclick = async () => { const f = await api.pickFolder(); if (f) { cfg = await api.setConfig({ importFolders: [...cfg.importFolders, f] }); render(); api.import({ folders: [f], sinceDays: 0 }); } });
  $$("[data-rmfolder]", el).forEach((b) => b.onclick = async () => { const l = [...cfg.importFolders]; l.splice(+b.dataset.rmfolder, 1); cfg = await api.setConfig({ importFolders: l }); render(); });
  // play every aid sound in turn (with its own sound file if you picked one), highlighting each row as it plays,
  // so you can balance them against Melee's audio; click again to stop
  $$("[data-r2icon]", el).forEach((b) => b.onclick = async () => { const r = await api.pickR2Icon(b.dataset.r2icon); if (r?.error) return alertBar?.(r.error); if (r) { R2ICONS = r; render(); } });
  $$("[data-r2iconclear]", el).forEach((b) => b.onclick = async () => { R2ICONS = (await api.clearR2Icon(b.dataset.r2iconclear)) || {}; render(); });
  $$("[data-msload]", el).forEach((b) => b.onclick = async () => { b.disabled = true; const st = $("#msStatus"); if (st) st.textContent = "Reading your ISO…";
    const r = await api.meleeSoundsLoad(); if (r?.error) { b.disabled = false; if ($("#msStatus")) $("#msStatus").innerHTML = `<span class="bad">${esc(r.error)}</span>`; return; } meleeSnds = r.list; render(); });
  $$("[data-msdefplay]", el).forEach((b) => b.onclick = () => playMelee(+b.dataset.msdefplay));
  $$("[data-mslen]", el).forEach((b) => b.onclick = () => { ui.msLen = b.dataset.mslen; render(); });
  $$("[data-msplay]", el).forEach((b) => b.onclick = () => { const i = +b.dataset.msplay; playMelee(i); if (meleeSel !== i) { meleeSel = i; render(); } });
  $$("[data-msuse]", el).forEach((b) => b.onclick = async () => { const key = $("#msSlot", el).value; const c = await api.useMeleeSound({ key, i: meleeSel }); if (!c) return;
    cfg = c; soundBufs.delete(key); await loadCustomSound(key); ui.msSlot = key; render(); const d = $("#msDone"); if (d) { d.textContent = `Now used for ${AID_SLOTS.find((x) => x[0] === key)?.[1]}`; } });
  $$("#msSlot", el).forEach((s) => { if (ui.msSlot) s.value = ui.msSlot; });
  $$("[data-playall]", el).forEach((b) => b.onclick = async () => {
    if (ui._playAll) { ui._playAll = false; return; }
    ui._playAll = true; b.textContent = "■ Stop";
    const list = $$("[data-test]", el).map((t) => ({ t, key: t.dataset.test, name: (t.closest("div")?.previousElementSibling?.childNodes[0]?.textContent || t.dataset.test).trim() }))
      .filter((x, n, a) => a.findIndex((y) => y.key === x.key) === n);
    for (const x of list) {
      if (!ui._playAll || !b.isConnected) break;
      const row = x.t.closest("div"); row?.classList.add("playing"); const now = $("#playallNow"); if (now) now.textContent = x.name;
      const k = SOUND_KEY[x.key]; if (k && (cfg.aidSounds || {})[k]) await loadCustomSound(k);
      playCue(x.key); await new Promise((r) => setTimeout(r, 900)); row?.classList.remove("playing");
    }
    ui._playAll = false; if (b.isConnected) b.textContent = "▶ Play all aid sounds"; const now = $("#playallNow"); if (now) now.textContent = "";
  });
  $$("[data-test]", el).forEach((b) => b.onclick = async () => { const k = SOUND_KEY[b.dataset.test]; if (k && (cfg.aidSounds || {})[k]) await loadCustomSound(k); playCue(b.dataset.test); });
  $$("[data-target]", el).forEach((i) => i.onchange = async () => { cfg = await api.setConfig({ targets: { [i.dataset.target]: +i.value } }); });
  $$("[data-set]", el).forEach((i) => {
    const ev = i.type === "range" ? "input" : "change";
    i["on" + ev] = async () => {
      const k = i.dataset.set; let v = i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value : i.value;
      if (k === "myPort") v = v ? +v : null;
      if (k === "clipsPerGame" || k === "clipsKeepDays" || k === "clipsIdleMin") v = +v;
      const patch = k.startsWith("callouts.") ? { callouts: { [k.split(".")[1]]: v } } : k.startsWith("scout.") ? { scout: { ...(cfg.scout || {}), [k.split(".")[1]]: v } } : { [k]: v };
      cfg = await api.setConfig(patch);
      if (k === "theme") applyGame();
      if (k === "artSource") { const o = $("#artStatus"); if (o) o.textContent = "Updated, Home will use it next time you open it."; }
      if (k === "uiScale" || k === "cueVolume") { const b = i.parentElement.querySelector("b"); if (b) b.textContent = Math.round(v * 100) + "%"; }
      if (k === "cueVolume") { clearTimeout(volTest); volTest = setTimeout(() => playCue("ding"), 120); }
    };
  });
}

// ------------------------------------------------------------------ audio (Web Audio, low latency)
let volTest = null;
// a sound picked from Melee's own bank shows as "Melee sound 13" instead of its file name
const sndLabel = (f) => { const m = /melee-sounds[\\/]main-(\d+)\.wav$/i.exec(f || ""); return m ? `Melee sound ${+m[1] + 1}` : String(f || "").split(/[\\/]/).pop(); };
// ---- Melee sound browser (Settings → Aids): sounds decoded from your ISO, preview and use for any aid
let meleeSnds = null, meleeSel = null; const meleeBufs = new Map();
const AID_SLOTS = [["ding", "Ding on a clean L-cancel"], ["ding_tech", "Ding on a tech"], ["ding_gent", "Ding on a Gentleman"], ["cue_lc", "When to press L"], ["cue_tech", "When to tech"],
  ["cue_gent2", "Gentleman rhythm"], ["lcancel_miss", "Missed L-cancel"], ["tech_miss", "Missed tech"], ["gent_miss", "Rapid jab instead of Gentleman"]];
async function playMelee(i) {
  try { actx ||= new AudioContext(); let buf = meleeBufs.get(i); // decodes on first use, then plays
    if (!buf) { const ab = await api.readMeleeSound(i); if (!ab) return; buf = await actx.decodeAudioData(ab); meleeBufs.set(i, buf); }
    const src = actx.createBufferSource(); src.buffer = buf; src.connect(aidBus()); src.start(); } catch {}
}
function meleeSoundsCard() {
  const l = meleeSnds; ui.msLen ||= "all";
  const shown = !l ? [] : l.filter((x) => ui.msLen === "all" || (ui.msLen === "short" ? x.dur < 0.25 : ui.msLen === "mid" ? x.dur >= 0.25 && x.dur < 0.8 : x.dur >= 0.8));
  const sel = l?.find((x) => x.i === meleeSel);
  return `<section class="card"><h2>Melee sounds</h2><div class="sub" style="margin:4px 0 12px">Use Melee's own sounds for any aid. They're read from your ISO on this PC; nothing is downloaded or shared.</div>
    ${!l ? `<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><button class="btn primary" data-msload>Load sounds from my ISO</button><span class="sub" id="msStatus"></span></div>` : `
      <div class="msbar"><div class="seg" role="tablist" aria-label="Length">${[["all", "All"], ["short", "Short"], ["mid", "Medium"], ["long", "Long"]].map(([k, t]) => `<button role="tab" class="${ui.msLen === k ? "on" : ""}" aria-selected="${ui.msLen === k}" data-mslen="${k}">${t}</button>`).join("")}</div>
        <span class="sub">${shown.length} of ${l.length} sounds · click one to hear it</span></div>
      <div class="msdef"><label class="switch"><input type="checkbox" data-set="meleeDefaults" ${cfg.meleeDefaults !== false ? "checked" : ""}> Use Melee sounds by default</label><span class="sub">207 for a clean L-cancel or tech · 121 for misses · any sound you pick for an aid comes first</span></div>
      <div class="msgrid" role="listbox" aria-label="Melee sounds">${shown.map((x) => `<button role="option" aria-selected="${x.i === meleeSel}" class="mstile ${x.i === meleeSel ? "sel" : ""} ${Object.values(MELEE_DEFAULTS).includes(x.i + 1) ? "def" : ""}" data-msplay="${x.i}" ${x.i + 1 === 207 ? 'title="Default for clean L-cancels and techs"' : x.i + 1 === 121 ? 'title="Default for misses"' : ""}><b>${x.i + 1}</b><span>${x.dur.toFixed(2)}s</span></button>`).join("")}</div>
      <div class="msuse">${sel ? `<span>Sound <b>${sel.i + 1}</b> <span class="sub">${sel.dur.toFixed(2)}s</span></span>
        <label class="sub" for="msSlot">Use for</label><select id="msSlot">${AID_SLOTS.map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select>
        <button class="btn primary" data-msuse>Use it</button><span class="sub" id="msDone" aria-live="polite"></span>` : `<span class="sub">Pick a sound above, then choose which aid it's for.</span>`}</div>`}</section>`;
}
document.addEventListener("click", (e) => { if (!e.target.closest?.(".info")) $$(".info.open").forEach((x) => x.classList.remove("open")); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".info.open").forEach((x) => x.classList.remove("open")); }); // dragging the aid volume plays a ding so you can hear the level
let actx = null;
// your own sound files (Settings → Aids), decoded once and cached; the built-in tones are the fallback
const SOUND_KEY = { ding: "ding", lcancel_hit: "ding", ding_tech: "ding_tech", cue_lc: "cue_lc", cue_tech: "cue_tech", lcancel_miss: "lcancel_miss", tech_miss: "tech_miss", ding_gent: "ding_gent", gent_miss: "gent_miss", cue_gent: "cue_gent", cue_gent2: "cue_gent2" };
// All aid sounds go through one output: a volume (up to 200%) and a limiter, so they can be loud enough to hear over
// Melee's music and hit sounds without crackling.
let aidOut = null;
function aidBus() {
  actx ||= new AudioContext();
  if (!aidOut) { const g = actx.createGain(), lim = actx.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    g.connect(lim).connect(actx.destination); aidOut = g; }
  aidOut.gain.value = Math.max(0, cfg.cueVolume ?? 1) * 2;
  return aidOut;
}
const soundBufs = new Map();
async function loadCustomSound(k) {
  const f = (cfg.aidSounds || {})[k]; if (!f) { soundBufs.delete(k); return null; }
  const hit = soundBufs.get(k); if (hit && hit.file === f) return hit.buf;
  try { actx ||= new AudioContext(); const ab = await api.readSound(k); if (!ab) return null; const buf = await actx.decodeAudioData(ab); soundBufs.set(k, { file: f, buf }); return buf; } catch { return null; }
}
function preloadSounds() { for (const k of Object.keys(cfg.aidSounds || {})) loadCustomSound(k); }
function playCue(name) {
  const k = SOUND_KEY[name]; const c = k && soundBufs.get(k);
  if (c && c.file === (cfg.aidSounds || {})[k]) {
    try { const src = actx.createBufferSource(); src.buffer = c.buf; src.connect(aidBus()); src.start(); return; } catch {}
  }
  if (k && (cfg.aidSounds || {})[k]) loadCustomSound(k); // first use: decode now, play the built-in this once
  // no sound of your own for this aid: use the Melee default (from your ISO) when there is one
  else if (k && meleeDefault(k) != null) { const buf = meleeBufs.get(meleeDefault(k));
    if (buf) { try { actx ||= new AudioContext(); const src = actx.createBufferSource(); src.buffer = buf; src.connect(aidBus()); src.start(); return; } catch {} }
    else warmMeleeDefaults(); } // not decoded yet: decode for next time, play the built-in this once
  playTone(name);
}
// Melee sounds used by default when your ISO can be read (numbers as shown in Settings → Aids → Melee sounds):
// 207 for a clean L-cancel or tech, 121 for every miss
const MELEE_DEFAULTS = { ding: 207, ding_tech: 207, lcancel_miss: 121, tech_miss: 121, gent_miss: 121 };
function meleeDefault(k) { const n = MELEE_DEFAULTS[k]; if (!n || cfg.meleeDefaults === false || !meleeSnds?.some((x) => x.i === n - 1)) return null; return n - 1; }
async function warmMeleeDefaults() { for (const n of new Set(Object.values(MELEE_DEFAULTS))) if (meleeSnds?.some((x) => x.i === n - 1) && !meleeBufs.has(n - 1)) {
  try { actx ||= new AudioContext(); const ab = await api.readMeleeSound(n - 1); if (ab) meleeBufs.set(n - 1, await actx.decodeAudioData(ab)); } catch {} } }
function playTone(name) {
  try {
    actx ||= new AudioContext();
    const out = aidBus(), t0 = actx.currentTime + 0.003, vol = 0.55;
    // bell-like tone: a few sine partials with a fast attack and exponential decay (original sound, not from the game)
    const bell = (f, dur, gain = 1, partials = [[1, 1], [2.76, 0.35], [5.4, 0.12]], at = t0) => {
      for (const [m, g] of partials) { const o = actx.createOscillator(), a = actx.createGain(); o.type = "sine"; o.frequency.value = f * m;
        a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(vol * gain * g, at + 0.004); a.gain.exponentialRampToValueAtTime(0.0001, at + dur * (m > 1 ? 0.5 : 1));
        o.connect(a).connect(out); o.start(at); o.stop(at + dur + 0.02); } };
    const square = (segs) => { let t = t0; for (const [f, d] of segs) { if (f) { const o = actx.createOscillator(), g = actx.createGain(); o.type = "square"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.setValueAtTime(vol, t + d - 0.006); g.gain.linearRampToValueAtTime(0, t + d);
        o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.01); } t += d; } };
    switch (name) {
      // bright two-step chimes with extra upper partials, so they cut through music and hit sounds
      case "ding": case "lcancel_hit": bell(1760, 0.42, 1, [[1, 1], [2, 0.4], [3, 0.18], [5.4, 0.1]]); bell(2637, 0.34, 0.75, [[1, 1], [2, 0.3]], t0 + 0.05); break;
      case "ding_tech": bell(1319, 0.44, 1, [[1, 1], [2, 0.4], [3, 0.18], [5.4, 0.1]]); bell(1976, 0.34, 0.75, [[1, 1], [2, 0.3]], t0 + 0.05); break;
      // Gentleman: three quick rising notes, one per hit of the jab string
      case "ding_gent": bell(1047, 0.2, 0.85, [[1, 1], [2, 0.35]]); bell(1319, 0.2, 0.85, [[1, 1], [2, 0.35]], t0 + 0.065); bell(1568, 0.45, 1, [[1, 1], [2, 0.4], [3, 0.15]], t0 + 0.13); break;
      // Gentleman rhythm: a woody tick for the 2nd A, a higher one for the 3rd
      case "cue_gent": bell(1175, 0.07, 0.9, [[1, 1], [2.4, 0.3]]); break;
      case "cue_gent2": bell(1760, 0.08, 0.95, [[1, 1], [2.4, 0.3]]); break;
      case "gent_miss": square([[392, 0.06], [0, 0.02], [262, 0.06], [0, 0.02], [196, 0.12]]); break;
      case "cue_lc": bell(2349, 0.07, 0.55, [[1, 1], [2, 0.2]]); break;   // short soft tick: "press now"
      case "cue_tech": bell(1568, 0.08, 0.55, [[1, 1], [2, 0.2]]); break;
      case "lcancel_miss": square([[170, 0.09]]); break;
      case "tech_miss": square([[520, 0.07], [0, 0.025], [350, 0.11]]); break;
    }
  } catch {}
}
function say(text) { try { const u = new SpeechSynthesisUtterance(text); u.rate = 1.15; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} }

// ------------------------------------------------------------------ live events
api.on("cue", playCue);
// ---------- live update notice
let liveGame = false;
let toastTimer = null;
function showUpdate(u) {
  const t = $("#updToast"); clearTimeout(toastTimer);
  if (!u) { t.hidden = true; return; }
  t.hidden = false; t.className = "toast " + u.state;
  const act = $(".toast-act", t); act.hidden = u.state !== "ready";
  const notes = (u.notes || []).slice(0, 5);
  $("#updNotes").innerHTML = u.state === "applying" ? "" : notes.map((n) => `<li>${esc(n)}</li>`).join("");
  if (u.state === "applying") { $("#updTitle").textContent = "Installing update…"; $("#updBody").textContent = "New files are arriving. This only takes a moment."; }
  else if (u.state === "ready") {
    $("#updTitle").textContent = `Update ready · v${u.version}`;
    $("#updBody").textContent = liveGame ? "Finish your game first. Restarting takes about a second." : "Restart to start using it. Takes about a second.";
    $("#updRestart").disabled = liveGame;
  } else if (u.state === "done") {
    $("#updTitle").textContent = `Updated to v${u.to}`; $("#updBody").textContent = notes.length ? "What's new:" : "You're on the latest version.";
    toastTimer = setTimeout(() => { t.hidden = true; }, 9000);
  }
}
api.on("update", showUpdate);
$("#updRestart").onclick = () => api.restartApp();
$("#updLater").onclick = () => { $("#updToast").hidden = true; };
$("#updClose").onclick = () => { $("#updToast").hidden = true; };
// ---------------------------------------------------------------- opponent scouting at game start
// ---- opponent notes: one note per connect code, editable from the scouting pop-up, the game drawer and Matchups → Players
const noteBox = (code, name) => `<div class="pnotebox"><label class="eyebrow" for="pn-${esc(code)}">Your notes on ${esc(name || code)}</label>
  <textarea id="pn-${esc(code)}" class="oppnote" data-pnote="${esc(code)}" rows="2" placeholder="e.g. rolls in a lot, ledgedashes every time, shields after landing">${esc((cfg.playerNotes || {})[code] || "")}</textarea>
  <span class="pnsaved sub" aria-live="polite"></span></div>`;
function bindNotes(root) {
  $$("[data-pnote]", root).forEach((t) => { if (t._nb) return; t._nb = true; let tm = null; // a property, so soft redraws can't strip it
    t.addEventListener("input", () => { clearTimeout(tm); const tag = t.parentElement?.querySelector(".pnsaved"); if (tag) tag.textContent = "";
      tm = setTimeout(async () => { cfg = await api.setConfig({ playerNotes: { ...(cfg.playerNotes || {}), [t.dataset.pnote]: t.value } });
        $$(`[data-pnote="${CSS.escape(t.dataset.pnote)}"]`).forEach((o) => { if (o !== t && o !== document.activeElement) o.value = t.value; });
        if (tag) { tag.textContent = "Saved"; setTimeout(() => (tag.textContent = ""), 1500); } }, 500); }); });
}
function scoutFor(meta) {
  if (!meta || meta.vsCpu || !meta.oppCode) return null;
  const l = games.filter((g) => g.oppCode === meta.oppCode); if (!l.length) return { first: true, meta };
  const done = l.filter((g) => g.complete !== false), r = record(done);
  const vsChar = done.filter((g) => g.oppChar === meta.oppChar), rc = record(vsChar);
  const { reads } = oppReads(l);
  return { meta, n: l.length, r, rc, last: l[0].startedAt, reads, note: (cfg.playerNotes || {})[meta.oppCode] || "" };
}
function showScout(sc) {
  $("#scout")?.remove(); if (!sc) return;
  const m = sc.meta, name = m.oppName || m.oppCode;
  const el = document.createElement("aside"); el.id = "scout"; el.className = "scout"; el.setAttribute("aria-live", "polite");
  el.innerHTML = sc.first ? `<div class="card-head">${chip(m.oppChar, 30, m.oppColor)}<div><div class="eyebrow">Scouting</div><b>First game vs ${esc(name)}</b></div><button class="toast-x end" aria-label="Close">×</button></div>
      <div class="sub" style="margin-top:6px">${esc(m.oppCode)} · ${esc(m.oppChar)}. Melee Coach starts learning their habits this game.</div>${noteBox(m.oppCode, name)}`
    : `<div class="card-head">${chip(m.oppChar, 30, m.oppColor)}<div style="min-width:0"><div class="eyebrow">Scouting · ${sc.n} game${sc.n === 1 ? "" : "s"} before</div><b>vs ${esc(name)}</b> <span class="sub">${esc(m.oppCode)}</span></div><button class="toast-x end" aria-label="Close">×</button></div>
      <div class="scout-rec"><div><b style="color:${sc.r.w >= sc.r.l ? "var(--teal)" : "var(--red)"}">${sc.r.w}–${sc.r.l}</b><span class="sub">overall</span></div>
        ${sc.rc.w + sc.rc.l && sc.rc.w + sc.rc.l !== sc.r.w + sc.r.l ? `<div><b>${sc.rc.w}–${sc.rc.l}</b><span class="sub">vs their ${esc(m.oppChar)}</span></div>` : ""}<div><b>${esc(day(sc.last))}</b><span class="sub">last played</span></div></div>
      ${sc.reads.length ? `<ul class="tips mine">${sc.reads.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<div class="sub" style="margin-top:8px">Not enough games for reads yet.</div>`}
      ${noteBox(m.oppCode, name)}`;
  $(".toast-x", el).onclick = () => el.remove(); document.body.appendChild(el); bindNotes(el);
}
function scoutNotify(sc) {
  if (!sc || sc.first) return;
  try { new Notification(`vs ${sc.meta.oppName || sc.meta.oppCode} · ${sc.r.w}–${sc.r.l}`, { body: [sc.reads[0], sc.note && `Notes: ${sc.note}`].filter(Boolean).join("\n") || `${sc.n} games before`, silent: true }); } catch {}
}
api.on("gameStart", (meta) => {
  if (cfg.game !== "rivals") { const sc0 = scoutFor(meta); pushMini({ scout: sc0 ? (sc0.first ? { first: true, name: meta.oppName || meta.oppCode, note: (cfg.playerNotes || {})[meta.oppCode] || "" } : { name: meta.oppName || meta.oppCode, w: sc0.r.w, l: sc0.r.l, read: sc0.reads[0] || "", note: sc0.note || "" }) : null }); }
  if (cfg.game !== "rivals" && cfg.scout?.on !== false) { const sc = scoutFor(meta); showScout(sc);
    if (cfg.scout?.notify !== false) scoutNotify(sc);
    if (cfg.scout?.voice && sc && !sc.first) setTimeout(() => say(`${sc.r.w} and ${sc.r.l} against them.${sc.reads[0] ? " " + sc.reads[0].split(".")[0] + "." : ""}`), 2500); }
});
api.on("gameStart", () => { liveGame = true;
  if (cfg.focus && cfg.focusVoice !== false && cfg.game !== "rivals") setTimeout(() => say(`Focus: ${metric(cfg.focus.key).name.toLowerCase()}`), 1200); });
api.on("gameEnd", () => { liveGame = false; setTimeout(() => $("#scout")?.remove(), 15000); api.pendingUpdate().then((u) => u && showUpdate({ state: "ready", ...u })); });
api.pendingUpdate().then((u) => u && showUpdate({ state: "ready", ...u }));
(window.__justUpdated = api.justUpdated()).then((u) => { $(".ver") && ($(".ver").textContent = "v" + u.to); if (u.from) showUpdate({ state: "done", ...u }); });
api.on("clip", (ev) => {
  if (ev.type === "fastOff") return; // the renderer already fell back to normal speed
  if (ev.type === "ffmpeg") { const box = $("#sbImport"); box.hidden = false; $("#sbImportText").textContent = ev.state === "downloading" ? "Downloading video tools (one time, ~30 MB)" : "Recording matches"; $("#sbCount").textContent = ""; return; }
  const prev = clipState[ev.key];
  if (ev.type === "queued") clipState[ev.key] ||= { state: "queued" };
  else if (ev.type === "start") clipState[ev.key] = { state: "rendering", pct: 0 };
  else if (ev.type === "progress") clipState[ev.key] = { state: ev.stage === "encoding" ? "encoding" : "rendering", pct: ev.pct };
  else if (ev.type === "paused") clipState[ev.key] = { state: "paused" };
  else if (ev.type === "done") delete clipState[ev.key];
  else if (ev.type === "error") clipState[ev.key] = { state: "error", error: ev.error };
  // status bar
  const box = $("#sbImport"), cs = clipState[ev.key];
  if (cs && cs.state !== "error") { box.hidden = false; box.classList.remove("fade");
    $("#sbImportText").textContent = cs.state === "paused" ? "Recording paused while you play" : cs.state === "encoding" ? "Saving match video" : "Recording match";
    $("#sbFill").style.width = `${cs.state === "encoding" ? 100 : cs.pct || 0}%`;
    $("#sbCount").textContent = ev.pending ? `${ev.pending} more queued` : cs.pct != null && cs.state === "rendering" ? `${cs.pct}%` : ""; }
  if ((ev.type === "done" || ev.type === "error") && !ev.pending) { $("#sbImportText").textContent = ev.type === "done" ? "Match recorded" : "Recording failed"; $("#sbCount").textContent = ""; $("#sbFill").style.width = "100%"; setTimeout(() => { box.hidden = true; }, 3000); }
  // refresh the review panel when the clip it's waiting for changes (never interrupt a playing video)
  const box2 = $("#clipBox");
  if (view === "review" && box2) {
    const gid = box2.dataset.gid, g = cache.get(gid);
    const sel = g && ui.rEvent ? gameEvents(g).find((e) => evKey(e) === ui.rEvent) : null;
    const waitingFor = [`${gid}_full`, sel ? `${gid}_${sel.frame}` : null];
    if (waitingFor.includes(ev.key) && !(player && (player.key === ev.key || player.key === `${gid}_full`))) {
      if (ev.type === "progress" && prev?.state === cs?.state) { const bar = $(".rbar span", box2), t = $(".viewer-ph div div div", box2); if (bar) bar.style.width = (cs.state === "encoding" ? 100 : cs.pct) + "%"; if (t && cs.state === "rendering") t.textContent = t.textContent.replace(/\d+%$/, cs.pct + "%"); }
      else loadMatch();
    }
  }
  if (ev.type === "done" && view === "review") markRecorded();
});
api.on("say", say);
api.on("config", async (c) => { const was = cfg.game; cfg = c;
  if ((c.game || "melee") !== (was || "melee")) { if (c.game === "rivals" && !r2) r2 = await api.r2Data(); applyGame(); render(); } });
api.on("status", (s) => { setTimeout(updateStatusBar); const changed = s.connected !== status.connected || s.inGame !== status.inGame; status = s; if (!s.inGame) liveSnap = null; if (changed && view !== "games") render(); else if (changed) updateLive(); });
api.on("live", (snap) => { const first = !liveSnap; liveSnap = snap; if (first && view !== "games") render(); else updateLive(); });
api.on("gameEnd", async () => { liveSnap = null; cache.clear(); await refresh(); });
api.on("transfer", (p) => { const st = $("#xferStatus"); if (st && p.total) st.textContent = `${p.kind === "export" ? "Exporting" : "Importing"} replays… ${p.done} of ${p.total}`; });
api.on("games", async () => { cache.clear(); await refresh(); pushMini(); });
// Status bar: connection on the left, import progress in the middle, game count on the right.
// Only text and widths change, so nothing flashes while numbers update.
let sbFadeTimer = null;
api.on("import", (p) => {
  const box = $("#sbImport"), fill = $("#sbFill"), count = $("#sbCount"), text = $("#sbImportText");
  clearTimeout(sbFadeTimer);
  if (p.done === true) {
    box.hidden = false; box.classList.remove("fade"); // show the result even when there was nothing to import
    text.textContent = p.label || (p.added ? `Imported ${p.added} new game${p.added > 1 ? "s" : ""}` : `Replays up to date${p.checked ? ` · ${p.checked.toLocaleString()} checked` : ""}`);
    fill.style.width = "100%"; count.textContent = "";
    $$("[data-act=import]").forEach((b) => { b.disabled = false; b.textContent = b.dataset.label || b.textContent; });
    sbFadeTimer = setTimeout(() => { box.classList.add("fade"); sbFadeTimer = setTimeout(() => { box.hidden = true; box.classList.remove("fade"); }, 400); }, 2500);
    return;
  }
  if (!p.total) return;
  box.hidden = false; box.classList.remove("fade");
  text.textContent = p.label || "Importing replays";
  fill.style.width = `${Math.round((100 * p.done) / p.total)}%`;
  count.textContent = `${p.done.toLocaleString()} / ${p.total.toLocaleString()}`;
});
function updateStatusBar() {
  const c = $("#sbConn"); c.classList.toggle("on", !!status.connected);
  $("#sbConnText").textContent = status.connected ? (status.inGame ? "Live — coaching this game" : "Connected to Melee") : "Waiting for game";
  $("#sbGames").textContent = games.length ? `${games.length.toLocaleString()} games` : "";
  if (cfg.game === "rivals") applyGame();
}
function updateLive() { const el = $(".live"); if (el && liveSnap) el.outerHTML = liveStrip(); else if (!el && liveSnap && view !== "games") render(); }

function showReport() {
  const m = document.createElement("div"); m.className = "vmodal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-label", "Report a problem");
  m.innerHTML = `<div class="vbox rbox"><div class="card-head"><b style="font-size:16px">Report a problem</b><button class="toast-x end" aria-label="Close">×</button></div>
    <label class="sub" for="rnote" style="display:block;margin:12px 0 6px">What happened, and what were you doing right before? Steps to make it happen again help a lot.</label>
    <textarea id="rnote" rows="6" placeholder="e.g. I clicked Record full match on my last game and it got stuck at 40%"></textarea>
    <label class="switch" style="margin-top:10px"><input type="checkbox" id="rlogs" checked> Include the app's logs and settings (passwords and your notes are left out)</label>
    <div class="sub rres" style="margin-top:10px"></div>
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px"><button class="btn" data-x>Cancel</button><button class="btn primary" data-save>Save report</button></div></div>`;
  const close = () => { m.remove(); document.removeEventListener("keydown", onKey); }; const onKey = (e) => { if (e.key === "Escape") close(); };
  $(".toast-x", m).onclick = close; $("[data-x]", m).onclick = close; document.addEventListener("keydown", onKey);
  $("[data-save]", m).onclick = async () => { const b = $("[data-save]", m); b.disabled = true; b.textContent = "Saving…";
    try { const f = await api.saveReport({ note: $("#rnote", m).value.trim(), logs: $("#rlogs", m).checked });
      $(".rres", m).innerHTML = `<span class="good">Saved</span> to your Downloads folder as <b>${esc(f.split(/[\\/]/).pop())}</b> (it's open in File Explorer). Send that file to whoever shared Melee Coach with you, or attach it to a GitHub issue.`;
      b.textContent = "Saved"; $("[data-x]", m).textContent = "Close"; } catch (e) { $(".rres", m).innerHTML = `<span class="bad">Couldn't save the report: ${esc(e.message)}</span>`; b.disabled = false; b.textContent = "Save report"; } };
  document.body.appendChild(m); setTimeout(() => $("#rnote", m).focus(), 50);
}
// ---------------------------------------------------------------- compact view data
function pushMini(extra = {}) {
  const d = { game: cfg.game || "melee", ...extra };
  if (d.game === "rivals" && r2?.games) { const today = new Date().toDateString(); const l = r2.games.filter((g) => new Date(g.startedAt).toDateString() === today);
    const st = l.filter((g) => g.stats), lg = l[0];
    d.r2 = { n: l.length, w: l.filter((g) => g.result === "win").length, l: l.filter((g) => g.result === "loss").length, st: st.length, kos: st.reduce((a, g) => a + g.stats.kos, 0), deaths: st.reduce((a, g) => a + g.stats.deaths, 0), dealt: st.reduce((a, g) => a + g.stats.dmgDealt, 0),
      last: lg ? `${lg.result === "win" ? "won" : lg.result === "loss" ? "lost" : "left early"} vs ${lg.opp?.name || "–"}${lg.stats ? ` · ${lg.stats.kos} KO, ${lg.stats.deaths} deaths` : ""}` : "" }; }
  else if (games.length) { const ss = sessions(games), last = ss[ss.length - 1]; const r = record(last.games.filter((g) => g.complete !== false)); const v = metricVals(aggSummaries(last.games));
    d.session = { n: last.games.length, w: r.w, l: r.l, lc: v.lc == null ? null : Math.round(v.lc), tech: v.tech == null ? null : Math.round(v.tech) };
    if (cfg.focus) d.focus = metric(cfg.focus.key).name; }
  d.drill = drillMini();
  api.miniPush(d);
}
$("#miniBtn").onclick = () => api.miniToggle();
api.on("miniState", (on) => { $("#miniBtn").classList.toggle("on", !!on); $("#miniBtn").setAttribute("aria-pressed", String(!!on)); if (on) pushMini(); });
function showWelcome() {
  const m = document.createElement("div"); m.className = "vmodal welcome"; m.setAttribute("role", "dialog"); m.setAttribute("aria-label", "Welcome to Melee Coach");
  m.innerHTML = `<div class="vbox wbox"><svg width="64" height="64" viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" rx="44" fill="#0d1240"/><polygon points="68,26 132,26 176,70 176,130 132,174 68,174 24,130 24,70" fill="#3a2d00" stroke="#f5c400" stroke-width="12" stroke-linejoin="round"/><circle cx="100" cy="101" r="48" fill="#c99a00"/><circle cx="100" cy="97" r="46" fill="#f5c400"/><path d="M121.21 78.79 A30 30 0 1 0 121.21 121.21" fill="none" stroke="#b58a00" stroke-width="11" stroke-linecap="round"/><path d="M111.31 88.69 A16 16 0 1 0 111.31 111.31" fill="none" stroke="#b58a00" stroke-width="7" stroke-linecap="round"/></svg>
    <h1>Welcome to Melee Coach</h1><div class="sub">Which game do you play? You can switch anytime from the top bar.</div>
    <div class="wpick"><button class="wgame melee" data-wgame="melee"><b>Melee</b><span>Slippi or Melee Unlocked: live L-cancel and tech coaching, clips, matchups</span></button>
      <button class="wgame rivals" data-wgame="rivals"><b>Rivals of Aether II</b><span>Your stats, game history, matchups and OBS clips</span></button></div></div>`;
  document.body.appendChild(m);
  $$("[data-wgame]", m).forEach((b) => b.onclick = async () => { const g = b.dataset.wgame; cfg = await api.setConfig({ onboarded: true, game: g });
    if (g === "rivals" && !r2) r2 = await api.r2Data(); m.remove(); applyGame(); view = "home"; $$(".rail button").forEach((x) => x.classList.toggle("on", x.dataset.view === view)); render(); });
}
(async () => { cfg = await api.config(); preloadSounds(); try { ICONS = (await api.stockIcons()) || {}; } catch {} try { R2ICONS = (await api.r2Icons()) || {}; } catch {} try { meleeSnds = await api.meleeSounds(); if (!meleeSnds && cfg.meleeDefaults !== false) { const r = await api.meleeSoundsLoad(); if (r?.list) meleeSnds = r.list; } warmMeleeDefaults(); } catch {} api.clipCheck().then((c) => { ui.clipOk = !!c?.ok; if (view === "home") render(); }).catch(() => {}); status = await api.status(); if (cfg.game === "rivals") r2 = await api.r2Data(); await refresh(); if (await ensureFocus()) render();
  Intro.finish({ first: !cfg.onboarded }); })();
// failsafe: never leave the intro covering the app if something above went wrong
setTimeout(() => { const i = $("#intro"); if (i && !i.classList.contains("guide")) { i.remove(); document.body.classList.remove("intro-on"); document.body.classList.add("intro-done"); } }, 15000);
api.on("r2", async () => { await r2Refresh(); pushMini(); });
api.on("obs", (r) => { if (!r.ok) alertBar("OBS clip: " + r.error); });
function alertBar(msg) { const box = $("#sbImport"); box.hidden = false; $("#sbImportText").textContent = msg; $("#sbCount").textContent = ""; $("#sbFill").style.width = "0"; setTimeout(() => { box.hidden = true; }, 6000); }
function showVideo(url, title) {
  const m = document.createElement("div"); m.className = "vmodal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-label", title);
  m.innerHTML = `<div class="vbox"><div class="card-head"><b>${esc(title)}</b><button class="toast-x end" aria-label="Close">×</button></div><video src="${url}" controls autoplay></video></div>`;
  const close = () => { m.remove(); document.removeEventListener("keydown", onKey); }; const onKey = (e) => { if (e.key === "Escape") close(); };
  m.onclick = (e) => { if (e.target === m) close(); }; $(".toast-x", m).onclick = close; document.addEventListener("keydown", onKey); document.body.appendChild(m);
}
api.on("recap", () => { if (view === "home") render(); });
api.on("goto", (p) => { if (p?.view) go(p.view); });
// switching games: a diagonal wipe in the new game's colors; the new look swaps in while the screen is covered
$$(".gswitch button").forEach((b) => b.onclick = async () => {
  if ((cfg.game || "melee") === b.dataset.game || document.body.classList.contains("switching")) return;
  const to = b.dataset.game; const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || cfg.theme === "classic";
  const swap = async () => { cfg = await api.setConfig({ game: to }); if (cfg.game === "rivals" && !r2) r2 = await api.r2Data(); pushMini();
    $$(".rail button").forEach((x) => x.classList.toggle("on", x.dataset.view === view)); render(); $("#content").scrollTop = 0; };
  if (reduce) return swap();
  const w = document.createElement("div"); w.className = `gwipe to-${to}`; w.innerHTML = `<i></i><i></i><i></i>`;
  document.body.appendChild(w); document.body.classList.add("switching");
  await new Promise((r) => setTimeout(r, 330)); await swap();
  w.classList.add("out"); setTimeout(() => { w.remove(); document.body.classList.remove("switching"); }, 420);
});
