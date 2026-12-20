// End-to-end check of the multiplayer world server code (functions/index.js + worlds-api.js) against in-memory
// Firestore. Player writes to games/{code} fire the referee trigger as Firestore would.
// Run from functions/ (no Firebase or network needed):  node --import ./sim/loader.mjs sim/world-sim.mjs
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { store, listeners, presence, getFirestore, deepClone } from './mocks.mjs';

import { fileURLToPath } from 'node:url';
const FN = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const idx = await import(pathToFileURL(FN + '/index.js').href);
const W = await import(pathToFileURL(FN + '/world.js').href);
const db = getFirestore();

// ---- triggers: run the referee / guard trigger for every games/* write, like Firestore does ----
let authUid = null; const queue = [];
listeners.push((path, before, after) => {
  if (!path.startsWith('games/') || path.split('/').length !== 2) return;
  const code = path.split('/')[1], who = authUid;
  const snap = rec => ({ data: () => deepClone(rec.data), updateTime: rec.updateTime });
  if (!before && after) queue.push(() => idx.guardOpening({ params: { code }, data: snap(after) }));
  else if (before && after) queue.push(() => idx.referee({ params: { code }, authType: who ? 'app_user' : 'system', authId: who, data: { before: snap(before), after: snap(after) } }));
});
async function drain() { let n = 0; while (queue.length) { if (++n > 500) throw new Error('trigger loop'); authUid = null; await queue.shift()(); } }
const asUser = async (uid, fn) => { authUid = uid; try { return await fn(); } finally { authUid = null; } };

const call = async (fn, uid, data = {}) => { const r = await idx[fn]({ auth: { uid }, data }); await drain(); return r; };
const fails = async (p, re) => { await assert.rejects(p, e => (re.test(e.message) ? true : (console.error('   got:', e.message), false))); await drain(); };
const doc = p => store.get(p)?.data;
const fort = (w, id) => doc(`worlds/${w}/forts/${id}`);
const setOwner = (w, id, owner) => { store.get(`worlds/${w}/forts/${id}`).data.owner = owner; };
const online = (...uids) => uids.forEach(u => { presence[u] = { state: 'online', activity: 'available' }; });
const offline = (...uids) => uids.forEach(u => { presence[u] = { state: 'offline' }; });

function register(uid, name, homeland) {
  store.set(`players/${uid}`, { data: { name, color: '#123456', emblem: 'tower', rating: 1200, wins: 0, losses: 0, draws: 0, games: 0 }, updateTime: 1 });
  store.set(`realms/${uid}`, { data: { name, homeland, level: 'intermediate', color: '#123456', emblem: 'tower' }, updateTime: 1 });
}

// A player's move, as the browser writes it (status/result when it ends the game).
async function move(code, uid, uci, end) {
  const g = doc(`games/${code}`), side = g.white === uid ? 'w' : 'b';
  assert.equal(g.turn, side, `not ${uid}'s turn`);
  await asUser(uid, () => db.doc(`games/${code}`).update({ moves: [...g.moves, uci], turn: side === 'w' ? 'b' : 'w', ...(end ? { status: 'over', ...end } : {}) }));
  await drain();
}
// Plays a quick checkmate won by `winner` (scholar's mate for white, fool's mate for black).
async function mate(code, winner) {
  const g = doc(`games/${code}`), w = g.white, b = g.black, wins = g.white === winner ? 'w' : 'b';
  const line = wins === 'w' ? ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'] : ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  for (let i = 0; i < line.length; i++) {
    const last = i === line.length - 1;
    await move(code, i % 2 === 0 ? w : b, line[i], last ? { result: wins, reason: 'checkmate' } : null);
  }
}

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };

await t('every function is deployed to the region the browsers call (me-central1)', async () => {
  const { REGION } = await import(pathToFileURL(FN + '/options.js').href);
  const fns = Object.entries(idx).filter(([, f]) => typeof f === 'function' && f.handler);
  assert.ok(fns.length >= 10);
  for (const [name, f] of fns) assert.equal(f.region, REGION, `${name} would deploy to ${f.region}`);
});

register('A', 'Amira', 'mountains'); register('B', 'Badr', 'mountains'); register('C', 'Carim', 'mountains'); register('D', 'Dina', 'desert');
online('A', 'B', 'C', 'D');
let w;

await t('players of every homeland enter the same world of 30 forts, each with one fort in their homeland', async () => {
  const a = await call('joinWorld', 'A'), b = await call('joinWorld', 'B'), d = await call('joinWorld', 'D');
  w = a.worldId; assert.equal(w, 'world-1'); assert.equal(b.worldId, w); assert.equal(d.worldId, w);
  assert.equal(fort(w, d.fortId).region, 'desert');
  assert.equal(doc('worlds/world-1').name, 'World 1'); assert.equal(doc('worlds/world-1').layout, 'full');
  const forts = [...store.keys()].filter(p => p.startsWith(`worlds/${w}/forts/`));
  assert.equal(forts.length, 30);
  assert.equal(fort(w, a.fortId).owner, 'A'); assert.equal(fort(w, b.fortId).owner, 'B'); assert.notEqual(a.fortId, b.fortId);
  assert.equal(fort(w, a.fortId).region, 'mountains');
  assert.equal(doc(`worlds/${w}/members/A`).gold, W.RULES.startGold);
  assert.equal(doc(`players/A`).world, w);
  assert.equal((await call('joinWorld', 'A')).joined, false); // joining again changes nothing
});

// A fixed layout for the battles: A holds eaglecrag, B holds frostgate (they border), C joins too.
await call('joinWorld', 'C');
for (const f of Object.keys(W.newWorldForts())) { const o = fort(w, f).owner; if (['A', 'B', 'C'].includes(o)) setOwner(w, f, 'guard'); }
setOwner(w, 'eaglecrag', 'A'); setOwner(w, 'stonehelm', 'A'); setOwner(w, 'frostgate', 'B'); setOwner(w, 'cedarpass', 'B'); setOwner(w, 'ironpeak', 'C');
const counts = () => ['A', 'B', 'C'].map(u => Object.keys(W.newWorldForts()).filter(f => fort(w, f).owner === u).length).join(',');

await t('players can challenge any player\'s fort, the guards only next door; duplicates and a second attacker are refused', async () => {
  await fails(call('createChallenge', 'A', { worldId: w, target: 'highwatch', from: 'eaglecrag' }), /does not border/); // guards: roads matter
  const far = await call('createChallenge', 'A', { worldId: w, target: 'ironpeak', from: 'eaglecrag' }); // C's fort, no road between
  assert.equal(doc(`worlds/${w}/challenges/${far.challengeId}`).defender, 'C'); assert.equal(fort(w, 'ironpeak').lock, far.challengeId);
  await call('respondToChallenge', 'A', { worldId: w, challengeId: far.challengeId, action: 'cancel' });
  assert.equal(fort(w, 'ironpeak').lock, null); assert.equal(fort(w, 'eaglecrag').lock, null);
  const r = await call('createChallenge', 'A', { worldId: w, target: 'frostgate', from: 'eaglecrag' });
  assert.equal(doc(`worlds/${w}/challenges/${r.challengeId}`).status, 'pending');
  assert.equal(fort(w, 'frostgate').lock, r.challengeId); assert.equal(fort(w, 'eaglecrag').lock, r.challengeId);
  await fails(call('createChallenge', 'A', { worldId: w, target: 'frostgate', from: 'eaglecrag' }), /contested|committed/);
  await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'cancel' });
  assert.equal(fort(w, 'frostgate').lock, null);
});

await t('refusing a challenge changes nothing', async () => {
  const r = await call('createChallenge', 'A', { worldId: w, target: 'frostgate', from: 'eaglecrag' });
  await fails(call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'decline' }), /Only the defender/);
  await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'decline' });
  assert.equal(doc(`worlds/${w}/challenges/${r.challengeId}`).status, 'declined'); assert.equal(counts(), '2,2,1');
  assert.equal(fort(w, 'frostgate').lock, null);
});

let battle;
await t('live battle: defender online accepts, the game starts at once with the world fields', async () => {
  const r = await call('createChallenge', 'A', { worldId: w, target: 'frostgate', from: 'eaglecrag' });
  const res = await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'accept' });
  assert.equal(res.status, 'playing'); assert.ok(res.game);
  const g = doc(`games/${res.game}`);
  assert.equal(g.status, 'active'); assert.deepEqual([g.white, g.black].sort(), ['A', 'B']);
  assert.equal(g.world, w); assert.equal(g.attacker, 'A'); assert.equal(g.target, 'frostgate'); assert.equal(g.from, 'eaglecrag');
  battle = { code: res.game, ch: r.challengeId };
});

await t('every move reaches the stored game; the attacker wins by checkmate and takes the contested fort, once', async () => {
  await mate(battle.code, 'A');
  const g = doc(`games/${battle.code}`); assert.equal(g.status, 'over');
  assert.equal(fort(w, 'frostgate').owner, 'A'); assert.equal(fort(w, 'eaglecrag').owner, 'A'); assert.equal(fort(w, 'frostgate').lock, null);
  assert.equal(counts(), '3,1,1');
  const ch = doc(`worlds/${w}/challenges/${battle.ch}`); assert.equal(ch.status, 'done'); assert.equal(ch.outcome, 'attacker');
  assert.equal(doc(`worlds/${w}/members/B`).forts, 1);
  await idx.referee({ params: { code: battle.code }, authType: 'system', data: { before: { data: () => ({ ...g, status: 'active' }) }, after: { data: () => g, updateTime: store.get(`games/${battle.code}`).updateTime } } });
  assert.equal(counts(), '3,1,1'); // a repeated trigger applies nothing twice
  assert.equal(doc('players/A').wins, 1); assert.equal(doc('players/B').losses, 1);
});

await t('defender wins: the attacker loses exactly the committed fort', async () => {
  // B attacks frostgate (now A's) from cedarpass; A defends and wins.
  const r = await call('createChallenge', 'B', { worldId: w, target: 'frostgate', from: 'cedarpass' });
  const res = await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'accept' });
  await mate(res.game, 'A');
  assert.equal(fort(w, 'cedarpass').owner, 'A'); assert.equal(fort(w, 'frostgate').owner, 'A');
  assert.equal(counts(), '4,0,1');
  assert.equal(doc(`worlds/${w}/members/B`).landless, true);
});

await t('a player who lost their last fort keeps their account and can take free land again', async () => {
  assert.ok(doc('players/B'));
  const r = await call('recoverPlayer', 'B');
  assert.equal(r.worldId, w); assert.equal(fort(w, r.fortId).owner, 'B'); assert.equal(doc(`worlds/${w}/members/B`).landless, false);
  setOwner(w, r.fortId, 'guard'); setOwner(w, 'cedarpass', 'B'); // back to a bordering position for the next checks
  store.get(`worlds/${w}/members/B`).data.forts = 1;
});

await t('a draw keeps both forts', async () => {
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  const res = await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'accept' });
  const g = doc(`games/${res.game}`);
  await move(res.game, g.white, 'e2e4'); await move(res.game, g.black, 'e7e5');
  await asUser('A', () => db.doc(`games/${res.game}`).update({ status: 'over', result: 'draw', reason: 'agreement' })); await drain();
  assert.equal(fort(w, 'cedarpass').owner, 'B'); assert.equal(fort(w, 'frostgate').owner, 'A');
  assert.equal(doc(`worlds/${w}/challenges/${r.challengeId}`).outcome, 'draw');
});

await t('negotiation during the battle: offers go back and forth, an accepted tribute ends the game with no fort or rating change', async () => {
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  const res = await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'accept' });
  const id = r.challengeId, code = res.game, g = doc(`games/${code}`);
  await move(code, g.white, 'e2e4'); await move(code, g.black, 'e7e5');
  const ratings = [doc('players/A').rating, doc('players/B').rating], gold = [doc(`worlds/${w}/members/A`).gold, doc(`worlds/${w}/members/B`).gold];
  // B proposes a truce; A rejects it and the battle goes on.
  await call('respondToChallenge', 'B', { worldId: w, challengeId: id, action: 'offer', offer: { kind: 'truce', days: 2 } });
  assert.equal(doc(`worlds/${w}/challenges/${id}`).status, 'playing'); assert.equal(doc(`worlds/${w}/challenges/${id}`).offer.kind, 'truce');
  await fails(call('respondToChallenge', 'B', { worldId: w, challengeId: id, action: 'acceptOffer' }), /no offer for you/);
  await call('respondToChallenge', 'A', { worldId: w, challengeId: id, action: 'rejectOffer' });
  assert.equal(doc(`worlds/${w}/challenges/${id}`).status, 'playing'); assert.equal(doc(`games/${code}`).status, 'active');
  await fails(call('respondToChallenge', 'A', { worldId: w, challengeId: id, action: 'cancel' }), /already started/);
  // A demands tribute; B pays it: the game ends as settled.
  await fails(call('respondToChallenge', 'A', { worldId: w, challengeId: id, action: 'offer', offer: { kind: 'tribute', gold: gold[1] } }), /capped/);
  await call('respondToChallenge', 'A', { worldId: w, challengeId: id, action: 'offer', offer: { kind: 'tribute', gold: 10 } });
  await call('respondToChallenge', 'B', { worldId: w, challengeId: id, action: 'acceptOffer' }); await drain();
  const end = doc(`games/${code}`);
  assert.equal(end.status, 'over'); assert.equal(end.result, 'void'); assert.equal(end.reason, 'settled'); assert.match(end.settlement, /paid Amira 10 gold/);
  assert.equal(doc(`worlds/${w}/challenges/${id}`).status, 'settled');
  assert.equal(fort(w, 'cedarpass').owner, 'B'); assert.equal(fort(w, 'frostgate').owner, 'A');
  assert.equal(fort(w, 'cedarpass').lock, null); assert.equal(fort(w, 'frostgate').lock, null);
  assert.equal(doc(`worlds/${w}/members/A`).gold, gold[0] + 10); assert.equal(doc(`worlds/${w}/members/B`).gold, gold[1] - 10);
  assert.deepEqual([doc('players/A').rating, doc('players/B').rating], ratings, 'ratings unchanged');
  // Nothing more can be offered once the battle is over.
  await fails(call('respondToChallenge', 'A', { worldId: w, challengeId: id, action: 'offer', offer: { kind: 'tribute', gold: 5 } }), /already settled/);
});

await t('resigning loses the battle (and the committed fort)', async () => {
  const r = await call('createChallenge', 'B', { worldId: w, target: 'frostgate', from: 'cedarpass' });
  const res = await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'accept' });
  const g = doc(`games/${res.game}`), bSide = g.white === 'B' ? 'w' : 'b';
  await asUser('B', () => db.doc(`games/${res.game}`).update({ status: 'over', result: bSide === 'w' ? 'b' : 'w', reason: 'resignation' })); await drain();
  assert.equal(fort(w, 'cedarpass').owner, 'A');
  setOwner(w, 'cedarpass', 'B'); store.get(`worlds/${w}/members/B`).data.forts = 1;
});

await t('offline defender: the challenge waits, a time can be agreed, and the battle starts only when both are online', async () => {
  offline('B');
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  online('B');
  const at = Date.now() + 3600000;
  await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'proposeTime', at });
  assert.equal(doc(`worlds/${w}/challenges/${r.challengeId}`).status, 'accepted');
  await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'acceptTime' });
  assert.equal(doc(`worlds/${w}/challenges/${r.challengeId}`).scheduledFor, at);
  offline('A');
  await fails(call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'start' }), /Both players must be online/);
  online('A');
  const res = await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'start' });
  assert.equal(res.status, 'playing'); assert.ok(doc(`games/${res.game}`));
  await asUser('A', () => db.doc(`games/${res.game}`).update({ status: 'over', result: 'void', reason: 'aborted' })); await drain();
  assert.equal(fort(w, 'cedarpass').owner, 'B'); assert.equal(fort(w, 'cedarpass').lock, null);
});

await t('accepting while the attacker is offline waits instead of starting', async () => {
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  offline('A');
  const res = await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'accept' });
  assert.equal(res.status, 'accepted'); assert.equal(res.game, null);
  online('A');
  await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'cancel' });
});

await t('negotiation inside a challenge: tribute is capped, counteroffers, and an accepted tribute moves gold and ends it', async () => {
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  await fails(call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'offer', offer: { kind: 'tribute', gold: 80 } }), /capped/);
  await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'offer', offer: { kind: 'tribute', gold: 30 } });
  await fails(call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'acceptOffer' }), /no offer for you/);
  await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'rejectOffer' });
  await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'offer', offer: { kind: 'tribute', gold: 40 } });
  const ga = doc(`worlds/${w}/members/A`).gold, gb = doc(`worlds/${w}/members/B`).gold;
  await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'acceptOffer' });
  assert.equal(doc(`worlds/${w}/members/A`).gold, ga + 40); assert.equal(doc(`worlds/${w}/members/B`).gold, gb - 40);
  const ch = doc(`worlds/${w}/challenges/${r.challengeId}`); assert.equal(ch.status, 'settled'); assert.equal(ch.history.length, 5);
  assert.equal(fort(w, 'cedarpass').lock, null); assert.equal(fort(w, 'cedarpass').owner, 'B');
});

await t('a truce offered in a challenge, accepted, blocks attacks', async () => {
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  await call('respondToChallenge', 'B', { worldId: w, challengeId: r.challengeId, action: 'offer', offer: { kind: 'truce', days: 2 } });
  await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'acceptOffer' });
  await fails(call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' }), /truce/);
  store.delete(`worlds/${w}/truces/${W.pairId('A', 'B')}`);
});

await t('truce and alliance proposals: counter, accept, enforced, ended', async () => {
  const p = await call('proposeTreaty', 'A', { worldId: w, to: 'B', kind: 'truce', days: 5 });
  await fails(call('proposeTreaty', 'B', { worldId: w, to: 'A', kind: 'truce', days: 2 }), /already an open proposal/);
  await fails(call('respondToNegotiation', 'A', { worldId: w, negotiationId: p.negotiationId, action: 'accept' }), /Waiting for the other/);
  await call('respondToNegotiation', 'B', { worldId: w, negotiationId: p.negotiationId, action: 'counter', days: 2 });
  await call('respondToNegotiation', 'A', { worldId: w, negotiationId: p.negotiationId, action: 'accept' });
  const tr = doc(`worlds/${w}/truces/${W.pairId('A', 'B')}`); assert.ok(tr.until > Date.now() + 1.9 * 86400000 && tr.until < Date.now() + 2.1 * 86400000);
  store.delete(`worlds/${w}/truces/${W.pairId('A', 'B')}`);
  const al = await call('proposeTreaty', 'B', { worldId: w, to: 'A', kind: 'alliance' });
  await call('respondToNegotiation', 'A', { worldId: w, negotiationId: al.negotiationId, action: 'accept' });
  await fails(call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' }), /allied/);
  await call('endAlliance', 'B', { worldId: w, with: 'A' });
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  await call('respondToChallenge', 'A', { worldId: w, challengeId: r.challengeId, action: 'cancel' });
});

await t('a battle against the guards starts at once; the server answers every move; a loss costs only a wait', async () => {
  // C holds ironpeak, which borders greyspire (guards).
  const r = await call('createChallenge', 'C', { worldId: w, target: 'greyspire', from: 'ironpeak' });
  assert.ok(r.game);
  let g = doc(`games/${r.game}`); assert.equal(g.guard, true); assert.equal(g.players.join(), 'C');
  if (g.white === 'guard') assert.equal(g.moves.length, 1, 'the guards open as white');
  // C plays a few moves; the guards must answer every one with a legal move.
  for (let i = 0; i < 3; i++) {
    g = doc(`games/${r.game}`); if (g.status !== 'active') break;
    const { replay } = await import(pathToFileURL(FN + '/referee.js').href); const { legalMoves } = await import(pathToFileURL(FN + '/engine.js').href);
    const st = replay(g.moves).game.st, m = legalMoves(st)[0];
    const uci = 'abcdefgh'[m.from & 7] + ((m.from >> 3) + 1) + 'abcdefgh'[m.to & 7] + ((m.to >> 3) + 1) + (m.promo || '');
    const before = g.moves.length;
    await move(r.game, 'C', uci);
    g = doc(`games/${r.game}`);
    if (g.status === 'active') assert.equal(g.moves.length, before + 2, 'the guards answered');
  }
  // The guards resign-equivalent: end with C winning (as the browser would on checkmate the referee confirms is
  // not tested here); then a loss: C resigns and only a wait follows.
  await asUser('C', () => db.doc(`games/${r.game}`).update({ status: 'over', result: g.white === 'C' ? 'b' : 'w', reason: 'resignation' })); await drain();
  assert.equal(fort(w, 'greyspire').owner, 'guard'); assert.ok(fort(w, 'greyspire').retry.C > Date.now());
  await fails(call('createChallenge', 'C', { worldId: w, target: 'greyspire', from: 'ironpeak' }), /guards/);
  assert.equal(fort(w, 'ironpeak').owner, 'C'); // losing to guards costs no fort
});

await t('a false checkmate claim against the guards is overturned and takes nothing', async () => {
  setOwner(w, 'pinehold', 'guard');
  const r = await call('createChallenge', 'C', { worldId: w, target: 'pinehold', from: 'ironpeak' });
  let g = doc(`games/${r.game}`);
  const cSide = g.white === 'C' ? 'w' : 'b';
  if (g.turn !== cSide) throw new Error('guard should have moved');
  await move(r.game, 'C', cSide === 'w' ? 'e2e4' : 'e7e5', { result: cSide, reason: 'checkmate' });
  g = doc(`games/${r.game}`);
  assert.equal(g.result, cSide === 'w' ? 'b' : 'w'); assert.equal(g.reason, 'false claim');
  assert.equal(fort(w, 'pinehold').owner, 'guard'); assert.equal(fort(w, 'ironpeak').owner, 'C');
});

await t('the daily update pays income once per day and expires stale challenges without changing forts', async () => {
  store.get(`worlds/${w}`).data.day = W.dayNumber() - 1;
  const before = { A: doc(`worlds/${w}/members/A`).gold, C: doc(`worlds/${w}/members/C`).gold };
  const r = await call('createChallenge', 'A', { worldId: w, target: 'cedarpass', from: 'frostgate' });
  store.get(`worlds/${w}/challenges/${r.challengeId}`).data.createdAt = { toMillis: () => Date.now() - 25 * 3600000, _ts: true };
  await idx.dailyWorldUpdate(); await drain();
  const own = u => Object.keys(W.newWorldForts()).filter(f => fort(w, f).owner === u).length;
  assert.equal(doc(`worlds/${w}/members/A`).gold, before.A + own('A') * W.RULES.incomePerFort);
  assert.equal(doc(`worlds/${w}/members/C`).gold, before.C + own('C') * W.RULES.incomePerFort);
  assert.equal(doc(`worlds/${w}`).day, W.dayNumber());
  assert.equal(doc(`worlds/${w}/challenges/${r.challengeId}`).status, 'expired'); assert.equal(fort(w, 'cedarpass').lock, null);
  await idx.dailyWorldUpdate(); await drain();
  assert.equal(doc(`worlds/${w}/members/A`).gold, before.A + own('A') * W.RULES.incomePerFort, 'paid only once');
});

await t('a full world sends the next player to a new world; existing worlds stay as they are', async () => {
  for (let i = 0; i < 32; i++) { register('P' + i, 'Player ' + i, ['mountains', 'seaside', 'desert'][i % 3]); online('P' + i); }
  const snapshot = JSON.stringify(Object.keys(W.newWorldForts()).map(f => fort(w, f).owner));
  const joined = [];
  for (let i = 0; i < 32; i++) joined.push((await call('joinWorld', 'P' + i)).worldId);
  const inW1 = joined.filter(x => x === w).length;
  const owners = Object.keys(W.newWorldForts()).map(f => fort(w, f).owner);
  assert.ok(owners.every(o => o !== 'guard'), 'world 1 filled every free fort first');
  assert.ok(inW1 < 32 && joined.slice(inW1).every(x => x === 'world-2'), 'then a second world');
  assert.equal(new Set(owners).size <= 30, true);
  assert.equal(doc('worlds/world-2').open, true); assert.equal(doc(`worlds/${w}`).open, false);
  assert.equal(doc('worlds/world-2').name, 'World 2');
  assert.ok(JSON.parse(snapshot).every((o, i) => o === 'guard' || o === owners[i]), 'nobody lost a fort to make room');
});

await t('a player in a retired kind of world is moved to a current one; their old forts go to the guards', async () => {
  // A retired world 'w1' as the first release made it: mixed regions, no region field.
  store.set('worlds/w1', { data: { name: 'World 1', seq: 1, open: true, members: 1, day: 0, startDay: 0 }, updateTime: 1 });
  store.set('worlds/w1/forts/tidekeep', { data: { id: 'tidekeep', name: 'Tidekeep', region: 'seaside', x: -20, z: 6, neighbors: [], owner: 'E', lock: null, retry: {} }, updateTime: 1 });
  store.set('worlds/w1/members/E', { data: { uid: 'E', name: 'Emad', gold: 100, forts: 1 }, updateTime: 1 });
  register('E', 'Emad', 'seaside'); online('E'); store.get('players/E').data.world = 'w1';
  const r = await call('joinWorld', 'E');
  assert.equal(r.worldId, 'world-2'); assert.equal(fort('world-2', r.fortId).owner, 'E');
  assert.equal(fort('w1', 'tidekeep').owner, 'guard'); assert.equal(store.has('worlds/w1/members/E'), false);
  assert.equal(doc('worlds/w1').open, false, 'the old world takes nobody new');
  assert.equal(doc('players/E').world, 'world-2');
  // The same for a one-region world of the second release, through recovery.
  store.set('worlds/mountains-1', { data: { region: 'mountains', name: 'Mountains 1', seq: 1, open: true, members: 1, day: 0, startDay: 0 }, updateTime: 1 });
  store.set('worlds/mountains-1/forts/wolfden', { data: { id: 'wolfden', name: 'Wolfden', region: 'mountains', x: -3, z: -41, neighbors: [], owner: 'F', lock: null, retry: {} }, updateTime: 1 });
  store.set('worlds/mountains-1/members/F', { data: { uid: 'F', name: 'Fadi', gold: 100, forts: 1 }, updateTime: 1 });
  register('F', 'Fadi', 'mountains'); online('F'); store.get('players/F').data.world = 'mountains-1';
  assert.equal((await call('recoverPlayer', 'F')).worldId, 'world-2');
  assert.equal(fort('mountains-1', 'wolfden').owner, 'guard'); assert.equal(doc('worlds/mountains-1').open, false);
  assert.equal((await call('joinWorld', 'E')).joined, false);
});

await t('events record what happened, in order', async () => {
  const evs = [...store.entries()].filter(([p]) => p.startsWith(`worlds/${w}/events/`)).map(([, r]) => r.data.text);
  assert.ok(evs.some(x => /captured Frostgate from Badr/.test(x)));
  assert.ok(evs.some(x => /drew the battle/.test(x)));
  assert.ok(evs.some(x => /paid Amira 40 gold/.test(x)));
  assert.ok(evs.some(x => /formed an alliance/.test(x)));
});

console.log(`\nAll ${n} world simulation checks passed.`);
