// A simulated camera: screen with codes -> perspective, lens blur, noise, two frames mixed -> the real reader.
// node tests/airbridge-camera.mjs [part/parts]
import fs from 'node:fs'; import path from 'node:path'; import { lib } from './airbridge-run.mjs';
const P = await import(lib('proto.js')), Q = await import(lib('qr.js')); const Z = await import(new URL('../public/vendor/zxing.js', import.meta.url));
await Z.prepareZXingModule({ overrides: { wasmBinary: fs.readFileSync(path.resolve(import.meta.dirname, '../public/vendor/zxing_reader.wasm')) }, fireImmediately: true });
const opt = { formats: ['QRCode'], tryHarder: false, tryRotate: false, tryInvert: false, tryDownscale: false, maxNumberOfSymbols: 48, textMode: 'Hex' };
const grid = (cols, rows, v, q = 4, win = 0) => { const n = Q.sizeOf(v), st = n + q, w = cols * st + q, h = rows * st + q, m = new Uint8Array(w * h), j = Math.floor((Q.capacity(v) - 19) / 240); for (let c = 0; c < cols * rows; c++) Q.drawQR(P.pack(1, 5, win, c, c, 0, crypto.getRandomValues(new Uint8Array(j * 240))), v, 'L', m, (((c / cols) | 0) * st + q) * w + (c % cols) * st + q, w); return { m, w, h, j }; };
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
/** fill: part of the picture taken by the screen; tilt: perspective; rot: degrees; blur: camera pixels; mix: how much of the next frame is seen */
function shoot(a, b, W, H, { fill = .92, tilt = .04, rot = 1.5, blur = .7, noise = 6, rows = () => 0, lo = 25, hi = 225 }) {
  const s = Math.min(W / a.w, H / a.h) * fill, cs = Math.cos(rot / 57.3) / s, sn = Math.sin(rot / 57.3) / s, f = new Float32Array(W * H), at = (g, x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h ? 1 : 1 - g.m[(y | 0) * g.w + (x | 0)]);
  for (let y = 0; y < H; y++) { const mix = rows(y); for (let x = 0; x < W; x++) { let v = 0; for (const [ox, oy] of [[.17, .33], [.67, .17], [.33, .83], [.83, .67]]) { const dx = x + ox - W / 2, dy = y + oy - H / 2, z = 1 + tilt * dx / W + tilt * .5 * dy / H, u = (dx * cs + dy * sn) * z + a.w / 2, t = (dy * cs - dx * sn) * z + a.h / 2; v += (1 - mix) * at(a, u, t) + (mix ? mix * at(b, u, t) : 0); } f[y * W + x] = v / 4; } }
  const k = []; const r = Math.ceil(blur * 2.5); for (let i = -r; i <= r; i++) k.push(Math.exp(-i * i / (2 * blur * blur))); const sum = k.reduce((p, c) => p + c, 0), g = new Float32Array(W * H), d = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = r; x < W - r; x++) { let v = 0; for (let i = -r; i <= r; i++) v += k[i + r] * f[y * W + x + i]; g[y * W + x] = v / sum; }
  for (let y = r; y < H - r; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) v += k[i + r] * g[(y + i) * W + x]; const o = Math.max(0, Math.min(255, lo + (hi - lo) * v / sum + noise * gauss())) | 0; d[y * W + x] = 0xff000000 | (o << 16) | (o << 8) | o; }
  return { data: new Uint8ClampedArray(d.buffer), width: W, height: H, colorSpace: 'srgb', pitch: s };
}
// Time: the screen changes picture every 1/fps, the camera exposes row by row (rolling shutter) and nobody keeps them in step.
function film(frames, fps, t0, W, H, sc, { expo = .006, read = .014, lcd = .004 }) { // -> one camera picture that starts at t0
  const i = Math.floor(t0 * fps), a = frames[i % frames.length], b = frames[(i + 1) % frames.length], flip = (i + 1) / fps, part = (y) => { const s0 = t0 + read * y / H, s1 = s0 + expo; return Math.max(0, Math.min(1, (s1 - flip - lcd / 2) / expo)); };
  return shoot(a, b, W, H, { ...sc, rows: part });
}
const cams = { '1080p/30': [1920, 1080, 30], '1080p/60': [1920, 1080, 60], '4K/30': [3840, 2160, 30] }, scenes = { 'su un appoggio': {}, 'in mano': { tilt: .09, rot: 3, blur: .9, noise: 9, fill: .87 } };
const plans = [[2, 1, 15, 10], [3, 2, 15, 15], [3, 2, 19, 20], [4, 2, 19, 20], [4, 2, 22, 20], [4, 2, 22, 30], [4, 3, 22, 30], [5, 3, 22, 30], [6, 3, 22, 30], [5, 3, 22, 40], [4, 2, 25, 40]];
const [part, parts] = (process.argv[2] || '0/1').split('/').map(Number), only = process.argv[3], jobs = Object.keys(cams).filter((c) => !only || c === only).flatMap((c) => plans.map((p) => [c, p])).filter((_x, i) => i % parts === part);
for (const [c, [cols, rows, v, fps]] of jobs) {
  const [W, H, cf] = cams[c], out = []; let ms = 0, n = 0, j; for (const [name, sc] of Object.entries(scenes)) {
    const N = cf === 60 ? 8 : 5, shown = Math.max(2, Math.ceil(N / cf * fps) + 2), frames = Array.from({ length: shown }, (_x, k) => grid(cols, rows, v, 4, k)), seen = new Set(), t0 = Math.random() / fps; j = frames[0].j;
    for (let k = 0; k < N; k++) { const im = film(frames, fps, t0 + k / cf, W, H, sc, {}), t = performance.now(), r = await Z.readBarcodes(im, opt); ms += performance.now() - t; n++; for (const q of r) { const p = P.unpack(q.bytes); if (p) seen.add(p.win * 99 + p.cell); } }
    out.push(`${name} ${(seen.size * j * 240 / (N / cf) / 1000).toFixed(0)} KB/s`);
  } console.log(`${c}\t${cols}x${rows} v${v} ${fps}fps\tnominale ${(cols * rows * j * 240 * fps / 1000).toFixed(0)}\t${(ms / n).toFixed(0)} ms\t${out.join(' | ')}`);
}
