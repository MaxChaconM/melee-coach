// Melee's own sounds, read from the player's ISO at runtime (nothing is bundled). The system sound bank
// (audio/main.ssm) holds ~250 short sounds in the GameCube's DSP-ADPCM format; we decode them once to .wav files
// in Melee Coach's folder so they can be previewed and used for any aid.
const fs = require("fs");
const path = require("path");
const { readDiscFile } = require("./vanilla");

// Bank layout: [u32 header length][u32 data length][u32 first sound id][pad], then per sound
// [u32 channels][u32 sample rate] + 64 bytes per channel (DSP header: loop flag, format, loop start, end and start
// nibble addresses, 16 coefficients, gain, predictor/scale and history). Audio data starts at the next 32-byte boundary.
function parse(d) {
  const hlen = d.readUInt32BE(0), first = d.readUInt32BE(8), hend = 0x10 + hlen, dataOff = (hend + 0x1f) & ~0x1f;
  const sounds = []; let p = 0x10;
  while (p + 8 <= hend) {
    const ch = d.readUInt32BE(p), rate = d.readUInt32BE(p + 4); p += 8;
    if (ch < 1 || ch > 2 || rate < 4000 || rate > 48000) break;
    const chans = [];
    for (let c = 0; c < ch; c++) {
      const coefs = []; for (let k = 0; k < 16; k++) coefs.push(d.readInt16BE(p + 16 + k * 2));
      chans.push({ end: d.readUInt32BE(p + 8), cur: d.readUInt32BE(p + 12), coefs, yn1: d.readInt16BE(p + 54), yn2: d.readInt16BE(p + 56) });
      p += 64;
    }
    sounds.push({ rate, chans });
  }
  return { first, dataOff, sounds };
}
function decode(d, dataOff, c) {
  const out = new Int16Array(Math.max(0, Math.ceil((c.end - c.cur + 1) * 14 / 16) + 16)); let n = 0;
  let h1 = c.yn1, h2 = c.yn2;
  for (let a = c.cur; a <= c.end; a++) {
    if (a % 16 === 0) a += 2; if (a > c.end) break;              // skip each frame's header byte
    const hdr = d[dataOff + Math.floor(a / 16) * 8], scale = 1 << (hdr & 15), idx = hdr >> 4;
    const b = d[dataOff + (a >> 1)]; let nib = a % 2 === 0 ? b >> 4 : b & 15; if (nib >= 8) nib -= 16;
    let s = ((nib * scale) << 11) + 1024 + c.coefs[idx * 2] * h1 + c.coefs[idx * 2 + 1] * h2;
    s >>= 11; s = s < -32768 ? -32768 : s > 32767 ? 32767 : s;
    out[n++] = s; h2 = h1; h1 = s;
  }
  return out.subarray(0, n);
}
function wav(samples, rate, channels = 1) {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength), h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2 * channels, 28); h.writeUInt16LE(2 * channels, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40); return Buffer.concat([h, data]);
}
// interleave stereo channels
function mix(chs) { if (chs.length === 1) return chs[0]; const n = Math.min(chs[0].length, chs[1].length), o = new Int16Array(n * 2); for (let i = 0; i < n; i++) { o[i * 2] = chs[0][i]; o[i * 2 + 1] = chs[1][i]; } return o; }

function extract(iso, outDir) {
  const buf = readDiscFile(iso, "main.ssm"); if (!buf) throw new Error("Couldn't find Melee's sound bank in that ISO.");
  const { first, dataOff, sounds } = parse(buf); if (!sounds.length) throw new Error("The sound bank looks different than expected.");
  fs.mkdirSync(outDir, { recursive: true });
  const list = [];
  sounds.forEach((s, i) => {
    const chs = s.chans.map((c) => decode(buf, dataOff, c)); if (!chs[0].length) return;
    const file = path.join(outDir, `main-${String(i).padStart(3, "0")}.wav`);
    fs.writeFileSync(file, wav(mix(chs), s.rate, chs.length));
    list.push({ i, id: first + i, rate: s.rate, dur: +(chs[0].length / s.rate).toFixed(2), file });
  });
  const st = fs.statSync(iso);
  fs.writeFileSync(path.join(outDir, "index.json"), JSON.stringify({ iso, isoSize: st.size, isoTime: st.mtimeMs, list }));
  return list;
}
function load(outDir) { try { return JSON.parse(fs.readFileSync(path.join(outDir, "index.json"), "utf8")); } catch { return null; } }
module.exports = { parse, decode, wav, extract, load };
