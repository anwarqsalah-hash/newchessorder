// New Chess Order — the online realm's layout, as pure logic (no Firebase), so it can be tested with `node test.js`.
//
// The online realm is one map shared by every player. It starts with the 18 forts of the single-player map, all held by
// the computer. Each player who joins gets a new fort of their own in their homeland, placed in free ground next to that
// region's forts, and one more computer fort is added for every two players who join, so there is always room and
// always something to conquer.

// Same positions, names and regions as FORTS in public/game.js. [id, name, region, x, z, capital]
export const BASE_FORTS = [
  ['eaglecrag', 'Eaglecrag', 'mountains', -12, -32, true], ['frostgate', 'Frostgate', 'mountains', 6, -31],
  ['highwatch', 'Highwatch', 'mountains', 23, -34], ['stonehelm', 'Stonehelm', 'mountains', -4, -18],
  ['cedarpass', 'Cedar Pass', 'mountains', 14, -18], ['ironpeak', 'Ironpeak', 'mountains', 33, -21],
  ['harborlight', 'Harborlight', 'seaside', -44, -22, true], ['saltwall', 'Saltwall', 'seaside', -35, -7],
  ['coral', 'Coral Bastion', 'seaside', -45, 7], ['gullreach', 'Gullreach', 'seaside', -25, -24],
  ['anchorhold', 'Anchorhold', 'seaside', -33, 21], ['tidekeep', 'Tidekeep', 'seaside', -20, 6],
  ['oasis', 'Oasis Keep', 'desert', 8, 8, true], ['dunewatch', 'Dunewatch', 'desert', -7, 23],
  ['sunfort', 'Sunfort', 'desert', 24, -3], ['caravanserai', 'Caravanserai', 'desert', 11, 27],
  ['mirage', 'Mirage Walls', 'desert', 41, 4], ['redsand', 'Redsand', 'desert', 30, 22],
];
export const REGIONS = ['mountains', 'seaside', 'desert'];
export const COMPUTER = 'computer';

// Where forts may stand: inside the map table (150 x 110, see public/scene.js), on land (the western sea starts
// near x = -50), clear of the northern mountain wall, and at least MIN_GAP from any other fort.
const BOUNDS = { minX: -47, maxX: 66, minZ: -44, maxZ: 46 };
const MIN_GAP = 7;
const LINK_DIST = 15;

const NAMES = {
  mountains: [['Granite', 'Pine', 'Wolf', 'Hawk', 'Frost', 'Ridge', 'Cairn', 'Ember', 'Slate', 'Raven', 'Snow', 'Iron'], ['hold', 'watch', 'crest', 'gate', 'keep', 'spire', 'peak', 'fell']],
  seaside: [['Gull', 'Pearl', 'Reef', 'Brine', 'Shell', 'Wave', 'Tide', 'Coral', 'Salt', 'Storm', 'Kelp', 'Anchor'], ['haven', 'port', 'wall', 'light', 'keep', 'rock', 'bay', 'cove']],
  desert: [['Amber', 'Sand', 'Palm', 'Sun', 'Copper', 'Dust', 'Mirage', 'Saffron', 'Ochre', 'Falcon', 'Dune', 'Date'], ['fort', 'well', 'gate', 'tower', 'spring', 'keep', 'rise', 'reach']],
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A small seeded random generator, so the same realm state always places the next fort in the same spot.
function rng(seed) { let a = (seed * 2654435761) % 2147483647 || 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; }

// The 18 starting forts, all held by the computer, linked like the single-player map.
export function seedForts() {
  const forts = {};
  for (const [id, name, region, x, z, capital = false] of BASE_FORTS) {
    forts[id] = { id, name, region, x, z, capital, owner: COMPUTER, level: capital ? 3 : 2, home: false, neighbors: [] };
  }
  const list = Object.values(forts);
  for (const a of list) {
    list.filter(b => b !== a).sort((p, q) => dist(a, p) - dist(a, q)).forEach((b, i) => {
      if (i < 2 || dist(a, b) < 21) { if (!a.neighbors.includes(b.id)) a.neighbors.push(b.id); if (!b.neighbors.includes(a.id)) b.neighbors.push(a.id); }
    });
  }
  return forts;
}

// The region whose ground a point stands on: the region of the nearest starting fort. The map paints its ground the
// same way (public/scene.js#regionWeights), so a fort placed here always stands on its own region's ground.
export function groundRegion(x, z) {
  let best = null, bd = Infinity;
  for (const [, , region, fx, fz] of BASE_FORTS) { const d = Math.hypot(x - fx, z - fz); if (d < bd) { bd = d; best = region; } }
  return best;
}

// A free spot in a region, next to that region's forts. Returns null only when the region is full.
export function findSpot(forts, region, seed) {
  const rand = rng(seed), list = Object.values(forts), own = list.filter(f => f.region === region);
  for (let tries = 0; tries < 4000; tries++) {
    const base = own[Math.floor(rand() * own.length)];
    const a = rand() * Math.PI * 2, r = MIN_GAP + rand() * 6;
    const x = Math.round((base.x + Math.cos(a) * r) * 10) / 10, z = Math.round((base.z + Math.sin(a) * r) * 10) / 10;
    if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) continue;
    if (groundRegion(x, z) !== region) continue;
    if (list.some(f => Math.hypot(f.x - x, f.z - z) < MIN_GAP)) continue;
    return { x, z };
  }
  return null;
}

// A name not yet used in the realm.
export function newName(forts, region, seed) {
  const used = new Set(Object.values(forts).map(f => f.name)), [a, b] = NAMES[region], rand = rng(seed + 17);
  for (let i = 0; i < 200; i++) { const n = a[Math.floor(rand() * a.length)] + b[Math.floor(rand() * b.length)]; if (!used.has(n)) return n; }
  for (let i = 2; ; i++) { const n = `${a[0]}${b[0]} ${i}`; if (!used.has(n)) return n; }
}

// Links a new fort to every fort within LINK_DIST, and at least to its two nearest. Returns the ids whose
// neighbor lists changed (the new fort and the forts it was linked to).
export function linkFort(forts, id) {
  const f = forts[id], changed = new Set([id]);
  Object.values(forts).filter(b => b.id !== id).sort((p, q) => dist(f, p) - dist(f, q)).forEach((b, i) => {
    if (i < 2 || dist(f, b) <= LINK_DIST) {
      if (!f.neighbors.includes(b.id)) f.neighbors.push(b.id);
      if (!b.neighbors.includes(id)) { b.neighbors.push(id); changed.add(b.id); }
    }
  });
  return [...changed];
}

// What joining the realm changes. state: { forts, meta: { joined, nextId } }, player: { uid, homeland }.
// Returns null if the player already holds a fort; otherwise { forts: changed fort docs by id, meta, fortId }.
// Works on copies: the caller writes the returned docs in one transaction.
export function planJoin(state, player) {
  const forts = structuredClone(state.forts), meta = { joined: 0, nextId: 1, ...state.meta };
  if (Object.values(forts).some(f => f.owner === player.uid)) return null;
  const region = REGIONS.includes(player.homeland) ? player.homeland : 'mountains';
  const changed = new Set();
  const add = (owner, home) => {
    const spot = findSpot(forts, region, meta.nextId * 7919 + meta.joined);
    if (!spot) return null;
    const id = `f${meta.nextId++}`;
    forts[id] = { id, name: newName(forts, region, meta.nextId), region, x: spot.x, z: spot.z, capital: false,
      owner, level: owner === COMPUTER ? 2 : 0, home, neighbors: [] };
    linkFort(forts, id).forEach(x => changed.add(x));
    return id;
  };
  const fortId = add(player.uid, true);
  if (!fortId) throw new Error('region-full');
  meta.joined += 1;
  if (meta.joined % 2 === 0) add(COMPUTER, false); // one more computer fort for every two players
  const out = {};
  for (const id of changed) out[id] = forts[id];
  return { forts: out, meta, fortId };
}
