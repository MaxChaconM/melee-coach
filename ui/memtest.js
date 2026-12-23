// Settings → Aids → Game memory (test): starts the memory reader and shows what it reads, live, so we can check
// the numbers against the game (VS, Training mode, UnclePunch) before any aid relies on them.
let memSnap = null; const memLast = {}; // per port: the last L-cancel result seen, it only stays set for a moment in the game
const MEM_BTN = [[0x0100, "A"], [0x0200, "B"], [0x0400, "X"], [0x0800, "Y"], [0x0010, "Z"], [0x0040, "L"], [0x0020, "R"], [0x1000, "Start"]];
const MEM_STATUS = { off: "Off", building: "Setting up the reader (first time only, a few seconds)…", searching: "Looking for Dolphin running Melee…", attached: "Reading Melee's memory", idle: "Connected, game paused or on a menu", lost: "Dolphin closed. Looking again…", error: "Stopped" };
const memFmt = (v, d = 0) => (v == null || Number.isNaN(+v) ? "–" : (+v).toFixed(d));
function memRows(f) {
  if (!f || !f.p?.length) return `<div class="sub">${memSnap?.status === "attached" ? "No players in a match right now. Start a match (VS, Training mode or UnclePunch)." : ""}</div>`;
  return `<div class="memtable" role="table" aria-label="Live values per player">
    <div class="memrow head" role="row"><span>Port</span><span>Character</span><span>Stocks · %</span><span>Action</span><span>Air</span><span>Hitstun</span><span>L-cancel</span><span>Stick</span><span>L / R</span><span>Buttons</span></div>
    ${f.p.map((p) => { const lc = memLast[p.port];
      const held = MEM_BTN.filter(([b]) => p.held & b).map(([, n]) => n).join(" ") || "–";
      return `<div class="memrow" role="row"><span>P${p.port} <span class="sub">${p.type === 1 ? "CPU" : p.type === 0 ? "Human" : "?"}</span></span>
        <span>${esc(CHAR_IDS[p.char] || `#${p.char}`)}</span><span>${p.stocks} · ${memFmt(p.percent)}%</span>
        <span>${p.action} <span class="sub">${esc(typeof STATE_NAMES === "function" ? STATE_NAMES(p.action) || "" : "")}</span> <span class="sub">f${memFmt(p.aframe)}</span></span>
        <span>${p.air ? "air" : "ground"}</span><span>${+p.hitstun ? memFmt(p.hitstun) : "–"}</span>
        <span>${lc ? `<b class="${lc.v === 1 ? "good" : "bad"}">${lc.v === 1 ? "✓" : "✗"}</b> <span class="sub">${Math.round((Date.now() - lc.at) / 1000)}s ago</span>` : "–"}</span>
        <span>${memFmt(p.jx, 2)}, ${memFmt(p.jy, 2)}</span><span>${memFmt(p.l, 2)} / ${memFmt(p.r, 2)}</span><span>${held}</span></div>`; }).join("")}
  </div>`;
}
function memLiveHtml() {
  const s = memSnap || { status: "off" }, f = s.frame;
  const st = MEM_STATUS[s.status] || s.status;
  return `<div class="memstat"><span class="pill ${s.status === "attached" ? "on" : ""}"><span class="dot"></span>${esc(st)}</span>
      ${s.process ? `<span class="sub">${esc(s.process)} · ${esc(s.game || "")}</span>` : ""}
      ${f && s.status === "attached" ? `<span class="sub">frame ${f.f} · scene ${(f.scene >>> 0).toString(16)}${s.coverage != null ? ` · saw ${s.coverage}% of frames` : ""}</span>` : ""}</div>
    ${s.error ? `<div class="bad" style="margin-top:8px">${esc(s.error)}</div>` : ""}
    ${s.running && s.status === "attached" ? memRows(f) : ""}`;
}
function memCard() {
  const on = !!memSnap?.running;
  return `<section class="card"><h2>Game memory (test)</h2><div class="sub" style="margin:4px 0 12px">Reads Melee's state straight from Dolphin, so aids could work in Training mode and UnclePunch too. It only reads; it never changes the game. Start the test, then play: the numbers below should match what you see.</div>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn ${on ? "" : "primary"}" data-memtest="${on ? 0 : 1}">${on ? "Stop test" : "Start test"}</button></div>
    <div id="memLive" style="margin-top:12px">${memLiveHtml()}</div></section>`;
}
function bindMem(el) {
  $$("[data-memtest]", el).forEach((b) => b.onclick = async () => { b.disabled = true; memSnap = await api.memTest(b.dataset.memtest === "1"); render(); });
}
window.coach.on("mem", (s) => {
  memSnap = s;
  for (const p of s.frame?.p || []) if (p.lc === 1 || p.lc === 2) { const was = memLast[p.port]; if (!was || was.f !== s.frame.f) memLast[p.port] = { v: p.lc, at: Date.now(), f: s.frame.f }; }
  const box = document.getElementById("memLive"); if (box) box.innerHTML = memLiveHtml();
  const btn = document.querySelector("[data-memtest]"); if (btn && (btn.dataset.memtest === "1") === !!s.running) render();
});
window.coach.memState?.().then((s) => { memSnap = s; });
