// New Chess Order — persistent multiplayer worlds, as pure logic (no Firebase), tested by `node test.js`.
//
// A world is one map of all three regions with 10 forts each (30 forts) for up to 30 territory-holding players.
// Unclaimed forts are neutral and held by AI guards. Each player who joins takes one free neutral fort, in their
// homeland if one is free. A world whose forts are all held is full, and the next player opens a new world
// (World 2, …); existing worlds are never reset. Roads cross the region borders, so players of every homeland meet.
// (Earlier worlds, retired: 'w1'… with 10 forts of mixed regions, and '<region>-<n>' with one region each.)
//
// The one rule that matters most: losing the chess game means losing a fort.
//  - The attacker commits one of their own forts. Any player's fort can be challenged from any fort of the attacker's;
//    a guard-held fort only from a fort that borders it (that is how a player spreads along the roads).
//  - Attacker wins: the contested fort passes to the attacker.
//  - Defender wins: the committed fort passes to the defender.
//  - Draw (or a void game): nothing changes hands.
//  - Against neutral guards a loss costs nothing but a wait before trying that fort again.

export const GUARD = 'guard';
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

// Ten forts per region. The first six of each are the single-player forts (same names and positions as public/game.js),
// the other four stand between them on the same region's ground. Roads are hand-laid so every fort is reachable and
// none is a dead end. [id, name, x, z, capital]
export const REGION_NAMES = { mountains: 'Mountains', seaside: 'Seaside', desert: 'Desert' };
export const REGION_FORTS = {
  mountains: [['eaglecrag', 'Eaglecrag', -12, -32, true], ['frostgate', 'Frostgate', 6, -31], ['highwatch', 'Highwatch', 23, -34],
    ['stonehelm', 'Stonehelm', -4, -18], ['cedarpass', 'Cedar Pass', 14, -18], ['ironpeak', 'Ironpeak', 33, -21],
    ['wolfden', 'Wolfden', -3, -41], ['snowmere', 'Snowmere', 14, -42], ['greyspire', 'Greyspire', 43, -31], ['pinehold', 'Pinehold', 24, -24]],
  seaside: [['harborlight', 'Harborlight', -44, -22, true], ['saltwall', 'Saltwall', -35, -7], ['coral', 'Coral Bastion', -45, 7],
    ['gullreach', 'Gullreach', -25, -24], ['anchorhold', 'Anchorhold', -33, 21], ['tidekeep', 'Tidekeep', -20, 6],
    ['mistcove', 'Mistcove', -36, -34], ['shellford', 'Shellford', -26, -11], ['driftmoor', 'Driftmoor', -46, -8], ['pearlbay', 'Pearl Bay', -22, 24]],
  desert: [['oasis', 'Oasis Keep', 8, 8, true], ['dunewatch', 'Dunewatch', -7, 23], ['sunfort', 'Sunfort', 24, -3],
    ['caravanserai', 'Caravanserai', 11, 27], ['mirage', 'Mirage Walls', 41, 4], ['redsand', 'Redsand', 30, 22],
    ['palmwell', 'Palmwell', -3, 11], ['sandspire', 'Sandspire', 52, 16], ['ambergate', 'Amber Gate', 21, 40], ['saffron', 'Saffron Keep', 20, 13]],
};
export const REGION_ROADS = {
  mountains: [['eaglecrag', 'stonehelm'], ['eaglecrag', 'wolfden'], ['eaglecrag', 'frostgate'], ['frostgate', 'stonehelm'], ['frostgate', 'cedarpass'],
    ['frostgate', 'wolfden'], ['frostgate', 'snowmere'], ['highwatch', 'snowmere'], ['highwatch', 'pinehold'], ['highwatch', 'greyspire'],
    ['highwatch', 'ironpeak'], ['cedarpass', 'pinehold'], ['stonehelm', 'cedarpass'], ['ironpeak', 'greyspire'], ['ironpeak', 'pinehold']],
  seaside: [['harborlight', 'mistcove'], ['harborlight', 'driftmoor'], ['harborlight', 'gullreach'], ['saltwall', 'shellford'], ['saltwall', 'driftmoor'],
    ['saltwall', 'tidekeep'], ['coral', 'saltwall'], ['coral', 'anchorhold'], ['coral', 'driftmoor'], ['gullreach', 'mistcove'], ['gullreach', 'shellford'],
    ['anchorhold', 'tidekeep'], ['anchorhold', 'pearlbay'], ['tidekeep', 'shellford'], ['tidekeep', 'pearlbay']],
  desert: [['oasis', 'palmwell'], ['oasis', 'saffron'], ['oasis', 'sunfort'], ['oasis', 'dunewatch'], ['dunewatch', 'caravanserai'],
    ['dunewatch', 'palmwell'], ['sunfort', 'mirage'], ['sunfort', 'saffron'], ['caravanserai', 'ambergate'], ['caravanserai', 'saffron'],
    ['mirage', 'redsand'], ['mirage', 'sandspire'], ['redsand', 'sandspire'], ['redsand', 'ambergate'], ['redsand', 'saffron']],
};
// Roads across the region borders in a world of all three regions.
export const BORDER_ROADS = [['eaglecrag', 'gullreach'], ['stonehelm', 'shellford'], ['stonehelm', 'oasis'], ['cedarpass', 'sunfort'],
  ['ironpeak', 'mirage'], ['tidekeep', 'palmwell'], ['pearlbay', 'dunewatch']];
export const isRegion = r => Object.hasOwn(REGION_FORTS, r);

// The forts of a new world, all held by the guards: all three regions (30 forts, the default), or one region's 10.
export const LAYOUT = 'full'; // worlds/{w}.layout of the current kind of world
export function newWorldForts(region = null) {
  if (region && !isRegion(region)) throw new Error(`Unknown region ${region}`);
  const regions = region ? [region] : Object.keys(REGION_FORTS), forts = {};
  for (const r of regions) for (const [id, name, x, z, capital = false] of REGION_FORTS[r]) {
    forts[id] = { id, name, region: r, x, z, capital, owner: GUARD, neighbors: [], lock: null, retry: {} };
  }
  const roads = [...regions.flatMap(r => REGION_ROADS[r]), ...(region ? [] : BORDER_ROADS)];
  for (const [a, b] of roads) { forts[a].neighbors.push(b); forts[b].neighbors.push(a); }
  return forts;
}

// A world's id and name from its number: 'world-2', 'World 2'.
export const worldId = n => `world-${n}`;
export const worldName = n => `World ${n}`;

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

// The fort a new (or returning) player takes: a free neutral fort that isn't locked in a battle, in their homeland if
// possible, as far from other players as possible. null when there is none.
export function pickStartFort(forts, homeland) {
  const free = Object.values(forts).filter(f => f.owner === GUARD && !f.lock);
  if (!free.length) return null;
  const score = f => (f.region === homeland ? 100 : 0) + Math.min(distanceToPlayers(forts, f.id), 9) * 10 + (f.capital ? 0 : 1);
  return free.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0].id;
}

// Room for one more territory-holding player: a free neutral fort is left that isn't locked in a battle.
export const hasRoom = forts => owners(forts).size < Object.keys(forts).length && !!pickStartFort(forts, null);

// Agreements are stored under one id per pair of players.
export const pairId = (a, b) => [a, b].sort().join('__');

const ms = v => (typeof v === 'number' ? v : v?.toMillis?.() ?? 0);
export const activeTruce = (truces, a, b, now) => { const t = truces[pairId(a, b)]; return t && ms(t.until) > now ? t : null; };
export const allied = (alliances, a, b) => !!alliances[pairId(a, b)];

// Can `attacker` challenge fort `target`, committing their fort `from`? Returns null if so, else the reason.
// Another player's fort may be challenged from any fort; the guards' forts only from a bordering one.
export function challengeProblem({ forts, attacker, target, from, truces = {}, alliances = {}, now = Date.now() }) {
  const t = forts[target], f = forts[from];
  if (!t) return 'There is no such fort.';
  if (!f || f.owner !== attacker) return 'You must attack from a fort you hold.';
  if (t.owner === attacker) return 'You already hold that fort.';
  if (t.owner === GUARD && !f.neighbors.includes(target)) return `${f.name} does not border ${t.name}. Attack the guards from a fort next to theirs.`;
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
