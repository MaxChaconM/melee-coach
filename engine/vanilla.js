// Default (vanilla) character portraits, read from the player's own Melee ISO at runtime.
// Nothing from the game ships with Melee Coach: we open the ISO Slippi already uses, read the
// character-select file (MnSlChr.usd), find the 136x188 portrait textures and identify each one
// by the same XXH64 fingerprint Dolphin uses for texture packs (csp-hashes.json holds only those
// fingerprints). Matching portraits are decoded to PNG and cached in the app's data folder.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { hex } = require("./xxh64");
const HASHES = require("./csp-hashes.json");
const { key } = require("./art");

// ---------------------------------------------------------------- finding the ISO
function slippiIsoPath() {
  const app = process.env.APPDATA || "";
  for (const f of [path.join(app, "Slippi Launcher", "Settings"), path.join(app, "Slippi Launcher", "settings.json")]) {
    try { const j = JSON.parse(fs.readFileSync(f, "utf8")); const p = j?.settings?.isoPath || j?.isoPath; if (p && fs.existsSync(p)) return p; } catch {}
  }
  return null;
}

// ---------------------------------------------------------------- GameCube disc: find one file
function readDiscFile(iso, name) {
  const fd = fs.openSync(iso, "r");
  try {
    const head = Buffer.alloc(0x440); fs.readSync(fd, head, 0, head.length, 0);
    if (head.readUInt32BE(0x1c) !== 0xc2339f3d) throw new Error("This doesn't look like a GameCube ISO (compressed formats like .ciso/.rvz aren't supported).");
    const fstOff = head.readUInt32BE(0x424), fstSize = head.readUInt32BE(0x428);
    const fst = Buffer.alloc(fstSize); fs.readSync(fd, fst, 0, fstSize, fstOff);
    const n = fst.readUInt32BE(8), strings = n * 12;
    for (let i = 1; i < n; i++) {
      const e = i * 12; if (fst[e] === 1) continue; // directory
      const nameOff = fst.readUInt32BE(e) & 0xffffff; let end = strings + nameOff; while (fst[end]) end++;
      if (fst.toString("latin1", strings + nameOff, end).toLowerCase() !== name.toLowerCase()) continue;
      const off = fst.readUInt32BE(e + 4), len = fst.readUInt32BE(e + 8);
      const buf = Buffer.alloc(len); fs.readSync(fd, buf, 0, len, off); return buf;
    }
    return null;
  } finally { fs.closeSync(fd); }
}

// ---------------------------------------------------------------- textures
const W = 136, H = 188, SIZE = W * H; // CI8, 8x4 tiles, no padding needed at this size
function rgba16(v, fmt) {
  if (fmt === 2) { // RGB5A3
    if (v & 0x8000) return [((v >> 10) & 31) * 255 / 31, ((v >> 5) & 31) * 255 / 31, (v & 31) * 255 / 31, 255];
    return [((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17, ((v >> 12) & 7) * 255 / 7];
  }
  if (fmt === 1) return [((v >> 11) & 31) * 255 / 31, ((v >> 5) & 63) * 255 / 63, (v & 31) * 255 / 31, 255]; // RGB565
  return [v & 255, v & 255, v & 255, v >> 8]; // IA8
}
function decodeCI8(img, pal, fmt) {
  const out = Buffer.alloc(W * H * 4); let p = 0;
  for (let by = 0; by < H; by += 4) for (let bx = 0; bx < W; bx += 8) for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++, p++) {
    const c = rgba16(pal.readUInt16BE(img[p] * 2), fmt), o = ((by + y) * W + bx + x) * 4;
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = c[3];
  }
  return out;
}
let CRC; const crc32 = (b) => { CRC ||= Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(rgba, w, h) {
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t, "latin1"), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- extract all portraits once
function extract(iso, outDir, log = () => {}) {
  const dat = readDiscFile(iso, "MnSlChr.usd") || readDiscFile(iso, "MnSlChr.dat");
  if (!dat) throw new Error("Couldn't find the character select file in this ISO.");
  const data = dat.subarray(0x20, 0x20 + dat.readUInt32BE(4)); const n = data.length;
  const byTex = {}; for (const [ch, list] of Object.entries(HASHES)) list.forEach(([t, l]) => (byTex[t] = { ch, tlut: l }));
  // palettes: HSD TLUT descriptors { lut*, fmt, name, count }
  const tluts = [];
  for (let o = 0; o + 14 <= n; o += 4) {
    const ptr = data.readUInt32BE(o), fmt = data.readUInt32BE(o + 4), cnt = data.readUInt16BE(o + 12);
    if (fmt <= 2 && cnt === 256 && ptr % 32 === 0 && ptr + 512 <= n) tluts.push({ ptr, fmt });
  }
  const found = {}; const seen = new Set(); const tcache = new Map();
  // images: HSD image descriptors { data*, u16 w, u16 h, u32 fmt }
  for (let o = 0; o + 12 <= n; o += 4) {
    if (data.readUInt16BE(o + 4) !== W || data.readUInt16BE(o + 6) !== H || data.readUInt32BE(o + 8) !== 9) continue;
    const ptr = data.readUInt32BE(o); if (ptr + SIZE > n || seen.has(ptr)) continue; seen.add(ptr);
    const img = data.subarray(ptr, ptr + SIZE); const m = byTex[hex(img)]; if (!m) continue;
    let lo = 255, hi = 0; for (const v of img) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const t = tluts.find((t) => { const k = `${t.ptr}:${lo}:${hi}`; if (!tcache.has(k)) tcache.set(k, hex(data.subarray(t.ptr + lo * 2, t.ptr + (hi + 1) * 2))); return tcache.get(k) === m.tlut; });
    if (!t) continue;
    (found[key(m.ch)] ||= []).push({ order: ptr, file: null, rgba: decodeCI8(img, data.subarray(t.ptr, t.ptr + 512), t.fmt) });
  }
  fs.mkdirSync(outDir, { recursive: true }); let total = 0;
  for (const [k, list] of Object.entries(found)) {
    list.sort((a, b) => a.order - b.order);
    list.forEach((x, i) => { fs.writeFileSync(path.join(outDir, `${k}_${i}.png`), png(x.rgba, W, H)); total++; });
  }
  fs.writeFileSync(path.join(outDir, "index.json"), JSON.stringify({ iso, at: Date.now(), total, chars: Object.fromEntries(Object.entries(found).map(([k, l]) => [k, l.length])) }));
  log(`[art] ${total} default portraits from ${iso}`);
  return total;
}

// ---------------------------------------------------------------- public
function status(outDir, isoOverride) {
  const iso = isoOverride || slippiIsoPath();
  let idx = null; try { idx = JSON.parse(fs.readFileSync(path.join(outDir, "index.json"), "utf8")); } catch {}
  return { iso, ready: !!idx && idx.total > 0, total: idx?.total || 0, error: idx?.error || null };
}
function ensure(outDir, isoOverride, log) {
  const st = status(outDir, isoOverride);
  if (st.ready || !st.iso) return st;
  try { const n = extract(st.iso, outDir, log); if (!n) throw new Error("No portraits matched in this ISO. It needs to be an unmodified NTSC 1.02 Melee ISO."); } catch (e) { fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, "index.json"), JSON.stringify({ iso: st.iso, total: 0, error: e.message })); log(`[art] ${e.message}`); }
  return status(outDir, isoOverride);
}
function portrait(outDir, char, index = 0) {
  let k = key(char); if (k === "sheik") k = "zelda"; let n = 0; while (fs.existsSync(path.join(outDir, `${k}_${n}.png`))) n++;
  if (!n) return null;
  const i = ((index % n) + n) % n;
  return { count: n, index: i, data: "data:image/png;base64," + fs.readFileSync(path.join(outDir, `${k}_${i}.png`)).toString("base64") };
}
function reset(outDir) { fs.rmSync(outDir, { recursive: true, force: true }); }

module.exports = { slippiIsoPath, ensure, status, portrait, reset, extract, readDiscFile };
