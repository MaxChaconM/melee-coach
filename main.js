// Melee Coach — Electron main process: window, tray, settings, live feed, replay import.
const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, nativeImage, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { Store } = require("./engine/store");
const { LiveFeed, listReplays, importFiles, expand } = require("./engine/feed");
const { ClipRenderer } = require("./engine/clips");

if (process.env.MC_USERDATA) app.setPath("userData", process.env.MC_USERDATA); // dev/testing only
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const USER = app.getPath("userData");
const CFG_FILE = path.join(USER, "config.json");
// app log for problem reports: everything printed by the app, kept to ~2 MB
const LOG_FILE = path.join(USER, "app.log");
try { if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 2e6) fs.renameSync(LOG_FILE, LOG_FILE.replace(/\.log$/, ".old.log")); } catch {}
for (const lvl of ["log", "warn", "error"]) { const orig = console[lvl].bind(console);
  console[lvl] = (...a) => { orig(...a);
    // the Slippi connection library prints this every retry while Dolphin isn't open; it's not a problem, so keep it out of the log
    if (a.length === 1 && a[0] instanceof Error && a[0].message === "failed" && /enet/.test(a[0].stack || "")) return;
    try { fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${lvl === "log" ? "" : lvl.toUpperCase() + " "}${a.map((x) => (x instanceof Error ? x.stack : typeof x === "string" ? x : JSON.stringify(x))).join(" ")}\n`); } catch {} }; }
process.on("uncaughtException", (e) => console.error("[uncaught]", e));
process.on("unhandledRejection", (e) => console.error("[unhandled]", e));
const DEFAULTS = {
  connectCode: "", myPort: null, host: "127.0.0.1", port: 51441,
  callouts: { lcancel: true, missedTech: true, gentMiss: true }, lcancelSuccessTick: false, voice: true, cueVolume: 0.6,
  aids: { lcDing: "always", techDing: "always", lcTiming: "training", techTiming: "training", gentDing: "training", gentRhythm: "off", leadMs: 50 }, practiceMode: false,
  uiScale: 1, closeToTray: true, startWithWindows: false,
  importFolders: [path.join(os.homedir(), "Downloads", "MeleeUnlocked-0.9.201-win64", "MeleeUnlocked-0.9.201", "Replays"),
                  path.join(os.homedir(), "Documents", "Slippi")],
  importSinceDays: 0,
  game: "melee", r2Notes: {}, clipsAuto: false, clipsFast: true, clipsPrep: true, clipsPrepGames: 10, clipsIdleMin: 5, railCollapsed: false, updateRepo: "MaxChaconM/melee-coach", theme: "melee", obs: { enabled: false, host: "127.0.0.1", port: 4455, password: "", autoRivals: true }, clipsPerGame: 3, clipsKeepDays: 30, isoPath: "", playbackDolphinDir: "",
  targets: { lc: 80, tech: 20, opk: 5, dpo: 25, neutral: 55, gent: 80, knee: 70, ledge: 45, getup: 50 },
};
let cfg = loadConfig();
// 0.16: dings replace the buzz by default (the miss sounds stay available under Settings → Aids)
if (!cfg.aidsMigrated) { cfg.callouts = { ...cfg.callouts, lcancel: false, missedTech: false }; cfg.aidsMigrated = true; try { saveConfig(); } catch {} }
function loadConfig() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CFG_FILE, "utf8")); } catch {}
  // existing installs skip the first-run welcome; a brand-new install shows it
  if (fs.existsSync(CFG_FILE)) c.onboarded ??= true;
  if (!fs.existsSync(CFG_FILE)) {
  }
  if (!c.updateRepo) delete c.updateRepo; // empty means "use the default repository"
  return { ...DEFAULTS, ...c, callouts: { ...DEFAULTS.callouts, ...(c.callouts || {}) }, targets: { ...DEFAULTS.targets, ...(c.targets || {}) }, aids: { ...DEFAULTS.aids, ...(c.aids || {}) } };
}
function saveConfig() { fs.mkdirSync(USER, { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2)); }
const getCfg = () => cfg;

const store = new Store(path.join(USER, "games"));
// Your main, learned from online games where your connect code identified you. In local games without a
// code or a set port, a lone player on that character is taken to be you (instead of assuming port 1).
function learnMain() {
  try {
    const { CHAR } = require("./engine/coach"); const n = {};
    for (const g of store.list()) if (g.myCode && g.myChar) n[g.myChar] = (n[g.myChar] || 0) + 1;
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    const id = top && top[1] >= 5 ? CHAR.indexOf(top[0]) : -1;
    if (id >= 0 && cfg.learnedMainId !== id) { cfg.learnedMainId = id; saveConfig(); }
  } catch {}
}
const clips = new ClipRenderer({ userData: USER, ffmpeg: (() => { const v = path.join(__dirname, "vendor", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"); return fs.existsSync(v) ? v : path.join(USER, "bin", "ffmpeg.exe"); })(),
  getCfg: () => cfg, log: (m) => console.log(m),
  windowRect: () => { try { return require("electron").screen.getPrimaryDisplay().workArea; } catch { return null; } } });
clips.on((ev) => send("clip", ev));
// Whole matches are recorded once (in real time) and every event in the match plays from that one video.
// Recording waits until you take a break so Dolphin never pops up between games.
function requestMatch(g, bg = false, force = false) { return clips.request({ replay: g.file, gameId: g.id, frame: "full", end: Math.max(0, (g.durationFrames || 0) - 1), bg, force }); }
// Clip window around an event: 2.5 s before it, 2 s after it ends (same as Review asks for).
function clipRange(g, frame, end) { return { start: Math.max(-123, frame - 150), end: Math.min(Math.max(0, (g.durationFrames || 0) - 1), (end ?? frame) + 120) }; }
function requestEventClip(g, frame, end, bg = false) { return clips.request({ replay: g.file, gameId: g.id, frame, ...clipRange(g, frame, end), bg }); }
// While you're away: clips of the highlights and costly mistakes from your last 10 games only,
// so Review opens instantly without ever working through your whole history.
function queuePrepClips() {
  if (cfg.clipsPrep === false) return;
  for (const g of store.list().filter((x) => x.file).slice(0, cfg.clipsPrepGames ?? 10)) {
    if (clips.has(g.id, "full")) continue;
    const hl = (g.highlights || []).filter((h) => h.end && h.score >= 4).sort((a, b) => b.score - a.score).slice(0, 3);
    const ms = (g.moments || []).filter((m) => m.severity >= 2).slice(0, 3);
    for (const h of hl) requestEventClip(g, h.frame, h.end, true).catch(() => {});
    for (const m of ms) requestEventClip(g, m.frame, m.frame, true).catch(() => {});
  }
}
function queueAutoClips(sinceMs) {
  if (!cfg.clipsAuto) return;
  for (const g of store.list().filter((x) => x.file).slice(0, 5)) { // full matches: last 5 games at most
    if (Date.parse(g.startedAt) < sinceMs || clips.hasSeamless(g.id)) continue;
    requestMatch(g, true, clips.has(g.id, "full")).catch(() => {}); // re-record older stitched ones in one pass
  }
}
let inGame = false, idleTimer = null, recapTimer = null;
// End-of-session recap: 10 minutes after the last game, if the session had at least 3 games.
function scheduleRecap() {
  clearTimeout(recapTimer);
  recapTimer = setTimeout(() => {
    if (inGame) return;
    const list = store.list(); if (!list.length) return;
    const sess = [list[0]]; for (let i = 1; i < list.length; i++) { if (Date.parse(sess[sess.length - 1].startedAt) - Date.parse(list[i].startedAt) > 2 * 3600e3) break; sess.push(list[i]); }
    const real = sess.filter((g) => !g.vsCpu && g.complete !== false); if (real.length < 3) return;
    const w = real.filter((g) => g.result === "win").length, l = real.filter((g) => g.result === "loss").length;
    const lcOk = real.reduce((a, g) => a + (g.totals?.lcOk || 0), 0), lcT = real.reduce((a, g) => a + (g.totals?.lcTotal || 0), 0);
    const body = `${w}–${l} over ${real.length} games${lcT ? ` · L-cancels ${Math.round((100 * lcOk) / lcT)}%` : ""}. Click for your recap.`;
    send("recap", { at: new Date().toISOString() });
    try { const { Notification } = require("electron"); const n = new Notification({ title: "Session recap", body }); n.on("click", () => { if (win) { win.show(); win.focus(); send("goto", { view: "home" }); } }); n.show(); } catch {}
  }, (cfg.recapIdleMin ?? 10) * 60e3);
}
function holdClipsForPlay() { inGame = true; clearTimeout(idleTimer); clearTimeout(recapTimer); clips.pause(); }
function releaseClipsLater() {
  inGame = false; clearTimeout(idleTimer); clips.gameOver();
  idleTimer = setTimeout(() => { if (!inGame) { queuePrepClips(); clips.resume(); } }, (cfg.clipsIdleMin ?? 5) * 60e3);
}
let win = null, tray = null, quitting = false, feed = null;
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data);
  if (mini && !mini.isDestroyed() && MINI_CH.has(ch)) mini.webContents.send(ch, data); };

// ---------------------------------------------------------------- compact view: small always-on-top window
const MINI_CH = new Set(["live", "gameStart", "gameEnd"]);
let mini = null, miniLast = {};
function openMini() {
  if (mini && !mini.isDestroyed()) { mini.showInactive(); return; }
  const b = cfg.miniBounds || {}; const { screen } = require("electron"); const wa = screen.getPrimaryDisplay().workArea;
  mini = new BrowserWindow({ width: 340, height: 150, x: b.x ?? wa.x + wa.width - 360, y: b.y ?? wa.y + 20, frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: true, show: false, title: "Melee Coach · compact",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false } });
  mini.setAlwaysOnTop(true, "screen-saver"); mini.setVisibleOnAllWorkspaces(true);
  mini.loadFile(path.join(__dirname, "ui", "mini.html")); mini.once("ready-to-show", () => mini.showInactive());
  const save = () => { if (mini && !mini.isDestroyed()) { const [x, y] = mini.getPosition(); cfg = { ...cfg, miniBounds: { x, y } }; saveConfig(); } };
  mini.on("moved", save); mini.on("closed", () => { mini = null; });
}
function closeMini() { if (mini && !mini.isDestroyed()) mini.close(); mini = null; }
ipcMain.handle("miniToggle", (_e, on) => { const want = on ?? !(mini && !mini.isDestroyed()); want ? openMini() : closeMini(); send("miniState", want); return want; });
ipcMain.on("miniPush", (_e, d) => { miniLast = { ...miniLast, ...d }; if (mini && !mini.isDestroyed()) mini.webContents.send("mini", d); });
ipcMain.on("miniReady", () => { if (mini && !mini.isDestroyed()) mini.webContents.send("mini", miniLast); });
ipcMain.on("showMain", () => { if (win) { win.show(); win.focus(); } });

// Audio cues are played by the window (Web Audio), so they keep working while it's hidden in the tray.
const audio = { live: true, play: (name) => send("cue", name), say: (text) => send("say", text), event: (e) => { learnGentleman(e); send("aidEvent", e); try { if (mini && !mini.isDestroyed()) mini.webContents.send("aidEvent", e); } catch {} } };
// Gentleman rhythm: keep the timing of your last 30 clean gentlemen (vs CPU) and aim the ticks at their middle value
function learnGentleman(e) {
  if (e?.type !== "gentleman" || !e.ok || !e.rhythm || !e.timing) return;
  const t = e.timing; if (t.p2 == null || t.p3 == null || t.p2 > 40 || t.p3 > 40) return;
  const g = cfg.gentRhythm || {}; const sm = [...(g.samples || []), [t.p2, t.p3, t.hold]].slice(-30);
  const med = (i) => { const v = sm.map((x) => x[i]).filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
  cfg.gentRhythm = sm.length >= 3 ? { samples: sm, t2: med(0), t3: med(1), hold: med(2) ?? 5 } : { samples: sm };
  saveConfig();
}

function createWindow(show = true) {
  win = new BrowserWindow({
    width: +(process.env.MC_W || 1440), height: +(process.env.MC_H || 920), minWidth: 720, minHeight: 560, show: false, backgroundColor: "#141518",
    title: "Melee Coach", icon: (process.platform === "win32" && appIconFile()) || path.join(__dirname, "build", "icon.png"),
    titleBarStyle: "hidden", titleBarOverlay: { color: "#101113", symbolColor: "#a3a5ad", height: 40 },
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: false },
  });
  win.loadFile(path.join(__dirname, "ui", "index.html"));
  win.webContents.on("did-finish-load", () => win.webContents.setZoomFactor(cfg.uiScale || 1));
  // taskbar button: tell Windows exactly which icon to use (otherwise it falls back to the icon baked into the .exe at install)
  if (process.platform === "win32") { const ico = appIconFile(); if (ico) try { win.setAppDetails({ appId: "com.maxchacon.meleecoach", appIconPath: ico, appIconIndex: 0, relaunchDisplayName: "Melee Coach" }); } catch (e) { console.log("[icon]", e.message); } }
  win.once("ready-to-show", () => { if (show) win.show(); });
  win.on("close", (e) => { if (!quitting && cfg.closeToTray) { e.preventDefault(); win.hide(); } });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  // Ctrl + / Ctrl - / Ctrl 0 change the UI scale
  win.webContents.on("before-input-event", (e, input) => {
    if (!input.control || input.type !== "keyDown") return;
    const k = input.key;
    if (k === "=" || k === "+") setScale((cfg.uiScale || 1) + 0.1);
    else if (k === "-") setScale((cfg.uiScale || 1) - 0.1);
    else if (k === "0") setScale(1);
    else return;
    e.preventDefault();
  });
}
function setScale(v) {
  cfg.uiScale = Math.round(Math.min(1.6, Math.max(0.7, v)) * 10) / 10; saveConfig();
  if (win) win.webContents.setZoomFactor(cfg.uiScale);
  send("config", cfg);
}
function showWindow() { if (!win) createWindow(); win.show(); if (win.isMinimized()) win.restore(); win.focus(); }

function createTray() {
  // Windows: the multi-size .ico lets the tray pick the sharpest size for the screen's scaling
  const ico = path.join(__dirname, "build", "icon.ico"), trayFile = path.join(__dirname, "build", "tray.png");
  const icon = process.platform === "win32" && fs.existsSync(ico) ? nativeImage.createFromPath(ico)
    : fs.existsSync(trayFile) ? nativeImage.createFromPath(trayFile) : nativeImage.createFromPath(path.join(__dirname, "build", "icon.png")).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip("Melee Coach");
  const menu = () => Menu.buildFromTemplate([
    { label: "Open Melee Coach", click: showWindow },
    { label: feed?.connected ? "● Connected to game" : "Waiting for game…", enabled: false },
    { label: "Compact view", type: "checkbox", checked: !!(mini && !mini.isDestroyed()), click: () => { (mini && !mini.isDestroyed()) ? closeMini() : openMini(); } },
    ...(pendingUpdate ? [{ label: `Restart to update (v${pendingUpdate.version})`, click: () => restartApp() }] : []),
    { type: "separator" },
    { label: "Quit", click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu());
  tray.on("click", showWindow);
  return () => tray.setContextMenu(menu());
}

// ---------------------------------------------------------------- import
let importing = null;
async function runImport(folders, sinceDays) {
  if (importing) return importing;
  importing = (async () => {
    let added = 0, checked = 0;
    try {
      const files = (folders || []).flatMap((f) => { try { return listReplays(f, sinceDays); } catch { return []; } }); checked = files.length;
      send("import", { done: 0, total: Math.max(1, files.length), label: "Checking replays" });
      added = await importFiles(files, store, getCfg, (done, total, n) => send("import", { done, total, added: n }));
      send("import", { done: true, added, checked, label: !folders?.length ? "No replay folders set (Settings → Replays)" : !checked ? "No replays found in your folders" : null });
      if (added) { send("games", {}); learnMain(); }
    } catch (e) { console.log("[import]", e); send("import", { done: true, added, error: e.message, label: "Import failed: " + e.message }); }
    finally { importing = null; }
    return added;
  })();
  return importing;
}

// ---------------------------------------------------------------- IPC
ipcMain.handle("games", () => store.list());
// ---- Rivals of Aether II (light mode)
const { RivalsTracker, mainTag } = require("./engine/rivals");
const { Obs } = require("./engine/obs");
const obs = new Obs({ getCfg: () => cfg, log: (m) => console.log(m) });
// After each Rivals 2 game, save OBS's replay buffer and attach the video to that game.
async function obsSaveFor(ids) {
  if (!cfg.obs?.enabled || cfg.obs?.autoRivals === false) return;
  try { const file = await obs.saveReplay(); if (file) for (const id of ids.slice(-1)) rivals.setClip(id, file); send("obs", { ok: true, file }); }
  catch (e) { console.log("[obs]", e.message); send("obs", { ok: false, error: e.message }); }
}
const rivals = new RivalsTracker({ userData: USER, onChange: () => send("r2", {}), onNew: (ids) => { obsSaveFor(ids); scheduleR2Recap(); }, log: (m) => console.log(m) });
// Rivals 2 session recap: 10 minutes after the last game, if the session had at least 3 games
let r2RecapTimer = null;
function scheduleR2Recap() {
  clearTimeout(r2RecapTimer);
  r2RecapTimer = setTimeout(() => {
    try {
      const { r2Sessions, r2Recap } = require("./engine/rivals"); const s = r2Sessions(rivals.list())[0];
      if (!s || s.games.length < 3 || Date.now() - s.endMs > 60 * 60e3) return;
      const r = r2Recap(s); const { Notification } = require("electron");
      const n = new Notification({ title: `Rivals 2 session: ${r.w}–${r.l}`, body: `${r.n} games${r.withStats ? ` · ${r.kos} KO, ${r.deaths} deaths` : ""}${r.topOpp ? ` · mostly vs ${r.topOpp[0]}` : ""}. Click for your recap.` });
      n.on("click", () => { if (win) { win.show(); win.focus(); } cfg = { ...cfg, game: "rivals" }; saveConfig(); send("config", cfg); send("goto", { view: "home" }); }); n.show();
      send("r2", {});
    } catch (e) { console.log("[r2 recap]", e.message); }
  }, 10 * 60e3);
}
ipcMain.handle("obsStatus", () => { obs.ready = null; try { obs.ws && obs.ws.close(); } catch {} return obs.status(); });
ipcMain.handle("obsSaveNow", async () => { try { const file = await obs.saveReplay(); const g = rivals.list()[0]; if (file && g) rivals.setClip(g.id, file); return { ok: true, file }; } catch (e) { return { ok: false, error: e.message }; } });
ipcMain.handle("clipUrl", (_e, file) => (file && fs.existsSync(file) ? require("url").pathToFileURL(file).href : null));
ipcMain.handle("r2Recap", () => { try { const { r2Sessions, r2Recap } = require("./engine/rivals"); const s = r2Sessions(rivals.list())[0];
  if (!s || s.games.length < 3 || Date.now() - s.endMs > 36 * 3600e3) return null; return r2Recap(s); } catch { return null; } });
ipcMain.handle("r2Data", () => {
  const stats = rivals.stats(); const tag = stats ? mainTag(stats) : null;
  return { available: rivals.available(), root: rivals.root, games: rivals.list(), stats: tag ? stats[tag] : null, tag, myChars: rivals.myChars(stats) };
});
ipcMain.handle("r2Hide", (_e, id) => { rivals.hide(id); return true; });
ipcMain.handle("game", (_e, id) => store.get(id));
ipcMain.handle("config", () => cfg);
ipcMain.handle("status", () => feed ? feed.state() : { connected: false, inGame: false });
ipcMain.handle("setConfig", (_e, patch) => {
  cfg = { ...cfg, ...patch, callouts: { ...cfg.callouts, ...(patch.callouts || {}) }, targets: { ...cfg.targets, ...(patch.targets || {}) }, aids: { ...cfg.aids, ...(patch.aids || {}) } };
  saveConfig();
  if ("uiScale" in patch) setScale(cfg.uiScale);
  if ("startWithWindows" in patch) app.setLoginItemSettings({ openAtLogin: !!cfg.startWithWindows, args: ["--hidden"] });
  return cfg;
});
// ---------------------------------------------------------------- move games between PCs (.mcgames file)
const { exportGames, importGames } = require("./engine/transfer");
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
ipcMain.handle("exportGames", async (_e, { withReplays } = {}) => {
  const r = await dialog.showSaveDialog(win, { title: "Export games", defaultPath: path.join(app.getPath("desktop"), `Melee Coach games ${ymd()}.mcgames`), filters: [{ name: "Melee Coach games", extensions: ["mcgames"] }] });
  if (r.canceled || !r.filePath) return null;
  try { const res = await exportGames({ store, out: r.filePath, withReplays: !!withReplays, extra: { controllers: cfg.controllers || [] }, onProgress: (p) => send("transfer", { ...p, kind: "export" }) });
    console.log(`[transfer] exported ${res.games} games, ${res.replays} replays to ${r.filePath}`); return { ...res, file: r.filePath };
  } catch (e) { console.error("[transfer] export failed", e); return { error: e.message }; }
});
ipcMain.handle("importGames", async () => {
  const r = await dialog.showOpenDialog(win, { title: "Import games", properties: ["openFile"], filters: [{ name: "Melee Coach games", extensions: ["mcgames"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const res = await importGames({ store, file: r.filePaths[0], replayDir: path.join(USER, "imported replays"), onProgress: (p) => send("transfer", { ...p, kind: "import" }) });
    // controller history comes along, merged with this PC's
    const have = new Set((cfg.controllers || []).map((c) => c.from + "|" + c.name)), add = (res.extra.controllers || []).filter((c) => c?.from && c?.name && !have.has(c.from + "|" + c.name));
    if (add.length) { cfg.controllers = [...(cfg.controllers || []), ...add]; saveConfig(); }
    console.log(`[transfer] imported ${res.added} games (${res.skipped} already here), ${res.replays} replays`);
    if (res.added) { send("games", {}); learnMain(); }
    return { ...res, controllersAdded: add.length, cfg };
  } catch (e) { console.error("[transfer] import failed", e); return { error: e.message }; }
});
ipcMain.handle("pickFolder", async () => {
  const r = await dialog.showOpenDialog(win, { properties: ["openDirectory"] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle("import", (_e, { folders, sinceDays } = {}) => runImport(folders || cfg.importFolders, sinceDays ?? cfg.importSinceDays));
ipcMain.handle("openReplay", (_e, file) => file && shell.showItemInFolder(file));
ipcMain.handle("clipInfo", (_e, { gameId, frame }) => {
  const has = clips.has(gameId, frame); const file = clips.clipPath(gameId, frame);
  const queued = clips.queue.some((j) => j.key === `${gameId}_${frame}`);
  return { has, url: has ? require("url").pathToFileURL(file).href + "?v=" + Math.round(fs.statSync(file).mtimeMs) : null, meta: has ? clips.meta(gameId, frame) : null, queued };
});
ipcMain.handle("renderClip", async (_e, { gameId, frame, end: _end, force }) => {
  const g = store.get(gameId);
  // you asked for it: it goes to the front of the queue and runs now (unless a game is live)
  try { await (frame === "full" ? requestMatch(g || { id: gameId }, false, !!force) : requestEventClip(g || { id: gameId }, frame, _end)); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle("inputs", (_e, { gameId, start, end }) => {
  const g = store.get(gameId); if (!g?.file || !fs.existsSync(g.file)) return null;
  end = Math.min(end, start + 1500);
  try { return require("./engine/inputs").readInputs(g.file, { ...cfg, connectCode: g.myCode || cfg.connectCode }, start, end); } catch (e) { console.log("[inputs]", e.message); return null; }
});
ipcMain.handle("clipQueue", () => ({ pending: clips.queue.map((j) => j.key), busy: clips.busy, hold: clips.hold, inGame }));
ipcMain.handle("clipCheck", () => { const c = clips.check(); return { ok: c.ok, problems: c.problems, exe: c.exe, iso: c.iso, count: fs.readdirSync(clips.dir).filter((f) => f.endsWith(".mp4")).length, fastOk: !clips.fastBroken() }; });
ipcMain.handle("openClips", () => shell.openPath(clips.dir));

// ---------------------------------------------------------------- live updates
// Updates arrive as changed files in this folder. Watch it, tell the UI while files are landing,
// then offer a restart (never forced, and held back while a game is being played).
let pendingUpdate = null;
function readPkg() { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8")); } catch { return {}; } }
function readVersion() { return readPkg().version || app.getVersion(); }
// Updates always write package.json last, so only that file signals "update finished".
// One notice per new version, never for a version that's already running or already announced.
let announced = null;
function announceUpdate() {
  const pk = readPkg(); const v = pk.version;
  if (!v || v === app.getVersion() || v === announced) return;
  announced = v; pendingUpdate = { version: v, notes: pk.notes || [] };
  send("update", { state: "ready", ...pendingUpdate });
  if (!win || !win.isVisible()) {
    try { const { Notification } = require("electron"); const n = new Notification({ title: `Melee Coach ${v} is ready`, body: "Click to restart and use the new version." }); n.on("click", () => restartApp(false)); n.show(); } catch {}
  }
  refreshTrayMenu && refreshTrayMenu();
}
function watchForUpdates() {
  let timer = null;
  try {
    fs.watch(__dirname, { recursive: true }, (_ev, file) => {
      // the GitHub updater writes package.json.new and renames it, so accept both names
      if (!file || !/^package\.json(\.new)?$/.test(path.basename(String(file))) || /node_modules/.test(file)) return;
      clearTimeout(timer);
      timer = setTimeout(announceUpdate, 3000);
    });
  } catch (e) { console.log("[update] can't watch app folder:", e.message); }
}
function restartApp(keepHidden) {
  quitting = true;
  app.relaunch({ args: process.argv.slice(1).filter((a) => keepHidden || a !== "--hidden") });
  app.exit(0);
}
// ---------------------------------------------------------------- update on launch
// Every launch checks for an update straight away. If one is installed while the intro is playing, the intro says so
// and the app restarts into the new version by itself, so nobody has to go to Settings. If the check is slow, it
// finishes in the background and the usual restart pop-up appears instead.
let launchUpdate = Promise.resolve({ state: "off" });
function startLaunchUpdate() {
  if (!cfg.updateRepo || cfg.updateOnLaunch === false) return;
  launchUpdate = checkGithubUpdate(false).catch((e) => ({ state: "error", error: e.message }));
  launchUpdate.then((r) => {
    // started hidden (Windows startup, tray): nobody is watching, so restart into the new version quietly
    if (r?.state === "applied" && process.argv.includes("--hidden") && (!win || !win.isVisible()) && cfg.autoRelaunchedFor !== r.version) {
      cfg.autoRelaunchedFor = r.version; saveConfig(); setTimeout(() => restartApp(true), 1500);
    }
  });
}
ipcMain.handle("launchUpdate", async (_e, ms = 2500) => {
  const r = await Promise.race([launchUpdate, new Promise((res) => setTimeout(() => res({ state: "pending" }), ms))]);
  if (r?.state === "applied") { if (cfg.autoRelaunchedFor === r.version) return { state: "applied-loop", version: r.version }; cfg.autoRelaunchedFor = r.version; saveConfig(); }
  return r;
});
ipcMain.handle("introFlags", () => ({ noIntro: !!process.env.MC_SHOT && !process.env.MC_INTRO }));
// first-run guide: the connect code Slippi Launcher already knows
ipcMain.handle("detectSlippi", () => {
  const out = { connectCode: null };
  for (const f of [path.join(process.env.APPDATA || "", "Slippi Launcher", "netplay", "User", "Slippi", "user.json"), path.join(process.env.APPDATA || "", "Slippi Launcher", "netplay", "user.json")]) {
    try { const j = JSON.parse(fs.readFileSync(f, "utf8")); if (j.connectCode) { out.connectCode = String(j.connectCode).toUpperCase(); break; } } catch {}
  }
  return out;
});
let refreshTrayMenu = null;
ipcMain.handle("restartApp", () => restartApp(false));
ipcMain.handle("pendingUpdate", () => pendingUpdate);
ipcMain.handle("justUpdated", () => {
  const v = app.getVersion(), prev = cfg.lastVersion; if (prev !== v) { cfg.lastVersion = v; saveConfig(); }
  return { from: prev && prev !== v ? prev : null, to: v, notes: readPkg().notes || [] };
});

// ---------------------------------------------------------------- re-analysis
// Games analysed by an older version are re-read from their replay in the background
// (v2 records every move in each combo, which the highlights and Matchups page use).
const ANALYSIS_V = 5; // v3: opponent habits · v4: your in-game name and costume · v5: recoveries and edgeguards
async function upgradeOldGames() {
  const old = store.list().filter((g) => g.file && (g.v || 1) < ANALYSIS_V && fs.existsSync(g.file)).map((g) => g.file);
  if (!old.length) return;
  await importFiles(old, store, getCfg, (done, total) => send("import", { done, total, label: "Updating older games" }), { force: true });
  send("import", { done: true, added: 0, label: "Older games updated" }); send("games", {});
}

// ---------------------------------------------------------------- shortcut icons
// Shortcuts show the icon built into Melee Coach.exe, which only changes with a reinstall. Point the
// Desktop, Start menu and pinned taskbar shortcuts at the app's own icon file so a new logo shows up
// after a normal update, and tell Windows to refresh its icon cache.
// Windows caches icons by file path, so a new logo at the same path keeps showing the old one. We keep a copy of the
// icon whose name changes with its content; shortcuts, the taskbar button and the Apps list point at that copy.
function appIconFile() {
  const src = path.join(__dirname, "build", "icon.ico"); if (!fs.existsSync(src)) return null;
  try { const buf = fs.readFileSync(src); const h = require("crypto").createHash("md5").update(buf).digest("hex").slice(0, 10);
    const dir = path.join(USER, "icons"), dst = path.join(dir, `melee-coach-${h}.ico`);
    if (!fs.existsSync(dst)) { fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) if (f.endsWith(".ico")) try { fs.unlinkSync(path.join(dir, f)); } catch {} fs.writeFileSync(dst, buf); }
    return dst; } catch { return src; }
}
function refreshShortcutIcons() {
  if (process.platform !== "win32") return;
  const ico = appIconFile(); if (!ico) return;
  const stamp = ico + ":" + readVersion(); if (cfg.shortcutIconStamp === stamp) return;
  const roam = app.getPath("appData");
  const links = [path.join(app.getPath("desktop"), "Melee Coach.lnk"), path.join(roam, "Microsoft", "Windows", "Start Menu", "Programs", "Melee Coach.lnk"),
    path.join(roam, "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar", "Melee Coach.lnk")];
  let changed = 0;
  for (const l of links) { try { if (!fs.existsSync(l)) continue; const cur = shell.readShortcutLink(l); if (cur.icon === ico) continue;
    if (shell.writeShortcutLink(l, "update", { icon: ico, iconIndex: 0 })) changed++; } catch (e) { console.log("[shortcut]", l, e.message); } }
  // Apps list (Settings → Apps) icon
  try { require("child_process").execFile("reg", ["add", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{b9fc2113-cd6d-5d8b-913e-a773f877b03a}", "/v", "DisplayIcon", "/d", ico, "/f"], { windowsHide: true }, () => {}); } catch {}
  if (changed) try { require("child_process").execFile("ie4uinit.exe", ["-show"], { windowsHide: true }, () => {}); } catch {}
  cfg.shortcutIconStamp = stamp; saveConfig(); console.log(`[shortcut] updated ${changed} shortcut icon(s)`);
}

// ---------------------------------------------------------------- GitHub updates
async function checkGithubUpdate(manual) {
  if (!cfg.updateRepo) return { state: "off" };
  try {
    const r = await require("./engine/updater").checkAndApply({ repo: cfg.updateRepo, current: readVersion(), appDir: __dirname, log: (m) => console.log(m) });
    if (r.state === "installer") send("update", { state: "installer", version: r.version, url: r.url });
    if (r.state === "applied" || r.state === "current") announceUpdate(); // don't rely on the folder watcher for our own writes
    return r;
  } catch (e) { console.log("[update]", e.message); return { state: "error", error: e.message }; }
}
// Character head icons: Slippi Launcher keeps its stock icons as plain PNGs (stock-icon-<char>-<costume>.png) in its
// install folder; we read them from the player's own install at runtime. Nothing is bundled; without it the UI shows letters.
let stockIconCache = null;
ipcMain.handle("stockIcons", () => {
  if (stockIconCache) return stockIconCache;
  const la = process.env.LOCALAPPDATA || "";
  const dirs = [cfg.slippiLauncherPath, path.join(la, "Programs", "slippi-launcher"), path.join(la, "Programs", "Slippi Launcher")].filter(Boolean)
    .map((d) => path.join(d, "resources", "app.asar.unpacked", "images"));
  const out = {};
  for (const d of dirs) { let files = []; try { files = fs.readdirSync(d); } catch { continue; }
    for (const f of files) { const m = /^stock-icon-(\d+)-(\d+)\.png$/i.exec(f); if (!m || out[`${m[1]}-${m[2]}`]) continue;
      try { out[`${m[1]}-${m[2]}`] = "data:image/png;base64," + fs.readFileSync(path.join(d, f)).toString("base64"); } catch {} }
    if (Object.keys(out).length) break; }
  stockIconCache = out; return out;
});
// Portrait for Home: your own image → texture pack → default Melee art read from your ISO (per cfg.artSource)
const DEFAULT_ART = path.join(USER, "default-art");
ipcMain.handle("charArt", (_e, { char, index }) => {
  try {
    const art = require("./engine/art"), van = require("./engine/vanilla");
    const custom = (cfg.artCustom || {})[char]; if (custom) { const r = art.charArt(char, 0, [], custom); if (r.found) return r; }
    const src = cfg.artSource || "auto"; let packR = null;
    if (src !== "default") { packR = art.charArt(char, index || 0); if (packR.found || src === "pack") return packR; }
    const v = van.ensure(DEFAULT_ART, cfg.isoPath, (m) => console.log(m)); const p = van.portrait(DEFAULT_ART, char, index || 0);
    if (p) return { found: true, vanilla: true, pack: "Melee", ...p };
    return { found: false, pack: packR?.pack || null, reason: packR?.reason || "no-pack", iso: v.iso, isoError: v.error };
  } catch (e) { return { found: false, error: e.message }; }
});
ipcMain.handle("artStatus", (_e, rescan) => {
  const art = require("./engine/art"), van = require("./engine/vanilla");
  if (rescan) { art.rescan(); const st = van.status(DEFAULT_ART, cfg.isoPath); if (!st.ready) van.reset(DEFAULT_ART); }
  const d = rescan ? van.ensure(DEFAULT_ART, cfg.isoPath, (m) => console.log(m)) : van.status(DEFAULT_ART, cfg.isoPath);
  return { ...art.status(), custom: cfg.artCustom || {}, def: d, source: cfg.artSource || "auto" };
});
// Rivals 2: Steam keeps the game's library banner on disk; use it as the Rivals home backdrop (nothing is bundled)
ipcMain.handle("r2Banner", () => {
  const steam = [cfg.steamPath, "C:\\Program Files (x86)\\Steam", "C:\\Program Files\\Steam", path.join(process.env.LOCALAPPDATA || "", "Steam")].filter(Boolean);
  for (const root of steam) for (const rel of [["appcache", "librarycache", "2217000", "library_hero.jpg"], ["appcache", "librarycache", "2217000_library_hero.jpg"], ["appcache", "librarycache", "2217000", "header.jpg"], ["appcache", "librarycache", "2217000_header.jpg"]]) {
    const f = path.join(root, ...rel);
    try { if (fs.existsSync(f)) return "data:image/jpeg;base64," + fs.readFileSync(f).toString("base64"); } catch {}
    // newer Steam versions keep each image in a hashed subfolder
    const dir = path.join(root, "appcache", "librarycache", "2217000");
    try { for (const sub of fs.readdirSync(dir)) { const g = path.join(dir, sub, "library_hero.jpg"); if (fs.existsSync(g)) return "data:image/jpeg;base64," + fs.readFileSync(g).toString("base64"); } } catch {}
  }
  return null;
});
ipcMain.handle("customArt", (_e, k) => { const f = (cfg.artCustom || {})[k]; if (!f) return null; try { return require("./engine/art").charArt(k, 0, [], f); } catch { return null; } });
// Aids: optional sound files (e.g. sounds you extracted from your own copy of Melee) instead of the built-in tones
ipcMain.handle("pickSound", async (_e, key) => {
  const r = await dialog.showOpenDialog(win, { title: "Choose a sound", properties: ["openFile"], filters: [{ name: "Sounds", extensions: ["wav", "mp3", "ogg", "flac", "m4a"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  cfg = { ...cfg, aidSounds: { ...(cfg.aidSounds || {}), [key]: r.filePaths[0] } }; saveConfig(); return cfg;
});
// ---------------------------------------------------------------- Melee's own sounds (from the player's ISO)
// ---- game memory (test): read Melee's state straight from Dolphin, read-only
const { MemReader } = require("./engine/memreader");
const mem = new MemReader(USER, (m) => console.log(m));
let memPushT = 0;
const memSnapshot = () => ({ ...mem.state, running: mem.running, coverage: mem.coverage(), frame: mem.last });
mem.on("status", () => send("mem", memSnapshot()));
mem.on("frame", () => { const now = Date.now(); if (now - memPushT > 100) { memPushT = now; send("mem", memSnapshot()); } });
ipcMain.handle("memTest", async (_e, on) => { if (on) await mem.start(); else mem.stop(); return memSnapshot(); });
ipcMain.handle("memState", () => memSnapshot());
const meleeSnd = require("./engine/meleesounds");
const MS_DIR = () => path.join(USER, "melee-sounds");
const msList = () => { const x = meleeSnd.load(MS_DIR()); return x ? x.list.filter((s) => fs.existsSync(s.file)) : null; };
const msPublic = (l) => l && l.map(({ i, id, dur, rate }) => ({ i, id, dur, rate }));
ipcMain.handle("meleeSounds", () => msPublic(msList()));
ipcMain.handle("meleeSoundsLoad", () => {
  try { const iso = cfg.isoPath || require("./engine/vanilla").slippiIsoPath();
    if (!iso || !fs.existsSync(iso)) return { error: "Melee ISO not found. Set it in Settings → Replays & clips (or in Slippi Launcher)." };
    const list = meleeSnd.extract(iso, MS_DIR()); console.log(`[sounds] read ${list.length} sounds from the ISO`); return { list: msPublic(list) };
  } catch (e) { console.error("[sounds]", e); return { error: e.message }; }
});
ipcMain.handle("readMeleeSound", (_e, i) => { const s = (msList() || []).find((x) => x.i === i); if (!s) return null; const b = fs.readFileSync(s.file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
ipcMain.handle("useMeleeSound", (_e, { key, i }) => { const s = (msList() || []).find((x) => x.i === i); if (!s || !key) return null;
  cfg = { ...cfg, aidSounds: { ...(cfg.aidSounds || {}), [key]: s.file } }; saveConfig(); return cfg; });
ipcMain.handle("clearSound", (_e, key) => { const a = { ...(cfg.aidSounds || {}) }; delete a[key]; cfg = { ...cfg, aidSounds: a }; saveConfig(); return cfg; });
ipcMain.handle("readSound", (_e, key) => { const f = (cfg.aidSounds || {})[key]; if (!f) return null; try { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } catch { return null; } });
// Report a problem: one readable text file with the note, versions, settings (secrets removed) and recent logs
ipcMain.handle("saveReport", (_e, { note, logs }) => {
  const tail = (f, n) => { try { return fs.readFileSync(f, "utf8").split("\n").slice(-n).join("\n"); } catch { return "(none)"; } };
  const safe = JSON.parse(JSON.stringify(cfg));
  const scrub = (o) => { for (const k of Object.keys(o || {})) { if (/pass|token|secret/i.test(k)) o[k] = o[k] ? "(removed)" : ""; else if (o[k] && typeof o[k] === "object") scrub(o[k]); } };
  scrub(safe); delete safe.playerNotes; delete safe.r2Notes;
  const os = require("os"); const v = readVersion();
  const lines = [`Melee Coach problem report`, `Created: ${new Date().toString()}`, ``, `--- What happened ---`, note || "(no description)", ``,
    `--- System ---`, `Melee Coach ${v} · Electron ${process.versions.electron} · ${os.type()} ${os.release()} (${os.arch()}) · ${Math.round(os.totalmem() / 1073741824)} GB RAM`,
    `Game mode: ${cfg.game || "melee"} · Melee games: ${store.list().length} · Rivals 2 tracked: ${(() => { try { return rivals.list().length; } catch { return "?"; } })()}`,
    `Slippi: ${(() => { try { const c = clips.check(); return c.ok ? "found" : (c.problems || []).join("; "); } catch (e) { return e.message; } })()}`,
    ``, `--- Settings (passwords removed, notes left out) ---`, JSON.stringify(safe, null, 2)];
  if (logs) lines.push(``, `--- App log (last 400 lines) ---`, tail(LOG_FILE, 400), ``, `--- Clip recording log (last 150 lines) ---`, tail(path.join(USER, "clip-render.log"), 150));
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const file = path.join(app.getPath("downloads"), `Melee Coach report ${stamp}.txt`);
  fs.writeFileSync(file, lines.join("\n")); shell.showItemInFolder(file);
  console.log("[report] saved", file); return file;
});
ipcMain.handle("pickIso", async () => {
  const r = await dialog.showOpenDialog(win, { title: "Choose your Melee ISO", properties: ["openFile"], filters: [{ name: "Melee ISO", extensions: ["iso", "gcm"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const van = require("./engine/vanilla"); van.reset(DEFAULT_ART); cfg = { ...cfg, isoPath: r.filePaths[0] }; saveConfig();
  return van.ensure(DEFAULT_ART, cfg.isoPath, (m) => console.log(m));
});
ipcMain.handle("pickArt", async (_e, char) => {
  const r = await dialog.showOpenDialog(win, { title: `Choose an image for ${char}`, properties: ["openFile"], filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  cfg = { ...cfg, artCustom: { ...(cfg.artCustom || {}), [char]: r.filePaths[0] } }; saveConfig(); return cfg;
});
// Rivals 2 character icons: you pick an image per character; we keep a small square copy (cropped from the top,
// where faces usually are) in its own file so every page can draw it without loading the original.
const R2ICONS = () => path.join(USER, "r2-icons.json");
const readR2Icons = () => { try { return JSON.parse(fs.readFileSync(R2ICONS(), "utf8")); } catch { return {}; } };
ipcMain.handle("r2Icons", () => readR2Icons());
ipcMain.handle("pickR2Icon", async (_e, name) => {
  const r = await dialog.showOpenDialog(win, { title: `Choose an icon for ${name}`, properties: ["openFile"], filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const img = nativeImage.createFromPath(r.filePaths[0]); if (img.isEmpty()) return { error: "That image couldn't be opened." };
  const { width: w, height: h } = img.getSize(), side = Math.min(w, h);
  const sq = img.crop({ x: Math.round((w - side) / 2), y: h > w ? 0 : Math.round((h - side) / 2), width: side, height: side }).resize({ width: 96, height: 96, quality: "best" });
  const icons = { ...readR2Icons(), [name]: sq.toDataURL() }; fs.writeFileSync(R2ICONS(), JSON.stringify(icons)); return icons;
});
ipcMain.handle("clearR2Icon", (_e, name) => { const icons = readR2Icons(); delete icons[name]; fs.writeFileSync(R2ICONS(), JSON.stringify(icons)); return icons; });
ipcMain.handle("clearArt", (_e, char) => { const a = { ...(cfg.artCustom || {}) }; delete a[char]; cfg = { ...cfg, artCustom: a }; saveConfig(); return cfg; });
ipcMain.handle("checkUpdate", () => checkGithubUpdate(true));
ipcMain.handle("openExternal", (_e, url) => { if (/^https:\/\/github\.com\//.test(url)) shell.openExternal(url); });

// ---------------------------------------------------------------- old installers
// The installer already removes the previous app version. This removes the setup .exe files
// left behind in the usual download spots once a newer (or the same) version is running.
function cleanOldInstallers() {
  if (!app.isPackaged) return;
  const cur = app.getVersion().split(".").map(Number);
  const older = (v) => { const a = v.split(".").map(Number); for (let i = 0; i < 3; i++) if (a[i] !== cur[i]) return a[i] < cur[i]; return true; };
  const home = app.getPath("home");
  const dirs = [app.getPath("downloads"), app.getPath("desktop"), path.join(home, "Documents", "Github", "melee-coach"), path.join(home, "Documents", "Github", "melee-coach-app"), path.join(home, "Documents", "Github", "melee-coach-app", "install")];
  const removed = [];
  for (const d of dirs) {
    let list = []; try { list = fs.readdirSync(d); } catch { continue; }
    for (const f of list) {
      const m = /^Melee Coach Setup (\d+\.\d+\.\d+)(?: \(\d+\))?\.exe(\.blockmap)?$/i.exec(f);
      if (!m || !older(m[1])) continue;
      try { fs.unlinkSync(path.join(d, f)); removed.push(f); } catch {} // still running → try next launch
    }
  }
  if (removed.length) console.log("[cleanup] removed old installers:", removed.join(", "));
}

// ---------------------------------------------------------------- start
app.whenReady().then(() => {
  app.setAppUserModelId("com.maxchacon.meleecoach");
  createWindow(!process.argv.includes("--hidden"));
  const refreshTray = createTray(); refreshTrayMenu = refreshTray;
  try { rivals.start(); } catch (e) { console.log("[rivals]", e.message); }
  watchForUpdates();
  startLaunchUpdate();
  feed = new LiveFeed(getCfg, audio, {
    status: (s) => { send("status", s); refreshTray(); },
    connected: () => { if (cfg.voice) audio.say("Coach connected."); },
    gameStart: (meta) => { holdClipsForPlay(); if (cfg.miniAuto) openMini(); send("gameStart", meta); },
    live: (snap) => send("live", snap),
    gameEnd: (g) => {
      if (g.durationFrames >= 60 * 20) { store.save(g); send("gameEnd", { id: g.id }); }
      // swap in the replay file once the game has written it, then render clips of the costly moments
      releaseClipsLater(); scheduleRecap();
      setTimeout(() => runImport(cfg.importFolders, 1).then(() => queueAutoClips(Date.now() - 6 * 3600e3)), 5000);
    },
  });
  feed.connect();
  if (process.env.MC_SHOT) require("./build/" + "shots")(win, process.env.MC_SHOT); // dev/testing only (file not shipped)
  setTimeout(() => runImport(cfg.importFolders, cfg.importSinceDays).then(upgradeOldGames), 1500);
  setTimeout(() => clips.prune(cfg.clipsKeepDays), 10000);
  releaseClipsLater(); // background clip prep starts once the app has been idle for a while
  learnMain();
  setTimeout(refreshShortcutIcons, 5000);
  setInterval(() => checkGithubUpdate(false), 6 * 3600e3);
  setTimeout(cleanOldInstallers, 20000); // give the setup .exe time to exit after launching us
});
app.on("second-instance", showWindow);
app.on("before-quit", () => { quitting = true; try { mem.stop(); } catch {} });
app.on("window-all-closed", () => { if (!cfg.closeToTray) app.quit(); });
