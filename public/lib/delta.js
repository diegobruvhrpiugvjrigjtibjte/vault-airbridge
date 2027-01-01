// Vault LightDelta: sends only what changed between two versions of a file.
// The cut points depend on the content (rolling hash), so adding a byte at the start does not move all the other pieces.
import { Bytes, Cursor, hex } from './proto.js';
const GEAR = new Uint32Array(256); { let s = 0x5eed1234; for (let i = 0; i < 256; i++) { s = (s + 0x6d2b79f5) | 0; let z = Math.imul(s ^ (s >>> 15), 1 | s); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; GEAR[i] = z ^ (z >>> 14); } }
export const sizeFor = (size) => { let a = 1024; while (a < 131072 && size / a > 6000) a *= 2; return a; };
/** Pieces of a file: [{ at, len, id }], with id = first 8 bytes of the SHA-256. */
export async function pieces(file, avg, tell) {
  const min = avg >> 2, max = avg * 4, bits = Math.log2(avg - min) | 0, mask = (((1 << bits) - 1) << (32 - bits)) >>> 0, out = []; let at = 0, buf = new Uint8Array(0), base = 0;
  const flush = async (from, len) => { const b = buf.slice(from, from + len); return { at: base + from, len, id: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', b)).subarray(0, 8)) }; };
  while (base + buf.length < file.size || buf.length) {
    if (base + buf.length < file.size) { const next = new Uint8Array(await file.slice(base + buf.length, base + buf.length + (1 << 22)).arrayBuffer()), j = new Uint8Array(buf.length + next.length); j.set(buf); j.set(next, buf.length); buf = j; }
    const last = base + buf.length >= file.size, todo = []; at = 0;
    while (at < buf.length) {
      const left = buf.length - at; if (left < max && !last) break; let n = Math.min(left, max), h = 0;
      for (let i = min; i < n; i++) { h = ((h << 1) + GEAR[buf[at + i]]) >>> 0; if (!(h & mask) && i > min + 32) { n = i + 1; break; } }
      todo.push(flush(at, n)); at += n;
    }
    out.push(...await Promise.all(todo)); base += at; buf = buf.slice(at); tell?.(base / file.size); if (last) break;
  }
  return out;
}
const bytesOf = (id) => Uint8Array.from(id.match(/../g), (x) => parseInt(x, 16));
/** The other device has the old version and we have it too: a recipe (copy this, add that) plus the new bytes. */
export function recipe(oldP, newP) {
  const have = new Map(); for (const p of oldP) if (!have.has(p.id)) have.set(p.id, p);
  const ops = []; const fresh = [];
  for (const p of newP) { const o = have.get(p.id), last = ops[ops.length - 1]; if (o && o.len === p.len) { if (last && last[0] === 0 && last[1] + last[2] === o.at) last[2] += p.len; else ops.push([0, o.at, p.len]); } else { fresh.push(p); if (last && last[0] === 1) last[2] += p.len; else ops.push([1, 0, p.len]); } }
  const w = new Bytes(); w.u(ops.length); for (const [t, a, n] of ops) { w.u(t); if (!t) w.u(a); w.u(n); }
  return { head: w.out, fresh, kept: newP.reduce((a, p) => a + p.len, 0) - fresh.reduce((a, p) => a + p.len, 0) };
}
export async function rebuild(payload, old) { // -> parts of the new file
  const c = new Cursor(new Uint8Array(await payload.slice(0, Math.min(payload.size, 1 << 23)).arrayBuffer())), n = c.u(), ops = []; for (let i = 0; i < n; i++) { const t = c.u(); ops.push(t ? [1, 0, c.u()] : [0, c.u(), c.u()]); }
  let p = c.p; const parts = []; for (const [t, a, len] of ops) { if (t) { parts.push(payload.slice(p, p + len)); p += len; } else { if (a + len > old.size) throw new Error('base'); parts.push(old.slice(a, a + len)); } } return new Blob(parts);
}
/** Index of the pieces, for a device that has an old version we do not have. */
export function indexOf(list) { const w = new Bytes(list.length * 11); w.u(list.length); for (const p of list) { w.raw(bytesOf(p.id)); w.u(p.len); } return w.out; }
export function readIndex(b) { const c = new Cursor(b), n = c.u(), out = []; let at = 0; for (let i = 0; i < n; i++) { const id = hex(c.raw(8)), len = c.u(); out.push({ id, len, at }); at += len; } return out; }
/** What we miss of that index: one bit for every piece. */
export function missing(index, mine) { const have = new Map(mine.map((p) => [p.id, p])), bits = new Uint8Array(Math.ceil(index.length / 8)), from = []; let bytes = 0; index.forEach((p, i) => { const o = have.get(p.id); if (o && o.len === p.len) from.push(o.at); else { from.push(-1); bits[i >> 3] |= 1 << (i & 7); bytes += p.len; } }); return { bits, from, bytes }; }
export const wanted = (index, bits) => index.filter((_p, i) => bits[i >> 3] & (1 << (i & 7)));
export function join(index, from, old, payload) { let p = 0; return new Blob(index.map((x, i) => { if (from[i] >= 0) return old.slice(from[i], from[i] + x.len); p += x.len; return payload.slice(p - x.len, p); })); }
