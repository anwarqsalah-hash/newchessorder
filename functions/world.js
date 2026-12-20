// New Chess Order — persistent multiplayer worlds, as pure logic (no Firebase), tested by `node test.js`.
//
// A world is one shared map of exactly 10 forts for up to 10 territory-holding players. Unclaimed forts are neutral
// and held by AI guards. Each player who joins takes one free neutral fort. A world whose forts are all held (or
// that has 10 players) is full, and the next player opens a new world; existing worlds are never reset.
//
// The one rule that matters most: losing the chess game means losing a fort.
//  - The attacker commits one of their own forts that borders the contested fort.
//  - Attacker wins: the contested fort passes to the attacker.
//  - Defender wins: the committed fort passes to the defender.
//  - Draw (or a void game): nothing changes hands.
//  - Against neutral guards a loss costs nothing but a wait before trying that fort again.

export const GUARD = 'guard';
export const WORLD_CAPACITY = 10;
export const RULES = {
  startGold: 100,        // gold a player starts a world with
  incomePerFort: 20,     // gold per fort, paid by the server at each new day (00:00 UTC)
  truceDays: 3,          // default truce length
  maxTruceDays: 14,
  challengeHours: 24,    // an unanswered challenge expires after this long; nothing happens
  guardRetryHours: 12,   // wait after losing (or drawing) against the guards before trying that fort again
  guardRating: 900,
  clockMinutes: 10,      // each side's clock in a world battle
  maxTributePct: 50,     // a tribute offer may ask at most this share of the defender's gold
};

// Ten forts on the existing map (same positions and names as public/game.js, so the ground matches each region),
// three per region plus one, with hand-laid roads so every fort is reachable and none is a dead end.
// [id, name, region, x, z, capital]
export const WORLD_FORTS = [
  ['eaglecrag', 'Eaglecrag', 'mountains', -12, -32, true], ['frostgate', 'Frostgate', 'mountains', 6, -31],
  ['stonehelm', 'Stonehelm', 'mountains', -4, -18], ['cedarpass', 'Cedar Pass', 'mountains', 14, -18],
  ['gullreach', 'Gullreach', 'seaside', -25, -24], ['saltwall', 'Saltwall', 'seaside', -35, -7],
  ['tidekeep', 'Tidekeep', 'seaside', -20, 6, true],
  ['oasis', 'Oasis Keep', 'desert', 8, 8, true], ['dunewatch', 'Dunewatch', 'desert', -7, 23], ['sunfort', 'Sunfort', 'desert', 24, -3],
];
export const WORLD_ROADS = [
  ['eaglecrag', 'frostgate'], ['eaglecrag', 'stonehelm'], ['eaglecrag', 'gullreach'], ['frostgate', 'cedarpass'],
  ['stonehelm', 'cedarpass'], ['stonehelm', 'gullreach'], ['stonehelm', 'tidekeep'], ['stonehelm', 'oasis'],
  ['gullreach', 'saltwall'], ['saltwall', 'tidekeep'], ['tidekeep', 'dunewatch'], ['tidekeep', 'oasis'],
  ['cedarpass', 'sunfort'], ['oasis', 'sunfort'], ['oasis', 'dunewatch'],
];

export function newWorldForts() {
  const forts = {};
  for (const [id, name, region, x, z, capital = false] of WORLD_FORTS) {
    forts[id] = { id, name, region, x, z, capital, owner: GUARD, neighbors: [], lock: null, retry: {} };
  }
  for (const [a, b] of WORLD_ROADS) { forts[a].neighbors.push(b); forts[b].neighbors.push(a); }
  return forts;
}

// Every fort can be reached from every other along the roads.
export function connected(forts) {
  const ids = Object.keys(forts); if (!ids.length) return true;
  const seen = new Set([ids[0]]), todo = [ids[0]];
  while (todo.length) for (const n of forts[todo.pop()].neighbors) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  return seen.size === ids.length;
}

const owners = forts => new Set(Object.values(forts).map(f => f.owner).filter(o => o !== GUARD));
export const fortsOf = (forts, uid) => Object.values(forts).filter(f => f.owner === uid);

// Road distance from a fort to the nearest fort held by any player (Infinity when nobody holds one).
function distanceToPlayers(forts, id) {
  const seen = new Set([id]); let ring = [id], d = 0;
  while (ring.length) {
    if (ring.some(x => forts[x].owner !== GUARD)) return d;
    const next = [];
    for (const x of ring) for (const n of forts[x].neighbors) if (!seen.has(n)) { seen.add(n); next.push(n); }
    ring = next; d++;
  }
  return Infinity;
}

// The fort a new (or returning) player takes: a free neutral fort that isn't locked in a battle, in their homeland
// if possible, as far from other players as possible. null when there is none.
export function pickStartFort(forts, homeland) {
  const free = Object.values(forts).filter(f => f.owner === GUARD && !f.lock);
  if (!free.length) return null;
  const score = f => (f.region === homeland ? 100 : 0) + Math.min(distanceToPlayers(forts, f.id), 9) * 10 + (f.capital ? 0 : 1);
  return free.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0].id;
}

// Room for one more territory-holding player: fewer than 10 hold land and a free neutral fort is left.
export const hasRoom = forts => owners(forts).size < WORLD_CAPACITY && !!pickStartFort(forts, null);

// Agreements are stored under one id per pair of players.
export const pairId = (a, b) => [a, b].sort().join('__');

const ms = v => (typeof v === 'number' ? v : v?.toMillis?.() ?? 0);
export const activeTruce = (truces, a, b, now) => { const t = truces[pairId(a, b)]; return t && ms(t.until) > now ? t : null; };
export const allied = (alliances, a, b) => !!alliances[pairId(a, b)];

// Can `attacker` challenge fort `target`, committing their fort `from`? Returns null if so, else the reason.
export function challengeProblem({ forts, attacker, target, from, truces = {}, alliances = {}, now = Date.now() }) {
  const t = forts[target], f = forts[from];
  if (!t) return 'There is no such fort.';
  if (!f || f.owner !== attacker) return 'You must attack from a fort you hold.';
  if (t.owner === attacker) return 'You already hold that fort.';
  if (!f.neighbors.includes(target)) return `${f.name} does not border ${t.name}.`;
  if (t.lock) return `${t.name} is already contested in another battle.`;
  if (f.lock) return `${f.name} is already committed to another battle.`;
  if (t.owner === GUARD) {
    if (ms(t.retry?.[attacker]) > now) return `The guards of ${t.name} beat you back. Try again later.`;
    return null;
  }
  if (allied(alliances, attacker, t.owner)) return 'You are allied with that player. End the alliance first.';
  if (activeTruce(truces, attacker, t.owner, now)) return 'You have a truce with that player.';
  return null;
}

// Who won, from a finished game: 'attacker', 'defender', 'draw' or 'void'.
export function battleOutcome(game) {
  const r = game.result;
  if (r === 'void' || !r) return 'void';
  if (r === 'draw') return 'draw';
  const winner = r === 'w' ? game.white : game.black;
  return winner === game.attacker ? 'attacker' : 'defender';
}

// What a finished battle changes. ch: { attacker, defender, target, from }. Returns the fort patches and which fort
// changed hands, if any. Only the committed forts can change hands.
export function battleChanges(forts, ch, outcome, now = Date.now()) {
  const t = forts[ch.target], f = forts[ch.from], patch = {};
  const unlock = id => { if (forts[id]?.lock) patch[id] = { ...(patch[id] || {}), lock: null }; };
  unlock(ch.target); unlock(ch.from);
  let moved = null;
  if (outcome === 'attacker' && t.owner === ch.defender) {
    patch[t.id] = { ...(patch[t.id] || {}), owner: ch.attacker };
    moved = { fort: t.id, from: ch.defender, to: ch.attacker };
  } else if (outcome === 'defender' && ch.defender !== GUARD && f.owner === ch.attacker) {
    patch[f.id] = { ...(patch[f.id] || {}), owner: ch.defender };
    moved = { fort: f.id, from: ch.attacker, to: ch.defender };
  } else if (ch.defender === GUARD && outcome !== 'attacker' && outcome !== 'void') {
    patch[t.id] = { ...(patch[t.id] || {}), [`retry.${ch.attacker}`]: now + RULES.guardRetryHours * 3600000 };
  }
  return { patch, moved };
}

// Gold each member earns at a new day: incomePerFort for every fort they hold.
export function dailyIncome(forts) {
  const pay = {};
  for (const f of Object.values(forts)) if (f.owner !== GUARD) pay[f.owner] = (pay[f.owner] || 0) + RULES.incomePerFort;
  return pay;
}

// Checks a negotiation offer made inside a challenge. kind 'tribute' (the defender pays the attacker gold to call
// the battle off) or 'truce' (no battle, and peace for some days). Returns null if valid, else the reason.
export function offerProblem(offer, defenderGold) {
  if (!offer || !['tribute', 'truce'].includes(offer.kind)) return 'Unknown offer.';
  if (offer.kind === 'tribute') {
    const g = offer.gold;
    if (!Number.isInteger(g) || g < 1) return 'Name a whole amount of gold.';
    if (g > Math.floor((defenderGold * RULES.maxTributePct) / 100)) return `Tribute is capped at ${RULES.maxTributePct}% of the defender's gold.`;
  }
  if (offer.kind === 'truce' && !(Number.isInteger(offer.days) && offer.days >= 1 && offer.days <= RULES.maxTruceDays)) return `A truce lasts 1 to ${RULES.maxTruceDays} days.`;
  return null;
}

// The region whose ground a point stands on: the region of the nearest of the 18 single-player forts. The map paints
// its ground the same way (public/scene.js#regionWeights). Used by the tests to check each fort stands on its own region.
const MAP_FORTS = [['mountains', -12, -32], ['mountains', 6, -31], ['mountains', 23, -34], ['mountains', -4, -18], ['mountains', 14, -18],
  ['mountains', 33, -21], ['seaside', -44, -22], ['seaside', -35, -7], ['seaside', -45, 7], ['seaside', -25, -24], ['seaside', -33, 21],
  ['seaside', -20, 6], ['desert', 8, 8], ['desert', -7, 23], ['desert', 24, -3], ['desert', 11, 27], ['desert', 41, 4], ['desert', 30, 22]];
export function groundRegion(x, z) {
  let best = null, bd = Infinity;
  for (const [region, fx, fz] of MAP_FORTS) { const d = Math.hypot(x - fx, z - fz); if (d < bd) { bd = d; best = region; } }
  return best;
}

// The server's day number for a moment in time: whole days since 1 Jan 2026, UTC. A new day starts at 00:00 UTC.
export const dayNumber = (now = Date.now()) => Math.floor((now - Date.UTC(2026, 0, 1)) / 86400000);
