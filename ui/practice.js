// Practice today: 2–3 drills picked from your recent matches. Start one and Melee Coach turns on Practice mode and the
// aids for that drill, counts the offline games you play, and when you finish shows before → after and puts your aids back.
// Rivals 2 gets the same card, built from the game's own per-match stats (no live aids there yet).
// State lives in cfg.practice (the drill running now) and cfg.practiceLog (finished drills, newest last).

const AER_NAME = { nair: "Nair", fair: "Fair", bair: "Bair", uair: "Uair", dair: "Dair", aerial: "Aerial" };
const PRAC_STALE = 6 * 3600e3; // a drill left running this long is finished for you
const ago = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${Math.max(1, m)} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim(); };

// ---- Melee drill catalog. measure(list) → { v, n, detail } or null when there isn't enough to say anything.
function lcByOf(list, aer) { const a = [0, 0, 0, 0, 0]; for (const g of list) { const x = (g.lcBy || {})[aer]; if (x) for (let i = 0; i < 5; i++) a[i] += x[i] || 0; } return a; }
function mDrill(key) {
  if (key.startsWith("lc:")) { const aer = key.slice(3), nm = AER_NAME[aer] || aer;
    return { key, name: `${nm} L-cancels`, unit: "%", good: "up", goal: () => target(metric("lc")), min: 8,
      aids: { lcDing: "training", lcTiming: "training" }, aidText: "L-cancel ding + timing cue",
      how: `VS a CPU on Battlefield: ${aer} onto the platforms and the stage, then ${aer} out of a short hop. Press L on the cue, not as the ${aer} comes out.`,
      measure: (list) => { const a = lcByOf(list, aer); return a[1] ? { v: pct(a[0], a[1]), n: a[1], detail: `${a[0]} of ${a[1]}`, lean: a[2] > a[3] * 2 && a[2] >= 3 ? "early" : a[3] > a[2] * 2 && a[3] >= 3 ? "late" : null } : null; } }; }
  const T = (k) => () => target(metric(k));
  const agg = (fn) => (list) => fn(aggSummaries(list));
  return {
    lc: { key, name: metric("lc").name, unit: "%", good: "up", goal: T("lc"), min: 10, aids: { lcDing: "training", lcTiming: "training" }, aidText: "L-cancel ding + timing cue",
      how: "VS a CPU on Battlefield: mix every aerial onto the platforms. Press L on the cue.",
      measure: agg((t) => (t.lcTotal ? { v: pct(t.lcOk, t.lcTotal), n: t.lcTotal, detail: `${t.lcOk} of ${t.lcTotal}` } : null)) },
    tech: { key, name: metric("tech").name, unit: "%", good: "down", goal: T("tech"), min: 6, aids: { techDing: "training", techTiming: "training" }, aidText: "tech ding + timing cue",
      how: "VS a level 9 CPU that throws a lot (Marth, Sheik): tech every landing and mix in place, left and right. Press on the cue.",
      measure: agg((t) => (t.techs ? { v: pct(t.missedTechs, t.techs), n: t.techs, detail: `${t.missedTechs} missed of ${t.techs}` } : null)) },
    gent: { key, name: metric("gent").name, unit: "%", good: "up", goal: T("gent"), min: 4, falcon: true, aids: { gentDing: "training", gentRhythm: "training" }, aidText: "Gentleman ding + rhythm ticks",
      how: "VS a standing CPU: jab, jab, jab on the ticks. Slow third press, no mashing.",
      measure: agg((t) => (t.jab3 ? { v: pct(t.gentlemen, t.jab3), n: t.jab3, detail: `${t.gentlemen} of ${t.jab3}` } : null)) },
    knee: { key, name: metric("knee").name, unit: "%", good: "up", goal: T("knee"), min: 5, falcon: true, aids: {}, aidText: "",
      how: "VS a CPU: knee from a short hop and full hop and only count the lightning ones.",
      measure: agg((t) => (t.knees ? { v: pct(t.sweetKnees, t.knees), n: t.knees, detail: `${t.sweetKnees} of ${t.knees}` } : null)) },
    recov: { key, name: "Recoveries made", unit: "%", good: "up", goal: () => 80, min: 6, aids: {}, aidText: "",
      how: "VS a level 9 Fox or Falco CPU: get hit offstage on purpose and mix ledge, high and low. Don't up-B from the same place twice.",
      measure: agg((t) => (t.recovN ? { v: pct(t.recovBack, t.recovN), n: t.recovN, detail: `${t.recovBack} of ${t.recovN} back` } : null)) },
    ledge: { key, name: metric("ledge").name, unit: "%", good: "down", goal: T("ledge"), min: 5, aids: {}, aidText: "",
      how: "VS a CPU: from ledge, go through ledgedash, getup, jump and roll in a different order each time.",
      measure: agg((t) => { const n = Object.values(t.ledge || {}).reduce((a, b) => a + b, 0); return n ? { v: maxShare(t.ledge) ?? 0, n, detail: `${n} ledge options, mostly ${topKey(t.ledge)}` } : null; }) },
  }[key] || metricDrill(key);
}
function metricDrill(key) { const M = metric(key); if (!M) return null;
  return { key, name: M.name, unit: M.unit, good: M.good, goal: () => target(M), min: 1, aids: {}, aidText: "", how: M.drill || "",
    measure: (list) => { const t = aggSummaries(list); return M.min(t) ? { v: M.get(t), n: list.length, detail: `${list.length} game${list.length === 1 ? "" : "s"}` } : null; } }; }
const gapOf = (d, v) => { const g = d.goal(); if (v == null || g == null) return null; return d.good === "up" ? (g - v) / Math.max(1, g) : (v - g) / Math.max(1, g); };

// your recent real matches: the last 2 weeks, or the last 40 if you haven't played much lately
function pracPool() {
  const real = matchGames.filter((g) => g.complete !== false); const since = Date.now() - 14 * 864e5;
  const recent = real.filter((g) => Date.parse(g.startedAt) >= since); return recent.length >= 8 ? recent : real.slice(0, 40);
}
function meleeDrills() {
  const pool = pracPool(); if (pool.length < 3) return [];
  const falcon = myMain() === "Falcon"; const out = [];
  const keys = ["tech", "gent", "knee", "recov", "ledge", "getup", "opk", "dpo", "neutral"];
  // L-cancels: drill the worst aerial if one stands out, otherwise L-cancels in general
  const aers = Object.keys(AER_NAME).map((a) => ({ a, m: mDrill(`lc:${a}`).measure(pool) })).filter((x) => x.m && x.m.n >= 8).sort((x, y) => x.m.v - y.m.v);
  const all = mDrill("lc").measure(pool);
  keys.unshift(aers.length && all && aers[0].m.v <= all.v - 6 ? `lc:${aers[0].a}` : "lc");
  for (const k of keys) { const d = mDrill(k); if (d.falcon && !falcon) continue; const m = d.measure(pool); if (!m || m.n < d.min) continue;
    const gap = gapOf(d, m.v); if (gap == null || gap < 0.08) continue; out.push({ d, m, gap }); }
  out.sort((a, b) => b.gap - a.gap);
  // this week's focus always comes first (L-cancel focus → the L-cancel drill, per aerial when one stands out)
  const f = cfg.focus; if (f) { const fk = f.key === "lc" ? keys[0] : f.key; let i = out.findIndex((x) => x.d.key === fk);
    if (i < 0) { const d = mDrill(fk), m = d && d.measure(pool); if (m) { out.unshift({ d, m, gap: gapOf(d, m.v) ?? 0 }); i = 0; } }
    if (i >= 0) { const [x] = out.splice(i, 1); x.focus = true; out.unshift(x); } }
  return out.slice(0, 3);
}
// games that count toward the drill running now: offline games since you pressed Start (vs a CPU or a friend in Practice mode)
const drillGames = (p) => allGames.filter((g) => Date.parse(g.startedAt) >= Date.parse(p.startedAt) && !g.online && g.complete !== false);

// ---- Rivals 2 drills, from each game's stats diff
function r2Drills() {
  const all = (r2?.games || []).filter((g) => g.stats); const since = Date.now() - 14 * 864e5;
  let pool = all.filter((g) => Date.parse(g.startedAt) >= since); if (pool.length < 8) pool = all.slice(0, 40); if (pool.length < 3) return [];
  const out = []; for (const k of ["parry", "grab", "sd", "ko"]) { const d = r2Drill(k), m = d.measure(pool); if (!m || m.n < d.min) continue; const gap = gapOf(d, m.v); if (gap >= 0.08) out.push({ d, m, gap }); }
  return out.sort((a, b) => b.gap - a.gap).slice(0, 3);
}
function r2Drill(key) {
  const S = (list, k) => list.reduce((a, g) => a + (g.stats?.[k] || 0), 0);
  return {
    parry: { key: "r2:parry", name: "Parry success", unit: "%", good: "up", goal: () => 45, min: 8, aidText: "", how: "Training vs a CPU on jab or a projectile loop: parry only when you're sure, then punish every one.",
      measure: (l) => { const n = S(l, "parryTry"); return n ? { v: pct(S(l, "parryOk"), n), n, detail: `${S(l, "parryOk")} of ${n}` } : null; } },
    grab: { key: "r2:grab", name: "Grab success", unit: "%", good: "up", goal: () => 60, min: 8, aidText: "", how: "Grab only shields and landings you can reach. Whiffed grabs are your opponent's easiest punish.",
      measure: (l) => { const n = S(l, "grabTry"); return n ? { v: pct(S(l, "grabOk"), n), n, detail: `${S(l, "grabOk")} of ${n}` } : null; } },
    sd: { key: "r2:sd", name: "Self-destructs per game", unit: "", good: "down", goal: () => 0.2, min: 5, aidText: "", how: "Recovery practice: go deep offstage and come back to ledge, high and low, then play a few slow games.",
      measure: (l) => ({ v: +(S(l, "falls") / l.length).toFixed(2), n: l.length, detail: `${S(l, "falls")} in ${l.length} games` }) },
    ko: { key: "r2:ko", name: "Damage per KO", unit: "%", good: "down", goal: () => 140, min: 5, aidText: "", how: "Learn your kill confirms: at kill percent, look for the one move that ends the stock instead of more damage.",
      measure: (l) => { const k = S(l, "kos"); return k ? { v: Math.round(S(l, "dmgDealt") / k), n: l.length, detail: `${k} KOs in ${l.length} games` } : null; } },
  }[key];
}
const drillOf = (key) => (key.startsWith("r2:") ? r2Drill(key.slice(3)) : mDrill(key));
const r2DrillGames = (p) => (r2?.games || []).filter((g) => g.stats && Date.parse(g.startedAt) >= Date.parse(p.startedAt));
const pFmt = (d, v) => (v == null ? "–" : `${v}${d.unit}`);
const better = (d, a, b) => (a == null || b == null || a === b ? null : (d.good === "up") === b > a);

// ---- start / finish
async function startDrill(key) {
  const d = drillOf(key); if (!d) return;
  if (cfg.practice) await finishDrill({ silent: true }); // one drill at a time (e.g. one left running on the other game's tab)
  const rivals = key.startsWith("r2:");
  const before = (rivals ? r2Drills() : meleeDrills()).find((x) => x.d.key === key)?.m || null;
  const prev = { practiceMode: !!cfg.practiceMode, aids: Object.fromEntries(Object.keys(d.aids || {}).map((k) => [k, cfg.aids?.[k] ?? "off"])) };
  // aids already set to "always" stay as they are; only "off" goes up to "training"
  const aids = Object.fromEntries(Object.entries(d.aids || {}).filter(([k]) => !["always", true].includes(cfg.aids?.[k])));
  cfg = await api.setConfig({ practice: { key, name: d.name, startedAt: new Date().toISOString(), before: before && { v: before.v, n: before.n }, prev },
    ...(rivals ? {} : { practiceMode: true, aids }) });
  ui._swap = true; render(); pushMini(); refreshPracPop();
}
async function finishDrill(opts = {}) {
  const p = cfg.practice; if (!p) return; const d = drillOf(p.key);
  const rivals = p.key.startsWith("r2:"), list = rivals ? r2DrillGames(p) : drillGames(p), m = d && list.length ? d.measure(list) : null;
  const last = list.length ? Math.max(...list.map((g) => Date.parse(g.startedAt) + (g.durationFrames || 0) * 1000 / 60)) : Date.now();
  const entry = { key: p.key, name: p.name, unit: d?.unit ?? "", good: d?.good ?? "up", start: p.startedAt, end: new Date(opts.stale ? last : Date.now()).toISOString(),
    before: p.before?.v ?? null, after: m?.v ?? null, n: m?.n ?? 0, games: list.length };
  const log = [...(cfg.practiceLog || []), ...(list.length ? [entry] : [])].slice(-60);
  cfg = await api.setConfig({ practice: null, practiceLog: log, ...(rivals ? {} : { practiceMode: !!p.prev?.practiceMode, aids: p.prev?.aids || {} }) });
  if (!opts.silent) { ui._swap = true; render(); } pushMini(); refreshPracPop();
}
// called on refresh: a drill nobody finished for 6 hours is closed with what it had
function checkStaleDrill() {
  const p = cfg.practice; if (!p) return;
  const rivals = p.key.startsWith("r2:"), list = rivals ? r2DrillGames(p) : drillGames(p);
  const lastAt = Math.max(Date.parse(p.startedAt), ...list.map((g) => Date.parse(g.startedAt)));
  if (Date.now() - lastAt > PRAC_STALE) finishDrill({ silent: true, stale: true });
}

// ---- the Home card
function practiceCard(game, opts = {}) {
  const rivals = game === "rivals", p = cfg.practice && cfg.practice.key.startsWith("r2:") === rivals ? cfg.practice : null;
  if (p) return activeDrillCard(p, rivals);
  const drills = rivals ? r2Drills() : meleeDrills();
  const lastLog = (cfg.practiceLog || []).filter((e) => e.key.startsWith("r2:") === rivals).slice(-1)[0];
  const recent = lastLog && Date.now() - Date.parse(lastLog.end) < 36 * 3600e3 ? lastLog : null;
  if (!drills.length && !recent) return opts.empty ? `<section class="card praccard"><div class="eyebrow">Practice today</div><h2 style="margin:2px 0 6px">No drills yet</h2><div class="sub">Play a few matches with Melee Coach open and drills are picked from your weakest numbers.</div></section>` : "";
  const res = recent ? drillResult(recent) : "";
  return `<section class="card praccard"><div class="card-head"><div><div class="eyebrow">Practice today</div><h2 style="margin:2px 0 0">${drills.length ? "Drills from your recent games" : "Nice work"}</h2></div>
      <span class="sub end">${drills.length ? `from your last ${pracPoolSize(rivals)} matches` : ""}</span></div>
    ${res}
    ${drills.length ? `<div class="pdrills">${drills.map(({ d, m, gap, focus }) => `<div class="pdrill${focus ? " pfocus" : ""}">
      <div class="pd-main"><b>${esc(d.name)}${focus ? ` <button class="ptag" data-go="progress" title="Picked weekly from your stats. Change it in Training plan">This week&#39;s focus</button>` : ""}</b><span class="pd-num"><b class="${gap > 0.3 ? "bad" : gap > 0.08 ? "mid" : "good"}">${pFmt(d, m.v)}</b> <span class="sub">in matches · goal ${d.good === "up" ? "" : "≤ "}${pFmt(d, d.goal())}</span></span>
        <span class="sub pd-how">${esc(d.how)}${m.lean ? ` Your misses lean <b>${m.lean}</b>.` : ""}</span></div>
      <button class="btn primary" data-drill="${esc(d.key)}">Start</button></div>`).join("")}</div>
      <div class="sub pd-foot">${rivals ? "Every game you play while a drill runs counts toward it." : "Start turns on Practice mode and that drill's aids for your offline games (vs a CPU or a friend). Your settings go back when you finish."}</div>` : ""}
  </section>`;
}
const pracPoolSize = (rivals) => (rivals ? (() => { const all = (r2?.games || []).filter((g) => g.stats), s = Date.now() - 14 * 864e5, r = all.filter((g) => Date.parse(g.startedAt) >= s); return r.length >= 8 ? r.length : Math.min(40, all.length); })() : pracPool().length);
function drillResult(e) {
  const up = better(e, e.before, e.after), mins = ago(Date.parse(e.end) - Date.parse(e.start));
  return `<div class="pres ${up === true ? "up" : up === false ? "down" : ""}"><span class="pres-k">Last drill</span><b>${esc(e.name)}</b>
    <span class="pres-v">${e.before != null ? `${pFmt(e, e.before)} → ` : ""}<b>${pFmt(e, e.after)}</b></span>
    <span class="sub">${mins} · ${e.games} game${e.games === 1 ? "" : "s"}${up === true ? " · better than your matches" : up === false ? " · keep at it" : ""}</span></div>`;
}
function activeDrillCard(p, rivals) {
  const d = drillOf(p.key); if (!d) return "";
  const list = rivals ? r2DrillGames(p) : drillGames(p), m = list.length ? d.measure(list) : null;
  const up = better(d, p.before?.v, m?.v);
  return `<section class="card praccard active"><div class="card-head"><div><div class="eyebrow"><span class="pdot"></span>Practicing now · ${ago(Date.now() - Date.parse(p.startedAt))}</div><h2 style="margin:2px 0 0">${esc(d.name)}</h2></div>
      <button class="btn end" data-drillend>Finish drill</button></div>
    <div class="pnow">
      <div class="pn-col"><span class="sub">Your matches</span><b>${pFmt(d, p.before?.v)}</b></div><span class="pn-arrow" aria-hidden="true">→</span>
      <div class="pn-col"><span class="sub">This drill</span><b class="${up === true ? "good" : up === false ? "bad" : ""}">${pFmt(d, m?.v)}</b>${m ? `<span class="sub">${esc(m.detail)} · ${list.length} game${list.length === 1 ? "" : "s"}</span>` : ""}</div>
      <div class="pn-how sub">${esc(d.how)}${rivals ? "" : `<br><span class="pn-aids">On for this drill: Practice mode${d.aidText ? ` · ${esc(d.aidText)}` : ""}</span>`}</div></div>
    ${list.length ? "" : `<div class="sub" style="margin-top:10px">${rivals ? "Play a game and it shows up here when it ends." : "Start a VS match against a CPU (infinite time works well). Every offline game you finish counts; online games don't."}</div>`}
  </section>`;
}
function bindPractice(el) {
  $$("[data-drill]", el).forEach((b) => b.onclick = () => { b.disabled = true; startDrill(b.dataset.drill); });
  $$("[data-drillend]", el).forEach((b) => b.onclick = () => { b.disabled = true; finishDrill(); });
}
// compact view footer: "Drill: Dair L-cancels 54% → 71%"
function drillMini() {
  const p = cfg.practice; if (!p || p.key.startsWith("r2:") !== (cfg.game === "rivals")) return null; const d = drillOf(p.key); if (!d) return null;
  const list = p.key.startsWith("r2:") ? r2DrillGames(p) : drillGames(p), m = list.length ? d.measure(list) : null;
  return `${d.name} ${pFmt(d, p.before?.v)} → ${pFmt(d, m?.v)}`;
}
// Progress page: every finished drill
function practiceLogCard(rivals) {
  const log = (cfg.practiceLog || []).filter((e) => e.key.startsWith("r2:") === !!rivals).slice().reverse(); if (!log.length) return "";
  return `<section class="card"><div class="card-head"><h2>Practice log</h2><span class="sub">drills you ran from Home</span></div>
    <div class="plog">${log.slice(0, 12).map((e) => { const up = better(e, e.before, e.after);
      return `<div class="plrow"><span>${day(e.start)} <span class="sub">${clock(e.start)}</span></span><b>${esc(e.name)}</b>
        <span>${e.before != null ? `${pFmt(e, e.before)} → ` : ""}<b class="${up === true ? "good" : up === false ? "bad" : ""}">${pFmt(e, e.after)}</b></span>
        <span class="sub">${ago(Date.parse(e.end) - Date.parse(e.start))} · ${e.games} game${e.games === 1 ? "" : "s"}</span></div>`; }).join("")}</div></section>`;
}

// ---- the Practice page (left menu)
function renderPracticePage(game) {
  const rivals = game === "rivals";
  return `<div class="page"><div><h1 style="margin:0;font-size:22px">Practice</h1><div class="sub">Drills picked from your recent matches. Start one, play, then finish it to see before → after.</div></div>
    ${practiceCard(game, { empty: true })}
    ${practiceLogCard(rivals)}
    ${rivals ? "" : trainingCard()}
  </div>`;
}
// ---- Home: one line that points to the Practice page (or shows the drill running now)
function practiceStrip(game) {
  const rivals = game === "rivals", p = cfg.practice && cfg.practice.key.startsWith("r2:") === rivals ? cfg.practice : null;
  if (p) { const d = drillOf(p.key); if (!d) return ""; const list = rivals ? r2DrillGames(p) : drillGames(p), m = list.length ? d.measure(list) : null, up = better(d, p.before?.v, m?.v);
    return `<section class="pstrip active"><span class="pdot"></span><span class="ps-k">Practicing</span><b>${esc(d.name)}</b>
      <span>${pFmt(d, p.before?.v)} → <b class="${up === true ? "good" : up === false ? "bad" : ""}">${pFmt(d, m?.v)}</b></span><span class="sub">${list.length} game${list.length === 1 ? "" : "s"} · ${ago(Date.now() - Date.parse(p.startedAt))}</span>
      <span class="ps-act"><button class="btn" data-go="practice">Open</button><button class="btn" data-drillend>Finish drill</button></span></section>`; }
  const drills = rivals ? r2Drills() : meleeDrills(); if (!drills.length) return "";
  return `<section class="pstrip"><span class="ps-k">Practice today</span>
    <span class="ps-list">${drills.map(({ d, m, focus }) => `<span><b>${esc(d.name)}</b> <span class="sub">${pFmt(d, m.v)}${focus ? " · focus" : ""}</span></span>`).join('<span class="sub">·</span>')}</span>
    <span class="ps-act"><button class="btn primary" data-go="practice">Open practice →</button></span></section>`;
}
// ---- title bar quick menu
function updatePracBtn() { const b = $("#pracBtn"); if (!b) return; const on = !!cfg.practice && cfg.practice.key.startsWith("r2:") === (cfg.game === "rivals");
  b.classList.toggle("running", on); b.title = on ? `Practicing ${cfg.practice.name}: open to finish` : "Practice: start or finish a drill"; }
function pracPopHtml() {
  const rivals = cfg.game === "rivals", p = cfg.practice && cfg.practice.key.startsWith("r2:") === rivals ? cfg.practice : null;
  if (p) { const d = drillOf(p.key), list = rivals ? r2DrillGames(p) : drillGames(p), m = d && list.length ? d.measure(list) : null, up = d && better(d, p.before?.v, m?.v);
    return `<div class="eyebrow"><span class="pdot"></span>Practicing now · ${ago(Date.now() - Date.parse(p.startedAt))}</div><b class="pp-t">${esc(p.name)}</b>
      <div class="pp-now">${d ? pFmt(d, p.before?.v) : "–"} → <b class="${up === true ? "good" : up === false ? "bad" : ""}">${d ? pFmt(d, m?.v) : "–"}</b> <span class="sub">${list.length} game${list.length === 1 ? "" : "s"}</span></div>
      <div class="pp-foot"><button class="btn" data-ppgo>Open practice</button><button class="btn primary" data-drillend>Finish drill</button></div>`; }
  const drills = rivals ? r2Drills() : meleeDrills();
  return `<div class="eyebrow">Practice today</div>${drills.length ? `<div class="pp-list">${drills.map(({ d, m, focus }) => `<div class="pp-row"><span><b>${esc(d.name)}</b><span class="sub">${pFmt(d, m.v)} in matches${focus ? " · this week's focus" : ""}</span></span><button class="btn primary" data-drill="${esc(d.key)}">Start</button></div>`).join("")}</div>`
    : `<div class="sub" style="margin:6px 0">No drills yet. Play a few matches first.</div>`}<div class="pp-foot"><button class="btn" data-ppgo>Open practice page</button></div>`;
}
function bindPracPop(pop) { bindPractice(pop); $$("[data-ppgo]", pop).forEach((b) => b.onclick = () => { closePracPop(); navigate("practice"); }); }
function refreshPracPop() { const pop = $("#pracPop"); if (pop) { pop.innerHTML = pracPopHtml(); bindPracPop(pop); } updatePracBtn(); }
function closePracPop() { $("#pracPop")?.remove(); $("#pracBtn")?.setAttribute("aria-expanded", "false"); document.removeEventListener("pointerdown", pracOutside, true); document.removeEventListener("keydown", pracKey); }
const pracOutside = (e) => { if (!e.target.closest("#pracPop, #pracBtn")) closePracPop(); };
const pracKey = (e) => { if (e.key === "Escape") { closePracPop(); $("#pracBtn")?.focus(); } };
function togglePracPop() {
  if ($("#pracPop")) return closePracPop();
  const b = $("#pracBtn"), r = b.getBoundingClientRect(), pop = document.createElement("div");
  pop.id = "pracPop"; pop.className = "pracpop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Practice drills");
  pop.style.left = `${Math.max(8, r.left - 12)}px`; pop.style.top = `${r.bottom + 8}px`;
  pop.innerHTML = pracPopHtml(); document.body.appendChild(pop); bindPracPop(pop); b.setAttribute("aria-expanded", "true");
  document.addEventListener("pointerdown", pracOutside, true); document.addEventListener("keydown", pracKey);
  $("button", pop)?.focus();
}
document.getElementById("pracBtn")?.addEventListener("click", togglePracPop);
