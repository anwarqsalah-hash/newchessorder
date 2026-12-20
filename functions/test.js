// Checks the referee's judgement without Firebase: run `node test.js` inside the functions folder.
import assert from 'node:assert/strict';
import { judge, flagged, flagVerdict, ratingDelta, outcomeOf } from './referee.js';
import { seedForts, planJoin, groundRegion, COMPUTER } from './realm.js';

const game = (moves, extra = {}) => ({ status: 'active', moves, turn: moves.length % 2 ? 'b' : 'w', result: '', reason: '',
  white: 'W', black: 'B', ratings: { w: 1200, b: 1200 }, clocks: { w: 300000, b: 300000 }, ...extra });
const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4']; // fool's mate: black wins
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('legal game in progress is left alone', () => assert.equal(judge(game(['e2e4', 'e7e5'])), null));
t('illegal move loses for its sender', () => assert.deepEqual(judge(game(['e2e4', 'e7e4'])), { result: 'w', reason: 'illegal move' }));
t('browser void for a real illegal move becomes a loss for the cheater',
  () => assert.deepEqual(judge(game(['e2e4', 'e1e3'], { status: 'over', result: 'void', reason: 'illegal move' }), 'w'), { result: 'w', reason: 'illegal move' }));
t('false illegal-move report loses for the reporter',
  () => assert.deepEqual(judge(game(['e2e4', 'e7e5'], { status: 'over', result: 'void', reason: 'illegal move' }), 'w'), { result: 'b', reason: 'false illegal-move report' }));
t('true checkmate is confirmed', () => assert.deepEqual(judge(game(mate, { status: 'over', result: 'b', reason: 'checkmate' }), 'b'), { result: 'b', reason: 'checkmate' }));
t('undeclared checkmate ends the game', () => assert.deepEqual(judge(game(mate)), { result: 'b', reason: 'checkmate' }));
t('false checkmate loses for the claimant', () => assert.deepEqual(judge(game(['e2e4', 'd7d5'], { status: 'over', result: 'b', reason: 'checkmate' }), 'b'), { result: 'w', reason: 'false claim' }));
const rep = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'];
t('correct threefold claim is a draw', () => assert.deepEqual(judge(game(rep, { status: 'over', result: 'draw', reason: 'threefold repetition' }), 'b'), { result: 'draw', reason: 'threefold repetition' }));
t('early threefold claim loses for the claimant', () => assert.deepEqual(judge(game(rep.slice(0, 4), { status: 'over', result: 'draw', reason: 'threefold repetition' }), 'b'), { result: 'w', reason: 'false claim' }));
t('resignation is kept', () => assert.deepEqual(judge(game(['e2e4'], { status: 'over', result: 'w', reason: 'resignation' }), 'b'), { result: 'w', reason: 'resignation' }));
t('time loss is a win when the opponent can mate', () => assert.deepEqual(judge(game(['e2e4'], { status: 'over', result: 'draw', reason: 'time', turn: 'b' }), 'w'), { result: 'w', reason: 'time' }));
t('flag check uses the server clock', () => {
  const g = game(['e2e4'], { lastMoveAt: 1_000_000, clocks: { w: 300000, b: 1000 } });
  assert.equal(flagged(g, 1_000_000 + 1000 + 14000), false);
  assert.equal(flagged(g, 1_000_000 + 1000 + 16000), true);
  assert.deepEqual(flagVerdict(g), { result: 'w', reason: 'time' });
});
t('ratings match the browser formula', () => {
  const g = { ratings: { w: 1400, b: 1200 } };
  assert.equal(ratingDelta(g, 'w', 'w'), 8); assert.equal(ratingDelta(g, 'b', 'w'), -8);
  assert.equal(outcomeOf('void', 'w'), null); assert.equal(outcomeOf('draw', 'b'), 'draw');
});
// ---------------- the online realm ----------------
const realmAfter = joins => {
  let state = { forts: seedForts(), meta: {} };
  const regions = ['mountains', 'seaside', 'desert'];
  for (let i = 0; i < joins; i++) {
    const plan = planJoin(state, { uid: 'u' + i, homeland: regions[i % 3] });
    state = { forts: { ...state.forts, ...plan.forts }, meta: plan.meta };
  }
  return state;
};
t('the realm starts with 18 computer forts, all linked', () => {
  const f = Object.values(seedForts());
  assert.equal(f.length, 18); assert.ok(f.every(x => x.owner === COMPUTER && x.neighbors.length >= 2));
});
t('joining gives one home fort in the homeland, next to other forts', () => {
  const s = realmAfter(0), plan = planJoin(s, { uid: 'a', homeland: 'seaside' }), f = plan.forts[plan.fortId];
  assert.equal(f.owner, 'a'); assert.equal(f.home, true); assert.equal(f.region, 'seaside'); assert.equal(groundRegion(f.x, f.z), 'seaside');
  assert.ok(f.neighbors.length >= 2); assert.ok(f.neighbors.every(n => plan.forts[n].neighbors.includes(f.id)));
});
t('joining twice changes nothing', () => {
  const s = realmAfter(1); assert.equal(planJoin(s, { uid: 'u0', homeland: 'mountains' }), null);
});
t('every second player adds a computer fort', () => {
  const s = realmAfter(4), f = Object.values(s.forts);
  assert.equal(f.filter(x => x.owner !== COMPUTER).length, 4); assert.equal(f.filter(x => x.owner === COMPUTER).length, 20);
});
t('60 players fit, spaced apart, each on their own region\'s ground', () => {
  const f = Object.values(realmAfter(60).forts);
  assert.equal(f.length, 18 + 60 + 30);
  for (const a of f) {
    assert.equal(a.region, groundRegion(a.x, a.z), `${a.id} on wrong ground`);
    for (const b of f) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 7 - 1e-9, `${a.id} too close to ${b.id}`);
  }
});
t('a full region refuses the player and adds no computer fort', () => {
  let state = { forts: seedForts(), meta: {} }, full = false;
  for (let i = 0; i < 200 && !full; i++) {
    try { const p = planJoin(state, { uid: 'm' + i, homeland: 'mountains' }); state = { forts: { ...state.forts, ...p.forts }, meta: p.meta }; }
    catch (e) { assert.equal(e.message, 'region-full'); full = true; }
  }
  assert.ok(full);
});
console.log(`\nAll ${n} referee and realm checks passed.`);
