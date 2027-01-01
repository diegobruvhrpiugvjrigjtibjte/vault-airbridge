// Rebuilder: collects the packets, closes the groups, keeps them safe, checks and opens the parcel.
import { T, K, W, ROOM, TYPE, crc32, groupsOf, where, identity, Bytes, Cursor } from './proto.js'; import { Group } from './gf.js';
import { readHead, unlock, unwrap, sha256 } from './parcel.js'; import { rebuild, pieces, readIndex, missing, join } from './delta.js';
let s = null, prior = null, base = null; // s: what is arriving · prior: index received before, waiting for its patch
const DB = 'vault-airbridge'; let store = null;
const open = () => new Promise((ok) => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore('parts'); r.result.createObjectStore('heads'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
const db = (box, mode, run) => new Promise((ok) => { if (!store) return ok(null); try { const tx = store.transaction(box, mode), r = run(tx.objectStore(box)); tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => ok(null); } catch { ok(null); } });
const range = (sid) => IDBKeyRange.bound([sid, 0], [sid, 1e9]);
async function forget(sid) { await db('parts', 'readwrite', (o) => o.delete(range(sid))); await db('heads', 'readwrite', (o) => o.delete(sid)); }
const fresh = (sid) => ({ sid, head: null, buf: null, seen: null, groups: new Map(), closed: new Map(), wins: new Map(), need: 0, have: 0, early: [], dirty: new Set(), size: 0, busy: false, over: false });
async function begin(sid, bytes, head, code) {
  const me = s; s.head = head; s.code = code; s.headBytes = bytes; s.G = groupsOf(head.p); s.need = s.G * K; s.small = ['want', 'missing', 'index'].includes(head.k);
  const keep = head.p > 262144 && !s.small; s.keep = keep && !!store;
  if (s.keep) { const keys = await db('parts', 'readonly', (o) => o.getAllKeys(range(sid))), old = await db('parts', 'readonly', (o) => o.getAll(range(sid))); if (me !== s) return; (keys || []).forEach((k, i) => { const w = k[1], n = Math.min(W, s.G - w * W); if (old[i]?.size !== blobSize(w) || s.wins.has(w)) return; for (let g = w * W; g < w * W + n; g++) { s.have += K - (s.closed.has(g) ? K : s.groups.get(g)?.count || 0); s.closed.delete(g); s.groups.delete(g); } s.wins.set(w, old[i]); }); (keys || []).forEach((k, i) => { if (k[1] >= PART) restore(k[1] - PART, old[i]); }); await db('heads', 'readwrite', (o) => o.put({ sid, when: Date.now() }, sid)); if (me !== s) return; } // packets may have arrived while the browser was reading
  postMessage({ t: 'head', code, sid, kind: head.k, size: head.p, locked: !!head.e, name: head.n || '', full: head.s || 0, base: head.d?.n || '', baseSize: head.d?.s || 0, type: head.t || '', resumed: s.have / s.need, groups: s.G });
  const e = s.early; s.early = []; for (const p of e) data(p); whole(); tick(true);
}
// Windows not finished yet are saved too, every few seconds: with many codes lost none of them closes before the second pass.
const PART = 1e6;
function save(me) {
  me.timer = 0; if (me !== s || me.over) return; const list = [...me.dirty]; me.dirty.clear();
  for (const w of list) { const groups = []; for (let g = w * W; g < Math.min((w + 1) * W, me.G); g++) { const d = me.closed.get(g), q = me.groups.get(g); if (d) groups.push({ g, data: d.slice() }); else if (q) groups.push({ g, data: q.data, has: q.has, known: q.known, mixed: q.mixed }); } db('parts', 'readwrite', (o) => o.put({ groups }, [me.sid, w + PART])); }
}
function restore(w, rec) {
  if (s.wins.has(w) || !Array.isArray(rec?.groups)) return;
  for (const x of rec.groups) {
    if (s.wins.has(w)) return; if (s.closed.has(x.g) || x.g >= s.G) continue; const now = s.groups.get(x.g); s.have -= now?.count || 0;
    if (!x.has) { s.groups.delete(x.g); s.have += K; shut(x.g, x.data); continue; }
    const q = Object.assign(new Group(x.g, K, T), { data: x.data, has: x.has, known: x.known, mixed: x.mixed }); s.groups.set(x.g, q); s.have += q.count;
    if (now) { const all = [...now.mixed]; now.has.forEach((h, i) => { if (h) all.push([i, now.data.subarray(i * T, i * T + T)]); }); for (const [e, b] of all) put(x.g, e, b); }
  }
}
const blobSize = (w) => Math.min((w + 1) * W * ROOM, s.head.p) - w * W * ROOM;
function heading(p) {
  if (s.head || s.opening) return; if (p.count > 65536 || p.win + p.body.length > p.count) return; if (!s.buf || s.buf.length !== p.count) { s.buf = new Uint8Array(p.count); s.seen = new Map(); }
  s.buf.set(p.body, p.win); s.seen.set(p.win, p.body.length); let n = 0; for (const x of s.seen.values()) n += x; if (n < p.count) return;
  s.opening = true; const me = s, bytes = s.buf.slice(); identity(bytes).then(({ sid, code }) => { if (me !== s) return; if (sid !== me.sid) { me.buf = null; me.opening = false; return; } return begin(sid, bytes, readHead(bytes), code); }).catch(() => { if (me === s) { me.buf = null; me.opening = false; } });
}
function put(g, e, body) {
  const w = Math.floor(g / W); if (g >= s.G || s.wins.has(w) || s.closed.has(g)) return; let q = s.groups.get(g); if (!q) s.groups.set(g, q = new Group(g, K, T)); const before = q.count, full = q.add(e, body); s.have += q.count - before; if (s.keep) { s.dirty.add(w); const me = s; me.timer ||= setTimeout(save, 3000, me); }
  if (!full) return; s.groups.delete(g); const d = q.data; if (new DataView(d.buffer).getUint32(ROOM) !== crc32(d.subarray(0, ROOM))) { s.have -= K; s.bad = (s.bad || 0) + 1; return; } // altered pieces: this group starts again
  shut(g, d.subarray(0, ROOM));
}
function shut(g, d) { // a group is complete: when its window is complete too, it goes to the disk
  const w = Math.floor(g / W); s.closed.set(g, d); const first = w * W, n = Math.min(W, s.G - first), parts = []; for (let i = 0; i < n; i++) { const c = s.closed.get(first + i); if (!c) return; parts.push(c); }
  const b = new Blob(parts).slice(0, blobSize(w)); for (let i = 0; i < n; i++) s.closed.delete(first + i); s.wins.set(w, b); s.dirty.delete(w); if (s.keep) db('parts', 'readwrite', (o) => { o.put(b, [s.sid, w]); return o.delete([s.sid, w + PART]); });
}
function data(p) {
  if (!s.head) { if (s.early.length < 4000) s.early.push(p); return; } const j = Math.floor(p.body.length / T);
  if (p.type === TYPE.GROUP) { for (let i = 0; i < j; i++) put(p.win, p.count + i, p.body.subarray(i * T, i * T + T)); } else { const wn = Math.min(W, s.G - p.win * W); if (wn <= 0) return; for (let i = 0; i < j; i++) { const [g, e] = where(p.win, wn, p.count + i); put(g, e, p.body.subarray(i * T, i * T + T)); } }
  whole();
}
function whole() { if (!s.over && s.wins.size === Math.ceil(s.G / W)) { s.over = true; finish(); } }
let last = 0; function tick(now) { const t = performance.now(); if (!s?.head || (!now && t - last < 120)) return; last = t; const n = Math.min(480, s.G), map = new Uint8Array(n); for (let i = 0; i < n; i++) { const a = Math.floor(i * s.G / n), b = Math.max(a + 1, Math.floor((i + 1) * s.G / n)); let v = 0; const step = Math.max(1, (b - a) >> 2); let k = 0; for (let g = a; g < b; g += step, k++) v += s.wins.has(Math.floor(g / W)) || s.closed.has(g) ? 1 : (s.groups.get(g)?.count || 0) / K; map[i] = Math.round(v / k * 255); } postMessage({ t: 'state', p: s.have / s.need, left: (s.need - s.have) * T, map, bad: s.bad || 0 }); }
async function finish(password) {
  const me = s, { head } = me; tick(true); const body = new Blob(Array.from({ length: me.wins.size }, (_x, i) => me.wins.get(i)));
  try {
    if (head.e && !me.lock) { if (password === undefined) return postMessage({ t: 'password' }); me.lock = await unlock(head, password); }
    const info = me.lock ? me.lock.info : head; postMessage({ t: 'step', step: 'open' }); const out = await unwrap(head, body, me.lock);
    if (head.k === 'want' || head.k === 'missing') return postMessage({ t: 'answer', kind: head.k, sid: info.d.o, bytes: new Uint8Array(await out.arrayBuffer()) });
    if (head.k === 'index') { prior = { sid: me.sid, info, index: readIndex(new Uint8Array(await out.arrayBuffer())) }; return postMessage({ t: 'choose', why: 'index', name: info.n, size: info.s }); }
    let file = out;
    if (head.k === 'delta') { if (!base) { me.out = out; return postMessage({ t: 'choose', why: 'delta', name: info.d.n, size: info.d.s }); } if (base.size !== info.d.s || await sha256(base).catch(() => '') !== info.d.b) { base = null; me.out = out; return postMessage({ t: 'choose', why: 'delta', wrong: true, name: info.d.n, size: info.d.s }); } file = await rebuild(out, base); }
    if (head.k === 'patch') { if (!prior?.from || prior.sid !== info.d.o) throw new Error('other'); file = join(prior.index, prior.from, prior.old, out); }
    const h = await sha256(file, (p) => postMessage({ t: 'step', step: 'check', p })); if (file.size !== info.s || h !== info.h) throw new Error('tampered');
    postMessage({ t: 'file', file, name: info.n, type: info.t, size: info.s, sha: h, moved: head.p }); base = null; prior = null; await forget(me.sid);
  } catch (e) { if (e.message === 'password') return postMessage({ t: 'password', wrong: true }); if (['tampered', 'other'].includes(e.message)) await forget(me.sid); /* any other trouble (memory, a file that cannot be read) keeps what has arrived */ postMessage({ t: 'error', m: e.message }); }
}
const test = new Map(); let top = 0;
const DO = {
  packets({ list }) {
    let fresh_ = false; for (const p of list) {
      if (p.type === TYPE.TEST) { if (p.win > 3 || !p.body[0]) continue; if (p.count < top - 30) { test.clear(); top = 0; } top = Math.max(top, p.count); /* the counter went back: a new test */ let l = test.get(p.win); if (!l) test.set(p.win, l = { seen: new Set(), lo: p.count, hi: p.count, total: p.body[0], j: p.body.length }); l.seen.add(p.count * 256 + p.cell); l.lo = Math.min(l.lo, p.count); l.hi = Math.max(l.hi, p.count); fresh_ = true; continue; }
      if (!s || s.sid !== p.sid) { if (s?.head && !s.over) { if (p.type === TYPE.HEADER && (s.other = s.other === p.sid ? p.sid : p.sid) && (s.others = (s.others || 0) + 1) > 2) { s = fresh(p.sid); } else continue; } else if (s?.over && (p.type !== TYPE.HEADER || s.waiting)) continue; else s = fresh(p.sid); }
      if (p.type === TYPE.HEADER) heading(p); else if (p.type === TYPE.DATA || p.type === TYPE.GROUP) { if (s.head || s.sid === p.sid) data(p); }
    }
    if (fresh_) postMessage({ t: 'test', levels: [...test].map(([k, l]) => ({ level: k, rate: l.seen.size / ((l.hi - l.lo + 1) * l.total), frames: l.hi - l.lo + 1, total: l.total, bytes: l.j })) }); tick();
  },
  password({ password }) { finish(password); },
  async old({ file }) { base = file; if (prior && !prior.from) { const info = prior.info, mine = await pieces(file, info.d.a, (p) => postMessage({ t: 'step', step: 'compare', p })), m = missing(prior.index, mine); prior.from = m.from; prior.old = file; base = null; s = null; postMessage({ t: 'want', sid: prior.sid, bits: m.bits, bytes: m.bytes, full: info.s, name: info.n }); } else if (s?.over) finish(); },
  lost() { if (!s?.head || s.over) return; const w = new Bytes(), list = []; for (let g = 0; g < s.G; g++) { if (s.wins.has(Math.floor(g / W)) || s.closed.has(g)) continue; list.push([g, K - (s.groups.get(g)?.count || 0)]); } if (!list.length) return whole(); w.u(list.length); let p = 0; for (const [g, n] of list) { w.u(g - p).u(n); p = g; } postMessage({ t: 'lost', sid: s.sid, bytes: w.out, groups: list.length }); },
  reset({ all }) { s = null; base = null; test.clear(); top = 0; if (all) prior = null; },
  async clean() { await db('parts', 'readwrite', (o) => o.clear()); await db('heads', 'readwrite', (o) => o.clear()); postMessage({ t: 'cleaned' }); },
};
const boot = Promise.race([open(), new Promise((ok) => { setTimeout(ok, 3000, null); })]).then(async (d) => { store = d; const now = Date.now(), all = await db('heads', 'readonly', (o) => o.getAll()); for (const h of all || []) if (now - h.when > 7 * 864e5) await forget(h.sid); });
onmessage = ({ data: m }) => { boot.then(() => DO[m.do](m)).catch((e) => postMessage({ t: 'error', m: e.message })); };
postMessage({ hello: true });
