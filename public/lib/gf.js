// The "fountain": a group of K pieces can be rebuilt from any K packets, whichever they are (random linear code
// over GF(256)). The receiver does not have to see every frame, and there is no piece that must arrive.
const EXP = new Uint8Array(512), LOG = new Uint8Array(256), MUL = new Uint8Array(65536);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
for (let a = 1; a < 256; a++) for (let b = 1; b < 256; b++) MUL[a * 256 + b] = EXP[LOG[a] + LOG[b]];
const inv = (a) => EXP[255 - LOG[a]];
/** dst ^= src * c */
export function addMul(dst, src, c) {
  const n = dst.length; if (!c) return;
  if (c === 1) { for (let i = 0; i < n; i++) dst[i] ^= src[i]; return; }
  const t = MUL.subarray(c * 256, c * 256 + 256); for (let i = 0; i < n; i++) dst[i] ^= t[src[i]];
}
function scale(v, c) { if (c === 1) return; const t = MUL.subarray(c * 256, c * 256 + 256); for (let i = 0; i < v.length; i++) v[i] = t[v[i]]; }
/** Coefficients of packet `esi` (>= K) of group `g`: both devices compute the same ones. */
export function coefs(g, esi, K) {
  // a generator with multiplications: with plain shifts and xors the rows would depend on one another beyond 32 of them
  let s = (Math.imul(g + 1, 0x9e3779b1) ^ Math.imul(esi + 1, 0x85ebca6b)) >>> 0; const c = new Uint8Array(K);
  for (let i = 0; i < K; i++) { s = (s + 0x6d2b79f5) | 0; let z = Math.imul(s ^ (s >>> 15), 1 | s); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; c[i] = (z ^ (z >>> 14)) & 255; }
  return c;
}
/** Packet `esi` of a group: a piece as it is, or a mix of all the pieces. */
export function encode(data, g, esi, K, T) {
  if (esi < K) return data.subarray(esi * T, esi * T + T);
  const out = new Uint8Array(T), c = coefs(g, esi, K); for (let i = 0; i < K; i++) addMul(out, data.subarray(i * T, i * T + T), c[i]); return out;
}
export class Group {
  constructor(g, K, T) { this.g = g; this.K = K; this.T = T; this.data = new Uint8Array(K * T); this.has = new Uint8Array(K); this.known = 0; this.mixed = new Map(); this.done = false; this.tried = 0; }
  get count() { return Math.min(this.K, this.known + this.mixed.size); }
  /** true when the group is complete */
  add(esi, body) {
    if (this.done) return true;
    if (esi < this.K) { if (this.has[esi]) return false; this.has[esi] = 1; this.known++; this.data.set(body, esi * this.T); } else { if (this.mixed.has(esi)) return false; this.mixed.set(esi, body.slice()); }
    return this.known + this.mixed.size >= this.K && this.solve();
  }
  solve() {
    const { K, T, g } = this, miss = []; for (let i = 0; i < K; i++) if (!this.has[i]) miss.push(i);
    const m = miss.length; if (!m) return (this.done = true);
    const rows = []; for (const [esi, body] of this.mixed) rows.push({ c: coefs(g, esi, K), body, esi });
    // choose m independent rows first, on the coefficients only: it costs little and avoids working for nothing
    const A = rows.map((r) => Uint8Array.from(miss, (i) => r.c[i])), plan = A.map((a) => a.slice()), pick = [], free = new Set(plan.keys());
    for (let col = 0; col < m; col++) { let p = -1; for (const r of free) if (plan[r][col]) { p = r; break; } if (p < 0) return false; free.delete(p); pick.push(p); const iv = inv(plan[p][col]); for (const r of free) if (plan[r][col]) addMul(plan[r], plan[p], MUL[plan[r][col] * 256 + iv]); }
    const M = pick.map((p) => A[p]), R = pick.map((p) => { const b = rows[p].body.slice(); for (let i = 0; i < K; i++) if (this.has[i]) addMul(b, this.data.subarray(i * T, i * T + T), rows[p].c[i]); return b; });
    for (let col = 0; col < m; col++) { // Gauss-Jordan
      let p = col; while (p < m && !M[p][col]) p++; if (p === m) return false; if (p !== col) { [M[p], M[col]] = [M[col], M[p]]; [R[p], R[col]] = [R[col], R[p]]; }
      const iv = inv(M[col][col]); scale(M[col], iv); scale(R[col], iv);
      for (let r = 0; r < m; r++) if (r !== col && M[r][col]) { const f = M[r][col]; addMul(M[r], M[col], f); addMul(R[r], R[col], f); }
    }
    miss.forEach((i, k) => this.data.set(R[k], i * T)); this.mixed.clear(); this.known = K; this.has.fill(1); return (this.done = true);
  }
}
