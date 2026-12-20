// New Chess Order — world, rules and AI lords. Pure logic, no DOM.

// Rules: "New Chess Order Rules", December 13, 2026. Each fort stands in for a tile until the tile and district map exists,
// so "more than half of a region's districts" is read as more than half of the region's forts.

// Features the Dec 13 rules list under "Planned for later". The code stays so they can be switched back on.
export const FEATURES = { seasons: false, upgrades: false, standings: false };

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
  guardRetryDays: 1,      // [Proposed] wait after losing to a neutral AI guard before trying that fort again
  traitorDays: 14,        // [Proposed] how long the traitor mark lasts
  kingDays: 7,            // [Proposed] days holding more than half of the home region to be crowned its king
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

// Every fort's region and position, for drawing the map's ground (also used by online worlds).
export const mapForts = () => FORTS.map(([id, name, region, x, z]) => ({ id, name, region, x, z }));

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
  for (const [k, v] of Object.entries(DEFAULT_CONFIG)) if (s.config[k] == null) s.config[k] = v;
  s.alliances ||= []; s.kings ||= {}; s.crownWatch ||= {};
  const p = s.player;
  p.betrayals ||= 0; p.traitorUntil ||= 0;
  for (const L of Object.values(s.lords)) { L.betrayals ||= 0; L.traitorUntil ||= 0; }
  // Coup d'État rebellions are on hold: close any that were open in an older save.
  for (const ch of Object.values(s.challenges)) if (ch.type === 'rebellion' && ['negotiating', 'scheduled'].includes(ch.state)) closeChallenge(s, ch, 'cancelled');
  for (const f of Object.values(s.forts)) f.retry ||= {};
  for (const id of ['you', ...Object.keys(s.lords)]) homeFortOf(s, id);
  return s;
}

export const PLAYER_COLORS = ['#e4572e', '#e9b730', '#2f9e5b', '#1f6b4a', '#d6447f', '#ece7da', '#2b2d35', '#49a6e9'];
export const EMBLEMS = ['tower', 'crescent', 'star', 'falcon', 'lion', 'horse', 'swords', 'crown', 'palm', 'wave'];

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function buildForts() {
  const forts = {};
  for (const [id, name, region, x, z, capital] of FORTS)
    forts[id] = { id, name, region, x, z, capital: !!capital, owner: 'free', level: 1, shieldUntil: 0, neighbors: [], challenge: null, ruler: null, retry: {} };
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
    lords[id] = { id, name, region, color, rating: old ? old.rating : rating, personality, gold: 80, attacksToday: 0, defensesToday: 0, exiled: false,
      ruler: null, home: owned[0], betrayals: old?.betrayals || 0, traitorUntil: 0 };
    owned.forEach(f => { forts[f].owner = id; forts[f].level = forts[f].capital ? 3 : 2; });
  }
  const start = forts[START_FORT[profile.homeland]];
  start.owner = 'you'; start.level = 0;
  return {
    v: 1, day: 1, season: prev ? prev.season + 1 : 1, history: prev ? prev.history : [],
    config: { ...config },
    player: { id: 'you', name: profile.name, emblem: profile.emblem, color: profile.color, homeland: profile.homeland, home: start.id,
      rating: prev ? prev.player.rating : 1200, gold: 60, attacksToday: 0, defensesToday: 0, status: 'free', ruler: null,
      betrayals: prev?.player.betrayals || 0, traitorUntil: 0, exiledFrom: null,
      record: prev ? prev.player.record : { w: 0, l: 0, d: 0 } },
    lords, forts, free: newGarrison(), truces: [], alliances: [], kings: {}, crownWatch: {}, challenges: {}, notes: [], nextId: 1, tutorialStep: prev ? 9 : 0,
  };
}

export const ownerOf = (s, id) => (id === 'you' ? s.player : id === 'free' ? (s.free || FREE) : s.lords[id]);
export const nameOf = (s, id) => (id === 'you' ? 'You' : ownerOf(s, id).name);
// The same name in the middle of a sentence.
export const refOf = (s, id) => (id === 'you' ? 'you' : ownerOf(s, id).name);
export const colorFor = (s, id) => ownerOf(s, id).color;
export const fortsOf = (s, id) => Object.values(s.forts).filter(f => f.owner === id);
export const winProb = (ra, rb) => 1 / (1 + Math.pow(10, (rb - ra) / 400));
export const fortValue = f => 50 + f.level * 20 + (f.capital ? 40 : 0);
export const homeRegion = (s, id) => (id === 'you' ? s.player.homeland : id === 'free' ? null : s.lords[id].region);

export function truceBetween(s, a, b) {
  return s.truces.find(t => ((t.a === a && t.b === b) || (t.a === b && t.b === a)) && t.until > s.day);
}
export const allianceBetween = (s, a, b) => (s.alliances || []).find(t => (t.a === a && t.b === b) || (t.a === b && t.b === a));
export const rulerOf = (s, id) => (id === 'free' ? null : ownerOf(s, id).ruler || null);

// Any treaty that attacking would break: a truce, an alliance or vassalage either way.
export function treatyBetween(s, a, b) {
  if (a === 'free' || b === 'free') return null;
  if (allianceBetween(s, a, b)) return { type: 'alliance' };
  if (rulerOf(s, a) === b || rulerOf(s, b) === a) return { type: 'vassal' };
  const t = truceBetween(s, a, b); if (t) return { type: 'truce', until: t.until };
  return null;
}
export const isTraitor = (s, id) => id !== 'free' && ownerOf(s, id).traitorUntil > s.day;
export const kingOf = (s, region) => s.kings?.[region] || null;
// A king is king of the region they live in.
export const isKing = (s, id) => id !== 'free' && kingOf(s, homeRegion(s, id)) === id;

// The fort a side lives in. Its other forts in that region are the fort's territory.
export function homeFortOf(s, id) {
  if (id === 'free') return null;
  const o = ownerOf(s, id);
  let f = o.home && s.forts[o.home];
  if (f && f.owner === id) return f;
  const mine = fortsOf(s, id), reg = homeRegion(s, id);
  f = mine.find(x => x.region === reg && x.capital) || mine.find(x => x.region === reg) || mine[0] || null;
  o.home = f ? f.id : null;
  if (f && f.region !== reg) { if (id === 'you') s.player.homeland = f.region; else o.region = f.region; }
  return f;
}

// The board look of a battle: the defender's region (a free garrison fights on its fort's board).
export const battleRegion = (s, ch) => homeRegion(s, ch.defender) || s.forts[ch.fort].region;

export function note(s, text, kind = 'info', ref = null) {
  s.notes.unshift({ id: s.nextId++, day: s.day, text, kind, ref, read: false });
  if (s.notes.length > 60) s.notes.length = 60;
}

// Can `att` challenge `fortId` right now? Returns {ok, reason}, plus `treason` when the attack would break a treaty.
// Treason is allowed (Dec 13 rules): nothing stops it, but the attacker is marked as a traitor.
export function canChallenge(s, att, fortId) {
  const f = s.forts[fortId], c = s.config;
  if (!f) return { ok: false, reason: 'Unknown fort.' };
  if (f.owner === att) return { ok: false, reason: 'You already hold this fort.' };
  const mine = fortsOf(s, att);
  if (!mine.some(m => m.neighbors.includes(fortId))) return { ok: false, reason: 'This fort does not border your territory.' };
  const home = homeRegion(s, att);
  if (f.region !== home && !isKing(s, att)) return { ok: false, reason: `Only a king may attack outside their own region. Become king of the ${REGIONS[home].name.toLowerCase()} first.` };
  if (f.challenge) return { ok: false, reason: 'This fort already has an active challenge.' };
  if (f.shieldUntil > s.day) return { ok: false, reason: `Shielded until day ${f.shieldUntil}.` };
  if (f.owner === 'free' && (f.retry?.[att] || 0) > s.day) return { ok: false, reason: `You lost to this garrison. You can try again on day ${f.retry[att]}.` };
  const a = ownerOf(s, att), d = ownerOf(s, f.owner);
  if (a.attacksToday >= c.attacksPerDay) return { ok: false, reason: `Daily attack limit reached (${c.attacksPerDay}).` };
  if (f.owner !== 'free') {
    if (d.defensesToday >= c.defensesPerDay) return { ok: false, reason: `${d.name} has defended ${c.defensesPerDay} times today.` };
    if (Math.abs(a.rating - d.rating) > c.ratingRange) return { ok: false, reason: `Rating gap is over ${c.ratingRange}.` };
  }
  const treason = treatyBetween(s, att, f.owner);
  return treason ? { ok: true, treason } : { ok: true };
}

// Breaking a treaty by attacking: the treaty ends and the attacker carries the traitor mark.
function commitTreason(s, att, victim, treaty) {
  s.alliances = (s.alliances || []).filter(t => !((t.a === att && t.b === victim) || (t.a === victim && t.b === att)));
  s.truces = s.truces.filter(t => !((t.a === att && t.b === victim) || (t.a === victim && t.b === att)));
  if (rulerOf(s, att) === victim) setFree(s, att);
  if (rulerOf(s, victim) === att) setFree(s, victim);
  const o = ownerOf(s, att);
  o.traitorUntil = s.day + s.config.traitorDays; o.betrayals = (o.betrayals || 0) + 1;
  const what = { alliance: 'their alliance', vassal: 'their vassalage', truce: 'their truce' }[treaty.type];
  note(s, `Treason: ${nameOf(s, att)} broke ${what} with ${nameOf(s, victim)} by attacking. Marked as a traitor until day ${o.traitorUntil}.`, 'alert');
}

export function openChallenge(s, att, fortId, type = 'standard') {
  const f = s.forts[fortId];
  const treaty = treatyBetween(s, att, f.owner);
  if (treaty) commitTreason(s, att, f.owner, treaty);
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
// aiIsVassal: for a vassalage offer, true when the AI would be the vassal.
export function aiAccepts({ type, amount = 0, aiIsAttacker, pAi, value, maxT, diplomatic, aiIsVassal = false }) {
  if (type === 'tribute') {
    if (aiIsAttacker) return amount >= Math.round(pAi * value * (diplomatic ? 0.5 : 0.8));       // paid to leave
    return amount <= maxT && amount <= (1 - pAi) * value * (diplomatic ? 1 : 0.7);               // pays to keep its fort
  }
  if (type === 'truce') return pAi < (diplomatic ? 0.6 : 0.42);
  if (type === 'alliance') return pAi < (diplomatic ? 0.55 : 0.35);
  if (type === 'vassal') return aiIsVassal ? pAi < (diplomatic ? 0.3 : 0.2) : (diplomatic || pAi < 0.75);
  return false;
}

// Vassalage: the weaker side (lower rating) serves the stronger. Returns {vassal, ruler} or {reason} when not possible.
export function vassalTerms(s, a, b) {
  if (a === 'free' || b === 'free') return { reason: 'A free garrison takes no vassals and serves no one.' };
  const A = ownerOf(s, a), B = ownerOf(s, b);
  const [vassal, ruler] = A.rating <= B.rating ? [a, b] : [b, a];
  if (rulerOf(s, vassal)) return { reason: `${nameOf(s, vassal)} already serves ${nameOf(s, rulerOf(s, vassal))}.` };
  return { vassal, ruler };
}

// Offer: {type:'tribute'|'truce'|'alliance'|'vassal', from, to, amount, vassal}. Tribute is always paid by the defender to the attacker.
export function aiWouldAccept(s, ch, offer, pAi) {
  const ai = offer.to, lord = ownerOf(s, ai);
  return aiAccepts({ type: offer.type, amount: offer.amount, aiIsAttacker: ai === ch.attacker, pAi, aiIsVassal: offer.vassal === ai,
    value: fortValue(s.forts[ch.fort]), maxT: maxTribute(s, ch.defender), diplomatic: lord.personality !== 'aggressive' });
}

// The AI's opening move in a negotiation. Returns an offer or null.
export function aiOpeningOffer(s, ch, ai, pAi) {
  const f = s.forts[ch.fort], v = fortValue(f), lord = ownerOf(s, ai);
  const diplomatic = lord.personality === 'diplomatic';
  const vt = vassalTerms(s, ch.attacker, ch.defender);
  if (ai === ch.defender) {
    if (pAi < 0.45) {
      const amt = Math.min(maxTribute(s, ai), Math.round((1 - pAi) * v * 0.5));
      if (amt >= 10) return { type: 'tribute', from: ai, to: ch.attacker, amount: amt };
      // Too poor to pay: a weak lord offers to serve instead.
      if (pAi < 0.3 && vt.vassal === ai) return { type: 'vassal', from: ai, to: ch.attacker, vassal: ai };
    }
    if (diplomatic && pAi < 0.6) return { type: Math.random() < 0.5 ? 'alliance' : 'truce', from: ai, to: ch.attacker };
    return null;
  }
  // AI attacker demands tribute from the defender, or vassalage from a defender who cannot pay.
  const amt = Math.min(maxTribute(s, ch.defender), Math.round(pAi * v * 0.7));
  if (amt >= 10) return { type: 'tribute', from: ai, to: ch.defender, amount: amt, demand: true };
  if (pAi > 0.6 && vt.vassal === ch.defender) return { type: 'vassal', from: ai, to: ch.defender, vassal: ch.defender, demand: true };
  return null;
}

// Vassalage is a negotiation deal only, never an outcome after a loss. A vassal keeps its forts,
// pays a share of its income to its ruler and may not attack it (doing so is treason).
export function setVassal(s, vassal, ruler) {
  if (vassal === 'you') { s.player.status = 'vassal'; s.player.ruler = ruler; } else s.lords[vassal].ruler = ruler;
  for (const f of fortsOf(s, vassal)) f.ruler = ruler;
}
function setFree(s, id) {
  if (id === 'free') return;
  if (id === 'you') { s.player.status = 'free'; s.player.ruler = null; } else s.lords[id].ruler = null;
  for (const f of fortsOf(s, id)) f.ruler = null;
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
  } else if (offer.type === 'alliance') {
    if (!allianceBetween(s, ch.attacker, ch.defender)) s.alliances.push({ a: ch.attacker, b: ch.defender, day: s.day });
    note(s, `${nameOf(s, ch.attacker)} and ${nameOf(s, ch.defender)} formed an alliance. Allies may not attack each other.`, 'deal', ch.fort);
  } else if (offer.type === 'vassal') {
    const ruler = offer.vassal === ch.attacker ? ch.defender : ch.attacker;
    setVassal(s, offer.vassal, ruler);
    note(s, `${nameOf(s, offer.vassal)} became a vassal of ${nameOf(s, ruler)} and pays ${s.config.vassalSharePct}% of their income.`, 'deal', ch.fort);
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

function takeFort(s, f, owner) {
  f.owner = owner; f.shieldUntil = 0; f.ruler = rulerOf(s, owner); f.retry = {};
}

// The attacker's fort a winning defender claims: one bordering the contested fort, not the attacker's home if it can be helped.
function claimTarget(s, att, f) {
  const home = homeFortOf(s, att);
  const near = fortsOf(s, att).filter(x => x.neighbors.includes(f.id))
    .sort((a, b) => (a === home) - (b === home) || Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
  return near[0] || null;
}

// result: 'attacker' | 'defender' | 'draw'. Applied exactly once per challenge.
// Dec 13 rules: the attacker takes the fort (and, for a home fort, its territory); the defender keeps the fort and claims
// the attacker's fort; a draw goes to the defender; losing to a neutral AI guard costs nothing but a short wait.
export function applyBattle(s, ch, result, reason = '') {
  if (ch.state === 'completed') return [];
  const f = s.forts[ch.fort], A = ch.attacker, D = ch.defender, events = [];
  // Losing to a neutral AI guard costs nothing, rating included; beating one still counts.
  if (!(D === 'free' && result !== 'attacker')) elo(s, A, D, result === 'attacker' ? 1 : result === 'draw' ? 0.5 : 0);
  for (const [who, sc] of [[A, result === 'attacker'], [D, result === 'defender']]) if (who === 'you') {
    const r = s.player.record; if (result === 'draw') r.d++; else if (sc) r.w++; else r.l++;
  }
  const why = reason ? ` (${reason})` : '';
  const kind = winner => (winner === 'you' ? 'win' : (A === 'you' || D === 'you') ? 'loss' : 'war');
  if (result === 'attacker') {
    const lostHome = D !== 'free' && homeFortOf(s, D)?.id === f.id;
    const taken = lostHome ? fortsOf(s, D).filter(x => x.region === f.region) : [f];
    for (const x of taken) takeFort(s, x, A);
    f.level = Math.max(1, f.level - 1);
    const extra = taken.length > 1 ? ` and its territory (${taken.length - 1} more ${taken.length === 2 ? 'fort' : 'forts'})` : '';
    note(s, `${nameOf(s, A)} captured ${f.name}${extra} from ${refOf(s, D)}${why}.`, kind(A), f.id);
    if (lostHome) driveOut(s, D, f.region, A, events);
  } else {
    const lead = result === 'draw'
      ? `${f.name}: the battle between ${refOf(s, A)} and ${refOf(s, D)} was drawn${why}, and a draw goes to the defender`
      : `${nameOf(s, D)} held ${f.name} against ${refOf(s, A)}${why}`;
    if (D === 'free') {
      f.retry = { ...(f.retry || {}), [A]: s.day + s.config.guardRetryDays };
      note(s, `${lead}. Losing to a garrison costs nothing: ${refOf(s, A)} may try again on day ${f.retry[A]}.`, kind(D), f.id);
    } else {
      ownerOf(s, D).gold += s.config.defenderReward;
      f.shieldUntil = s.day + s.config.shieldDays;
      const claim = claimTarget(s, A, f);
      if (claim) {
        takeFort(s, claim, D);
        note(s, `${lead}, and claimed ${nameOf(s, A) === 'You' ? 'your' : nameOf(s, A) + '’s'} fort ${claim.name}.`, kind(D), claim.id);
        if (!fortsOf(s, A).length) driveOut(s, A, claim.region, D, events);
        else homeFortOf(s, A);
      } else note(s, `${lead}.`, kind(D), f.id);
    }
  }
  closeChallenge(s, ch, 'completed');
  return events;
}

// Losing your home fort in defense drives you out of that region. Account, profile and rating stay.
// A side that still holds forts elsewhere moves there; one with nothing left starts again in another region.
function driveOut(s, id, region, by, events) {
  const rest = fortsOf(s, id);
  if (id === 'you') {
    s.player.exiledFrom = region;
    if (rest.length) { const h = homeFortOf(s, 'you'); note(s, `You were driven out of the ${REGIONS[region].name.toLowerCase()}. You now live at ${h.name}.`, 'loss', h.id); }
    else events.push({ type: 'drivenOut', who: 'you', by, region });
    return;
  }
  const L = s.lords[id];
  if (rest.length) { const h = homeFortOf(s, id); note(s, `${L.name} was driven out of the ${REGIONS[region].name.toLowerCase()} and now lives at ${h.name}.`, 'war', h.id); }
  else exileLord(s, id, region);
}

// An AI lord with no fort restarts with a humble fort in another region, if one is free.
function exileLord(s, id, fromRegion = null) {
  const L = s.lords[id];
  const spot = Object.values(s.forts).find(f => f.owner === 'free' && f.region !== (fromRegion || L.region) && !f.challenge);
  if (spot) { takeFort(s, spot, id); spot.level = 0; L.region = spot.region; L.home = spot.id; L.exiled = false; note(s, `${L.name} went into exile and now holds ${spot.name}.`, 'war', spot.id); }
  else if (!L.exiled) { L.exiled = true; note(s, `${L.name} was driven from the map and waits for a free fort.`, 'war'); }
}

// The player, driven out with nothing left, chooses another region and starts again with a humble fort there.
export function playerExile(s, region) {
  const p = s.player;
  let spot = Object.values(s.forts).find(f => f.owner === 'free' && f.region === region && !f.challenge);
  if (!spot) { // add a fort so the player always has one
    const base = Object.values(s.forts).filter(f => f.region === region);
    const c = base.reduce((a, f) => ({ x: a.x + f.x / base.length, z: a.z + f.z / base.length }), { x: 0, z: 0 });
    const id = 'new' + s.nextId++;
    spot = s.forts[id] = { id, name: 'Exile Camp', region, x: c.x + 4, z: c.z + 4, capital: false, owner: 'free', level: 0, shieldUntil: 0, neighbors: [], challenge: null, ruler: null, retry: {} };
    linkNeighbors(s.forts);
  }
  takeFort(s, spot, 'you'); spot.level = 0; spot.shieldUntil = s.day + s.config.shieldDays;
  p.homeland = spot.region; p.home = spot.id;
  note(s, `You started again in the ${REGIONS[region].name.toLowerCase()} and raised your banner over ${spot.name}.`, 'info', spot.id);
  return spot;
}

// Kings: a side that holds more than half of its own region's forts for kingDays days in a row is crowned.
// The title is lost on holding half or fewer. (Losing it through a Coup d'État is on hold.)
function updateKings(s) {
  for (const region of Object.keys(REGIONS)) {
    const all = Object.values(s.forts).filter(f => f.region === region), half = all.length / 2;
    const count = id => all.filter(f => f.owner === id).length;
    const king = kingOf(s, region);
    if (king && (count(king) <= half || homeRegion(s, king) !== region)) {
      delete s.kings[region];
      note(s, `${nameOf(s, king)} ${king === 'you' ? 'are' : 'is'} no longer king of the ${REGIONS[region].name.toLowerCase()}.`, king === 'you' ? 'loss' : 'war');
    }
    const top = ['you', ...Object.keys(s.lords)].find(id => count(id) > half && homeRegion(s, id) === region);
    if (!top || top === kingOf(s, region)) { delete s.crownWatch[region]; continue; }
    const w = s.crownWatch[region];
    if (!w || w.id !== top) { s.crownWatch[region] = { id: top, since: s.day }; continue; }
    if (s.day - w.since >= s.config.kingDays) {
      s.kings[region] = top; delete s.crownWatch[region];
      note(s, `${nameOf(s, top)} ${top === 'you' ? 'are' : 'is'} now king of the ${REGIONS[region].name.toLowerCase()}${top === 'you' ? ' and may attack forts in other regions' : ''}.`, top === 'you' ? 'win' : 'war');
    }
  }
}
// Days until `id` is crowned in its region, or null if it is not on course.
export const daysToCrown = (s, id) => { const w = s.crownWatch?.[homeRegion(s, id)]; return w && w.id === id ? Math.max(0, w.since + s.config.kingDays - s.day) : null; };

export function standings(s) {
  const ids = ['you', ...Object.keys(s.lords)];
  return ids.map(id => {
    const o = ownerOf(s, id), fs = fortsOf(s, id);
    return { id, name: nameOf(s, id), color: o.color, forts: fs.length, capitals: fs.filter(f => f.capital).length, rating: o.rating };
  }).sort((a, b) => b.forts - a.forts || b.capitals - a.capitals || b.rating - a.rating);
}

export function upgradeFort(s, fortId) {
  if (!FEATURES.upgrades) return false;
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
    const ruler = rulerOf(s, id);
    if (ruler) { const share = Math.round(inc * c.vassalSharePct / 100); inc -= share; ownerOf(s, ruler).gold += share; }
    o.gold += inc;
  }
  s.truces = s.truces.filter(t => t.until > s.day);
  if (s.free) s.free.gold += 8;
  for (const ch of Object.values(s.challenges)) if (['negotiating', 'scheduled'].includes(ch.state) && ch.attacker !== 'you' && ch.defender !== 'you') closeChallenge(s, ch, 'expired');
  for (const L of Object.values(s.lords)) if (L.exiled) exileLord(s, L.id);

  let incoming = null;
  const lords = Object.values(s.lords).filter(l => !l.exiled).sort(() => rnd() - 0.5);
  for (const L of lords) {
    const pace = { beginner: 0.6, intermediate: 1, advanced: 1.35 }[c.level] || 1;
    if (rnd() > (L.personality === 'aggressive' ? 0.5 : 0.25) * pace) continue;
    const targets = new Set();
    for (const f of fortsOf(s, L.id)) for (const n of f.neighbors) targets.add(n);
    // AI lords keep their treaties: they never commit treason.
    const ok = [...targets].filter(id => { const r = canChallenge(s, L.id, id); return r.ok && !r.treason; })
      .filter(id => !(s.forts[id].owner === 'you' && (incoming || s.tutorialStep < 9)));
    if (!ok.length) continue;
    ok.sort((a, b) => scoreTarget(s, L, b) - scoreTarget(s, L, a));
    const fid = ok[0], target = s.forts[fid];
    const ch = openChallenge(s, L.id, fid);
    if (target.owner === 'you') { incoming = ch; note(s, `${L.name} challenges you for ${target.name}.`, 'alert', fid); }
    else resolveAI(s, ch);
  }
  if (FEATURES.upgrades) for (const L of Object.values(s.lords)) if (L.gold > 120 && rnd() < 0.3) { const f = fortsOf(s, L.id).find(x => x.level < 3); if (f) { f.level++; L.gold -= 60; } }
  updateKings(s);
  return incoming;
}

function scoreTarget(s, L, fid) {
  const f = s.forts[fid], d = ownerOf(s, f.owner);
  return winProb(L.rating, d.rating) * fortValue(f) + (f.region === L.region ? 15 : 0) + rnd() * 20;
}

export function seasonOver(s) {
  if (!FEATURES.seasons) return false;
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
