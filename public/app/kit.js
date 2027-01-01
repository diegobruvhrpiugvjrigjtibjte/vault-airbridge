// Small helpers shared by the two halves of the application.
export const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const it = () => document.documentElement.dataset.lang === 'it';
/** Text in both languages: the page shows the right one, also when the language changes later. */
export const B = (en, ita) => `<span class="en">${en}</span><span class="it">${ita}</span>`;
export const ic = (n) => window.Icons.svg(n);
export const num = (n, d = 0) => n.toLocaleString(it() ? 'it-IT' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const size = (n) => (n < 1000 ? `${n} B` : n < 1e6 ? `${num(n / 1000, n < 1e4 ? 1 : 0)} KB` : `${num(n / 1e6, 1)} MB`);
export const time = (s) => { s = Math.max(1, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${m} min` : m ? `${m} min${m < 10 && s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`; };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const code6 = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;
/** A worker that can fail to load (a slow or broken connection) without leaving the page stuck: it says hello when it is ready,
 * what is sent before that waits, and if the hello does not come it starts again. After three attempts the page is told. */
export const worker = (f) => {
  const me = { onmessage: null }, todo = []; let w = null, up = false, tries = 0, timer = 0, state = 'on';
  const start = () => {
    w = new Worker(new URL(`../lib/${f}${tries ? `?again=${tries}` : ''}`, import.meta.url), { type: 'module' }); const mine = w; // another address: the browser would put it in line behind the request that never answered
    timer = setTimeout(again, (f === 'eye.js' ? 30000 : 10000) * (tries + 1));
    w.onerror = (e) => { if (mine === w && !up) { e.preventDefault(); again(); } };
    w.onmessage = (e) => { if (mine !== w) return; if (!up) { if (e.data.error) return again(); up = true; clearTimeout(timer); for (const a of todo.splice(0)) w.postMessage(...a); } if (!e.data.hello) me.onmessage?.(e); };
  };
  const again = () => { clearTimeout(timer); w.terminate(); w = null; if (state === 'off') return; if (++tries < 3) { timer = setTimeout(start, 500 * tries); return; } state = 'failed'; todo.length = 0; me.onmessage?.({ data: { t: 'error', m: 'load', error: 'load' } }); };
  me.postMessage = (...a) => { if (up) return w.postMessage(...a); if (state === 'failed') { state = 'on'; tries = 0; todo.push(a); start(); } else if (state === 'on') todo.push(a); };
  me.terminate = () => { state = 'off'; clearTimeout(timer); w?.terminate(); };
  start(); return me;
};
export const prefs = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('airbridge') || '{}')[k]; return v === undefined ? d : v; } catch { return d; } }, set(k, v) { try { const a = JSON.parse(localStorage.getItem('airbridge') || '{}'); a[k] = v; localStorage.setItem('airbridge', JSON.stringify(a)); } catch { /* private window */ } } };
/** Keeps the screen on. One request at a time: a second one while the first is pending would stay on for ever. */
let lock = null, want = false, asking = false;
export async function awake(on) {
  want = on; if (asking) return; asking = true;
  try { while (want !== !!lock) { if (want) { const l = lock = await navigator.wakeLock.request('screen'); l.onrelease = () => { if (lock === l) lock = null; }; } else { const l = lock; lock = null; await l.release(); } } } catch { /* not available */ }
  asking = false;
}
document.addEventListener('visibilitychange', () => { if (want && document.visibilityState === 'visible') awake(true); }); // the browser lets it go when the page is hidden
/** Speeds: codes on the screen together, size of each code, screens per second. Values chosen with the simulated camera in the tests. */
export const SPEEDS = {
  careful: { n: 2, v: 15, fps: 10, en: ['Careful', 'Old phones, webcams, a screen far away'], it: ['Prudente', 'Telefoni vecchi, webcam, schermo lontano'] },
  normal: { n: 6, v: 19, fps: 15, en: ['Normal', 'Any recent phone held in your hands'], it: ['Normale', 'Qualsiasi telefono recente tenuto in mano'] },
  fast: { n: 8, v: 22, fps: 20, en: ['Fast', 'A good camera, phone resting on something'], it: ['Veloce', 'Buona fotocamera, telefono appoggiato'] },
  max: { n: 18, v: 22, fps: 30, en: ['Maximum', 'A camera that films at 60 pictures per second, phone on a stand, large screen'], it: ['Massima', 'Fotocamera che filma a 60 immagini al secondo, telefono su un supporto, schermo grande'] },
};
const PIECES = { 10: 1, 15: 2, 19: 3, 22: 4, 25: 5, 27: 6, 30: 7, 40: 12 };
export const VERSIONS = Object.keys(PIECES).map(Number);
export const rate = (p) => p.n * PIECES[p.v] * 240 * p.fps * (p.color ? 3 : 1);
/** Every file must be named and dated in one ZIP when there are several (stored: the sender compresses afterwards). */
export async function zip(files, crc32) {
  const parts = [], dir = [], enc = new TextEncoder(), used = new Set(); let at = 0;
  for (const f of files) {
    let name = (f.webkitRelativePath || f.name).replace(/^\/+/, ''), k = 2; while (used.has(name)) name = name.replace(/( \(\d+\))?(\.[^./]*)?$/, (_m, _a, e) => ` (${k++})${e || ''}`); used.add(name);
    let crc = 0; for (let p = 0; p < f.size; p += 1 << 22) crc = crc32(new Uint8Array(await f.slice(p, p + (1 << 22)).arrayBuffer()), crc);
    const n = enc.encode(name), d = new Date(f.lastModified || Date.now()), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dt = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const h = (central) => { const b = new Uint8Array((central ? 46 : 30) + n.length), v = new DataView(b.buffer); let o = 0; v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true); o = 4; if (central) { v.setUint16(o, 20, true); o += 2; } v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 6, tm, true); v.setUint16(o + 8, dt, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, f.size, true); v.setUint32(o + 18, f.size, true); v.setUint16(o + 22, n.length, true); if (central) v.setUint32(42, at, true); b.set(n, central ? 46 : 30); return b; };
    dir.push(h(true)); const l = h(false); parts.push(l, f); at += l.length + f.size;
  }
  const len = dir.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, len, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
