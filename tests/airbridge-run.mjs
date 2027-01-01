// Runs the browser workers of Vault AirBridge inside Node, for the tests.
import { Worker } from 'node:worker_threads'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const LIB = path.resolve(import.meta.dirname, '../public/lib');
export const lib = (f) => pathToFileURL(path.join(LIB, f)).href;
export function start(file) {
  const w = new Worker(`const { parentPort } = require('node:worker_threads'); globalThis.onmessage = null; globalThis.postMessage = (m, t) => parentPort.postMessage(m, t); const wait = []; let up = false; parentPort.on('message', (data) => up ? globalThis.onmessage({ data }) : wait.push(data)); import(${JSON.stringify(lib(file))}).then(() => { up = true; wait.forEach((data) => globalThis.onmessage({ data })); });`, { eval: true });
  const seen = [], subs = new Set(); w.on('message', (m) => { seen.push(m); for (const f of [...subs]) f(m); }); w.on('error', (e) => { throw e; });
  return { say: (m) => w.postMessage(m), on: (f) => subs.add(f), seen, until: (ok, ms = 60000) => new Promise((yes, no) => { const t = setTimeout(() => { subs.delete(f); no(new Error('timeout ' + file + ' ' + JSON.stringify(seen.slice(-3)).slice(0, 400))); }, ms), f = (m) => { if (ok(m)) { clearTimeout(t); subs.delete(f); yes(m); } }; subs.add(f); }), stop: () => w.terminate() };
}
