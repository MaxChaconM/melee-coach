// Compact always-on-top view: live numbers during Melee games, session score in Rivals 2.
const api = window.coach;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
let ctx = {}, live = null, inGame = false, gent = { ok: 0, n: 0, last: null, at: 0 };
const tone = (v, good, ok, lowBetter) => v == null ? "" : lowBetter ? (v <= good ? "good" : v <= ok ? "mid" : "bad") : (v >= good ? "good" : v >= ok ? "mid" : "bad");
function draw() {
  document.body.classList.toggle("rivals", ctx.game === "rivals");
  $("#mdot").classList.toggle("live", inGame && ctx.game !== "rivals");
  if (ctx.game === "rivals") {
    const s = ctx.r2 || {};
    $("#mtitle").textContent = "Rivals 2"; $("#msub").textContent = s.n ? `today · ${s.n} game${s.n === 1 ? "" : "s"}` : "no games today yet";
    $("#mtiles").innerHTML = `<div class="mt"><label>Record</label><b class="${s.w >= s.l ? "good" : "bad"}">${s.n ? `${s.w}–${s.l}` : "–"}</b></div>
      <div class="mt"><label>KO / deaths</label><b>${s.st ? `${s.kos}/${s.deaths}` : "–"}</b></div><div class="mt"><label>Damage</label><b>${s.st ? Math.round(s.dealt) + "%" : "–"}</b></div>`;
    $("#mfoot").innerHTML = ctx.drill ? `<span class="k">Drill:</span> ${esc(ctx.drill)}` : s.last ? `<span class="k">Last:</span> ${esc(s.last)}` : ""; return;
  }
  if (inGame && live) {
    const s = live, lc = pct(s.lcStock.ok, s.lcStock.total), lg = pct(s.lcGame.ok, s.lcGame.total), mt = pct(s.missedTechs, s.techs);
    $("#mtitle").textContent = `${s.meta.myChar} vs ${s.meta.oppChar}`; $("#msub").textContent = `${s.me?.stocks ?? "–"}–${s.opp?.stocks ?? "–"} · ${s.me?.percent ?? 0}% / ${s.opp?.percent ?? 0}%`;
    $("#mtiles").innerHTML = `<div class="mt"><label>LC · stock</label><b class="${tone(lc, 80, 60)}">${s.lcStock.ok}/${s.lcStock.total}</b></div>
      <div class="mt"><label>LC · game</label><b class="${tone(lg, 80, 60)}">${lg == null ? "–" : lg + "%"}</b></div>
      <div class="mt"><label>Techs</label><b class="${tone(mt, 20, 40, true)}">${s.techs - s.missedTechs}/${s.techs}</b></div>`;
  } else {
    const s = ctx.session || {};
    $("#mtitle").textContent = "Melee Coach"; $("#msub").textContent = "waiting for a game";
    $("#mtiles").innerHTML = `<div class="mt"><label>Session</label><b class="${s.w >= s.l ? "good" : "bad"}">${s.n ? `${s.w}–${s.l}` : "–"}</b></div>
      <div class="mt"><label>L-cancels</label><b>${s.lc == null ? "–" : s.lc + "%"}</b></div><div class="mt"><label>Techs missed</label><b>${s.tech == null ? "–" : s.tech + "%"}</b></div>`;
  }
  const sc = ctx.scout;
  // Gentleman aid: right after an attempt, the foot shows how it went (and this game's count)
  if (inGame && gent.last && Date.now() - gent.at < (gent.last.rhythm ? 5000 : 4000)) { const g = gent.last;
    const head = g.ok ? `<span class="good">Gentleman ✓</span>` : `<span class="bad">Rapid jab</span>`;
    // rhythm test: how long the 1st A was held and how early (−) or late (+) the 2nd and 3rd presses were vs the ticks
    const t = g.rhythm && g.timing; const off = (v, aim) => (v == null || aim == null ? "–" : `${v - aim > 0 ? "+" : ""}${v - aim}f`);
    $("#mfoot").innerHTML = t ? `${head} <span class="k">hold ${t.hold ?? "–"}f · 2nd ${off(t.p2, t.t2)} · 3rd ${off(t.p3, t.t3)} · ${gent.ok}/${gent.n}</span>`
      : g.ok ? `${head} <span class="k">${gent.ok}/${gent.n} this game</span>`
      : `${head}${g.presses ? ` <span class="k">· ${g.presses} A presses counted</span>` : ""} <span class="k">· ${gent.ok}/${gent.n}</span>`; return; }
  $("#mfoot").innerHTML = inGame && sc ? (sc.first ? `<span class="k">First game</span> vs ${esc(sc.name)}${sc.note ? ` · ✎ ${esc(sc.note)}` : ""}` : `<span class="k">${esc(sc.name)} ${sc.w}–${sc.l}:</span> ${sc.note ? `✎ ${esc(sc.note)}` : esc(sc.read || "no reads yet")}`)
    : ctx.drill ? `<span class="k">Drill:</span> ${esc(ctx.drill)}` : ctx.focus ? `<span class="k">Focus:</span> ${esc(ctx.focus)}` : "";
}
api.on("mini", (d) => { ctx = { ...ctx, ...d }; draw(); });
api.on("live", (s) => { live = s; inGame = true; draw(); });
api.on("gameStart", () => { inGame = true; live = null; gent = { ok: 0, n: 0, last: null, at: 0 }; draw(); });
api.on("aidEvent", (e) => { if (e?.type !== "gentleman") return; gent.n++; if (e.ok) gent.ok++; gent.last = e; gent.at = Date.now(); draw(); setTimeout(draw, 5100); });
api.on("gameEnd", () => { inGame = false; draw(); });
$("#mclose").onclick = () => api.miniToggle(false);
$("#mexpand").onclick = () => api.showMain();
api.miniReady(); draw();
