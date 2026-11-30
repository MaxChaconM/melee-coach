// XXH64 (seed 0), used to match portraits by the same hash Dolphin puts in texture-pack file names.
const M = (1n << 64n) - 1n;
const P1 = 11400714785074694791n, P2 = 14029467366897019727n, P3 = 1609587929392839161n, P4 = 9650029242287828579n, P5 = 2870177450012600261n;
const rotl = (x, r) => ((x << BigInt(r)) | (x >> BigInt(64 - r))) & M;
const round = (acc, lane) => { acc = (acc + lane * P2) & M; acc = rotl(acc, 31); return (acc * P1) & M; };
const merge = (acc, v) => { acc ^= round(0n, v); return ((acc * P1) & M) + P4 & M; };
function xxh64(buf, seed = 0n) {
  const len = buf.length; let p = 0, h;
  const u64 = (o) => buf.readBigUInt64LE(o), u32 = (o) => BigInt(buf.readUInt32LE(o));
  if (len >= 32) {
    let v1 = (seed + P1 + P2) & M, v2 = (seed + P2) & M, v3 = seed, v4 = (seed - P1) & M;
    while (p <= len - 32) { v1 = round(v1, u64(p)); v2 = round(v2, u64(p + 8)); v3 = round(v3, u64(p + 16)); v4 = round(v4, u64(p + 24)); p += 32; }
    h = (rotl(v1, 1) + rotl(v2, 7) + rotl(v3, 12) + rotl(v4, 18)) & M;
    h = merge(h, v1); h = merge(h, v2); h = merge(h, v3); h = merge(h, v4);
  } else h = (seed + P5) & M;
  h = (h + BigInt(len)) & M;
  while (p + 8 <= len) { h ^= round(0n, u64(p)); h = (rotl(h, 27) * P1 + P4) & M; p += 8; }
  if (p + 4 <= len) { h ^= (u32(p) * P1) & M; h = (rotl(h, 23) * P2 + P3) & M; p += 4; }
  while (p < len) { h ^= (BigInt(buf[p]) * P5) & M; h = (rotl(h, 11) * P1) & M; p++; }
  h ^= h >> 33n; h = (h * P2) & M; h ^= h >> 29n; h = (h * P3) & M; h ^= h >> 32n;
  return h;
}
module.exports = { xxh64, hex: (b) => xxh64(b).toString(16).padStart(16, "0") };
