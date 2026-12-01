// Rivals of Aether II screens (light mode): history from replay headers, results and per-game
// numbers from the game's own stats save, and per-character totals.
let r2 = null;
const R2COL = { Zetterburn: "#e8643a", Forsburn: "#8a8f6a", Etalus: "#9fd3f0", Olympia: "#e58fc4", "La Reina": "#e6c04a", Loxodont: "#7aa36b",
  Galvan: "#6fb7d8", Clairen: "#d6556e", Wrastor: "#7ec7e8", Kragg: "#a8865a", Ranno: "#5fc28a", Orcane: "#5b8def", Maypul: "#6cc26a",
  Absa: "#b9a7e8", Fleet: "#f2c76a", "Captain Falcon": "#e85d3a", Fox: "#d8a24a", Marth: "#6c74d9", Sheik: "#8aa6c8", Ganondorf: "#8a6aa8",
  Wolf: "#9aa0b4", "Zero Suit Samus": "#5ea0e8" };
const r2chip = (c, size = 30) => `<span class="chip" style="width:${size}px;height:${size}px;background:${R2COL[c?.name] || "#8b8d96"}">${esc(initials(c?.name || "?"))}</span>`;
const r2name = (c) => `${esc(c?.name || "?")}${c?.mod ? ' <span class="wsb" title="Steam Workshop character">WS</span>' : ""}`;
const secs = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const r2sum = (x) => (x ? (x.ONLINE || 0) + (x.LOCAL || 0) : 0);
function r2charName(key) {
  const m = /^(\d+)_Char_(\w+)$/.exec(key);
  const code = m ? m[2] : key; const mod = !!m;
  const BASE = { Zet: "Zetterburn", For: "Forsburn", Eta: "Etalus", Oly: "Olympia", Lar: "La Reina", Lox: "Loxodont", Gal: "Galvan", Cla: "Clairen",
    Wra: "Wrastor", Kra: "Kragg", Ran: "Ranno", Orc: "Orcane", May: "Maypul", Abs: "Absa", Fle: "Fleet" };
  const MODS = { Cap: "Captain Falcon", Gan: "Ganondorf", Wol: "Wolf", ZSS: "Zero Suit Samus", Fox: "Fox", Marth: "Marth", Sheik: "Sheik" };
  return { key, code, mod, name: (mod ? MODS[code] : BASE[code]) || MODS[code] || BASE[code] || code };
}
async function r2Refresh() { r2 = await api.r2Data(); if (cfg.game === "rivals") render(); }

// per character rows from the stats save (your main tag)
function r2CharRows() {
  const s = r2?.stats; if (!s) return [];
  const keys = new Set([...Object.keys(s.Wins || {}), ...Object.keys(s.Losses || {})]);
  return [...keys].map((k) => {
    const g = (st) => r2sum(s[st]?.[k]);
    const w = g("Wins"), l = g("Losses"), m = w + l;
    return { c: r2charName(k), w, l, m, wr: pct(w, m), ko: g("KOs"), de: g("Deaths"), sd: g("Falls"), dd: g("DamageDealt"), dt: g("DamageTaken"),
      pa: g("ParryAttempts"), ps: g("ParrySuccesses"), ga: g("GrabAttempts"), gs: g("GrabSuccesses"), hrs: g("PlaytimeInFrames") / 60 / 3600 };
  }).filter((r) => r.m > 0).reduce((acc, r) => { // different Workshop versions of the same character → one row
    const x = acc.find((y) => y.c.name === r.c.name);
    if (!x) acc.push({ ...r, versions: 1 });
    else { for (const k of ["w", "l", "m", "ko", "de", "sd", "dd", "dt", "pa", "ps", "ga", "gs", "hrs"]) x[k] += r[k]; x.wr = pct(x.w, x.m); x.versions++; }
    return acc;
  }, []).map((r) => (r.c.name === "Random" ? { ...r, c: { ...r.c, name: "Random pick" } } : r)).sort((a, b) => b.m - a.m);
}
function r2Totals(rows) {
  const t = rows.reduce((a, r) => { for (const k of ["w", "l", "m", "ko", "de", "sd", "dd", "dt", "pa", "ps", "ga", "gs"]) a[k] = (a[k] || 0) + r[k]; return a; }, {});
  return t;
}
const ratio = (a, b) => (b ? +(a / b).toFixed(2) : null);

function renderR2Home() {
  if (!r2) return `<div class="page"><div class="card empty">Loading Rivals 2…</div></div>`;
  if (!r2.available) return `<div class="page"><div class="card empty"><h2 style="color:var(--text);margin-bottom:6px">Rivals of Aether II not found</h2>
    Melee Coach looks for the game's data in <code>${esc(r2.root)}</code>. Launch Rivals 2 once and it will show up here.</div></div>`;
  const rows = r2CharRows(), t = r2Totals(rows);
  const recent = r2.games.slice(0, 8);
  const tile = (label, v, sub, tone) => `<div class="stat"><span>${label}</span><b style="color:${tone || "var(--text)"}">${v}</b><span class="sub">${sub}</span></div>`;
  return `<div class="page">${r2Hero(rows, t)}<div id="r2Recap"></div>
    <section class="card"><div class="card-head"><h2>All time</h2><span class="sub">from the game's own stats, which count leaving a game as a loss; game-by-game records here leave those out</span></div>
      <div class="mustats">
        ${tile("Record", `${t.w || 0}–${t.l || 0}`, `${fmt(pct(t.w, t.m), "%")} wins`, pct(t.w, t.m) >= 50 ? "var(--teal)" : "var(--red)")}
        ${tile("KOs per death", fmt(ratio(t.ko, t.de)), `${t.ko || 0} KOs · ${t.de || 0} deaths`)}
        ${tile("Damage per match", fmt(t.m ? Math.round(t.dd / t.m) : null, "%"), `takes ${fmt(t.m ? Math.round(t.dt / t.m) : null, "%")}`)}
        ${tile("Parry success", fmt(pct(t.ps, t.pa), "%"), `${t.ps || 0} of ${t.pa || 0}`)}
        ${tile("Grab success", fmt(pct(t.gs, t.ga), "%"), `${t.gs || 0} of ${t.ga || 0}`)}
        ${tile("Self-destructs", fmt(t.m ? +(t.sd / t.m).toFixed(2) : null), "per match")}
      </div></section>
    <section class="card"><div class="card-head"><h2>Your characters</h2><span class="sub">sorted by matches played</span></div>
      <div class="r2table" role="table">
        <div class="r2row head" role="row"><span>Character</span><span>Record</span><span>Win %</span><span>KO / death</span><span>Damage dealt / taken</span><span>Parry</span><span>Grab</span><span>Hours</span></div>
        ${rows.map((r) => `<div class="r2row" role="row"><span class="nm">${r2chip(r.c, 24)}<span>${r2name(r.c)}${r.versions > 1 ? ` <span class="sub">${r.versions} mods</span>` : ""}</span></span><span>${r.w}–${r.l}</span>
          <span style="color:${r.wr >= 50 ? "var(--teal)" : "var(--red)"}">${fmt(r.wr, "%")}</span><span>${fmt(ratio(r.ko, r.de))}</span>
          <span>${Math.round(r.dd / r.m)}% / ${Math.round(r.dt / r.m)}%</span><span>${fmt(pct(r.ps, r.pa), "%")}</span><span>${fmt(pct(r.gs, r.ga), "%")}</span><span>${r.hrs.toFixed(1)}</span></div>`).join("")}
      </div></section>
    <section class="card"><div class="card-head"><h2>Recent games</h2><button class="linkbtn end" data-go="games">All games →</button></div>
      ${recent.length ? `<div class="wlist">${recent.map(r2GameRow).join("")}</div>` : `<div class="sub" style="margin-top:8px">No replays yet.</div>`}</section>
    <section class="card note"><b>What's tracked for Rivals 2 so far</b>
      <p class="sub" style="margin:6px 0 0;line-height:1.55">Results, KOs, damage, parries and grabs come from the game's own stats, matched to each new game as it ends. Games from before Melee Coach was running show characters, stage and length only. Hitfalls, wavedashes, combos and live cues need the replay's frame data, which isn't decoded yet.</p></section>
  </div>`;
}
// ---------------------------------------------------------------- home hero
function r2Hero(rows, t) {
  const main = rows.find((r) => r.c.name !== "Random pick") || rows[0];
  const latest = r2.games[0]; const best = r2Highlights().slice(0, 3);
  const name = main?.c.name || "Your main";
  return `<section class="hero r2hero" id="r2Hero">
    <div class="hero-art" id="r2Art" data-key="r2:${esc(name)}"><div class="hero-ph">${esc(initials(name))}</div></div>
    <div class="hero-main">
      <div class="hero-top"><div><div class="eyebrow">Rivals of Aether II</div><h1>${esc(r2.tag || "Player")}</h1>
        <div class="sub">${esc(name)} main · ${r2.games.length} games tracked · ${t.m || 0} matches in the game's stats</div></div>
        <div class="hero-act">${cfg.obs?.enabled ? `<button class="btn" data-act="obsSave" title="Save OBS's replay buffer now and attach it to your latest game">Save clip now</button>` : `<button class="btn" data-go="settings">Set up OBS clips</button>`}</div></div>
      <div class="hero-grid">
        <div class="stat hero-rec"><label>Record as ${esc(name)}</label><b>${main ? `${main.w}–${main.l}` : "–"}</b><span>${main ? `${fmt(main.wr, "%")} wins · ${main.hrs.toFixed(1)} h played` : ""}</span></div>
        ${latest ? `<div class="hero-card"><div class="eyebrow">Latest game</div>
          <div class="hl-row">${r2chip(latest.opp, 34)}<div style="min-width:0"><b>vs ${latest.opp ? esc(latest.opp.name) : "–"}</b> ${latest.result === "win" ? `<span class="res w">W</span>` : latest.result === "loss" ? `<span class="res l">L</span>` : ""}
            <div class="sub">${esc(latest.stage)} · ${secs(latest.durationSec)} · ${when(latest.startedAt)}</div></div></div>
          ${latest.stats ? `<div class="gmini"><span>${latest.stats.kos} KO</span><span>${latest.stats.deaths} deaths</span><span>${Math.round(latest.stats.dmgDealt)}% dealt</span></div>` : ""}
          ${latest.clip ? `<button class="btn" data-clipfile="${esc(latest.clip)}" data-title="vs ${esc(latest.opp?.name || "")}">▶ Watch clip</button>` : ""}</div>` : ""}
        <div class="hero-card hero-hl"><div class="card-head"><div class="eyebrow">Highlights</div><button class="linkbtn end" data-go="highlights">All →</button></div>
          ${best.length ? best.map((h) => `<div class="hl-row">${r2chip(h.g.opp, 26)}<span style="min-width:0;flex:1"><b>${esc(h.title)}</b><span class="sub" style="display:block">vs ${esc(h.g.opp?.name || "–")} · ${esc(h.detail)}</span></span></div>`).join("")
            : `<div class="sub" style="margin-top:6px">Your best games show up here once Melee Coach has tracked a few.</div>`}</div>
      </div></div></section>`;
}
async function loadR2Recap() {
  const box = $("#r2Recap"); if (!box) return; const r = await api.r2Recap(); if (!r || !box.isConnected) return;
  const mins = Math.max(1, Math.round((r.endMs - r.startMs) / 60e3)), kd = r.deaths ? (r.kos / r.deaths).toFixed(2) : r.kos ? "∞" : "–";
  const b = r.best;
  box.innerHTML = `<section class="card r2recap"><div class="card-head"><div><div class="eyebrow">Last session</div><h2 style="margin:2px 0 0">${new Date(r.startMs).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })} · ${r.n} games · ${mins < 90 ? mins + " min" : (mins / 60).toFixed(1) + " h"}</h2></div></div>
    <div class="stats" style="margin-top:12px">
      <div class="stat"><label>Record</label><b style="color:${r.w >= r.l ? "var(--teal)" : "var(--red)"}">${r.w}–${r.l}</b><span>${r.early ? `${r.early} left early, not counted` : `${Math.round((100 * r.w) / Math.max(1, r.w + r.l))}% wins`}</span></div>
      <div class="stat"><label>KO / deaths</label><b>${r.withStats ? `${r.kos} / ${r.deaths}` : "–"}</b><span>${r.withStats ? `${kd} K/D` : "no stats"}</span></div>
      <div class="stat"><label>Damage</label><b>${r.withStats ? Math.round(r.dealt) + "%" : "–"}</b><span>${r.withStats ? `${Math.round(r.taken)}% taken` : ""}</span></div>
      <div class="stat"><label>Parries</label><b>${r.parryTry ? `${r.parryOk}/${r.parryTry}` : "–"}</b><span>${r.parryTry ? Math.round((100 * r.parryOk) / r.parryTry) + "% landed" : "none tried"}</span></div>
    </div>
    <div class="recaprow">${b ? `<div class="hl-row">${r2chip(b.opp, 30)}<span><span class="eyebrow">Best game</span><br><b>vs ${esc(b.opp?.name || "–")}</b> <span class="sub">${b.stats.kos} KO · ${b.stats.deaths} deaths · ${Math.round(b.stats.dmgDealt)}% dealt</span></span>
      ${b.clip ? `<button class="btn" data-clipfile="${esc(b.clip)}" data-title="Best game vs ${esc(b.opp?.name || "")}">▶ Clip</button>` : ""}</div>` : ""}
      ${r.topOpp ? `<div><span class="eyebrow">Most faced</span><br><b>${esc(r.topOpp[0])}</b> <span class="sub">${r.topOpp[1]} game${r.topOpp[1] === 1 ? "" : "s"}</span></div>` : ""}</div></section>`;
  $$("[data-clipfile]", box).forEach((x) => x.onclick = async () => { const url = await api.clipUrl(x.dataset.clipfile); if (url) showVideo(url, x.dataset.title || "Clip"); });
}
async function loadR2Hero() {
  loadR2Recap();
  const hero = $("#r2Hero"); if (!hero) return;
  const banner = await api.r2Banner(); if (banner && hero.isConnected) { hero.style.setProperty("--banner", `url("${banner}")`); hero.classList.add("has-banner"); }
  const box = $("#r2Art"); const k = box.dataset.key; const r = await api.customArt(k); if (!box.isConnected) return;
  const pick = async () => { const c = await api.pickArt(k); if (c) { cfg = c; loadR2Hero(); } };
  if (!r?.found) {
    box.innerHTML = `<div class="hero-ph">${esc(initials(k.slice(3)))}</div><div class="hero-none"><b>Add your main</b><span>Rivals 2 keeps its art inside the game files, so pick any image of ${esc(k.slice(3))}.</span><button class="btn" data-artpick>Choose image…</button></div>`;
    $("[data-artpick]", box).onclick = pick; return;
  }
  box.innerHTML = `<img src="${r.data}" alt="${esc(k.slice(3))}"><div class="hero-cost"><button class="btn icon" data-artpick aria-label="Change image" title="Change image">🖼</button><button class="btn icon" data-artclear aria-label="Remove image" title="Remove image">↺</button></div>`;
  $("[data-artpick]", box).onclick = pick; $("[data-artclear]", box).onclick = async () => { cfg = await api.clearArt(k); loadR2Hero(); };
}

// ---------------------------------------------------------------- highlights (from per-game stats)
function r2Highlights() {
  const out = [];
  for (const g of r2.games) { const s = g.stats; if (!s) continue;
    if (g.result === "win" && s.deaths === 0) out.push({ g, score: 100 + s.kos, title: "Flawless win", detail: `${s.kos} KO without losing a stock` });
    else if (g.result === "win" && s.deaths >= 2 && s.kos >= 3) out.push({ g, score: 70 + s.kos, title: "Comeback win", detail: `won after losing ${s.deaths} stocks` });
    if (s.parryTry >= 3 && s.parryOk === s.parryTry) out.push({ g, score: 60 + s.parryOk, title: "Perfect parries", detail: `${s.parryOk} of ${s.parryTry}` });
    if (s.dmgDealt >= 400) out.push({ g, score: 50 + s.dmgDealt / 20, title: `${Math.round(s.dmgDealt)}% dealt`, detail: `in ${secs(g.durationSec)}` });
    if (g.result === "win" && g.durationSec && g.durationSec < 120) out.push({ g, score: 55, title: "Quick win", detail: `over in ${secs(g.durationSec)}` });
  }
  return out.sort((a, b) => b.score - a.score || Date.parse(b.g.startedAt) - Date.parse(a.g.startedAt));
}
function renderR2Highlights() {
  if (!r2?.available) return renderR2Home();
  const hl = r2Highlights();
  return `<div class="page"><div><h1 style="margin:0;font-size:22px">Highlights</h1><div class="sub">Your best Rivals 2 games, picked from each game's stats (flawless and comeback wins, perfect parries, big damage)</div></div>
    ${hl.length ? `<div class="hlgrid">${hl.slice(0, 60).map((h) => `<div class="card hlcard">${r2chip(h.g.opp, 34)}<div style="min-width:0;flex:1"><b>${esc(h.title)}</b>
        <div class="sub">vs ${esc(h.g.opp?.name || "–")} · ${esc(h.detail)} · ${day(h.g.startedAt)}</div></div>
        ${h.g.clip ? `<button class="btn" data-clipfile="${esc(h.g.clip)}" data-title="${esc(h.title)}">▶ Clip</button>` : ""}</div>`).join("")}</div>`
      : `<div class="card empty">No highlights yet. They're picked from per-game stats, which start with games played while Melee Coach is open.</div>`}</div>`;
}

// ---------------------------------------------------------------- review (OBS clips)
function renderR2Review() {
  if (!r2?.available) return renderR2Home();
  const withClip = r2.games.filter((g) => g.clip);
  if (!ui.r2rev || !withClip.some((g) => g.id === ui.r2rev)) ui.r2rev = withClip[0]?.id;
  const cur = withClip.find((g) => g.id === ui.r2rev);
  const months = {}; for (const g of withClip) (months[new Date(g.startedAt).toLocaleDateString([], { month: "long", year: "numeric" })] ||= []).push(g);
  return `<div class="games-layout rv-layout r2rev">
    <aside class="glist"><div class="head"><b>Review</b><span class="sub" style="margin-left:auto">${withClip.length} clip${withClip.length === 1 ? "" : "s"}</span></div>
      <div class="rows">${Object.entries(months).map(([m, l]) => `<div class="rsess"><span>${esc(m)}</span><span class="sub">${l.length}</span></div>
        ${l.map((g) => `<button class="grow ${g.id === ui.r2rev ? "sel" : ""}" data-r2rev="${esc(g.id)}">${r2chip(g.opp, 34)}<span class="who"><div>vs ${esc(g.opp?.name || "–")}</div><div class="sub">${when(g.startedAt)} · ${esc(g.stage)}</div></span>
          <span class="res ${g.result === "win" ? "w" : g.result === "loss" ? "l" : ""}">${g.result === "win" ? "W" : g.result === "loss" ? "L" : "–"}</span></button>`).join("")}`).join("")
        || `<div class="sub" style="padding:10px">No clips yet.</div>`}</div></aside>
    <div class="gdetail"><div class="page rvpage">
      ${cur ? `<section class="card rvplayer"><div class="card-head">${r2chip(cur.opp, 30)}<div><b style="font-size:15px">${r2name(cur.me)} vs ${cur.opp ? r2name(cur.opp) : "–"}</b>
          <div class="sub">${day(cur.startedAt)}, ${clock(cur.startedAt)} · ${esc(cur.stage)} · ${secs(cur.durationSec)}${cur.stats ? ` · ${cur.stats.kos} KO · ${cur.stats.deaths} deaths · ${Math.round(cur.stats.dmgDealt)}% dealt` : ""}</div></div></div>
        <div class="clipbox" id="r2Clip" data-file="${esc(cur.clip)}" style="margin-top:14px"><div class="viewer-ph"><div class="sub">Loading clip…</div></div></div></section>`
      : `<div class="card empty"><h2 style="color:var(--text);margin-bottom:6px">No clips yet</h2>Turn on OBS clips in Settings and Melee Coach saves OBS's replay buffer after every Rivals 2 game, so you can watch it here.
          <div style="margin-top:14px"><button class="btn primary" data-go="settings">Set up OBS clips</button></div></div>`}
    </div></div></div>`;
}
async function loadR2Clip() {
  const box = $("#r2Clip"); if (!box) return; const url = await api.clipUrl(box.dataset.file); if (!box.isConnected) return;
  box.innerHTML = url ? `<div class="player" style="--player-h:${cfg.playerH || 60}vh"><video src="${url}" controls autoplay playsinline></video></div>` : `<div class="viewer-ph"><div class="sub">That clip file isn't there anymore.</div></div>`;
  const v = $("video", box); if (v) { v.volume = cfg.clipVolume ?? 1; v.muted = !!cfg.clipMuted; }
}

// ---------------------------------------------------------------- progress
function renderR2Progress() {
  if (!r2?.available) return renderR2Home();
  const weeks = {}; const wk = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  for (const g of r2.games) { if (!g.result) continue; const w = (weeks[wk(g.startedAt)] ||= { w: 0, l: 0, ko: 0, de: 0, n: 0 }); g.result === "win" ? w.w++ : w.l++; if (g.stats) { w.ko += g.stats.kos; w.de += g.stats.deaths; w.n++; } }
  const list = Object.entries(weeks).sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
  const bar = (v, max, tone) => `<div class="pbar"><i style="height:${max ? Math.max(4, (v / max) * 100) : 0}%;background:${tone}"></i></div>`;
  const maxG = Math.max(1, ...list.map(([, w]) => w.w + w.l));
  const byChar = {}; for (const g of r2.games) if (g.result && g.me) { const c = (byChar[g.me.name] ||= { c: g.me, w: 0, l: 0 }); g.result === "win" ? c.w++ : c.l++; }
  return `<div class="page"><div><h1 style="margin:0;font-size:22px">Progress</h1><div class="sub">Rivals 2, week by week (games with a known result)</div></div>
    ${list.length ? `<section class="card"><div class="card-head"><h2>Win rate by week</h2><span class="sub">bar height = games played, color = win rate</span></div>
      <div class="pweeks">${list.map(([d, w]) => { const wr = pct(w.w, w.w + w.l); return `<div class="pweek" title="${w.w}–${w.l}">
        ${bar(w.w + w.l, maxG, wr >= 50 ? "var(--teal)" : "var(--red)")}<b style="color:${wr >= 50 ? "var(--teal)" : "var(--red)"}">${wr}%</b><span class="sub">${new Date(d).toLocaleDateString([], { month: "short", day: "numeric" })}</span>
        <span class="sub">${!w.n ? "" : w.de ? `${fmt(ratio(w.ko, w.de))} K/D` : `${w.ko} KO, no deaths`}</span></div>`; }).join("")}</div></section>
    <section class="card"><div class="card-head"><h2>By character</h2><span class="sub">games tracked by Melee Coach</span></div>
      <div class="wlist">${Object.values(byChar).sort((a, b) => b.w + b.l - (a.w + a.l)).map((c) => { const wr = pct(c.w, c.w + c.l);
        return `<div class="r2game">${r2chip(c.c, 26)}<b style="flex:1">${r2name(c.c)}</b><span>${c.w}–${c.l}</span><span style="width:60px;text-align:right;color:${wr >= 50 ? "var(--teal)" : "var(--red)"}">${wr}%</span></div>`; }).join("")}</div></section>`
      : `<div class="card empty">Progress starts once a few games have results (games played while Melee Coach is open).</div>`}</div>`;
}

function r2GameRow(g) {
  const res = g.result === "win" ? `<span class="res w">W</span>` : g.result === "loss" ? `<span class="res l">L</span>`
    : g.endedEarly ? `<span class="res" title="Someone left before the last stock, so it doesn't count as a win or loss">Left early</span>` : `<span class="res">–</span>`;
  const st = g.stats;
  return `<div class="r2game"><span class="t">${when(g.startedAt)}</span>${r2chip(g.me, 26)}<span class="vs">vs</span>${g.opp ? r2chip(g.opp, 26) : ""}
    <span style="min-width:0;flex:1"><b>${r2name(g.me)} vs ${g.opp ? r2name(g.opp) : "–"} ${res}</b>
      <span class="sub">${esc(g.stage)} · ${secs(g.durationSec)}${g.mode ? ` · ${g.mode}` : ""}${st ? ` · ${st.kos} KO · ${st.deaths} deaths · ${Math.round(st.dmgDealt)}% dealt${st.grabTry ? ` · grabs ${st.grabOk}/${st.grabTry}` : ""}${st.parryTry ? ` · parries ${st.parryOk}/${st.parryTry}` : ""}` : ""}</span></span>
    ${g.clip ? `<button class="btn" data-clipfile="${esc(g.clip)}" data-title="${esc(`${g.me?.name || ""} vs ${g.opp?.name || ""}`)}">▶ Clip</button>` : ""}
    <button class="linkbtn" data-r2hide="${esc(g.id)}" title="Hide this from your history (e.g. a training session)">Hide</button></div>`;
}
function renderR2Games() {
  if (!r2?.available) return renderR2Home();
  const byDay = {}; for (const g of r2.games) (byDay[day(g.startedAt)] ||= []).push(g);
  return `<div class="page"><div><h1 style="margin:0;font-size:22px">Rivals 2 games</h1><div class="sub">${r2.games.length} games · Rivals keeps the last 128 replays; Melee Coach keeps the history</div></div>
    ${Object.entries(byDay).map(([d, l]) => `<section class="card"><div class="card-head"><h2>${esc(d)}</h2><span class="sub">${l.length} game${l.length === 1 ? "" : "s"}${(() => { const w = l.filter((g) => g.result === "win").length, lo = l.filter((g) => g.result === "loss").length; return w + lo ? ` · ${w}–${lo}` : ""; })()}</span></div>
      <div class="wlist">${l.map(r2GameRow).join("")}</div></section>`).join("") || `<div class="card empty">No replays yet.</div>`}</div>`;
}
function renderR2Matchups() {
  if (!r2?.available) return renderR2Home();
  const by = {}; for (const g of r2.games) if (g.opp) (by[g.opp.name] ||= { c: g.opp, l: [] }).l.push(g);
  const list = Object.values(by).sort((a, b) => b.l.length - a.l.length);
  if (!ui.r2mu || !by[ui.r2mu]) ui.r2mu = list[0]?.c.name;
  const cur = by[ui.r2mu];
  const rec = (l) => ({ w: l.filter((g) => g.result === "win").length, l: l.filter((g) => g.result === "loss").length });
  const r = cur ? rec(cur.l) : { w: 0, l: 0 }; const known = cur ? cur.l.filter((g) => g.stats) : [];
  const sum = (k) => known.reduce((a, g) => a + (g.stats[k] || 0), 0);
  const note = (cfg.r2Notes || {})[ui.r2mu] || "";
  return `<div class="page"><div><h1 style="margin:0;font-size:22px">Rivals 2 matchups</h1><div class="sub">Your record against each character, from your replays</div></div>
    <div class="review">
      <nav class="mulist" aria-label="Opponents">${list.map((x) => { const rr = rec(x.l); const w = pct(rr.w, rr.w + rr.l);
        return `<button class="murow ${x.c.name === ui.r2mu ? "sel" : ""}" data-r2mu="${esc(x.c.name)}">${r2chip(x.c, 26)}<span style="flex:1;min-width:0"><b>${esc(x.c.name)}</b><span class="sub">${x.l.length} game${x.l.length === 1 ? "" : "s"}${rr.w + rr.l ? ` · ${rr.w}–${rr.l}` : ""}</span></span>
          <span class="wr" style="color:${w == null ? "var(--muted)" : w >= 50 ? "var(--teal)" : "var(--red)"}">${w == null ? "–" : w + "%"}</span></button>`; }).join("") || `<div class="sub">No opponents yet.</div>`}</nav>
      <div class="mdetail">${cur ? `
        <section class="card"><div class="card-head">${r2chip(cur.c, 40)}<div><h2 style="margin:0">vs ${r2name(cur.c)}</h2><span class="sub">${cur.l.length} game${cur.l.length === 1 ? "" : "s"} · last ${day(cur.l[0].startedAt)}</span></div>
          ${r.w + r.l ? `<div class="end murec"><b style="color:${r.w >= r.l ? "var(--teal)" : "var(--red)"}">${r.w}–${r.l}</b><span class="sub">${pct(r.w, r.w + r.l)}% wins</span></div>` : ""}</div>
          ${known.length ? `<div class="mustats">
            <div class="stat"><span>KOs per death</span><b>${fmt(ratio(sum("kos"), sum("deaths")))}</b><span class="sub">${known.length} tracked games</span></div>
            <div class="stat"><span>Damage per game</span><b>${Math.round(sum("dmgDealt") / known.length)}%</b><span class="sub">takes ${Math.round(sum("dmgTaken") / known.length)}%</span></div>
            <div class="stat"><span>Grab success</span><b>${fmt(pct(sum("grabOk"), sum("grabTry")), "%")}</b><span class="sub">${sum("grabOk")} of ${sum("grabTry")}</span></div>
            <div class="stat"><span>Parry success</span><b>${fmt(pct(sum("parryOk"), sum("parryTry")), "%")}</b><span class="sub">${sum("parryOk")} of ${sum("parryTry")}</span></div>
            <div class="stat"><span>Avg game length</span><b>${secs(cur.l.reduce((a, g) => a + g.durationSec, 0) / cur.l.length)}</b><span class="sub">all games</span></div></div>`
            : `<div class="sub" style="margin-top:12px">Per-game numbers start with games played while Melee Coach is open.</div>`}</section>
        <section class="card"><div class="card-head"><h2>Your notes</h2><span class="sub">what works, what to avoid vs ${esc(cur.c.name)}</span></div>
          <textarea class="r2notes" data-r2note="${esc(ui.r2mu)}" placeholder="e.g. Shield their side special, then punish. Don't jump over projectiles.">${esc(note)}</textarea></section>
        <section class="card"><div class="card-head"><h2>Games</h2></div><div class="wlist">${cur.l.map(r2GameRow).join("")}</div></section>` : `<div class="card empty">No games yet.</div>`}
      </div></div></div>`;
}
function bindR2(el) {
  loadR2Hero(); loadR2Clip();
  $$("[data-r2rev]", el).forEach((b) => b.onclick = () => { ui.r2rev = b.dataset.r2rev; render(); });
  $$("[data-r2mu]", el).forEach((b) => b.onclick = () => { ui.r2mu = b.dataset.r2mu; render(); });
  $$("[data-r2hide]", el).forEach((b) => b.onclick = async () => { await api.r2Hide(b.dataset.r2hide); r2Refresh(); });
  $$("[data-r2note]", el).forEach((t) => { let tm = null; t.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => { cfg = await api.setConfig({ r2Notes: { ...(cfg.r2Notes || {}), [t.dataset.r2note]: t.value } }); }, 600); }; });
}
