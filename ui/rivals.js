// Rivals of Aether II screens (light mode): history from replay headers, results and per-game
// numbers from the game's own stats save, and per-character totals.
let r2 = null;
const R2COL = { Zetterburn: "#e8643a", Forsburn: "#8a8f6a", Etalus: "#9fd3f0", Olympia: "#e58fc4", "La Reina": "#e6c04a", Loxodont: "#7aa36b",
  Galvan: "#6fb7d8", Clairen: "#d6556e", Wrastor: "#7ec7e8", Kragg: "#a8865a", Ranno: "#5fc28a", Orcane: "#5b8def", Maypul: "#6cc26a",
  Absa: "#b9a7e8", Fleet: "#f2c76a", "Captain Falcon": "#e85d3a", Fox: "#d8a24a", Marth: "#6c74d9", Sheik: "#8aa6c8", Ganondorf: "#8a6aa8",
  Wolf: "#9aa0b4", "Zero Suit Samus": "#5ea0e8" };
// character icon: the image you picked for that character (Settings → Rivals 2), otherwise a colored letter badge
let R2ICONS = {};
const r2chip = (c, size = 30) => { const src = R2ICONS[c?.name];
  return src ? `<span class="chip ico r2ico" style="width:${size}px;height:${size}px" title="${esc(c?.name || "")}"><img src="${src}" alt="${esc(c?.name || "")}" draggable="false"></span>`
    : `<span class="chip" style="width:${size}px;height:${size}px;background:${R2COL[c?.name] || "#8b8d96"}">${esc(initials(c?.name || "?"))}</span>`; };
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
async function r2Refresh() { r2 = await api.r2Data(); checkStaleDrill(); if (cfg.game === "rivals") render(); }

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
  const main = rows.find((r) => r.c.name !== "Random pick") || rows[0], artKey = `r2:${main?.c.name || "Your main"}`;
  const setup = [
    { ok: true, label: "Rivals 2 found", done: `tag ${r2.tag || "–"}`, why: "", action: "", tab: "rivals" },
    { ok: !!(cfg.artCustom || {})[artKey], label: "Your main's picture", done: "Set", why: "Pick any image of your main to show on Home.", action: "Choose image", attr: `data-r2pick="${esc(artKey)}"` },
    { ok: !!cfg.obs?.enabled, label: "OBS clips (optional)", done: "On", why: "Save a video of every game to watch in Review.", action: "Set up", tab: "rivals" },
  ];
  const lastG = r2.games[0], tracked = r2.games.filter((g) => g.result).length;
  const next = !cfg.obs?.enabled && tracked >= 3 ? { icon: "▶", title: "Turn on OBS clips to rewatch your games", why: "Melee Coach saves OBS's replay buffer after every game, so Review fills up on its own.", action: "Set up OBS", attr: `data-gotab="rivals"` }
    : lastG?.clip ? { icon: "▶", title: `Watch your last game vs ${lastG.opp?.name || "–"}`, why: lastG.stats ? `${lastG.stats.kos} KO · ${lastG.stats.deaths} deaths · ${Math.round(lastG.stats.dmgDealt)}% dealt` : "", action: "Open review", attr: `data-go="review"` }
    : tracked < 3 ? { icon: "▶", title: "Play a few games with Melee Coach open", why: "That's how it tracks game-by-game results, highlights and your progress.", action: "See your games", attr: `data-go="games"` }
    : { icon: "◎", title: "Check how this week is going", why: "Your win rate and K/D by week, and by character.", action: "Open progress", attr: `data-go="progress"` };
  return `<div class="page">${r2Hero(rows, t)}${setupCard(setup, "rivals")}${cfg.practice || (next.icon === "◎" && r2Drills().length) ? "" : nextStepCard(next)}${practiceCard("rivals")}<div id="r2Recap" data-fillkey="${r2.games.length}"></div>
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
  return `<section class="hero r2hero ${r2BannerUrl ? "has-banner" : ""}" id="r2Hero" ${r2BannerUrl ? `style="--banner:url(&quot;${r2BannerUrl}&quot;)"` : ""}>
    <div class="hero-art" id="r2Art" data-key="r2:${esc(name)}" data-fillkey="r2:${esc(name)}"><div class="hero-ph">${esc(initials(name))}</div></div>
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
  const box = $("#r2Recap"); if (!box || box.dataset.filled === box.dataset.fillkey) return; box.dataset.filled = box.dataset.fillkey; const r = await api.r2Recap(); if (!r || !box.isConnected) return;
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
let r2BannerUrl = null;
async function loadR2Hero(force) {
  loadR2Recap();
  const hero = $("#r2Hero"); if (!hero) return;
  if (!r2BannerUrl) { const banner = await api.r2Banner(); if (banner) { r2BannerUrl = banner; if (hero.isConnected) { hero.style.setProperty("--banner", `url("${banner}")`); hero.classList.add("has-banner"); } } }
  const box = $("#r2Art"); if (!box) return; const k = box.dataset.key;
  if (!force && box.dataset.filled === box.dataset.fillkey) return; box.dataset.filled = box.dataset.fillkey; const r = await api.customArt(k); if (!box.isConnected) return;
  const pick = async () => { const c = await api.pickArt(k); if (c) { cfg = c; loadR2Hero(true); } };
  if (!r?.found) {
    box.closest(".hero")?.classList.add("no-art");
    box.innerHTML = `<div class="hero-ph">${esc(initials(k.slice(3)))}</div><button class="hero-add" data-artpick title="Rivals 2 keeps its art inside the game files, so pick any image of ${esc(k.slice(3))}."><span aria-hidden="true">＋</span>Add a picture of ${esc(k.slice(3))}</button>`;
    $("[data-artpick]", box).onclick = pick; return;
  }
  box.closest(".hero")?.classList.remove("no-art");
  box.innerHTML = `<img src="${r.data}" alt="${esc(k.slice(3))}"><div class="hero-cost"><button class="btn icon" data-artpick aria-label="Change image" title="Change image">🖼</button><button class="btn icon" data-artclear aria-label="Remove image" title="Remove image">↺</button></div>`;
  $("[data-artpick]", box).onclick = pick; $("[data-artclear]", box).onclick = async () => { cfg = await api.clearArt(k); loadR2Hero(true); };
}

// ---------------------------------------------------------------- highlights (from per-game stats)
function r2Highlights() {
  const out = [];
  for (const g of r2.games) { const s = g.stats; if (!s) continue;
    if (g.result === "win" && s.deaths === 0) out.push({ g, k: "clutch", score: 100 + s.kos, title: "Flawless win", detail: `${s.kos} KO without losing a stock` });
    else if (g.result === "win" && s.deaths >= 2 && s.kos >= 3) out.push({ g, k: "clutch", score: 70 + s.kos, title: "Comeback win", detail: `won after losing ${s.deaths} stocks` });
    if (s.parryTry >= 3 && s.parryOk === s.parryTry) out.push({ g, k: "exec", score: 60 + s.parryOk, title: "Perfect parries", detail: `${s.parryOk} of ${s.parryTry}` });
    if (s.dmgDealt >= 400) out.push({ g, k: "combo", score: 50 + s.dmgDealt / 20, title: `${Math.round(s.dmgDealt)}% dealt`, detail: `in ${secs(g.durationSec)}` });
    if (g.result === "win" && g.durationSec && g.durationSec < 120) out.push({ g, k: "kill", score: 55, title: "Quick win", detail: `over in ${secs(g.durationSec)}` });
  }
  return out.sort((a, b) => b.score - a.score || Date.parse(b.g.startedAt) - Date.parse(a.g.startedAt));
}
const R2_KINDS = [["all", "All"], ["clutch", "Big wins"], ["exec", "Parries"], ["combo", "Damage"], ["kill", "Quick wins"]];
const R2_TAG = { clutch: "BIG WIN", exec: "PARRIES", combo: "DAMAGE", kill: "QUICK WIN" };
function r2HlItem(h, big) {
  return `<article class="hlitem ${big ? "big" : ""}" style="--k:${HL_COLOR[h.k] || "var(--teal)"}">
    <div class="hlmeta"><span class="hlkind">${R2_TAG[h.k] || "NICE"}</span><span class="sub end">${big ? day(h.g.startedAt) + " · " : ""}${clock(h.g.startedAt)}</span></div>
    <b class="hlt">${esc(h.title)}</b><p class="sub">${esc(h.detail)}</p>
    <div class="hlfoot">${r2chip(h.g.opp, 22)}<span class="sub">vs ${esc(h.g.opp?.name || "–")} · ${esc(h.g.stage || "")}</span>
      ${h.g.clip ? `<button class="btn primary end" data-clipfile="${esc(h.g.clip)}" data-title="${esc(h.title)}">▶ Watch</button>` : `<button class="btn end" data-go="games">Open games</button>`}</div></article>`;
}
function renderR2Highlights() {
  if (!r2?.available) return renderR2Home();
  ui.hlKind ||= "all"; ui.hlPeriod ||= "month"; ui.hlMore ||= {};
  const days = HL_PERIODS.find((p) => p[0] === ui.hlPeriod)[2], since = days ? Date.now() - days * 864e5 : 0;
  const all = r2Highlights().filter((h) => Date.parse(h.g.startedAt) >= since);
  const counts = Object.fromEntries(R2_KINDS.map(([k]) => [k, k === "all" ? all.length : all.filter((h) => h.k === k).length]));
  if (!R2_KINDS.some(([k]) => k === ui.hlKind)) ui.hlKind = "all";
  const list = all.filter((h) => ui.hlKind === "all" || h.k === ui.hlKind);
  const best = list.slice(0, 3), bestSet = new Set(best);
  const byDay = []; for (const h of list.filter((x) => !bestSet.has(x)).sort((a, b) => Date.parse(b.g.startedAt) - Date.parse(a.g.startedAt))) {
    const d = day(h.g.startedAt); const last = byDay[byDay.length - 1]; if (last && last.d === d) last.l.push(h); else byDay.push({ d, l: [h] }); }
  return `<div class="page">
    <div class="pagehead"><div><h1>Highlights</h1><div class="sub">Your best Rivals 2 games, picked from each game's stats · ${list.length} in ${HL_PERIODS.find((p) => p[0] === ui.hlPeriod)[1].toLowerCase()}</div></div></div>
    ${hlToolbar(counts, R2_KINDS)}
    ${!list.length ? `<div class="card empty">No highlights ${ui.hlPeriod === "all" ? "yet. They come from games played while Melee Coach is open" : "in this period. Try All time"}.</div>` : `
    <section><div class="hlhead"><b>Best plays</b><span class="sub">your top ${best.length}</span></div><div class="hlbest">${best.map((h) => r2HlItem(h, true)).join("")}</div></section>
    ${byDay.map(({ d, l }) => { const open = ui.hlMore[d], shown = open ? l : l.slice(0, 6);
      return `<section class="hlday"><div class="hlhead"><b>${esc(d)}</b><span class="sub">${l.length} highlight${l.length === 1 ? "" : "s"}</span></div>
        <div class="hlgrid2">${shown.map((h) => r2HlItem(h)).join("")}</div>${l.length > 6 ? `<button class="linkbtn hlmore" data-hlmore="${esc(d)}">${open ? "Show fewer" : `Show ${l.length - 6} more`}</button>` : ""}</section>`; }).join("")}`}
  </div>`;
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
        <div class="clipbox" id="r2Clip" data-file="${esc(cur.clip)}" data-fillkey="${esc(cur.clip)}" style="margin-top:14px"><div class="viewer-ph"><div class="sub">Loading clip…</div></div></div></section>`
      : `<div class="card empty"><h2 style="color:var(--text);margin-bottom:6px">No clips yet</h2>Turn on OBS clips in Settings and Melee Coach saves OBS's replay buffer after every Rivals 2 game, so you can watch it here.
          <div style="margin-top:14px"><button class="btn primary" data-go="settings">Set up OBS clips</button></div></div>`}
    </div></div></div>`;
}
async function loadR2Clip() {
  const box = $("#r2Clip"); if (!box || box.dataset.filled === box.dataset.fillkey) return; box.dataset.filled = box.dataset.fillkey; const url = await api.clipUrl(box.dataset.file); if (!box.isConnected) return;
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
    ${practiceLogCard(true)}
    ${list.length ? `<section class="card"><div class="card-head"><h2>Win rate by week</h2><span class="sub">games with a result</span></div>
      ${trendChart(list.map(([d, w]) => ({ label: new Date(d).toLocaleDateString([], { month: "short", day: "numeric" }), sub: `${w.w}–${w.l}`, v: w.w + w.l ? pct(w.w, w.w + w.l) : null, tone: w.w + w.l ? (pct(w.w, w.w + w.l) >= 50 ? "good" : "bad") : "" })),
        { unit: "%", target: 50, name: "Win rate by week", per: "per week" })}</section>
    <section class="card"><div class="card-head"><h2>KOs per death by week</h2><span class="sub">from games played while Melee Coach was open</span></div>
      ${trendChart(list.map(([d, w]) => ({ label: new Date(d).toLocaleDateString([], { month: "short", day: "numeric" }), sub: `${w.ko} KO · ${w.de} deaths`, v: w.n ? (w.de ? Math.round((w.ko / w.de) * 100) / 100 : w.ko) : null, tone: w.n ? ((w.de ? w.ko / w.de : w.ko) >= 1 ? "good" : "bad") : "" })),
        { target: 1, name: "KOs per death by week", per: "per week", fmt: (v) => v.toFixed(2) })}</section>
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
// Games: the same sessions table + slide-in drawer as Melee's
const r2Res = (g) => g.result === "win" ? `<b class="rpill win">W</b>` : g.result === "loss" ? `<b class="rpill loss">L</b>` : `<b class="rpill" title="${g.endedEarly ? "Left early: not counted" : "No result"}">–</b>`;
const R2_COLS = [{ k: "res", label: "" }, { k: "opp", label: "Opponent" }, { k: "stage", label: "Stage", cls: "hn" }, { k: "when", label: "Time", sort: true }, { k: "len", label: "Length", cls: "hn", sort: true },
  { k: "kos", label: "KOs", cls: "num", sort: true }, { k: "deaths", label: "Deaths", cls: "num", sort: true }, { k: "dmg", label: "Damage", cls: "num", sort: true }, { k: "taken", label: "Taken", cls: "num", sort: true }, { k: "parry", label: "Parries", cls: "num", sort: true }];
function r2Val(g, k) { const t = g.stats; if (k === "when") return Date.parse(g.startedAt); if (k === "len") return g.durationSec; if (!t) return null;
  return k === "kos" ? t.kos : k === "deaths" ? t.deaths : k === "dmg" ? t.dmgDealt : k === "taken" ? t.dmgTaken : k === "parry" ? (t.parryTry ? (100 * t.parryOk) / t.parryTry : null) : null; }
function r2Row(g, dated) {
  const t = g.stats, c = (v, tn) => `<span class="num"><i class="gv ${v == null ? "muted" : tn}">${v == null ? "–" : v}</i></span>`;
  return `<button class="grow2 ${ui.r2open && g.id === ui.r2game ? "sel" : ""}" data-r2row="${esc(g.id)}" role="row"><span>${r2Res(g)}</span>
    <span class="gopp">${r2chip(g.opp, 28)}<span class="who"><b>${esc(g.opp?.name || "–")}</b><small>as ${esc(g.me?.name || "–")}</small></span></span>
    <span class="hn sub ell">${esc(g.stage || "")}</span><span class="sub">${dated ? new Date(g.startedAt).toLocaleDateString([], { month: "short", day: "numeric" }) + ", " : ""}${clock(g.startedAt)}</span><span class="hn sub">${secs(g.durationSec)}</span>
    ${t ? c(t.kos, t.kos >= 3 ? "good" : t.kos ? "mid" : "bad") + c(t.deaths, t.deaths <= 1 ? "good" : t.deaths <= 2 ? "mid" : "bad")
      + c(Math.round(t.dmgDealt) + "%", t.dmgDealt >= t.dmgTaken ? "good" : "bad") + c(Math.round(t.dmgTaken) + "%", t.dmgTaken <= t.dmgDealt ? "good" : "bad")
      + c(t.parryTry ? `${t.parryOk}/${t.parryTry}` : null, t.parryOk / (t.parryTry || 1) >= .5 ? "good" : "mid") : c(null) + c(null) + c(null) + c(null) + c(null)}</button>`;
}
function renderR2Games() {
  if (!r2?.available) return renderR2Home();
  const gs = r2.games; if (!ui.r2game || !gs.some((g) => g.id === ui.r2game)) ui.r2game = gs[0]?.id;
  const rec = (l) => `${l.filter((g) => g.result === "win").length}–${l.filter((g) => g.result === "loss").length}`;
  const ss = sessions(gs).reverse(); ui.r2sShow ||= 12;
  if (!ui.r2sOpen) ui.r2sOpen = new Set(ss.slice(0, 2).map((s) => s.start));
  if (ui.r2open) { const s = ss.find((x) => x.games.some((g) => g.id === ui.r2game)); if (s) ui.r2sOpen.add(s.start); }
  let flat = "";
  if (ui.r2sort) { const { k, d } = ui.r2sort; const l = gs.map((g) => [g, r2Val(g, k)]).sort((a, b) => (a[1] == null) - (b[1] == null) || d * ((a[1] ?? 0) - (b[1] ?? 0))).map((p) => p[0]);
    flat = `<div class="gsorted sub">Sorted by ${esc(R2_COLS.find((c) => c.k === k)?.label || k)} · all ${l.length} games <button class="linkbtn" data-r2sortclear>Back to sessions</button></div>${l.slice(0, 300).map((g) => r2Row(g, true)).join("")}`; }
  const sess = ss.slice(0, ui.r2sShow).map((s) => { const open = ui.r2sOpen.has(s.start); const desc = [...s.games].reverse();
    return sessHead(s, open, "data-r2sess", { chip: (o) => r2chip(s.games.find((g) => g.opp?.name === o)?.opp, 20), trend: s.games.length > 1 ? `<small>Damage</small>${spark(s.games.map((g) => g.stats ? g.stats.dmgDealt : null))}` : "" })
      + (open ? `<div class="gsbody">${desc.map((g) => r2Row(g)).join("")}</div>` : ""); }).join("")
    + (ss.length > ui.r2sShow ? `<button class="gmore" data-r2smore>Show older sessions (${ss.length - ui.r2sShow} more)</button>` : "");
  if (ui.r2open) setTimeout(() => openR2Game(ui.r2game, { keepIfOpen: true }));
  return `<div class="page gpage"><div class="pagehead"><div><h1>Games</h1><div class="sub">${gs.length} games · ${rec(gs)} · grouped by session</div></div></div>
    ${gamesTable({ cols: R2_COLS, sess, flat, sortKey: ui.r2sort?.k, sortDir: ui.r2sort?.d, onSortAttr: "data-r2sort", empty: "No replays yet." })}</div>`;
}
function r2GameBody(cur) {
  const gs = r2.games;
  const rec = (l) => `${l.filter((g) => g.result === "win").length}–${l.filter((g) => g.result === "loss").length}`;
  const resBadge = r2Res; const st = cur?.stats;
  return `
      <section class="card"><div class="card-head">${r2chip(cur.me, 40)}<span class="vs">vs</span>${r2chip(cur.opp, 40)}
        <div style="min-width:0"><h2 style="margin:0">${r2name(cur.me)} vs ${cur.opp ? r2name(cur.opp) : "–"} ${resBadge(cur)}</h2>
          <div class="sub">${day(cur.startedAt)}, ${clock(cur.startedAt)} · ${esc(cur.stage || "")} · ${secs(cur.durationSec)}${cur.mode ? ` · ${esc(cur.mode)}` : ""}</div></div>
        <span class="end" style="display:flex;gap:8px">${cur.clip ? `<button class="btn primary" data-clipfile="${esc(cur.clip)}" data-title="${esc(`${cur.me?.name || ""} vs ${cur.opp?.name || ""}`)}">▶ Watch clip</button>` : ""}
          <button class="btn" data-r2hide="${esc(cur.id)}" title="Hide this from your history (e.g. a training session)">Hide game</button></span></div>
        ${cur.endedEarly ? `<div class="sub" style="margin-top:10px">Someone left before the last stock, so this game doesn't count as a win or loss.</div>` : ""}</section>
      ${st ? (() => {
        // same slim strip as Melee's Games page: this game's numbers and the change vs your last 20 tracked games
        const prev = gs.filter((g) => g.id !== cur.id && g.stats).slice(0, 20);
        const avgOf = (f) => { const v = prev.map((g) => f(g.stats)).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
        const rate = (ok, n) => (n ? (100 * ok) / n : null);
        const cell = (name, f, unit, good, show) => { const v = f(st), a = avgOf(f); const d = v == null || a == null ? null : +(v - a).toFixed(unit === "%" ? 0 : 1);
          const better = d == null || d === 0 ? null : (good === "up") === d > 0;
          return { name, val: show ? show(st) : v == null ? "–" : (unit === "%" ? Math.round(v) : +v.toFixed(2)) + unit, d: d == null ? (prev.length ? "no data" : null) : d === 0 ? "= avg" : `${d > 0 ? "▲" : "▼"} ${Math.abs(d)}${unit}`, dCls: better == null ? "" : better ? "up" : "down" }; };
        return `<section class="card sscard"><div class="card-head"><h2>This game</h2><span class="sub">${prev.length ? `▲▼ vs your last ${prev.length} tracked games` : "from the game's stats"}</span></div>
        ${statStrip([
          cell("KOs", (x) => x.kos, "", "up"), cell("Deaths", (x) => x.deaths, "", "down"),
          cell("K/D", (x) => (x.deaths ? x.kos / x.deaths : null), "", "up", (x) => (x.deaths ? (x.kos / x.deaths).toFixed(2) : "no deaths")),
          cell("Damage dealt", (x) => x.dmgDealt, "%", "up"), cell("Damage taken", (x) => x.dmgTaken, "%", "down"),
          cell("Parries", (x) => rate(x.parryOk, x.parryTry), "%", "up", (x) => (x.parryTry ? `${x.parryOk}/${x.parryTry}` : "–")),
          cell("Grabs", (x) => rate(x.grabOk, x.grabTry), "%", "up", (x) => (x.grabTry ? `${x.grabOk}/${x.grabTry}` : "–"))])}</section>`; })()
      : `<div class="card empty">Detailed stats come from games played while Melee Coach is open.</div>`}
      ${cur.opp ? `<section class="card"><div class="card-head">${r2chip(cur.opp, 26)}<h2>Vs ${esc(cur.opp.name)}</h2><button class="linkbtn end" data-r2mugo="${esc(cur.opp.name)}">Matchup →</button></div>
        <div class="sub" style="margin-top:8px">${(() => { const l = gs.filter((g) => g.opp?.name === cur.opp.name); return `${l.length} game${l.length === 1 ? "" : "s"} · ${rec(l)}`; })()}${(cfg.r2Notes || {})[cur.opp.name] ? ` · your notes: ${esc((cfg.r2Notes || {})[cur.opp.name])}` : ""}</div></section>` : ""}
    `;
}
function openR2Game(id, { keepIfOpen } = {}) {
  const g = r2?.games.find((x) => x.id === id); if (!g) return;
  const d = $("#gdrawer"); const changed = ui.r2game !== id;
  if (keepIfOpen && d && !d.hidden && !changed) return showDrawer(`vs ${g.opp?.name || "–"}`, () => {}, {});
  ui.r2game = id; ui.r2open = true;
  showDrawer(`${g.me?.name || ""} vs ${g.opp?.name || "–"}`, (body) => { body.innerHTML = r2GameBody(g); bindR2(body); bind(body); }, { swap: changed });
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
  $$("[data-r2rev]", el).forEach((b) => b.onclick = () => { ui.r2rev = b.dataset.r2rev; ui._swap = true; render(); });
  $$("[data-r2game]", el).forEach((b) => b.onclick = () => { if (view === "games") return openR2Game(b.dataset.r2game); go("games", { r2game: b.dataset.r2game, r2open: true }); });
  bindGamesTable(el, { open: (id) => openR2Game(id) });
  $$("[data-r2sess]", el).forEach((b) => b.onclick = () => { const y = $("#content").scrollTop; const k = b.dataset.r2sess; ui.r2sOpen.has(k) ? ui.r2sOpen.delete(k) : ui.r2sOpen.add(k); render(); $("#content").scrollTop = y; });
  $$("[data-r2smore]", el).forEach((b) => b.onclick = () => { const y = $("#content").scrollTop; ui.r2sShow += 12; render(); $("#content").scrollTop = y; });
  $$("[data-r2sort]", el).forEach((b) => b.onclick = () => { const k = b.dataset.r2sort; ui.r2sort = ui.r2sort?.k === k ? (ui.r2sort.d < 0 ? { k, d: 1 } : null) : { k, d: -1 }; ui._swap = true; render(); });
  $$("[data-r2sortclear]", el).forEach((b) => b.onclick = () => { ui.r2sort = null; ui._swap = true; render(); });
  $$("[data-r2mon]", el).forEach((b) => b.onclick = () => { const m = b.dataset.r2mon; ui.r2mon.has(m) ? ui.r2mon.delete(m) : ui.r2mon.add(m); const y = $(".glist .rows", el)?.scrollTop; render(); const n = $(".glist .rows"); if (n && y != null) n.scrollTop = y; });
  $$("[data-r2mugo]", el).forEach((b) => b.onclick = () => { ui.r2mu = b.dataset.r2mugo; go("matchups"); });
  $$("[data-r2pick]", el).forEach((b) => b.onclick = async () => { const c = await api.pickArt(b.dataset.r2pick); if (c) { cfg = c; render(); } });
  $$("[data-r2mu]", el).forEach((b) => b.onclick = () => { ui.r2mu = b.dataset.r2mu; ui._swap = true; render(); });
  $$("[data-r2hide]", el).forEach((b) => b.onclick = async () => { await api.r2Hide(b.dataset.r2hide); r2Refresh(); });
  $$("[data-r2note]", el).forEach((t) => { let tm = null; t.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => { cfg = await api.setConfig({ r2Notes: { ...(cfg.r2Notes || {}), [t.dataset.r2note]: t.value } }); }, 600); }; });
}
