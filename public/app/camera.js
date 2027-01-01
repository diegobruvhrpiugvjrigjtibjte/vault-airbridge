// Camera (or a recorded video) -> several reader workers side by side -> rebuilder worker.
import { worker, awake } from './kit.js';
import { sizeOf } from '../lib/qr.js';
const VERSION = { 1: 10, 2: 15, 3: 19, 4: 22, 5: 25, 6: 27, 7: 30, 12: 40 };
export class Camera {
  /** on: { packets(list), seen(quads), stats({...}), end() } */
  constructor(video, overlay, on) { this.video = video; this.overlay = overlay; this.on = on; this.eyes = []; this.area = null; this.color = false; this.hits = []; this.turn = 0; this.seq = { base: 0, last: null, got: new Map() }; }
  async devices() { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); }
  async open({ id, sharp } = {}) {
    this.close(false); const size = sharp ? { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 30 } } : { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } };
    const mine = this.turnOn = {}, stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...size, ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }) } });
    if (mine !== this.turnOn) { stream.getTracks().forEach((t) => t.stop()); throw Object.assign(new Error('closed'), { name: 'Closed' }); } this.stream = stream; // closed while the browser was asking for the permission
    const track = this.stream.getVideoTracks()[0]; this.track = track; const can = track.getCapabilities?.() || {}; try { if (can.focusMode?.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch { /* not supported */ }
    this.video.srcObject = this.stream; this.video.muted = true; this.video.playsInline = true; await this.video.play(); if (mine !== this.turnOn) throw Object.assign(new Error('closed'), { name: 'Closed' }); this.begin(); return track.getSettings?.() || {};
  }
  async file(blob) { this.close(false); this.fromFile = true; this.url = URL.createObjectURL(blob); this.video.srcObject = null; this.video.src = this.url; this.video.muted = true; this.video.playsInline = true; this.video.onended = () => { setTimeout(() => this.on.end?.(), 700); }; await this.video.play(); this.begin(); }
  begin() {
    awake(true); this.live = true; if (!this.eyes.length) { const n = Math.max(2, Math.min(5, (navigator.hardwareConcurrency || 4) - 1)); for (let i = 0; i < n; i++) { const w = worker('eye.js'), e = { w, free: false }; w.onmessage = ({ data }) => this.read(e, data); this.eyes.push(e); } }
    const v = this.video, next = () => { if (!this.live) return; this.grab(); if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(next); else requestAnimationFrame(next); }; next();
    clearInterval(this.beat); this.beat = setInterval(() => this.count(), 500);
  }
  async grab() {
    const v = this.video, W = v.videoWidth, H = v.videoHeight; if (!W || v.currentTime === this.when) return; this.when = v.currentTime; this.frames = (this.frames || 0) + 1;
    const e = this.eyes.find((x) => x.free); if (!e) { this.skipped = (this.skipped || 0) + 1; if (this.fromFile && !v.paused) { v.pause(); this.held = true; } return; } e.free = false;
    const idle = !this.area, whole = idle || ++this.turn % 24 === 0, a = whole ? [0, 0, W, H] : [this.area[0] * W | 0, this.area[1] * H | 0, Math.max(64, this.area[2] * W | 0), Math.max(64, this.area[3] * H | 0)];
    try { const bmp = whole ? await createImageBitmap(v) : await createImageBitmap(v, ...a); e.w.postMessage({ bmp, color: this.color, idle, to: whole ? (idle ? [1, .5][this.turn++ & 1] : 1) : this.scale, tag: [a[0] / W, a[1] / H, a[2] / W, a[3] / H, W, H] }, [bmp]); } catch { e.free = true; }
  }
  read(e, m) {
    e.free = true; if (this.held) { this.held = false; this.video.play().catch(() => {}); } if (m.up) return; if (m.error) { this.on.fail?.(m.error); return; } if (!this.live) return; this.ms = (this.ms || m.ms) * .9 + m.ms * .1;
    if (!m.got.length) { if (this.area && performance.now() - this.lastHit > 900) { this.area = null; this.color = false; this.on.seen([]); } return; }
    this.color = m.color; this.lastHit = performance.now(); const [x, y, w, h, W, H] = m.tag, quads = m.got.map(([, q]) => q.map(([a, b]) => [x + a * w, y + b * h])), list = m.got.map(([p]) => p);
    const all = quads.flat(), x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
    // next pictures: only the part with the codes (plus one code all around, the missing ones may be there), not larger than useful
    const q = quads[0], side = Math.hypot((q[1][0] - q[0][0]) * W, (q[1][1] - q[0][1]) * H), v = VERSION[Math.max(...list.map((p) => Math.floor(p.body.length / 240)))] || this.size || 15, pitch = side / sizeOf(this.size = v), mx = side / W * (this.full ? .25 : 1.15), my = side / H * (this.full ? .25 : 1.15), cut = (v) => Math.max(0, Math.min(1, v));
    const box = [cut(x0 - mx), cut(y0 - my), cut(x1 + mx), cut(y1 + my)], old = this.area, mix = old ? [Math.min(box[0], old[0] + .01), Math.min(box[1], old[1] + .01), Math.max(box[2], old[0] + old[2] - .01), Math.max(box[3], old[1] + old[3] - .01)] : box; this.area = [mix[0], mix[1], mix[2] - mix[0], mix[3] - mix[1]];
    this.pitch = pitch; this.scale = pitch > 7 ? 5.5 / pitch : 1; this.codes = (this.codes || 0) + list.length; this.tally(list); this.on.packets(list); this.on.seen(quads);
  }
  /** how many of the codes shown have been read, from the numbers written in the packets */
  tally(list) { const s = this.seq; for (const p of list) { if (s.last === null) s.last = p.frame; let d = (p.frame - (s.last & 255) + 384) % 256 - 128; if (d < -20 || d > 60) { s.got.clear(); s.last = p.frame; d = 0; } /* started again, or not seen for a while */ const f = s.last + d; if (d > 0) s.last = f; let g = s.got.get(f); if (!g) s.got.set(f, g = new Set()); g.add(p.cell); } for (const k of s.got.keys()) { if (s.got.size <= 90) break; s.got.delete(k); } const k = [...s.got.keys()]; if (k.length > 12) { const a = Math.min(...k) + 2, b = Math.max(...k) - 3; let n = 0; s.cells = 0; for (const [f, g] of s.got) { if (f >= a && f <= b) n += g.size; for (const c of g) if (c >= s.cells) s.cells = c + 1; } s.rate = Math.min(1, n / ((b - a + 1) * s.cells)); } this.full = s.rate > .9; }
  count() { const t = performance.now(), dt = (t - (this.t1 || t - 500)) / 1000; this.t1 = t; this.on.stats({ fps: (this.frames || 0) / dt, skipped: (this.skipped || 0) / dt, codes: (this.codes || 0) / dt, rate: this.seq.rate, cells: this.seq.cells, pitch: this.pitch, ms: this.ms, lit: !!this.area, w: this.video.videoWidth, h: this.video.videoHeight }); this.frames = this.skipped = this.codes = 0; }
  fresh() { this.seq = { base: 0, last: null, got: new Map() }; this.area = null; }
  close(all = true) { this.live = false; this.turnOn = null; this.held = false; this.video.onended = null; clearInterval(this.beat); awake(false); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; if (this.url) { URL.revokeObjectURL(this.url); this.url = null; this.video.removeAttribute('src'); this.fromFile = false; } this.fresh(); this.color = false; if (all) { for (const e of this.eyes) e.w.terminate(); this.eyes = []; } }
}
