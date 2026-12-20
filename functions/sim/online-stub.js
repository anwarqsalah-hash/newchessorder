// TEST ONLY: the data layer, talking to the local test server (functions/sim/server.mjs), which runs the real
// server functions on in-memory Firestore. The player is chosen with ?as=A (or B, C). Watches poll every 300 ms.
export * from './online-real.js';
export { cleanCode, toUci, ratingDelta, REALM_LEVELS, REALM_HOMES, CHALLENGE_MINUTES } from './online-real.js';
const ME = new URLSearchParams(location.search).get('as') || 'A';
const rev = v => (v && typeof v === 'object' ? ('_ms' in v ? { toMillis: () => v._ms } : Array.isArray(v) ? v.map(rev) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rev(x)]))) : v);
const api = async (p, b) => rev(await (await fetch('/api/' + p, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : undefined)).json());
const user = { uid: ME, displayName: ME, email: `${ME}@example.test` };
export const configured = () => true;
export const init = async () => ({});
export const authReady = async () => {};
function userFn() { return user; }
export { userFn as user };
export const uid = () => ME;
export const onUser = cb => { setTimeout(() => cb(user), 0); return () => {}; };
export const signOut = async () => {};
export const getRealm = async (id = ME) => api('get?path=' + encodeURIComponent('realms/' + id));
export const getProfile = async (id = ME) => api('get?path=' + encodeURIComponent('players/' + id));
export const touchRealm = async () => {};
export const watchIncoming = () => () => {};
export const realmCounts = async () => ({});
export const myGames = async () => [];
const call = async (fn, data = {}) => { const r = await api('call', { fn, uid: ME, data }); if (r.error) throw new Error(r.error); return r.ok; };
export const callError = e => e?.message || String(e);
export const joinWorld = () => call('joinWorld');
export const recoverPlayer = () => call('recoverPlayer');
export const createChallenge = (worldId, target, from) => call('createChallenge', { worldId, target, from });
export const respondToChallenge = (worldId, challengeId, action, extra = {}) => call('respondToChallenge', { worldId, challengeId, action, ...extra });
export const proposeTreaty = (worldId, to, kind, days) => call('proposeTreaty', { worldId, to, kind, days });
export const respondToNegotiation = (worldId, negotiationId, action, days) => call('respondToNegotiation', { worldId, negotiationId, action, days });
export const endAlliance = (worldId, them) => call('endAlliance', { worldId, with: them });
// Polling watches that report only real changes, with docChanges-like lists.
function poll(fetcher, cb, ms = 300) {
  let last = null, prev = {}, stop = false;
  const tick = async () => {
    if (stop) return;
    try {
      const raw = await fetcher(), s = JSON.stringify(raw);
      if (s !== last) { last = s; const data = rev(JSON.parse(s)); const ch = []; if (data && typeof data === 'object' && !data.id) { for (const id of Object.keys(data)) if (!prev[id]) ch.push({ type: 'added', id }); else if (JSON.stringify(prev[id]) !== JSON.stringify(data[id])) ch.push({ type: 'modified', id }); } prev = data || {}; cb(data, ch); }
    } catch (e) { console.warn(e); }
    setTimeout(tick, ms);
  };
  tick(); return () => { stop = true; };
}
const raw = async p => (await fetch('/api/' + p)).json();
export function watchWorld(w, on) {
  const L = sub => raw('list?path=' + encodeURIComponent(`worlds/${w}/${sub}`));
  const unsubs = [
    poll(() => raw('get?path=' + encodeURIComponent('worlds/' + w)), d => on('world', d, [])),
    poll(() => L('forts'), (d, c) => on('forts', d, c)),
    poll(() => L('members'), (d, c) => on('members', d, c)),
    poll(async () => Object.fromEntries(Object.entries(await L('challenges')).filter(([, c]) => ['pending', 'negotiating', 'accepted', 'playing'].includes(c.status))), (d, c) => on('challenges', d, c)),
    poll(async () => Object.fromEntries(Object.entries(await L('negotiations')).filter(([, n]) => n.status === 'pending')), (d, c) => on('negotiations', d, c)),
    poll(() => L('truces'), (d, c) => on('truces', d, c)),
    poll(() => L('alliances'), (d, c) => on('alliances', d, c)),
    poll(() => L('events'), (d, c) => on('events', d, c), 600),
  ];
  return () => unsubs.forEach(u => u());
}
export const watchPlayers = cb => poll(() => raw('list?path=players'), d => cb(d), 2000);
export const watchRealms = cb => poll(() => raw('list?path=realms'), d => cb(d), 2000);
const status = { state: 'online', activity: 'available', world: '' };
const pushStatus = () => api('presence', { uid: ME, status });
export async function startPresence(world = '') { status.world = world; status.state = 'online'; pushStatus(); window.addEventListener('pagehide', () => navigator.sendBeacon('/api/presence', JSON.stringify({ uid: ME, status: { ...status, state: 'offline' } }))); return true; }
export function setPresence(p) { Object.assign(status, p); pushStatus(); }
export function stopPresence() { status.state = 'offline'; pushStatus(); }
export async function watchPresence(cb) { return poll(() => raw('presence'), d => cb(d), 1000); }
// Online games.
export const watchGame = (code, cb) => poll(() => raw('get?path=' + encodeURIComponent('games/' + code)), d => cb(d), 150);
export const sideOf = g => (g.white === ME ? 'w' : g.black === ME ? 'b' : null);
const write = async (path, data) => { const r = await api('write', { uid: ME, path, data }); if (r.error) throw new Error(r.error); };
export function sendMove(g, uci, clockLeft, end = null) {
  const side = sideOf(g), upd = { moves: [...g.moves, uci], turn: side === 'w' ? 'b' : 'w', [`clocks.${side}`]: Math.max(0, Math.round(clockLeft)), lastMoveAt: { _serverTime: true }, drawOffer: g.drawOffer === side ? side : '' };
  if (end) Object.assign(upd, { status: 'over', result: end.result, reason: end.reason });
  window.__sent = (window.__sent || 0) + 1; window.__sentAt = performance.now();
  return write('games/' + g.id, upd);
}
export const offerDraw = (g, ply) => write('games/' + g.id, { drawOffer: sideOf(g), offerPlies: [...(g.offerPlies || []), ply] });
export const declineDraw = g => write('games/' + g.id, { drawOffer: '' });
export const endGame = (g, result, reason) => write('games/' + g.id, { status: 'over', result, reason, drawOffer: '' });
export const applyResult = async () => null; // the server records results
