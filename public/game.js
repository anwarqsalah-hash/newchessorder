// New Chess Order — world, rules and AI lords. Pure logic, no DOM.

// Numbers the design document marks [Proposed] or [Open] live here so the owner can change them in the Rules panel.
export const DEFAULT_CONFIG = {
  level: 'intermediate',  // opponent strength: beginner, intermediate or advanced
  clockMin: 5,            // [Proposed] 5 minutes each, no increment
  attacksPerDay: 2,       // [Open] daily attack limit — prototype value
  defensesPerDay: 2,      // [Open] daily defense limit — prototype value
  ratingRange: 400,       // [Open] attack only lords within this rating gap — prototype value
  seasonDays: 14,         // [Open] season length — prototype value
  baseIncome: 5,          // [Open] resources — prototype value
  incomePerFort: 12,      // [Open]
  truceDays: 3,           // [Proposed] 72 hours
  shieldDays: 2,          // [Open] shield after a successful defense
  defenderReward: 25,     // [Open] reward for a successful defense
  tributeMaxPct: 60,      // [Proposed] tribute cannot exceed this share of the payer's gold
  midgameOffers: 3,       // [Proposed] offers per player per battle
  vassalSharePct: 30,     // [Proposed] share a vassal pays its ruler
  rebelAfterDays: 2,      // [Open] when a vassal may rebel
  upgradeCosts: [40, 90, 160],
};

export const REGIONS = {
  mountains: { name: 'Mountains', fort: 'Stone fort', board: 'Snowy board', pieces: 'Carved rock pieces', blurb: 'Snow, cedar and cold stone. Forts sit on high passes.' },
  seaside:   { name: 'Seaside city', fort: 'Harbor walls', board: 'Blue and white board', pieces: 'Sailor-inspired pieces', blurb: 'Harbors, lighthouses and salt wind off the western sea.' },
  desert:    { name: 'Desert', fort: 'Mudbrick fort', board: 'Sand-toned board', pieces: 'Caravan-style pieces', blurb: 'Oases, dunes and caravan roads under a hard sun.' },
};

const FORTS = [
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

export const START_FORT = { mountains: 'cedarpass', seaside: 'tidekeep', desert: 'caravanserai' };

const LORDS = [
  ['rashid', 'Rashid Ironhand', 'mountains', '#3f6fb5', 1450, 'aggressive', ['eaglecrag', 'highwatch']],
  ['dalia', 'Dalia Frostborn', 'mountains', '#8a5fbf', 1300, 'diplomatic', ['frostgate', 'ironpeak']],
  ['yusuf', 'Captain Yusuf', 'seaside', '#159a8c', 1500, 'aggressive', ['harborlight', 'coral']],
  ['marwa', 'Marwa the Navigator', 'seaside', '#e08a1e', 1250, 'diplomatic', ['saltwall', 'anchorhold']],
  ['tariq', 'Emir Tariq', 'desert', '#9c2235', 1650, 'aggressive', ['oasis', 'mirage']],
  ['salma', 'Salma of the Oasis', 'desert', '#7f8f2a', 1350, 'diplomatic', ['sunfort', 'redsand']],
];
export const FREE = { id: 'free', name: 'Free garrison', color: '#8b8577', rating: 900 };
export const LEVELS = {
  beginner: { name: 'Beginner', blurb: 'Opponents look one move ahead and often slip. Rivals attack less often.' },
  intermediate: { name: 'Intermediate', blurb: 'Opponents play to their rating. A fair fight.' },
  advanced: { name: 'Advanced', blurb: 'Opponents calculate deeply and rarely blunder. Rivals attack more often.' },
};
const newGarrison = () => ({ ...FREE, gold: 40, personality: 'diplomatic', attacksToday: 0, defensesToday: 0 });
// Older saves predate these fields.
export function upgradeSave(s) {
  if (!s.free) s.free = newGarrison();
  if (!s.config.level) s.config.level = 'intermediate';
  return s;
}

export const PLAYER_COLORS = ['#e4572e', '#e9b730', '#2f9e5b', '#1f6b4a', '#d6447f', '#ece7da', '#2b2d35', '#49a6e9'];
export const EMBLEMS = ['tower', 'crescent', 'star', 'falcon', 'lion', 'horse', 'swords', 'crown', 'palm', 'wave'];

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function buildForts() {
  const forts = {};
  for (const [id, name, region, x, z, capital] of FORTS)
    forts[id] = { id, name, region, x, z, capital: !!capital, owner: 'free', level: 1, shieldUntil: 0, neighbors: [], challenge: null, ruler: null };
  linkNeighbors(forts);
  return forts;
}

// Each fort borders the forts close to it; guarantees at least two neighbors.
export function linkNeighbors(forts) {
  const list = Object.values(forts);
  for (const f of list) f.neighbors = [];
  for (const a of list) {
    const near = list.filter(b => b !== a).sort((p, q) => dist(a, p) - dist(a, q));
    near.forEach((b, i) => {
      if (i < 2 || dist(a, b) < 21) {
        if (!a.neighbors.includes(b.id)) a.neighbors.push(b.id);
        if (!b.neighbors.includes(a.id)) b.neighbors.push(a.id);
      }
    });
  }
}

export function newWorld(profile, config = DEFAULT_CONFIG, prev = null) {
  const forts = buildForts();
  const lords = {};
  for (const [id, name, region, color, rating, personality, owned] of LORDS) {
    const old = prev?.lords?.[id];
    lords[id] = { id, name, region, color, rating: old ? old.rating : rating, personality, gold: 80, attacksToday: 0, defensesToday: 0, exiled: false };
    owned.forEach(f => { forts[f].owner = id; forts[f].level = forts[f].capital ? 3 : 2; });
  }
  const start = forts[START_FORT[profile.homeland]];
  start.owner = 'you'; start.level = 0;
  return {
    v: 1, day: 1, season: prev ? prev.season + 1 : 1, history: prev ? prev.history : [],
    config: { ...config },
    player: { id: 'you', name: profile.name, emblem: profile.emblem, color: profile.color, homeland: profile.homeland,
      rating: prev ? prev.player.rating : 1200, gold: 60, attacksToday: 0, defensesToday: 0, status: 'free', ruler: null, rebelDay: 0,
      record: prev ? prev.player.record : { w: 0, l: 0, d: 0 } },
    lords, forts, free: newGarrison(), truces: [], challenges: {}, notes: [], nextId: 1, tutorialStep: prev ? 9 : 0,
  };
}

export const ownerOf = (s, id) => (id === 'you' ? s.player : id === 'free' ? (s.free || FREE) : s.lords[id]);
export const nameOf = (s, id) => (id === 'you' ? 'You' : ownerOf(s, id).name);
export const colorFor = (s, id) => ownerOf(s, id).color;
export const fortsOf = (s, id) => Object.values(s.forts).filter(f => f.owner === id);
export const winProb = (ra, rb) => 1 / (1 + Math.pow(10, (rb - ra) / 400));
export const fortValue = f => 50 + f.level * 20 + (f.capital ? 40 : 0);
export const homeRegion = (s, id) => (id === 'you' ? s.player.homeland : id === 'free' ? null : s.lords[id].region);

export function truceBetween(s, a, b) {
  return s.truces.find(t => ((t.a === a && t.b === b) || (t.a === b && t.b === a)) && t.until > s.day);
}

export function note(s, text, kind = 'info', ref = null) {
  s.notes.unshift({ id: s.nextId++, day: s.day, text, kind, ref, read: false });
  if (s.notes.length > 60) s.notes.length = 60;
}

// Can `att` challenge `fortId` right now? Returns {ok, reason}
export function canChallenge(s, att, fortId) {
  const f = s.forts[fortId], c = s.config;
  if (!f) return { ok: false, reason: 'Unknown fort.' };
  if (f.owner === att) return { ok: false, reason: 'You already hold this fort.' };
  if (att === 'you' && s.player.status === 'vassal' && f.owner === s.player.ruler) return { ok: false, reason: 'A vassal cannot attack its ruler. Start a rebellion instead.' };
  const mine = fortsOf(s, att);
  if (!mine.some(m => m.neighbors.includes(fortId))) return { ok: false, reason: 'This fort does not border your territory.' };
  if (f.challenge) return { ok: false, reason: 'This fort already has an active challenge.' };
  if (f.shieldUntil > s.day) return { ok: false, reason: `Shielded until day ${f.shieldUntil}.` };
  const tr = truceBetween(s, att, f.owner);
  if (tr) return { ok: false, reason: `Truce in force until day ${tr.until}.` };
  const a = ownerOf(s, att), d = ownerOf(s, f.owner);
  if (a.attacksToday >= c.attacksPerDay) return { ok: false, reason: `Daily attack limit reached (${c.attacksPerDay}).` };
  if (f.owner !== 'free') {
    if (d.defensesToday >= c.defensesPerDay) return { ok: false, reason: `${d.name} has defended ${c.defensesPerDay} times today.` };
    if (Math.abs(a.rating - d.rating) > c.ratingRange) return { ok: false, reason: `Rating gap is over ${c.ratingRange}.` };
  }
  return { ok: true };
}

export function openChallenge(s, att, fortId, type = 'standard') {
  const f = s.forts[fortId];
  const ch = { id: 'c' + s.nextId++, attacker: att, defender: f.owner, fort: fortId, type, state: 'negotiating', offers: [], day: s.day, deadline: s.day + 1 };
  s.challenges[ch.id] = ch; f.challenge = ch.id;
  ownerOf(s, att).attacksToday++;
  if (f.owner !== 'free') ownerOf(s, f.owner).defensesToday++;
  return ch;
}

export function closeChallenge(s, ch, state) {
  ch.state = state;
  if (s.forts[ch.fort].challenge === ch.id) s.forts[ch.fort].challenge = null;
}

export const maxTribute = (s, payer) => Math.floor(ownerOf(s, payer).gold * s.config.tributeMaxPct / 100);

// Would an AI side accept? aiIsAttacker: the AI started the challenge. pAi: its chance to win (0..1).
// value: what the fort is worth. maxT: the most the defender may pay.
export function aiAccepts({ type, amount = 0, aiIsAttacker, pAi, value, maxT, diplomatic }) {
  if (type === 'tribute') {
    if (aiIsAttacker) return amount >= Math.round(pAi * value * (diplomatic ? 0.5 : 0.8));       // paid to leave
    return amount <= maxT && amount <= (1 - pAi) * value * (diplomatic ? 1 : 0.7);               // pays to keep its fort
  }
  if (type === 'truce') return pAi < (diplomatic ? 0.6 : 0.42);
  return false;
}

// Offer: {type:'tribute'|'truce', from, to, amount}. Tribute is always paid by the defender to the attacker.
export function aiWouldAccept(s, ch, offer, pAi) {
  const ai = offer.to, lord = ownerOf(s, ai);
  return aiAccepts({ type: offer.type, amount: offer.amount, aiIsAttacker: ai === ch.attacker, pAi,
    value: fortValue(s.forts[ch.fort]), maxT: maxTribute(s, ch.defender), diplomatic: lord.personality !== 'aggressive' });
}

// The AI's opening move in a negotiation. Returns an offer or null.
export function aiOpeningOffer(s, ch, ai, pAi) {
  const f = s.forts[ch.fort], v = fortValue(f), lord = ownerOf(s, ai);
  const diplomatic = lord.personality === 'diplomatic';
  if (ai === ch.defender) {
    if (pAi < 0.45) {
      const amt = Math.min(maxTribute(s, ai), Math.round((1 - pAi) * v * 0.5));
      if (amt >= 10) return { type: 'tribute', from: ai, to: ch.attacker, amount: amt };
    }
    if (diplomatic && pAi < 0.6) return { type: 'truce', from: ai, to: ch.attacker };
    return null;
  }
  // AI attacker demands tribute from the defender
  const amt = Math.min(maxTribute(s, ch.defender), Math.round(pAi * v * 0.7));
  if (amt >= 10) return { type: 'tribute', from: ai, to: ch.defender, amount: amt, demand: true };
  return null;
}

export function applyDeal(s, ch, offer) {
  if (offer.type === 'tribute') {
    const payer = ownerOf(s, ch.defender), payee = ownerOf(s, ch.attacker);
    const amt = Math.min(offer.amount, payer.gold);
    payer.gold -= amt; payee.gold += amt;
    note(s, `${nameOf(s, ch.defender)} paid ${amt} gold tribute to ${nameOf(s, ch.attacker)}. The attack on ${s.forts[ch.fort].name} is cancelled.`, 'deal', ch.fort);
  } else if (offer.type === 'truce' && (ch.defender === 'free' || ch.attacker === 'free')) {
    const f = s.forts[ch.fort]; f.shieldUntil = Math.max(f.shieldUntil, s.day + s.config.truceDays);
    note(s, `The garrison of ${f.name} agreed a truce. No attacks on it until day ${f.shieldUntil}.`, 'deal', ch.fort);
  } else if (offer.type === 'truce') {
    s.truces.push({ a: ch.attacker, b: ch.defender, until: s.day + s.config.truceDays });
    note(s, `${nameOf(s, ch.attacker)} and ${nameOf(s, ch.defender)} agreed a truce until day ${s.day + s.config.truceDays}.`, 'deal', ch.fort);
  }
  closeChallenge(s, ch, 'settled');
}

function elo(s, a, b, scoreA) {
  if (a === 'free' || b === 'free') {
    const o = a === 'free' ? b : a, sc = a === 'free' ? 1 - scoreA : scoreA;
    const L = ownerOf(s, o); L.rating = Math.round(L.rating + 12 * (sc - winProb(L.rating, FREE.rating)));
    return;
  }
  const A = ownerOf(s, a), B = ownerOf(s, b), e = winProb(A.rating, B.rating);
  A.rating = Math.round(A.rating + 24 * (scoreA - e));
  B.rating = Math.round(B.rating + 24 * ((1 - scoreA) - (1 - e)));
}

// result: 'attacker' | 'defender' | 'draw'. Applied exactly once per challenge.
export function applyBattle(s, ch, result, reason = '') {
  if (ch.state === 'completed') return [];
  const f = s.forts[ch.fort], A = ch.attacker, D = ch.defender, events = [];
  elo(s, A, D, result === 'attacker' ? 1 : result === 'draw' ? 0.5 : 0);
  for (const [who, sc] of [[A, result === 'attacker'], [D, result === 'defender']]) if (who === 'you') {
    const r = s.player.record; if (result === 'draw') r.d++; else if (sc) r.w++; else r.l++;
  }
  const why = reason ? ` (${reason})` : '';
  if (result === 'attacker') {
    f.owner = A; f.shieldUntil = 0; f.ruler = null; f.level = Math.max(1, f.level - 1);
    note(s, `${nameOf(s, A)} captured ${f.name} from ${nameOf(s, D)}${why}.`, A === 'you' ? 'win' : D === 'you' ? 'loss' : 'war', f.id);
    if (D !== 'free' && !fortsOf(s, D).length) events.push({ type: 'eliminated', who: D, by: A, fort: f.id });
  } else if (result === 'defender') {
    const d = ownerOf(s, D);
    if (D !== 'free') d.gold += s.config.defenderReward;
    f.shieldUntil = s.day + s.config.shieldDays;
    note(s, `${nameOf(s, D)} held ${f.name} against ${nameOf(s, A)}${why}. Shield until day ${f.shieldUntil}.`, D === 'you' ? 'win' : A === 'you' ? 'loss' : 'war', f.id);
  } else {
    note(s, `${f.name}: draw between ${nameOf(s, A)} and ${nameOf(s, D)}${why}. The defender keeps the fort.`, 'war', f.id);
  }
  closeChallenge(s, ch, 'completed');
  for (const e of events) if (e.who !== 'you') exileLord(s, e.who);
  return events;
}

// An AI lord who loses its last fort restarts with a humble fort in another region, if one is free.
function exileLord(s, id) {
  const L = s.lords[id];
  const spot = Object.values(s.forts).find(f => f.owner === 'free' && f.region !== L.region && !f.challenge);
  if (spot) { spot.owner = id; spot.level = 0; L.region = spot.region; note(s, `${L.name} went into exile and now holds ${spot.name}.`, 'war', spot.id); }
  else { L.exiled = true; note(s, `${L.name} was driven from the map until next season.`, 'war'); }
}

export function playerExile(s) {
  const p = s.player, other = Object.keys(REGIONS).filter(r => r !== p.homeland);
  let spot = Object.values(s.forts).find(f => f.owner === 'free' && other.includes(f.region) && !f.challenge);
  if (!spot) { // add a fort so the player always has one
    const region = other[0], base = Object.values(s.forts).filter(f => f.region === region);
    const c = base.reduce((a, f) => ({ x: a.x + f.x / base.length, z: a.z + f.z / base.length }), { x: 0, z: 0 });
    const id = 'new' + s.nextId++;
    spot = s.forts[id] = { id, name: 'Exile Camp', region, x: c.x + 4, z: c.z + 4, capital: false, owner: 'free', level: 0, shieldUntil: 0, neighbors: [], challenge: null, ruler: null };
    linkNeighbors(s.forts);
  }
  spot.owner = 'you'; spot.level = 0; spot.shieldUntil = s.day + s.config.shieldDays;
  p.homeland = spot.region; p.status = 'free'; p.ruler = null;
  note(s, `You went into exile and raised your banner over ${spot.name}.`, 'info', spot.id);
  return spot;
}

export function playerVassal(s, ruler, fortId) {
  const f = s.forts[fortId], p = s.player;
  f.owner = 'you'; f.ruler = ruler; f.shieldUntil = s.day + s.config.shieldDays;
  p.status = 'vassal'; p.ruler = ruler; p.rebelDay = s.day + s.config.rebelAfterDays;
  note(s, `You now hold ${f.name} as a vassal of ${nameOf(s, ruler)} and pay ${s.config.vassalSharePct}% of your income.`, 'info', f.id);
}

export function winIndependence(s) {
  const p = s.player;
  for (const f of fortsOf(s, 'you')) f.ruler = null;
  note(s, `You won your independence from ${nameOf(s, p.ruler)}.`, 'win');
  p.status = 'free'; p.ruler = null;
}

export function standings(s) {
  const ids = ['you', ...Object.keys(s.lords)];
  return ids.map(id => {
    const o = ownerOf(s, id), fs = fortsOf(s, id);
    return { id, name: nameOf(s, id), color: o.color, forts: fs.length, capitals: fs.filter(f => f.capital).length, rating: o.rating };
  }).sort((a, b) => b.forts - a.forts || b.capitals - a.capitals || b.rating - a.rating);
}

export function upgradeFort(s, fortId) {
  const f = s.forts[fortId], cost = s.config.upgradeCosts[f.level];
  if (f.owner !== 'you' || cost == null || s.player.gold < cost) return false;
  s.player.gold -= cost; f.level++;
  note(s, `${f.name} upgraded to level ${f.level}. Upgrades change the look only.`, 'info', f.id);
  return true;
}

const rnd = () => Math.random();

// Resolve a challenge between two AI sides without a player.
function resolveAI(s, ch) {
  const A = ownerOf(s, ch.attacker), D = ownerOf(s, ch.defender);
  const p = winProb(A.rating, D.rating);
  const open = aiOpeningOffer(s, ch, ch.defender, 1 - p);
  if (open && aiWouldAccept(s, ch, { ...open, to: ch.attacker }, p)) { applyDeal(s, ch, open); return; }
  const r = rnd();
  const res = r < p * 0.92 ? 'attacker' : r < p * 0.92 + 0.08 ? 'draw' : 'defender';
  applyBattle(s, ch, res);
}

// Advance one day. Returns the incoming challenge for the player, if any.
export function endDay(s) {
  const c = s.config;
  s.day++;
  for (const id of ['you', ...Object.keys(s.lords)]) {
    const o = ownerOf(s, id); o.attacksToday = 0; o.defensesToday = 0;
    const n = fortsOf(s, id).length;
    if (!n) continue;
    let inc = c.baseIncome + c.incomePerFort * n;
    if (id === 'you' && s.player.status === 'vassal') {
      const share = Math.round(inc * c.vassalSharePct / 100); inc -= share;
      s.lords[s.player.ruler] && (s.lords[s.player.ruler].gold += share);
    }
    o.gold += inc;
  }
  s.truces = s.truces.filter(t => t.until > s.day);
  if (s.free) s.free.gold += 8;
  for (const ch of Object.values(s.challenges)) if (['negotiating', 'scheduled'].includes(ch.state) && ch.attacker !== 'you' && ch.defender !== 'you') closeChallenge(s, ch, 'expired');

  let incoming = null;
  const lords = Object.values(s.lords).filter(l => !l.exiled).sort(() => rnd() - 0.5);
  for (const L of lords) {
    const pace = { beginner: 0.6, intermediate: 1, advanced: 1.35 }[c.level] || 1;
    if (rnd() > (L.personality === 'aggressive' ? 0.5 : 0.25) * pace) continue;
    const targets = new Set();
    for (const f of fortsOf(s, L.id)) for (const n of f.neighbors) targets.add(n);
    const ok = [...targets].filter(id => canChallenge(s, L.id, id).ok && !(id && s.forts[id].owner === 'you' && (incoming || s.tutorialStep < 9)));
    if (!ok.length) continue;
    ok.sort((a, b) => scoreTarget(s, L, b) - scoreTarget(s, L, a));
    const fid = ok[0], target = s.forts[fid];
    const ch = openChallenge(s, L.id, fid);
    if (target.owner === 'you') { incoming = ch; note(s, `${L.name} challenges you for ${target.name}.`, 'alert', fid); }
    else resolveAI(s, ch);
  }
  for (const L of Object.values(s.lords)) if (L.gold > 120 && rnd() < 0.3) { const f = fortsOf(s, L.id).find(x => x.level < 3); if (f) { f.level++; L.gold -= 60; } }
  return incoming;
}

function scoreTarget(s, L, fid) {
  const f = s.forts[fid], d = ownerOf(s, f.owner);
  return winProb(L.rating, d.rating) * fortValue(f) + (f.region === L.region ? 15 : 0) + rnd() * 20;
}

export function seasonOver(s) {
  const total = Object.keys(s.forts).length;
  const st = standings(s);
  return s.day > s.config.seasonDays || st[0].forts === total;
}

export function crown(s) {
  const st = standings(s), top = st[0];
  const entry = { season: s.season, ruler: top.name, id: top.id, forts: top.forts, day: s.day };
  s.history.push(entry);
  return entry;
}
