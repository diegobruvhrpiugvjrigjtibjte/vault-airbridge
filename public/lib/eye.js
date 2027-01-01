// Reads the codes of one camera frame. Several of these work side by side, each on a different frame.
import { readBarcodes, prepareZXingModule } from '../vendor/zxing.js'; import { unpack } from './proto.js';
const ready = prepareZXingModule({ overrides: { locateFile: () => new URL('../vendor/zxing_reader.wasm', import.meta.url).href }, fireImmediately: true });
const opt = { formats: ['QRCode'], tryHarder: false, tryRotate: false, tryInvert: false, tryDownscale: false, maxNumberOfSymbols: 48, textMode: 'Hex' }, deep = { ...opt, tryHarder: true, tryRotate: true, tryDownscale: true };
let cv, cx, turn = 0;
async function look(im, o) { const out = []; for (const r of await readBarcodes(im, o)) { const p = unpack(r.bytes); if (p) { const q = r.position; out.push([p, [q.topLeft, q.topRight, q.bottomRight, q.bottomLeft].map((a) => [a.x / im.width, a.y / im.height])]); } } return out; }
const plane = (im, c) => { const s = new Uint32Array(im.data.buffer), d = new Uint32Array(s.length), sh = c * 8; for (let i = 0; i < s.length; i++) { const v = (s[i] >>> sh) & 255; d[i] = 0xff000000 | (v << 16) | (v << 8) | v; } return { data: new Uint8ClampedArray(d.buffer), width: im.width, height: im.height, colorSpace: 'srgb' }; };
onmessage = async ({ data: { bmp, im, color, idle, to, tag } }) => {
  const t0 = performance.now(); let got = [], mode = color;
  try {
    await ready; if (bmp) { const w0 = bmp.displayWidth || bmp.width, h0 = bmp.displayHeight || bmp.height, k = Math.min(1, to || 1), w = Math.max(64, Math.round(w0 * k)), h = Math.max(64, Math.round(h0 * k)); if (!cv || cv.width !== w || cv.height !== h) { cv = new OffscreenCanvas(w, h); cx = cv.getContext('2d', { willReadFrequently: true }); } cx.drawImage(bmp, 0, 0, w, h); bmp.close(); im = cx.getImageData(0, 0, w, h); }
    if (!color) { got = await look(im, idle && turn++ % 3 === 0 ? deep : opt); } // while nothing has been found yet, now and then it looks more carefully
    if (color || (!got.length && idle && turn % 2)) { const all = (await Promise.all([0, 1, 2].map((c) => look(plane(im, c), opt)))).flat(); if (all.length) { got = all; mode = true; } }
  } catch (e) { postMessage({ error: e.message, tag, ms: performance.now() - t0 }); return; }
  postMessage({ got, tag, color: mode && got.length > 0, ms: performance.now() - t0, w: im.width, h: im.height });
};
ready.then(() => postMessage({ up: true }), (e) => postMessage({ error: e.message }));
