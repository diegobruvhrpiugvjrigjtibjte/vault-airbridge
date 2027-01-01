// The full-screen stage: countdown, then the sequence of codes in step with the screen.
import { $, B, ic, code6, time, size, awake, rate, wait } from './kit.js';
import { sizeOf } from '../lib/qr.js';
const QUIET = 4;
/** Chooses rows and columns so that the small squares are as large as the screen allows. */
export function layout(n, v, w, h) { let best = null; for (let cols = 1; cols <= n; cols++) { if (n % cols) continue; const rows = n / cols, st = sizeOf(v) + QUIET, mw = cols * st + QUIET, mh = rows * st + QUIET, k = Math.min(w / mw, h / mh), px = Math.floor(k); if (!best || px > best.px || (px === best.px && k > best.k)) best = { cols, rows, k, px: Math.max(1, px), mw, mh }; } return best; }
export const room = () => { const d = devicePixelRatio || 1; return [Math.max(screen.width, innerWidth) * d, Math.max(screen.height, innerHeight) * d - 8]; };
let hz = 60; export const screenRate = () => hz;
export async function measureScreen() { const t = []; await new Promise((ok) => { const f = (x) => { t.push(x); t.length < 32 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); setTimeout(ok, 1500); }); const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b); if (d.length > 8) hz = Math.min(240, Math.round(1000 / d[d.length >> 1])); return hz; }

export class Stage {
  constructor() { this.el = $('#stage'); this.cv = $('#stage canvas'); this.cx = this.cv.getContext('2d', { alpha: false }); this.queue = []; this.job = 0; this.bind(); }
  bind() {
    const show = () => { this.el.classList.add('is-awake'); clearTimeout(this.hide); this.hide = setTimeout(() => { if (!this.paused) this.el.classList.remove('is-awake'); }, 2600); }; this.show = show;
    this.el.addEventListener('pointermove', show); this.el.addEventListener('pointerdown', show);
    $('#st-pause').onclick = () => this.pause(!this.paused); $('#st-stop').onclick = () => this.stop('user'); $('#st-again').onclick = () => { this.tx.postMessage({ do: 'restart' }); this.flush(); };
    addEventListener('keydown', (e) => { if (this.el.hidden) return; if (e.key === ' ') { e.preventDefault(); this.pause(!this.paused); } if (e.key === 'Escape') this.stop('user'); show(); });
    addEventListener('resize', () => { if (!this.el.hidden && this.plan) this.fit(); }); document.addEventListener('visibilitychange', () => { if (!this.el.hidden && document.visibilityState === 'visible') awake(true); });
  }
  /** frames from the sender worker arrive here */
  frame(m) { if (m.job === this.job) this.queue.push(m); }
  ask(n) { this.tx.postMessage({ do: 'frames', n, job: this.job }); this.asked += n; }
  flush() { this.job++; this.queue = []; this.asked = this.shown; this.ask(8); }
  fit() { const d = devicePixelRatio || 1, l = this.lay, k = Math.max(1, Math.floor(Math.min(this.el.clientWidth * d / l.mw, this.el.clientHeight * d / l.mh))); this.module = k; this.cv.style.width = `${l.mw * k / d}px`; this.cv.style.height = `${l.mh * k / d}px`; }
  /** plan: { n, v, fps, color } · returns when it is stopped */
  async start({ tx, plan, seconds, head, info, levels, loop = true }) {
    if (!this.el.hidden) return 'busy'; document.activeElement?.blur?.(); // otherwise Enter would press the button behind the stage
    const mine = this.start0 = {}, done = new Promise((r) => { this.done = r; });
    this.tx = tx; this.plan = plan; this.paused = false; this.shown = 0; this.asked = 0; this.job++; this.queue = []; this.info = info; this.levels = levels; this.total = 0;
    this.el.hidden = false; this.el.classList.add('is-count', 'is-awake'); document.body.classList.add('is-stage'); $('#st-head').innerHTML = head; $('#st-code').innerHTML = info.code ? `${B('Session', 'Sessione')} <b>${code6(info.code)}</b>` : ''; $('#st-again').hidden = !!levels || !loop; this.label();
    try { await (this.el.requestFullscreen ? this.el.requestFullscreen({ navigationUI: 'hide' }) : this.el.webkitRequestFullscreen?.()); } catch { /* not allowed: the stage fills the window */ }
    awake(true); await wait(120); await measureScreen(); if (this.start0 !== mine || this.el.hidden) return done; if (levels) this.level(0); else this.set(plan, true);
    const n = $('#st-num'); this.counting = true; const end = performance.now() + seconds * 1000;
    while (this.start0 === mine && !this.el.hidden && performance.now() < end) { const left = Math.ceil((end - performance.now()) / 1000); if (n.textContent !== String(left)) { n.textContent = left; n.classList.remove('tick'); void n.offsetWidth; n.classList.add('tick'); } await wait(50); }
    if (this.start0 !== mine) return done; this.counting = false; if (!this.el.hidden) { this.el.classList.remove('is-count'); this.show(); this.t0 = performance.now(); this.held = 0; this.run(); } return done;
  }
  set(plan, fresh) { this.plan = plan; const [w, h] = [this.el.clientWidth * (devicePixelRatio || 1), this.el.clientHeight * (devicePixelRatio || 1)]; this.lay = layout(plan.n, plan.v, w, h); this.every = Math.max(1, Math.round(hz / plan.fps)); this.fit(); this.tx.postMessage({ do: 'plan', cols: this.lay.cols, rows: this.lay.rows, v: plan.v, color: !!plan.color, fps: plan.fps, quiet: QUIET, test: !!this.levels, level: this.lv, fresh }); this.flush(); }
  level(i) { this.lv = i; this.set(this.levels[i], i === 0); this.until = null; }
  run() {
    let tick = 0; const me = this.job0 = {}; const f = (now) => {
      if (this.job0 !== me || this.el.hidden) return; requestAnimationFrame(f); if (this.paused || ++tick < this.every) return; const m = this.queue.shift(); if (!m) return; tick = 0;
      if (this.cv.width !== m.w || this.cv.height !== m.h) { this.cv.width = m.w; this.cv.height = m.h; } this.cx.putImageData(new ImageData(new Uint8ClampedArray(m.px), m.w, m.h), 0, 0); this.shown++; this.total++; this.last = m; if (this.asked - this.shown < 8) this.ask(2);
      if (this.levels) { this.until ??= now + 4000; if (now > this.until) { if (this.lv + 1 < this.levels.length) this.level(this.lv + 1); else this.stop('end'); } }
      if (this.total % 8 === 0) this.label();
    }; requestAnimationFrame(f);
  }
  label() {
    const el = $('#st-info'); if (this.levels) { el.innerHTML = B(`Test: speed ${(this.lv || 0) + 1} of ${this.levels.length}`, `Prova: velocità ${(this.lv || 0) + 1} di ${this.levels.length}`); return; }
    const m = this.last, s = this.info.size; if (!m || !this.total) { el.textContent = ''; return; } const p = Math.min(1, m.sent / (s * (this.info.groups > 64 ? 1.1 : 1) + 1)), r = rate(this.plan);
    el.innerHTML = m.pass === 0 ? `${Math.round(p * 100)}% · ${B('about', 'circa')} ${time((1 - p) * s / r + 1)}` : B(`All sent once. Extra codes go on until you stop (round ${m.pass + 1}).`, `Inviato tutto una volta. Continuo con codici in più finché non fermi (giro ${m.pass + 1}).`);
  }
  pause(on) { if (this.counting) return; this.paused = on; $('#st-pause').innerHTML = on ? `${ic('play')}${B('Go on', 'Riprendi')}` : `${ic('pause')}${B('Pause', 'Pausa')}`; if (on) this.el.classList.add('is-awake'); else this.show(); }
  stop(why) { if (this.el.hidden) return; this.el.hidden = true; this.counting = false; this.job0 = null; this.job++; this.queue = []; document.body.classList.remove('is-stage'); this.el.classList.remove('is-count'); this.pause(false); awake(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.done?.(why); }
}
document.addEventListener('fullscreenchange', () => { const s = window.__stage; if (s && !document.fullscreenElement && !s.el.hidden && !s.counting) s.show(); });
