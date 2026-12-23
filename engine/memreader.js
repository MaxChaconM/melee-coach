// Reads Melee's state straight from Dolphin's memory (read-only), so the coach can work where Slippi sends
// nothing (Training mode, UnclePunch, TM-CE). The reader is engine/memreader.cs, compiled on first use with
// the C# compiler that ships with Windows (.NET Framework 4), and run as a child process that prints one
// JSON line per game frame.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawn, execFile } = require("child_process");
const EventEmitter = require("events");
const readline = require("readline");

function findCsc() {
  const win = process.env.WINDIR || "C:\\Windows";
  for (const fw of ["Framework64", "Framework"]) {
    const dir = path.join(win, "Microsoft.NET", fw);
    try { for (const v of fs.readdirSync(dir).filter((d) => /^v4\./.test(d)).sort().reverse()) { const c = path.join(dir, v, "csc.exe"); if (fs.existsSync(c)) return c; } } catch {}
  }
  return null;
}

// compile once per version of the source; the exe's name carries the source's hash
function ensureExe(userDir) {
  return new Promise((resolve, reject) => {
    if (process.platform !== "win32") return reject(new Error("Reading game memory works on Windows only."));
    const src = path.join(__dirname, "memreader.cs"); const code = fs.readFileSync(src);
    const hash = crypto.createHash("sha1").update(code).digest("hex").slice(0, 10);
    const dir = path.join(userDir, "memreader"); fs.mkdirSync(dir, { recursive: true });
    const exe = path.join(dir, `mc-mem-${hash}.exe`); if (fs.existsSync(exe)) return resolve(exe);
    const csc = findCsc(); if (!csc) return reject(new Error("Windows' C# compiler (.NET Framework 4) wasn't found, so the memory reader can't be built."));
    const tmpSrc = path.join(dir, "memreader.cs"); fs.writeFileSync(tmpSrc, code);
    execFile(csc, ["/nologo", "/optimize+", "/platform:x64", "/target:exe", `/out:${exe}`, tmpSrc], { windowsHide: true, timeout: 60000 }, (err, out) => {
      if (err || !fs.existsSync(exe)) return reject(new Error(`Building the memory reader failed: ${String(out || err?.message || "").trim().slice(0, 400)}`));
      for (const f of fs.readdirSync(dir)) if (/^mc-mem-.*\.exe$/.test(f) && path.join(dir, f) !== exe) try { fs.unlinkSync(path.join(dir, f)); } catch {}
      resolve(exe);
    });
  });
}

class MemReader extends EventEmitter {
  constructor(userDir, log = () => {}) { super(); this.userDir = userDir; this.log = log; this.child = null; this.state = { status: "off" }; this.last = null; this.stats = { lines: 0, advanced: 0, prev: null }; }
  get running() { return !!this.child; }
  setStatus(s) { this.state = { ...this.state, ...s }; this.emit("status", this.state); }
  async start() {
    if (this.child) return;
    this.setStatus({ status: "building", error: null });
    let exe; try { exe = await ensureExe(this.userDir); } catch (e) { this.setStatus({ status: "error", error: e.message }); this.log(`[mem] ${e.message}`); return; }
    const child = spawn(exe, [], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] }); this.child = child;
    this.stats = { lines: 0, advanced: 0, prev: null };
    this.setStatus({ status: "searching" });
    readline.createInterface({ input: child.stdout }).on("line", (l) => {
      let d; try { d = JSON.parse(l); } catch { return; }
      if (d.status) { this.setStatus({ status: d.status, process: d.process || this.state.process, game: d.game || this.state.game }); this.log(`[mem] ${d.status}${d.process ? ` (${d.process}, ${d.game})` : ""}`); return; }
      // coverage: frames we saw vs frames the game advanced (a skipped frame shows up as a gap)
      const s = this.stats; s.lines++; if (s.prev != null && d.f > s.prev && d.f - s.prev < 600) s.advanced += d.f - s.prev; else s.advanced++; s.prev = d.f;
      this.last = d; this.emit("frame", d);
    });
    child.stderr.on("data", (b) => this.log(`[mem] ${String(b).trim().slice(0, 300)}`));
    child.on("exit", (code) => { if (this.child === child) { this.child = null; this.setStatus({ status: code ? "error" : "off", error: code ? `The memory reader stopped (code ${code}).` : null }); } });
  }
  stop() { const c = this.child; if (!c) return; this.child = null; try { c.stdin.write("quit\n"); c.stdin.end(); } catch {} setTimeout(() => { try { c.kill(); } catch {} }, 500); this.setStatus({ status: "off" }); }
  coverage() { const s = this.stats; return s.advanced ? Math.round((100 * s.lines) / s.advanced) : null; }
}

module.exports = { MemReader };
