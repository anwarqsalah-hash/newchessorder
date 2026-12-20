// Checks the referee's judgement without Firebase: run `node test.js` inside the functions folder.
import assert from 'node:assert/strict';
import { judge, flagged, flagVerdict, ratingDelta, outcomeOf } from './referee.js';
import * as W from './world.js';
const { groundRegion } = W;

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
// ---------------- multiplayer worlds ----------------
const world = owners => { const f = W.newWorldForts(); for (const [id, o] of Object.entries(owners)) f[id].owner = o; return f; };
t('a world has 30 forts, 10 per region, all reachable, each with 2+ roads, on their own ground', () => {
  const f = W.newWorldForts(), list = Object.values(f);
  assert.equal(list.length, 30); assert.ok(W.connected(f));
  for (const region of ['mountains', 'seaside', 'desert']) {
    const mine = list.filter(x => x.region === region);
    assert.equal(mine.length, 10, region); assert.equal(mine.filter(x => x.capital).length, 1, region);
    assert.ok(W.connected(W.newWorldForts(region)), `${region} is connected on its own`);
    assert.ok(mine.some(x => x.neighbors.some(n => f[n].region !== region)), `${region} has a road to another region`);
  }
  assert.ok(list.every(x => x.neighbors.length >= 2 && x.owner === W.GUARD));
  assert.ok(list.every(x => groundRegion(x.x, x.z) === x.region));
  for (const x of list) for (const n of x.neighbors) assert.ok(f[n].neighbors.includes(x.id));
  for (const x of list) for (const y of list) if (x !== y) assert.ok(Math.hypot(x.x - y.x, x.z - y.z) >= 9, `${x.id} too close to ${y.id}`);
  assert.equal(W.worldId(2), 'world-2'); assert.equal(W.worldName(2), 'World 2');
  assert.throws(() => W.newWorldForts('moon'));
});
t('new players take a free fort in their homeland, away from other players', () => {
  const f = W.newWorldForts();
  const a = W.pickStartFort(f, 'desert'); assert.equal(f[a].region, 'desert'); f[a].owner = 'a';
  const b = W.pickStartFort(f, 'desert'); assert.equal(f[b].region, 'desert'); assert.ok(b !== a && !f[a].neighbors.includes(b));
  for (const x of Object.values(f)) if (x.region === 'seaside') x.owner = 'p';
  assert.notEqual(f[W.pickStartFort(f, 'seaside')].region, 'seaside'); // homeland full: a free fort elsewhere
});
t('a world is full when every fort is held', () => {
  const f = W.newWorldForts(); let i = 0;
  for (const x of Object.values(f)) { assert.ok(W.hasRoom(f)); x.owner = 'p' + i++; }
  assert.equal(W.hasRoom(f), false);
  const g = world({ eaglecrag: 'a', frostgate: 'a' }); assert.equal(W.hasRoom(g), true);
  const locked = W.newWorldForts(); Object.values(locked).forEach(x => { x.lock = 'c1'; }); assert.equal(W.hasRoom(locked), false);
});
t('a player can be challenged from any fort of yours, the guards only from a bordering one; no treaty', () => {
  const f = world({ eaglecrag: 'a', frostgate: 'b', ironpeak: 'b' }), now = 1e12;
  assert.equal(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'eaglecrag', now }), null);
  assert.equal(W.challengeProblem({ forts: f, attacker: 'a', target: 'ironpeak', from: 'eaglecrag', now }), null); // far away, still allowed
  assert.match(W.challengeProblem({ forts: f, attacker: 'a', target: 'sandspire', from: 'eaglecrag', now }), /does not border/); // guards
  assert.match(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'stonehelm', now }), /fort you hold/);
  assert.match(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'eaglecrag', alliances: { [W.pairId('a', 'b')]: {} }, now }), /allied/);
  assert.match(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'eaglecrag', truces: { [W.pairId('b', 'a')]: { until: now + 1 } }, now }), /truce/);
  assert.equal(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'eaglecrag', truces: { [W.pairId('b', 'a')]: { until: now - 1 } }, now }), null);
  f.frostgate.lock = 'x'; assert.match(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'eaglecrag', now }), /contested/);
  f.frostgate.lock = null; f.eaglecrag.lock = 'y'; assert.match(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'eaglecrag', now }), /committed/);
});
t('losing the chess game loses exactly the committed fort', () => {
  const ch = { attacker: 'a', defender: 'b', target: 'frostgate', from: 'eaglecrag' };
  const f = world({ eaglecrag: 'a', stonehelm: 'a', frostgate: 'b', cedarpass: 'b' });
  f.eaglecrag.lock = f.frostgate.lock = 'c1';
  const win = W.battleChanges(f, ch, 'attacker');
  assert.deepEqual(win.patch.frostgate, { lock: null, owner: 'a' }); assert.deepEqual(win.patch.eaglecrag, { lock: null });
  assert.deepEqual(win.moved, { fort: 'frostgate', from: 'b', to: 'a' });
  const loss = W.battleChanges(f, ch, 'defender');
  assert.deepEqual(loss.patch.eaglecrag, { lock: null, owner: 'b' }); assert.deepEqual(loss.patch.frostgate, { lock: null });
  const draw = W.battleChanges(f, ch, 'draw'); assert.equal(draw.moved, null);
  assert.ok(Object.values(draw.patch).every(p => Object.keys(p).join() === 'lock'));
  assert.equal(Object.keys(win.patch).length, 2); // stonehelm and cedarpass are never touched
});
t('against the guards a loss only costs a wait', () => {
  const f = world({ eaglecrag: 'a' }), ch = { attacker: 'a', defender: W.GUARD, target: 'frostgate', from: 'eaglecrag' }, now = 1e12;
  const loss = W.battleChanges(f, ch, 'defender', now);
  assert.equal(loss.moved, null); assert.equal(loss.patch.frostgate['retry.a'], now + W.RULES.guardRetryHours * 3600000);
  f.frostgate.retry = { a: now + 5 };
  assert.match(W.challengeProblem({ forts: f, attacker: 'a', target: 'frostgate', from: 'eaglecrag', now }), /guards/);
  assert.deepEqual(W.battleChanges(f, ch, 'attacker', now).moved, { fort: 'frostgate', from: W.GUARD, to: 'a' });
});
t('battle outcome reads the attacker from the game', () => {
  assert.equal(W.battleOutcome({ result: 'w', white: 'a', black: 'b', attacker: 'a' }), 'attacker');
  assert.equal(W.battleOutcome({ result: 'w', white: 'b', black: 'a', attacker: 'a' }), 'defender');
  assert.equal(W.battleOutcome({ result: 'draw', attacker: 'a' }), 'draw');
  assert.equal(W.battleOutcome({ result: 'void', attacker: 'a' }), 'void');
});
t('income, offers and the day number', () => {
  assert.deepEqual(W.dailyIncome(world({ eaglecrag: 'a', frostgate: 'a', ironpeak: 'b' })), { a: 40, b: 20 });
  assert.equal(W.offerProblem({ kind: 'tribute', gold: 50 }, 100), null);
  assert.match(W.offerProblem({ kind: 'tribute', gold: 51 }, 100), /capped/);
  assert.match(W.offerProblem({ kind: 'truce', days: 30 }, 0), /truce lasts/);
  assert.equal(W.dayNumber(Date.UTC(2026, 0, 1, 23)), 0); assert.equal(W.dayNumber(Date.UTC(2026, 0, 2)), 1);
});
console.log(`\nAll ${n} referee and world checks passed.`);
