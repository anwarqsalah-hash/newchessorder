// A local two-player test server: serves public/ and runs the real server code (functions/) on in-memory Firestore,
// so several browser tabs can play as different players (open http://localhost:5199/?as=A and ?as=B).
// online.js is replaced by online-stub.js, which talks to this server instead of Firebase. Run from functions/:
//   node --import ./sim/loader.mjs sim/server.mjs
// /api/admin is a test-only control for setting up positions (no such thing exists in production).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { store, listeners, presence, getFirestore, deepClone, FieldValue } from './mocks.mjs';

import { fileURLToPath } from 'node:url';
const HERE = fileURLToPath(new URL('.', import.meta.url));
const FN = join(HERE, '..'), STATIC = join(HERE, '..', '..', 'public'), PORT = process.argv[2] || '5199';
const idx = await import(pathToFileURL(FN + '/index.js').href);
const db = getFirestore();

// Firestore triggers for games/*, as in world-sim.mjs.
let authUid = null; const queue = []; let draining = false;
listeners.push((path, before, after) => {
  if (!path.startsWith('games/') || path.split('/').length !== 2) return;
  const code = path.split('/')[1], who = authUid, snap = rec => ({ data: () => deepClone(rec.data), updateTime: rec.updateTime });
  if (!before && after) queue.push(() => idx.guardOpening({ params: { code }, data: snap(after) }));
  else if (before && after) queue.push(() => idx.referee({ params: { code }, authType: who ? 'app_user' : 'system', authId: who, data: { before: snap(before), after: snap(after) } }));
  if (!draining) setTimeout(drain, 0);
});
async function drain() { draining = true; while (queue.length) { authUid = null; try { await queue.shift()(); } catch (e) { console.error('trigger', e); } } draining = false; }

const seed = (uid, name, homeland, color, emblem) => {
  store.set(`players/${uid}`, { data: { name, color, emblem, rating: 1200, wins: 0, losses: 0, draws: 0, games: 0 }, updateTime: 1 });
  store.set(`realms/${uid}`, { data: { name, homeland, level: 'intermediate', color, emblem, lastSeen: { toMillis: () => Date.now(), _ts: true } }, updateTime: 1 });
};
seed('A', 'Amira', 'mountains', '#e9b730', 'star'); seed('B', 'Badr', 'mountains', '#2e86c1', 'falcon'); seed('C', 'Carim', 'desert', '#8e44ad', 'palm');

// JSON with timestamps as { _ms }.
const out = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && x._ts ? { _ms: x.toMillis() } : x));
const body = req => new Promise(r => { let s = ''; req.on('data', c => { s += c; }); req.on('end', () => r(s ? JSON.parse(s) : {})); });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const fromJson = v => (v && typeof v === 'object' ? (v._serverTime ? FieldValue.serverTimestamp() : Array.isArray(v) ? v.map(fromJson) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromJson(x)]))) : v);
const timing = [];

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/call') {
      const { fn, uid, data } = await body(req); const t0 = performance.now();
      try { const r = await idx[fn]({ auth: { uid }, data }); await drain(); res.end(out({ ok: r })); }
      catch (e) { res.end(out({ error: e.message, code: e.code })); }
      timing.push([fn, performance.now() - t0]);
      return;
    }
    if (url.pathname === '/api/write') {
      const { uid, path, data, kind } = await body(req), t0 = performance.now();
      const d = fromJson(data);
      authUid = uid;
      try { if (kind === 'delete') await db.doc(path).delete(); else await db.doc(path).update(d); res.end(out({ ok: true })); }
      catch (e) { res.end(out({ error: e.message })); }
      finally { authUid = null; }
      await drain(); timing.push(['write', performance.now() - t0]);
      return;
    }
    if (url.pathname === '/api/admin') { const { path, data } = await body(req); await db.doc(path).update(data); res.end('{}'); return; } // TEST ONLY
    if (url.pathname === '/api/get') { const r = store.get(url.searchParams.get('path')); res.end(out(r ? { id: url.searchParams.get('path').split('/').pop(), ...r.data } : null)); return; }
    if (url.pathname === '/api/list') {
      const p = url.searchParams.get('path'), depth = p.split('/').length + 1, o = {};
      for (const [k, r] of store) if (k.startsWith(p + '/') && k.split('/').length === depth) o[k.split('/').pop()] = { id: k.split('/').pop(), ...r.data };
      res.end(out(o)); return;
    }
    if (url.pathname === '/api/presence') {
      if (req.method === 'POST') { const { uid, status } = await body(req); presence[uid] = { ...status, at: Date.now() }; res.end('{}'); return; }
      res.end(out(presence)); return;
    }
    if (url.pathname === '/api/timing') { res.end(out(timing)); return; }
    let f = normalize(join(STATIC, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
    if (url.pathname === '/online.js') f = join(HERE, 'online-stub.js');
    else if (url.pathname === '/online-real.js') f = join(STATIC, 'online.js');
    if (!f.startsWith(normalize(STATIC)) && !f.startsWith(normalize(HERE))) { res.statusCode = 403; return res.end(); }
    const data = await readFile(f);
    res.setHeader('Content-Type', MIME[extname(f)] || 'application/octet-stream'); res.setHeader('Cache-Control', 'no-cache');
    res.end(data);
  } catch (e) { res.statusCode = 404; res.end(String(e.message)); }
}).listen(Number(PORT), () => console.log(`test server on http://localhost:${PORT}`));
