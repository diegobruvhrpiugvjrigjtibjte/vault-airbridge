// What goes through the light: compression, password, heading; and the way back with every check.
import { b64, unb64, hex, identity } from './proto.js'; import { createSHA256, argon2id } from '../vendor/hash.js';
const PIECE = 1 << 20, enc = new TextEncoder(), dec = new TextDecoder();
export async function sha256(blob, tell) { const h = await createSHA256(); h.init(); for (let p = 0; p < blob.size; p += 1 << 22) { h.update(new Uint8Array(await blob.slice(p, p + (1 << 22)).arrayBuffer())); tell?.(Math.min(1, (p + (1 << 22)) / blob.size)); } return h.digest('hex'); }
const through = (blob, s) => new Response(blob.stream().pipeThrough(s)).blob();
const keyOf = async (password, salt) => crypto.subtle.importKey('raw', await argon2id({ password: password.normalize('NFC'), salt, parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32, outputType: 'binary' }), 'AES-GCM', false, ['encrypt', 'decrypt']);
const nonce = (pre, n) => { const iv = new Uint8Array(12); iv.set(pre); new DataView(iv.buffer).setUint32(8, n); return iv; };
/** meta: n name, t type, s size, h sha-256 of the final file, d details of LightDelta. */
export async function wrap(kind, body, meta, { password = '', tell } = {}) {
  let z = 0; if (typeof CompressionStream !== 'undefined' && body.size > 512) { const probe = body.slice(0, 1 << 20), small = await through(probe, new CompressionStream('deflate-raw')); if (small.size < probe.size * .95) { const all = body.size <= 1 << 20 ? small : await through(body, new CompressionStream('deflate-raw')); if (all.size < body.size * .97) { body = all; z = 1; } } }
  const info = { ...meta, ...(z ? { z } : {}) }; let head;
  if (password) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), pre = crypto.getRandomValues(new Uint8Array(8)), key = await keyOf(password, salt), parts = [], aad = enc.encode(`airbridge1|${kind}`);
    for (let p = 0, n = 1; p < body.size || n === 1; p += PIECE, n++) { parts.push(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce(pre, n), additionalData: aad }, key, await body.slice(p, p + PIECE).arrayBuffer()))); tell?.(Math.min(1, p / body.size)); if (parts.length > 31) parts.splice(0, 32, new Blob(parts.slice(0, 32))); }
    body = new Blob(parts); head = { v: 1, k: kind, p: body.size, e: { s: b64(salt), i: b64(pre), m: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce(pre, 0), additionalData: aad }, key, enc.encode(JSON.stringify(info))))) } };
  } else head = { v: 1, k: kind, p: body.size, ...info };
  const headBytes = enc.encode(JSON.stringify(head)); return { head, headBytes, body, ...(await identity(headBytes)) };
}
export function readHead(bytes) { const h = JSON.parse(dec.decode(bytes)); if (h.v !== 1 || !Number.isInteger(h.p) || h.p < 0 || h.p > 540e6 || typeof h.k !== 'string') throw new Error('head'); return h; }
/** Opens the private part of the heading. Throws 'password' when it is wrong. */
export async function unlock(head, password) { const key = await keyOf(password, unb64(head.e.s)); try { const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce(unb64(head.e.i), 0), additionalData: enc.encode(`airbridge1|${head.k}`) }, key, unb64(head.e.m)))); return { key, info: m }; } catch { throw new Error('password'); } }
export async function unwrap(head, body, lock, limit = 560e6) {
  const info = lock ? lock.info : head;
  if (head.e) { const pre = unb64(head.e.i), parts = [], aad = enc.encode(`airbridge1|${head.k}`); for (let p = 0, n = 1; p < body.size; p += PIECE + 16, n++) { try { parts.push(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce(pre, n), additionalData: aad }, lock.key, await body.slice(p, p + PIECE + 16).arrayBuffer()))); } catch { throw new Error('tampered'); } if (parts.length > 31) parts.splice(0, 32, new Blob(parts.slice(0, 32))); } body = new Blob(parts); }
  if (info.z) { const r = body.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0; for (;;) { let c; try { c = await r.read(); } catch { throw new Error('tampered'); } if (c.done) break; n += c.value.length; if (n > limit) throw new Error('tampered'); parts.push(c.value); if (parts.length > 255) parts.splice(0, 256, new Blob(parts.slice(0, 256))); } body = new Blob(parts); }
  return body;
}
