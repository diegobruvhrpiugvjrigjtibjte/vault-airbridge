// Packets of Vault AirBridge. One QR code = one packet = 19 bytes of heading + some pieces of 240 bytes.
//   0 magic  1 type  2-5 session  6-8 window  9-12 counter  13 cell  14 frame  15-18 CRC-32  19.. pieces
// The whole file is cut in groups of 128 pieces (the last 4 bytes of a group are its CRC-32) and 64 groups make a window.
// Inside a window the counter alone says what a packet carries, so losing a code takes one piece from several groups.
export const T = 240, K = 128, W = 64, HEAD = 19, ROOM = T * K - 4, MAX_FILE = 500 * 1024 * 1024;
export const TYPE = { DATA: 1, HEADER: 2, GROUP: 3, TEST: 4 }; const MAGIC = 0xab;
const CT = new Uint32Array(256 * 4);
for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; CT[i] = c >>> 0; }
for (let i = 0; i < 256; i++) for (let t = 1; t < 4; t++) CT[t * 256 + i] = (CT[(t - 1) * 256 + i] >>> 8) ^ CT[CT[(t - 1) * 256 + i] & 255];
export function crc32(b, c = 0) { c = ~c; let i = 0; const n = b.length & ~3; for (; i < n; i += 4) { c ^= b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24); c = CT[768 + (c & 255)] ^ CT[512 + ((c >>> 8) & 255)] ^ CT[256 + ((c >>> 16) & 255)] ^ CT[c >>> 24]; } for (; i < b.length; i++) c = CT[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; }
// Files full of zeros would draw stripes that cameras read badly: every packet is mixed with a fixed noise. It is not encryption.
function noise(b, from, seed) { let s = seed | 0; for (let i = from; i < b.length; i += 4) { s = (s + 0x6d2b79f5) | 0; let z = Math.imul(s ^ (s >>> 15), 1 | s); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; z ^= z >>> 14; b[i] ^= z; b[i + 1] ^= z >>> 8; b[i + 2] ^= z >>> 16; b[i + 3] ^= z >>> 24; } }
export function pack(type, sid, win, count, cell, frame, body) {
  const b = new Uint8Array(HEAD + body.length); b[0] = MAGIC; b[1] = type; b[2] = sid >>> 24; b[3] = sid >>> 16; b[4] = sid >>> 8; b[5] = sid; b[6] = win >>> 16; b[7] = win >>> 8; b[8] = win; b[9] = count >>> 24; b[10] = count >>> 16; b[11] = count >>> 8; b[12] = count; b[13] = cell; b[14] = frame; b.set(body, HEAD);
  const c = crc32(b.subarray(HEAD), crc32(b.subarray(0, 15))); b[15] = c >>> 24; b[16] = c >>> 16; b[17] = c >>> 8; b[18] = c; noise(b, HEAD, sid ^ Math.imul(count + 1, 0x9e3779b1) ^ win); return b;
}
export function unpack(src) {
  if (!src || src.length <= HEAD || src[0] !== MAGIC) return null; const b = src.slice(), u = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const p = { type: b[1], sid: u(2), win: (b[6] << 16) | (b[7] << 8) | b[8], count: u(9), cell: b[13], frame: b[14] }; noise(b, HEAD, p.sid ^ Math.imul(p.count + 1, 0x9e3779b1) ^ p.win);
  p.body = b.subarray(HEAD); return crc32(p.body, crc32(b.subarray(0, 15))) === u(15) ? p : null;
}
export const groupsOf = (size) => Math.max(1, Math.ceil(size / ROOM));
/** Which group and piece is number `n` of a window of `wn` groups. */
export const where = (win, wn, n) => [win * W + (n % wn), Math.floor(n / wn)];
export const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
export const b64 = (b) => btoa(String.fromCharCode(...b)); export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** Session number and the six digits shown by both devices: both come from the heading, so a different heading gives different digits. */
export async function identity(headBytes) { const h = new DataView(await crypto.subtle.digest('SHA-256', headBytes)); return { sid: h.getUint32(0), code: String(h.getUint32(4) % 1000000).padStart(6, '0') }; }
export class Bytes { constructor(n = 256) { this.b = new Uint8Array(n); this.n = 0; } room(k) { if (this.n + k > this.b.length) { const x = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); x.set(this.b); this.b = x; } } u(v) { this.room(8); while (v > 127) { this.b[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); } this.b[this.n++] = v; return this; } raw(a) { this.room(a.length); this.b.set(a, this.n); this.n += a.length; return this; } get out() { return this.b.slice(0, this.n); } }
export class Cursor { constructor(b) { this.b = b; this.p = 0; } u() { let v = 0, m = 1, x; do { if (this.p >= this.b.length) throw new Error('short'); x = this.b[this.p++]; v += (x & 127) * m; m *= 128; } while (x & 128); return v; } raw(n) { if (this.p + n > this.b.length) throw new Error('short'); this.p += n; return this.b.subarray(this.p - n, this.p); } get more() { return this.p < this.b.length; } }
