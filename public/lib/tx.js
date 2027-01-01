// Transmitter: prepares the parcel and draws the grids of codes, a few frames ahead of the screen.
import { T, K, W, ROOM, TYPE, MAX_FILE, pack, crc32, groupsOf, where, Cursor } from './proto.js'; import { encode } from './gf.js'; import { drawQR, sizeOf, capacity } from './qr.js';
import { wrap, sha256 } from './parcel.js'; import { pieces, recipe, sizeFor, indexOf, wanted } from './delta.js';
let pk = null, G = 0, cache = new Map(), plan = null, st = null, index = null, file = null, sum = '';
const tell = (stage) => (p) => postMessage({ t: 'progress', stage, p });
async function group(g) { // pieces of a group + its CRC; the last groups used stay in memory
  let d = cache.get(g); if (d) { cache.delete(g); cache.set(g, d); return d; }
  d = new Uint8Array(K * T); d.set(new Uint8Array(await pk.body.slice(g * ROOM, (g + 1) * ROOM).arrayBuffer())); const c = crc32(d.subarray(0, ROOM)); new DataView(d.buffer).setUint32(ROOM, c);
  cache.set(g, d); if (cache.size > W * 3) cache.delete(cache.keys().next().value); return d;
}
// Order of sending. First pass: window by window, each with some extra packets, so the receiver closes the groups on the way.
// Then more extra packets, round and round, until somebody stops it. With a list (return code) only those groups are sent.
function* order(extra) {
  const nw = Math.ceil(G / W), wn = (w) => Math.min(W, G - w * W), next = Array.from({ length: nw }, () => 0);
  for (let pass = 0; ; pass++) for (let w = 0; w < nw; w++) { const n = wn(w), add = pass ? Math.max(8, K >> 2) : Math.ceil(K * (1 + (nw > 1 ? extra : 0))), end = next[w] + add * n; while (next[w] < end) { const c = next[w]; next[w] += yield [TYPE.DATA, w, c, pass]; } }
}
function* orderList(list) { const esi = new Map(list.map(([g]) => [g, K + 4096 + (Math.random() * 1e6 | 0)])); for (let pass = 0; ; pass++) { let open = list.map(([g, need]) => [g, Math.ceil(need * 1.2) + 4]); while (open.length) { for (const o of open) { const e = esi.get(o[0]), n = yield [TYPE.GROUP, o[0], e, pass]; esi.set(o[0], e + n); o[1] -= n; } open = open.filter((o) => o[1] > 0); } } }
async function body(type, win, count, j) {
  const out = new Uint8Array(j * T);
  if (type === TYPE.GROUP) { const d = await group(win); for (let i = 0; i < j; i++) out.set(encode(d, win, count + i, K, T), i * T); return out; }
  const wn = Math.min(W, G - win * W); for (let i = 0; i < j; i++) { const [g, e] = where(win, wn, count + i); out.set(encode(await group(g), g, e, K, T), i * T); } return out;
}
const fit = (v) => Math.floor((capacity(v) - 19) / T);
async function frame() {
  const { cols, rows, v, color, quiet } = plan, n = sizeOf(v), step = n + quiet, w = cols * step + quiet, h = rows * step + quiet, m = new Uint8Array(w * h), planes = color ? [1, 2, 4] : [7], j = fit(v), total = cols * rows * planes.length, f = st.frame++; let sent = 0;
  const every = Math.max(1, Math.round(plan.fps * .8)), heads = f < 3 ? total : f % every === 0 ? 1 : 0; // the heading comes back about once a second, never in the same place
  for (let c = 0; c < total; c++) {
    const cell = color ? Math.floor(c / 3) : c, bit = planes[color ? c % 3 : 0], x = cell % cols, y = Math.floor(cell / cols); let p;
    if (plan.test) { const b = crypto.getRandomValues(new Uint8Array(j * T)); b[0] = total; p = pack(TYPE.TEST, 1, plan.level, f, c, f & 255, b); }
    else if (heads && (heads === total || c === (f / every | 0) % total)) { const H = pk.headBytes, part = j * T, k = st.head++ % Math.ceil(H.length / part); p = pack(TYPE.HEADER, pk.sid, k * part, H.length, c, f & 255, H.subarray(k * part, (k + 1) * part)); }
    else { const r = st.it.next(j); let [type, win, count, pass] = r.value; st.pass = pass; p = pack(type, pk.sid, win, count, c, f & 255, await body(type, win, count, j)); sent += j * T; }
    drawQR(p, v, 'L', m, (y * step + quiet) * w + x * step + quiet, w, bit);
  }
  const px = new Uint32Array(w * h), C = Array.from({ length: 8 }, (_x, k) => (0xff000000 | (k & 4 ? 0 : 0xff0000) | (k & 2 ? 0 : 0xff00) | (k & 1 ? 0 : 0xff)) >>> 0); for (let i = 0; i < px.length; i++) px[i] = C[m[i]];
  st.sent += sent; return { w, h, px: px.buffer, sent: st.sent, pass: st.pass, f };
}
function begin(list, extra = .1) { const g = list ? orderList(list) : order(extra); let hold = null; st = { frame: 0, head: 0, sent: 0, pass: 0, it: { next(j) { if (!hold) hold = g.next(); const r = hold; hold = g.next(j); return r; } } }; }
const about = (extra = {}) => postMessage({ t: 'ready', code: pk.code, sid: pk.sid, size: pk.body.size, kind: pk.head.k, locked: !!pk.head.e, zip: !!(pk.head.z), groups: G, ...extra });
async function set(kind, blob, meta, o) { pk = await wrap(kind, blob, meta, { password: o.password, tell: tell('lock') }); cache = new Map(); G = groupsOf(pk.body.size); begin(null); }
let busy = Promise.resolve();
const DO = {
  async file({ blob, name, type, password, old }) {
    if (blob.size > MAX_FILE) throw new Error('big'); file = { blob, name, type, password }; index = null; sum = await sha256(blob, tell('check')); const meta = { n: name, t: type, s: blob.size, h: sum };
    if (old) { const avg = sizeFor(old.size), a = await pieces(old, avg, tell('compare')), b = await pieces(blob, avg, tell('compare')), r = recipe(a, b); const parts = [r.head, ...r.fresh.map((p) => blob.slice(p.at, p.at + p.len))]; await set('delta', new Blob(parts), { ...meta, d: { b: await sha256(old), n: old.name, s: old.size } }, { password }); return about({ full: blob.size, kept: r.kept }); }
    await set('file', blob, meta, { password }); about({ full: blob.size });
  },
  async index() { const avg = sizeFor(file.blob.size); index = await pieces(file.blob, avg, tell('compare')); await set('index', new Blob([indexOf(index)]), { n: file.name, t: file.type, s: file.blob.size, h: sum, d: { a: avg } }, { password: file.password }); index.sid = pk.sid; about({ full: file.blob.size }); },
  async want({ sid, bits }) { if (!index || sid !== index.sid) throw new Error('other'); const list = wanted(index, bits), size = list.reduce((a, p) => a + p.len, 0); await set('patch', new Blob(list.map((p) => file.blob.slice(p.at, p.at + p.len))), { n: file.name, t: file.type, s: file.blob.size, h: sum, d: { o: index.sid } }, { password: file.password }); about({ full: file.blob.size, kept: file.blob.size - size }); },
  async reply({ kind, bytes, meta }) { await set(kind, new Blob([bytes]), meta || {}, {}); about(); },
  async missing({ sid, bytes }) { if (!pk || sid !== pk.sid) throw new Error('other'); const c = new Cursor(bytes), n = c.u(), list = []; let g = 0; for (let i = 0; i < n; i++) { g += c.u(); list.push([g, c.u()]); } if (!list.length || list.some(([x, need]) => x >= G || need > K)) throw new Error('other'); /* an empty list would have nothing to draw, for ever */ begin(list); postMessage({ t: 'resumed', groups: list.length, size: list.reduce((a, x) => a + x[1], 0) * T }); },
  plan(o) { plan = { quiet: 4, ...o }; if (o.test) { if (o.fresh) st = { frame: 0, sent: 0, head: 0, pass: 0 }; } },
  restart() { begin(null); },
  async frames({ n, job }) { for (let i = 0; i < n; i++) { const f = await frame(); postMessage({ t: 'frame', job, ...f }, [f.px]); } },
};
onmessage = ({ data }) => { busy = busy.then(() => DO[data.do](data)).catch((e) => postMessage({ t: 'error', of: data.do, m: e.message })); };
postMessage({ hello: true });
