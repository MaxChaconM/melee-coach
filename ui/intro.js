// Launch intro and first-run setup guide.
// Every launch: the logo assembles itself (gate ring draws in, the cap drops, the C's draw), while the app loads and
// checks for an update. If an update was installed, the intro says so and the app restarts into it. Then the logo
// flies into its place in the top bar and the page rises in. First launch: instead of flying away, the logo moves up
// and the setup guide opens under it (game → what we found → coaching options → done).
const Intro = (() => {
  const el = () => document.getElementById("intro");
  const t0 = performance.now();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let skipped = false, onSkip = null;
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const status = (html) => { const s = document.getElementById("istatus"); if (s) { s.classList.remove("show"); void s.offsetWidth; s.innerHTML = html; s.classList.add("show"); } };

  // click or any key fast-forwards the logo animation
  function armSkip() {
    const go = (e) => { if (e.target.closest && e.target.closest(".iwiz")) return; if (skipped) return; skipped = true; el()?.classList.add("skip"); onSkip && onSkip(); };
    el()?.addEventListener("pointerdown", go); document.addEventListener("keydown", go, { once: true });
  }
  armSkip();

  function setGame(g) {
    const i = el(); if (!i) return; i.dataset.game = g;
    const w = g === "rivals" ? "RIVALS COACH" : "MELEE COACH";
    document.getElementById("iword").innerHTML = w.split("").map((c, n) => `<span style="--i:${n}">${c === " " ? "&nbsp;" : c}</span>`).join("");
    try { localStorage.setItem("mcGame", g); } catch {}
  }

  // the logo flies into the top bar, the backdrop fades and the page rises in
  async function flyOut() {
    const i = el(); if (!i) return;
    const logo = i.querySelector(".ilogo"), target = document.querySelector(".titlebar .logo");
    document.body.classList.remove("intro-on");
    replayEnter();
    if (target && !reduce()) {
      const a = logo.getBoundingClientRect(), b = target.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), sc = b.width / a.width;
      i.classList.add("out");
      const anim = logo.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${sc})` }], { duration: 560, easing: "cubic-bezier(.65,0,.2,1)", fill: "forwards" });
      await anim.finished.catch(() => {});
    } else { i.classList.add("out"); await wait(250); }
    document.body.classList.add("intro-done"); i.remove();
  }
  function replayEnter() {
    const c = document.getElementById("content"); if (!c) return;
    c.classList.remove("enter", "swap"); void c.offsetWidth; c.classList.add("enter"); ui._countUp = true;
    requestAnimationFrame(() => { if (typeof countUp === "function") { ui._countUp = false; countUp(c); } });
    setTimeout(() => c.classList.remove("enter"), 800);
  }

  // ---------------------------------------------------------------- launch
  async function finish({ first }) {
    const i = el(); if (!i) return;
    const flags = await api.introFlags().catch(() => ({}));
    if (flags.noIntro) { i.remove(); document.body.classList.remove("intro-on"); document.body.classList.add("intro-done"); if (first) showWelcome(); return; }
    setGame(cfg.game || "melee");
    const just = await (window.__justUpdated || Promise.resolve({}));
    if (just?.from) status(`<b>Updated to v${esc(just.to)}</b>`);
    // let the logo finish assembling (about 1.5 s from the first frame), checking for an update meanwhile
    const assembled = new Promise((r) => { onSkip = r; setTimeout(r, Math.max(0, (reduce() ? 300 : 2050) - (performance.now() - t0))); });
    let updDone = false;
    const upd = (cfg.updateRepo && cfg.updateOnLaunch !== false ? api.launchUpdate(3000).catch(() => ({})) : Promise.resolve({})).then((x) => { updDone = true; return x; });
    await assembled;
    if (!updDone && !just?.from) status("Checking for updates…");
    const r = await Promise.race([upd, wait(skipped ? 300 : 1000).then(() => ({ state: "pending" }))]);
    if (r?.state === "applied") {
      status(`<b>Installing v${esc(r.version)}</b><span>Restarting into the new version…</span>`); i.classList.add("updating");
      $("#updToast") && ($("#updToast").hidden = true);
      await wait(1100); api.restartApp(); return;
    }
    status(just?.from ? `<b>Updated to v${esc(just.to)}</b>` : "");
    if (first) return guide();
    await wait(just?.from ? 500 : 120);
    flyOut();
  }

  // ---------------------------------------------------------------- first-run guide
  let step = 0, imp = null, tick = null;
  const STEPS = ["game", "found", "coach", "done"];
  window.coach.on("import", (p) => { imp = p; });
  async function guide() {
    document.body.classList.add("intro-guide");
    const i = el(); i.classList.add("guide");
    status("");
    const wiz = document.createElement("div"); wiz.className = "iwiz"; wiz.setAttribute("role", "dialog"); wiz.setAttribute("aria-label", "Set up Melee Coach");
    i.appendChild(wiz);
    try { const d = await api.detectSlippi(); if (d?.connectCode && !cfg.connectCode) cfg = await api.setConfig({ connectCode: d.connectCode }); } catch {}
    draw();
  }
  function draw(dir = 1) {
    const wiz = document.querySelector(".iwiz"); if (!wiz) return;
    clearInterval(tick); tick = null;
    const g = cfg.game || "melee", s = STEPS[step];
    const dots = `<div class="iwdots">${STEPS.map((_, n) => `<i class="${n === step ? "on" : n < step ? "done" : ""}"></i>`).join("")}</div>`;
    const nav = (nextLabel = "Next", back = step > 0) => `<div class="iwnav">${back ? `<button class="btn" data-iw="back">Back</button>` : `<button class="linkbtn" data-iw="skip">Skip setup</button>`}
      <span style="flex:1"></span><button class="btn primary" data-iw="next">${nextLabel} →</button></div>`;
    let body = "";
    if (s === "game") body = `<div class="eyebrow">Step 1 of 3</div><h2>Which game do you play?</h2><p class="sub">You can switch anytime from the top bar.</p>
      <div class="iwgames"><button class="iwgame melee ${g === "melee" ? "on" : ""}" data-iwgame="melee"><b>Melee</b><span>Slippi or Melee Unlocked: live L-cancel and tech coaching, clips, matchups</span></button>
        <button class="iwgame rivals ${g === "rivals" ? "on" : ""}" data-iwgame="rivals"><b>Rivals of Aether II</b><span>Your stats, game history, matchups and OBS clips</span></button></div>${nav()}`;
    if (s === "found") body = `<div class="eyebrow">Step 2 of 3</div><h2>Here's what we found</h2><p class="sub">${g === "rivals" ? "Rivals 2 keeps your stats on this PC; nothing to sign in to." : "Melee Coach reads the replays Slippi already saves. Nothing is uploaded."}</p>
      <ul class="iwfound" id="iwfound">${foundItems()}</ul>${nav()}`;
    if (s === "coach") body = g === "rivals"
      ? `<div class="eyebrow">Step 3 of 3</div><h2>While you play</h2><p class="sub">Change any of this later in Settings.</p>
        <div class="iwopts">${opt("miniAuto", "Compact view during games", "A small always-on-top window with your live numbers", cfg.miniAuto)}
          <div class="iwopt"><span><b>OBS clips</b><span class="sub">Save a video of every game to rewatch in Review</span></span><button class="btn" data-iw="obs">${cfg.obs?.enabled ? "On ✓" : "Set up after this"}</button></div></div>${nav()}`
      : `<div class="eyebrow">Step 3 of 3</div><h2>Coaching while you play</h2><p class="sub">Change any of this later in Settings → Aids.</p>
        <div class="iwopts"><div class="iwopt"><span><b>Ding on a clean L-cancel</b><span class="sub">A short sound so you can feel your timing</span></span>
          <div class="seg">${[["off", "Off"], ["training", "Vs CPU"], ["always", "Always"]].map(([k, l]) => `<button class="${(cfg.aids?.lcDing || "off") === k ? "on" : ""}" data-iwding="${k}">${l}</button>`).join("")}</div></div>
          ${opt("voice", "Voice callouts", "Short spoken reminders, like a missed tech or your weekly focus", cfg.voice !== false)}
          ${opt("miniAuto", "Compact view during games", "A small always-on-top window with your live numbers", cfg.miniAuto)}</div>${nav()}`;
    if (s === "done") { const who = cfg.connectCode || (g === "rivals" ? r2?.tag : null);
      body = `<div class="iwdone"><div class="iwcheck">✓</div><h2>You're all set${who ? `, ${esc(who)}` : ""}</h2>
        <p class="sub">${g === "rivals" ? "Play some games: your stats, matchups and highlights fill in by themselves." : games.length ? `${games.length} games are ready to look through. Start with Home for your last session.` : "Play with Melee Coach open, and your games show up here as you play."}</p></div>
        ${nav("Let's go", true)}`; }
    wiz.innerHTML = `${dots}<div class="iwbody ${dir > 0 ? "fwd" : "back"}">${body}</div>`;
    bindWiz(wiz);
    if (s === "found") tick = setInterval(() => { const ul = document.getElementById("iwfound"); if (ul) ul.innerHTML = foundItems(); else clearInterval(tick); bindFound(); }, 600);
    bindFound();
  }
  const opt = (k, title, sub, on) => `<label class="iwopt"><span><b>${title}</b><span class="sub">${sub}</span></span><span class="iwtog"><input type="checkbox" data-iwset="${k}" ${on ? "checked" : ""}><i></i></span></label>`;
  function foundItems() {
    const row = (state, title, detail, extra = "") => `<li class="${state}"><span class="iwic">${state === "ok" ? "✓" : state === "busy" ? "" : state === "info" ? "i" : "!"}</span><span class="iwt"><b>${title}</b><span class="sub">${detail}</span></span>${extra}</li>`;
    if ((cfg.game || "melee") === "rivals") {
      const ok = r2?.available;
      return row(ok ? "ok" : "warn", "Rivals of Aether II", ok ? `Found · tag ${esc(r2.tag || "–")}` : "Not found on this PC yet. Play a game and it shows up.")
        + row(ok && r2.games.length ? "ok" : "info", "Your games", ok && r2.games.length ? `${r2.games.length} games with stats` : "They show up as you play")
        + row("info", "OBS clips", "Optional. Set up in the next step or later in Settings");
    }
    const importing = imp && imp.done !== true && imp.total;
    const replays = games.length ? row("ok", "Replays", `<span class="iwnum">${games.length}</span> games${importing ? ` · reading ${imp.done}/${imp.total}` : ""}`)
      : importing ? row("busy", "Reading your replays…", `${imp.done} of ${imp.total}`)
      : row("warn", "Replays", (cfg.importFolders || []).length ? "No replays in your folders yet" : "No replay folder found", `<button class="btn" data-iw="folder">Choose folder</button>`);
    const code = cfg.connectCode ? row("ok", "Connect code", esc(cfg.connectCode))
      : row("warn", "Connect code", "So the coach knows which player is you", `<input class="iwcode" data-iwcode placeholder="ABCD#123" maxlength="9" spellcheck="false">`);
    const mainName = Number.isInteger(cfg.learnedMainId) ? CHAR_IDS[cfg.learnedMainId] : null;
    const main = mainName ? row("ok", "Your main", `${chip(mainName, 22)} ${esc(mainName)}`) : row("info", "Your main", "Learned after a few online games");
    const icons = Object.keys(ICONS).length ? row("ok", "Character icons", "From Slippi Launcher") : row("info", "Character icons", "Slippi Launcher not found, letter badges instead");
    const clip = ui.clipOk === undefined ? row("busy", "Clip playback", "Checking…") : ui.clipOk ? row("ok", "Clip playback", "Slippi playback found") : row("info", "Clip playback", "Needed for video clips. Set up later in Settings");
    return replays + code + main + icons + clip;
  }
  function bindFound() {
    const f = document.querySelector('.iwiz [data-iw="folder"]'); if (f) f.onclick = async () => { const d = await api.pickFolder(); if (d) { cfg = await api.setConfig({ importFolders: [...(cfg.importFolders || []), d] }); api.import({}); } };
    const c = document.querySelector(".iwiz [data-iwcode]"); if (c && !c.dataset.b) { c.dataset.b = 1; c.onchange = async () => { const v = c.value.trim().toUpperCase(); if (/^[A-Z0-9]{1,7}#\d{1,4}$/.test(v)) cfg = await api.setConfig({ connectCode: v }); }; c.onfocus = () => { clearInterval(tick); tick = null; }; }
  }
  function bindWiz(wiz) {
    wiz.querySelectorAll("[data-iwgame]").forEach((b) => b.onclick = async () => { const g = b.dataset.iwgame; cfg = await api.setConfig({ game: g }); setGame(g);
      if (g === "rivals" && !r2) r2 = await api.r2Data(); applyGame(); render(); draw(0); });
    wiz.querySelectorAll("[data-iwding]").forEach((b) => b.onclick = async () => { cfg = await api.setConfig({ aids: { ...(cfg.aids || {}), lcDing: b.dataset.iwding } }); draw(0); });
    wiz.querySelectorAll("[data-iwset]").forEach((c) => c.onchange = async () => { cfg = await api.setConfig({ [c.dataset.iwset]: c.checked }); });
    const nav = (k) => wiz.querySelector(`[data-iw="${k}"]`);
    if (nav("next")) nav("next").onclick = () => { if (step >= STEPS.length - 1) return done(); step++; draw(1); };
    if (nav("back")) nav("back").onclick = () => { step = Math.max(0, step - 1); draw(-1); };
    if (nav("skip")) nav("skip").onclick = () => done();
    if (nav("obs")) nav("obs").onclick = () => { ui._afterGuide = "rivals"; nav("obs").textContent = "Opens after setup ✓"; };
    if (STEPS[step] !== "found") setTimeout(() => wiz.querySelector(".btn.primary")?.focus(), 50);
  }
  async function done() {
    clearInterval(tick); cfg = await api.setConfig({ onboarded: true });
    const i = el(); document.body.classList.remove("intro-guide"); i.classList.remove("guide"); i.querySelector(".iwiz")?.classList.add("leave");
    await wait(220); i.querySelector(".iwiz")?.remove();
    view = "home"; $$(".rail button").forEach((x) => x.classList.toggle("on", x.dataset.view === view)); render();
    await flyOut();
    if (ui._afterGuide) { const t = ui._afterGuide; ui._afterGuide = null; go("settings", { setTab: t }); }
  }

  // Settings → "Replay intro" / "Run setup again"
  async function replay(withGuide) {
    const html = window.__introHTML; if (!html) return;
    document.body.insertAdjacentHTML("afterbegin", html); document.body.classList.add("intro-on"); document.body.classList.remove("intro-done");
    setGame(cfg.game || "melee"); skipped = false; armSkip();
    await new Promise((r) => { onSkip = r; setTimeout(r, reduce() ? 300 : 1600); });
    if (withGuide) { step = 0; return guide(); }
    flyOut();
  }
  return { finish, replay };
})();
// keep a copy of the intro markup so Settings can play it again
window.__introHTML = document.getElementById("intro")?.outerHTML;
document.body.classList.add("intro-on");
