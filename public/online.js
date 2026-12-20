// New Chess Order — online play through Firebase (Authentication + Cloud Firestore).
// Data layer only: main.js draws the screens. firestore.rules enforces who may write what and when.
import { firebaseConfig } from './firebase-config.js';
import { t, lang } from './i18n.js';

const SDK = 'https://www.gstatic.com/firebasejs/12.18.0';
let fb = null;

export const configured = () => !!(firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId);

// Loads the Firebase SDK on first use, so offline play never waits for it.
export async function init() {
  if (fb) return fb;
  if (!configured()) throw new Error('not-configured');
  const [A, Au, F] = await Promise.all([
    import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = A.initializeApp(firebaseConfig);
  const auth = Au.getAuth(app);
  const db = F.getFirestore(app);
  // Local testing against the Firebase Emulator Suite (firebase emulators:start): open the game with ?emu on localhost.
  const emu = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('emu');
  if (emu) { Au.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  fb = { app, auth, db, Au, F, emu };
  return fb;
}

export const user = () => fb?.auth.currentUser || null;
export const uid = () => user()?.uid || null;
export const onUser = cb => fb.Au.onAuthStateChanged(fb.auth, cb);
export const authReady = () => fb.auth.authStateReady();

// ---------- sign-in ----------
export const signInGoogle = () => { fb.auth.languageCode = lang(); return fb.Au.signInWithPopup(fb.auth, new fb.Au.GoogleAuthProvider()); };
export const setAuthLanguage = () => { if (fb) fb.auth.languageCode = lang(); };
export const signInEmail = (email, pass) => fb.Au.signInWithEmailAndPassword(fb.auth, email, pass);
export const signUpEmail = (email, pass) => fb.Au.createUserWithEmailAndPassword(fb.auth, email, pass);
export const resetPassword = email => { fb.auth.languageCode = lang(); return fb.Au.sendPasswordResetEmail(fb.auth, email); };
export const signOut = () => { stopPresence(true); return fb.Au.signOut(fb.auth); };

// Plain-language messages for the sign-in errors people actually hit, in the chosen language.
export function authError(e) {
  const c = e?.code || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return t('eCred');
  if (c.includes('email-already-in-use')) return t('eInUse');
  if (c.includes('weak-password')) return t('eWeak');
  if (c.includes('invalid-email')) return t('eEmail');
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return t('ePopupClosed');
  if (c.includes('popup-blocked')) return t('ePopupBlocked');
  if (c.includes('unauthorized-domain')) return t('eDomain');
  if (c.includes('operation-not-allowed')) return t('eMethod');
  if (c.includes('network')) return t('eNetwork');
  if (c.includes('too-many-requests')) return t('eMany');
  return t('eOther', { e: e?.message || c || 'unknown error' });
}

// ---------- player profiles: players/{uid} ----------
const pRef = id => fb.F.doc(fb.db, 'players', id);

export async function getProfile(id = uid()) {
  const s = await fb.F.getDoc(pRef(id));
  return s.exists() ? { id, ...s.data() } : null;
}

export function createProfile({ name, color, emblem }) {
  return fb.F.setDoc(pRef(uid()), {
    name, color, emblem, rating: 1200, wins: 0, losses: 0, draws: 0, games: 0, lastGame: '',
    createdAt: fb.F.serverTimestamp(),
  });
}

export const updateProfile = ({ name, color, emblem }) => fb.F.updateDoc(pRef(uid()), { name, color, emblem });

export const watchProfile = cb => fb.F.onSnapshot(pRef(uid()), s => cb(s.exists() ? { id: s.id, ...s.data() } : null));

// ---------- realms: realms/{uid} (name, homeland and level of each registered player) ----------
const rRef = id => fb.F.doc(fb.db, 'realms', id);
export const REALM_HOMES = ['mountains', 'seaside', 'desert'];
export const REALM_LEVELS = ['beginner', 'intermediate', 'advanced'];

export async function getRealm(id = uid()) {
  const s = await fb.F.getDoc(rRef(id));
  return s.exists() ? { id, ...s.data() } : null;
}

export const saveRealm = ({ name, homeland, level, emblem, color }) =>
  fb.F.setDoc(rRef(uid()), { name, homeland, level, emblem, color, updatedAt: fb.F.serverTimestamp() });

// Marks you as online. Called every minute while the game is open; does nothing if you have no realm yet.
export const touchRealm = () => fb.F.updateDoc(rRef(uid()), { lastSeen: fb.F.serverTimestamp() });

// The other players registered in a homeland at a level, with their ratings. At most 60.
export async function realmPlayers(homeland, level) {
  const q = fb.F.query(fb.F.collection(fb.db, 'realms'), fb.F.where('homeland', '==', homeland), fb.F.where('level', '==', level), fb.F.limit(60));
  const snap = await fb.F.getDocs(q);
  const rows = snap.docs.filter(d => d.id !== uid()).map(d => ({ id: d.id, ...d.data() }));
  await Promise.all(rows.map(async r => { try { r.rating = (await getProfile(r.id))?.rating ?? null; } catch { r.rating = null; } }));
  return rows;
}

// ---------- challenges: challenges/{id} ----------
// A challenge points at a waiting game the challenger created. The security rules only allow it between
// two players of the same homeland and level, and only the challenged player may accept or decline it.
export const CHALLENGE_MINUTES = 15; // unanswered challenges expire after this long
const cCol = () => fb.F.collection(fb.db, 'challenges');
const cRef = id => fb.F.doc(fb.db, 'challenges', id);

export async function sendChallenge(to, { minutes, profile, homeland }) {
  const code = await createGame({ minutes, colour: 'random', theme: homeland, profile });
  try {
    const ref = await fb.F.addDoc(cCol(), {
      from: uid(), to: to.id, code, minutes,
      fromName: profile.name, fromColor: profile.color, fromEmblem: profile.emblem, fromRating: profile.rating,
      toName: to.name, status: 'pending', createdAt: fb.F.serverTimestamp(), updatedAt: fb.F.serverTimestamp(),
    });
    return { id: ref.id, code };
  } catch (e) {
    await cancelGame({ id: code }).catch(() => {});
    throw e;
  }
}

const setChallenge = (id, status) => fb.F.updateDoc(cRef(id), { status, updatedAt: fb.F.serverTimestamp() });
export const cancelChallenge = c => setChallenge(c.id, 'cancelled');
export const declineChallenge = c => setChallenge(c.id, 'declined');
// Accepting takes the free seat in the challenger's game, then marks the challenge accepted.
export async function acceptChallenge(c, profile) {
  const code = await joinGame(c.code, profile);
  await setChallenge(c.id, 'accepted').catch(() => {});
  return code;
}

export const watchChallenge = (id, cb) => fb.F.onSnapshot(cRef(id), s => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => {});

const fresh = c => { const at = c.createdAt?.toMillis?.(); return !at || Date.now() - at < CHALLENGE_MINUTES * 60000; };
// Challenges waiting for your answer, newest first.
export const watchIncoming = cb => fb.F.onSnapshot(
  fb.F.query(cCol(), fb.F.where('to', '==', uid()), fb.F.where('status', '==', 'pending')),
  s => cb(s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).filter(fresh)
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))),
  () => {});

// How many registered players each homeland has at each level. Uses count queries, which cost one read
// per 1,000 players counted, not one read per player.
export async function realmCounts() {
  const col = fb.F.collection(fb.db, 'realms'), out = {};
  await Promise.all(REALM_HOMES.flatMap(h => REALM_LEVELS.map(async l => {
    const snap = await fb.F.getCountFromServer(fb.F.query(col, fb.F.where('homeland', '==', h), fb.F.where('level', '==', l)));
    (out[h] ||= {})[l] = snap.data().count;
  })));
  return out;
}

// ---------- games: games/{CODE} ----------
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), n => CODE_CHARS[n % CODE_CHARS.length]).join('');
const gRef = id => fb.F.doc(fb.db, 'games', id);
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

export async function createGame({ minutes, colour, theme, profile }) {
  const side = colour === 'w' || colour === 'b' ? colour : Math.random() < 0.5 ? 'w' : 'b';
  const ms = Math.round(minutes * 60000), me = uid();
  const seat = (s, v, blank) => (s === side ? v : blank);
  for (let tries = 0; tries < 5; tries++) {
    const code = newCode();
    const data = {
      code, createdBy: me, createdAt: fb.F.serverTimestamp(), status: 'waiting', players: [me],
      white: seat('w', me, ''), black: seat('b', me, ''),
      names: { w: seat('w', profile.name, ''), b: seat('b', profile.name, '') },
      colors: { w: seat('w', profile.color, ''), b: seat('b', profile.color, '') },
      emblems: { w: seat('w', profile.emblem, ''), b: seat('b', profile.emblem, '') },
      ratings: { w: seat('w', profile.rating, 0), b: seat('b', profile.rating, 0) },
      clockMs: ms, clocks: { w: ms, b: ms }, moves: [], turn: 'w', lastMoveAt: null,
      drawOffer: '', offerPlies: [], result: '', reason: '', theme,
    };
    try { await fb.F.setDoc(gRef(code), data); return code; } catch (e) {
      // A code that is already taken is refused by the rules; try another one.
      if (!String(e?.code).includes('permission')) throw e;
    }
  }
  throw new Error('Could not create a game. Try again.');
}

// Takes the free seat. Returns the game code; joining your own game just reopens it.
export async function joinGame(code, profile) {
  code = cleanCode(code);
  return fb.F.runTransaction(fb.db, async tx => {
    const s = await tx.get(gRef(code));
    if (!s.exists()) throw new Error('No game has that code. Check it and try again.');
    const g = s.data(), me = uid();
    if (g.players.includes(me)) return code;
    if (g.status !== 'waiting') throw new Error('That game has already started or finished.');
    const side = g.white ? 'b' : 'w';
    tx.update(gRef(code), {
      status: 'active', players: [...g.players, me], [side === 'w' ? 'white' : 'black']: me,
      [`names.${side}`]: profile.name, [`colors.${side}`]: profile.color, [`emblems.${side}`]: profile.emblem,
      [`ratings.${side}`]: profile.rating, lastMoveAt: fb.F.serverTimestamp(),
    });
    return code;
  });
}

// Server times not yet confirmed (right after your own write) come through as local estimates.
// pending: this device's own write has not reached the server yet (so lastMoveAt is only a local estimate).
export const watchGame = (code, cb, onErr) => fb.F.onSnapshot(gRef(code), { includeMetadataChanges: true },
  s => cb(s.exists() ? { id: s.id, ...s.data({ serverTimestamps: 'estimate' }), pending: s.metadata.hasPendingWrites } : null), onErr);

export const sideOf = g => (g.white === uid() ? 'w' : g.black === uid() ? 'b' : null);
export const toUci = m => 'abcdefgh'[m.from & 7] + ((m.from >> 3) + 1) + 'abcdefgh'[m.to & 7] + ((m.to >> 3) + 1) + (m.promo || '');

// Sends one move. clockLeft is the mover's remaining time; the rules check it against the server's own clock.
export function sendMove(g, uci, clockLeft, end = null) {
  const side = sideOf(g);
  const upd = {
    moves: [...g.moves, uci], turn: side === 'w' ? 'b' : 'w', [`clocks.${side}`]: Math.max(0, Math.round(clockLeft)),
    lastMoveAt: fb.F.serverTimestamp(),
    // Moving declines the opponent's draw offer (Law 9.1b); your own offer stays open.
    drawOffer: g.drawOffer === side ? side : '',
  };
  if (end) Object.assign(upd, { status: 'over', result: end.result, reason: end.reason });
  return fb.F.updateDoc(gRef(g.id), upd);
}

export const offerDraw = (g, ply) => fb.F.updateDoc(gRef(g.id), { drawOffer: sideOf(g), offerPlies: ply >= 0 ? [...(g.offerPlies || []), ply] : (g.offerPlies || []) });
export const declineDraw = g => fb.F.updateDoc(gRef(g.id), { drawOffer: '' });
export const endGame = (g, result, reason) => fb.F.updateDoc(gRef(g.id), { status: 'over', result, reason, drawOffer: '' });
export const cancelGame = g => fb.F.deleteDoc(gRef(g.id));

// Your open and running games, newest first, so a reload or a second device can pick them up again.
export async function myGames() {
  const q = fb.F.query(fb.F.collection(fb.db, 'games'), fb.F.where('players', 'array-contains', uid()), fb.F.limit(30));
  const snap = await fb.F.getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Rating change for one game (Elo, K = 32), from the ratings both players had when it began.
export function ratingDelta(g, side) {
  const o = side === 'w' ? 'b' : 'w';
  const score = g.result === 'draw' ? 0.5 : g.result === side ? 1 : 0;
  const expected = 1 / (1 + Math.pow(10, ((g.ratings[o] || 1200) - (g.ratings[side] || 1200)) / 400));
  return Math.max(-32, Math.min(32, Math.round(32 * (score - expected))));
}

// Records the finished game on your profile exactly once: a result document plus updated totals, in one batch.
export async function applyResult(g) {
  const side = sideOf(g), me = uid();
  if (!side || g.status !== 'over' || !g.result || g.result === 'void') return null;
  const rRef = fb.F.doc(fb.db, 'players', me, 'results', g.id);
  if ((await fb.F.getDoc(rRef)).exists()) return null;
  const p = await getProfile(me);
  if (!p) return null;
  const outcome = g.result === 'draw' ? 'draw' : g.result === side ? 'win' : 'loss';
  const delta = ratingDelta(g, side);
  const b = fb.F.writeBatch(fb.db);
  b.set(rRef, { outcome, delta, opponent: g.names[side === 'w' ? 'b' : 'w'] || '', at: fb.F.serverTimestamp() });
  b.update(pRef(me), {
    rating: p.rating + delta, games: p.games + 1, lastGame: g.id,
    wins: p.wins + (outcome === 'win' ? 1 : 0), losses: p.losses + (outcome === 'loss' ? 1 : 0), draws: p.draws + (outcome === 'draw' ? 1 : 0),
  });
  await b.commit();
  return { outcome, delta, rating: p.rating + delta };
}

// ---------- persistent multiplayer worlds: worlds/{w} (functions/worlds-api.js) ----------
// Browsers only read the worlds; every change goes through a server function, which checks it and applies it in
// one transaction. FUNCTIONS_REGION must match REGION in functions/index.js.
const FUNCTIONS_REGION = 'me-central1';
let callables = null;
async function callable(name) {
  if (!callables) {
    const Fn = await import(`${SDK}/firebase-functions.js`);
    const fns = Fn.getFunctions(fb.app, FUNCTIONS_REGION);
    if (fb.emu) Fn.connectFunctionsEmulator(fns, '127.0.0.1', 5001);
    callables = { Fn, fns };
  }
  return callables.Fn.httpsCallable(callables.fns, name);
}
const call = async (name, data = {}) => (await (await callable(name))(data)).data;
// Server errors arrive as "functions/failed-precondition" etc. with the server's own plain message.
export const callError = e => e?.message || String(e);

export const joinWorld = () => call('joinWorld');
export const recoverPlayer = () => call('recoverPlayer');
export const createChallenge = (worldId, target, from) => call('createChallenge', { worldId, target, from });
// action: accept | decline | cancel | offer | acceptOffer | rejectOffer | proposeTime | acceptTime | start
export const respondToChallenge = (worldId, challengeId, action, extra = {}) => call('respondToChallenge', { worldId, challengeId, action, ...extra });
export const proposeTreaty = (worldId, to, kind, days) => call('proposeTreaty', { worldId, to, kind, days });
// action: accept | reject | counter | withdraw
export const respondToNegotiation = (worldId, negotiationId, action, days) => call('respondToNegotiation', { worldId, negotiationId, action, days });
export const endAlliance = (worldId, them) => call('endAlliance', { worldId, with: them });

// Live view of one world. on(kind, data, changes) is called with kind = world | forts | members | challenges |
// negotiations | truces | alliances | events, data as { id: doc }, and changes as [{ type, id }] since the last call.
export function watchWorld(w, on, onErr = () => {}) {
  const F = fb.F, sub = name => F.collection(fb.db, 'worlds', w, name), unsubs = [];
  const watch = (q, kind) => unsubs.push(F.onSnapshot(q, snap => {
    const data = {}; snap.forEach(d => { data[d.id] = { id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }; });
    on(kind, data, snap.docChanges().map(c => ({ type: c.type, id: c.doc.id })));
  }, onErr));
  unsubs.push(F.onSnapshot(F.doc(fb.db, 'worlds', w), s => on('world', s.exists() ? { id: s.id, ...s.data() } : null, []), onErr));
  watch(sub('forts'), 'forts');
  watch(sub('members'), 'members');
  watch(F.query(sub('challenges'), F.where('status', 'in', ['pending', 'negotiating', 'accepted', 'playing'])), 'challenges');
  watch(F.query(sub('negotiations'), F.where('status', '==', 'pending')), 'negotiations');
  watch(sub('truces'), 'truces');
  watch(sub('alliances'), 'alliances');
  watch(F.query(sub('events'), F.orderBy('at', 'desc'), F.limit(30)), 'events');
  return () => unsubs.forEach(u => u());
}
// Every registered player's profile (rating, world) and registration (homeland, last seen), live.
export const watchPlayers = (cb, onErr) => fb.F.onSnapshot(fb.F.query(fb.F.collection(fb.db, 'players'), fb.F.limit(300)), snap => {
  const players = {}; snap.forEach(d => { players[d.id] = { id: d.id, ...d.data() }; }); cb(players);
}, onErr);
export const watchRealms = (cb, onErr) => fb.F.onSnapshot(fb.F.query(fb.F.collection(fb.db, 'realms'), fb.F.limit(300)), snap => {
  const realms = {}; snap.forEach(d => { realms[d.id] = { id: d.id, ...d.data() }; }); cb(realms);
}, onErr);

// ---------- live presence: Realtime Database status/{uid} ----------
// { state: 'online' | 'offline', activity: 'available' | 'battle' | 'negotiating' | 'away', world, at }.
// onDisconnect marks the player offline the moment the connection drops, so others see it at once.
// Without a Realtime Database (databaseURL missing or the database not created) these calls do nothing and the
// game keeps using the Firestore heartbeat (touchRealm).
let rt = null, pres = null;
async function rtdb() {
  if (!firebaseConfig.databaseURL) throw new Error('no-database');
  if (!rt) {
    const D = await import(`${SDK}/firebase-database.js`);
    const db = D.getDatabase(fb.app, firebaseConfig.databaseURL);
    if (fb.emu) D.connectDatabaseEmulator(db, '127.0.0.1', 9000);
    rt = { D, db };
  }
  return rt;
}
export async function startPresence(world = '') {
  if (!uid()) return false;
  try {
    const { D, db } = await rtdb();
    stopPresence();
    const me = D.ref(db, `status/${uid()}`), state = { activity: document.visibilityState === 'hidden' ? 'away' : 'available', world };
    const body = st => ({ state: st, activity: state.activity, world: state.world || '', at: D.serverTimestamp() });
    const off = D.onValue(D.ref(db, '.info/connected'), async s => {
      if (s.val() !== true) return;
      try { await D.onDisconnect(me).set(body('offline')); await D.set(me, body('online')); } catch { /* rules or no database */ }
    });
    pres = { D, me, state, body, off };
    return true;
  } catch { return false; }
}
export function setPresence(patch) {
  if (!pres) return;
  Object.assign(pres.state, patch);
  pres.D.set(pres.me, pres.body('online')).catch(() => {});
}
export function stopPresence(offline = false) {
  if (!pres) return;
  pres.off();
  if (offline) pres.D.set(pres.me, pres.body('offline')).catch(() => {});
  pres = null;
}
// cb({ uid: status }) on every change; cb(null) if live presence is not available.
export async function watchPresence(cb) {
  try {
    const { D, db } = await rtdb();
    return D.onValue(D.ref(db, 'status'), s => cb(s.val() || {}), () => cb(null));
  } catch { cb(null); return () => {}; }
}
