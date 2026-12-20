// New Chess Order — persistent multiplayer worlds: the Firebase side (callable functions, the daily update, battle
// results and the guards' moves). The rules themselves are pure, in world.js.
//
// Data (all written only here; browsers may only read, see firestore.rules):
//   worlds/{w}                      layout ('full'), name, seq, open, members, day (server day number), startDay, createdAt
//                                   (id 'world-<n>', 30 forts of all three regions; earlier kinds of world, 'w1'… and
//                                   '<region>-<n>', have no layout and are retired)
//   worlds/{w}/forts/{fortId}       name, region, x, z, capital, neighbors, owner (uid | 'guard'), lock (challenge id), retry {uid: ms}
//   worlds/{w}/members/{uid}        name, color, emblem, rating, homeland, gold, forts, landless, joinedAt
//   worlds/{w}/challenges/{id}      attacker, defender, target, from, status, offer, proposedTime, scheduledFor, game, history, outcome
//   worlds/{w}/negotiations/{id}    from, to, kind ('truce' | 'alliance'), days, awaiting, status, history
//   worlds/{w}/truces/{pair}        a, b, until        worlds/{w}/alliances/{pair}  a, b, since
//   worlds/{w}/events/{id}          type, text, at, uids
//   players/{uid}.world             the world the player belongs to
//   games/{code}                    world battles are ordinary online games plus world, challenge, attacker, defender, target, from
//                                   (and guard: true for a battle against the guards, whose moves the server plays)
import './options.js'; // first: the functions' region (see options.js)
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { logger } from 'firebase-functions';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { ChessGame, search, other } from './engine.js';
import { replay, toUci } from './referee.js';
import * as W from './world.js';

const db = () => getFirestore();
const now = () => Date.now();
const ONLINE_MS = 150000; // same as public/main.js
const OPEN_STATUSES = ['pending', 'negotiating', 'accepted', 'playing'];
const fail = (code, msg) => { throw new HttpsError(code, msg); };
const signedIn = req => req.auth?.uid || fail('unauthenticated', 'Sign in first.');
const wref = id => db().doc(`worlds/${id}`);
const col = (w, name) => db().collection(`worlds/${w}/${name}`);
const event = (tx, w, type, text, uids = []) => tx.set(col(w, 'events').doc(), { type, text, uids, at: FieldValue.serverTimestamp() });

// ---------------- presence ----------------
// The Realtime Database holds live presence (status/{uid}: state, activity, world, at), kept true by onDisconnect.
// Without it, the Firestore heartbeat realms/{uid}.lastSeen is used.
export async function isOnline(uid) {
  if (!uid || uid === W.GUARD) return true;
  try {
    const s = (await getDatabase().ref(`status/${uid}`).get()).val();
    if (s) return s.state === 'online';
  } catch { /* no Realtime Database: fall back */ }
  const r = await db().doc(`realms/${uid}`).get();
  return (r.get('lastSeen')?.toMillis?.() || 0) > now() - ONLINE_MS;
}

async function profileOf(uid) {
  const [p, r] = await Promise.all([db().doc(`players/${uid}`).get(), db().doc(`realms/${uid}`).get()]);
  if (!r.exists || !p.exists) fail('failed-precondition', 'Create your profile and choose a homeland first.');
  return {
    name: p.get('name') || r.get('name') || 'Player', color: p.get('color') || r.get('color') || '#888888',
    emblem: p.get('emblem') || r.get('emblem') || 'tower', rating: p.get('rating') ?? 1200, homeland: r.get('homeland') || 'mountains',
  };
}

const allForts = async (tx, w) => { const s = await tx.get(col(w, 'forts')); const f = {}; s.forEach(d => { f[d.id] = d.data(); }); return f; };

// ---------------- joining ----------------
// Puts the player in a world: the one they already belong to, else the first with room, else a new one. A player
// still in a retired kind of world (no layout) is moved out of it first.
export const joinWorld = onCall(async req => { const uid = signedIn(req); return join(uid, await profileOf(uid)); });
async function join(uid, prof) {
  const pRef = db().doc(`players/${uid}`), cur = (await pRef.get()).get('world');
  if (cur && (await col(cur, 'members').doc(uid).get()).exists) {
    const w = await wref(cur).get();
    if (w.get('layout') === W.LAYOUT) return { worldId: cur, joined: false };
    await leave(uid, prof, cur);
  }
  const open = await db().collection('worlds').where('layout', '==', W.LAYOUT).where('open', '==', true).get();
  for (const d of open.docs.sort((a, b) => a.get('seq') - b.get('seq'))) {
    const fortId = await db().runTransaction(tx => takeFort(tx, d.id, uid, prof, true));
    if (fortId) return { worldId: d.id, fortId, joined: true };
  }
  // Every world is full: open a new one. The counter makes two players opening worlds at once get different ones.
  const worldId = await db().runTransaction(async tx => {
    const cRef = db().doc('worldMeta/counter'), c = await tx.get(cRef), seq = (c.get(W.LAYOUT) || 0) + 1, id = W.worldId(seq);
    tx.set(cRef, { [W.LAYOUT]: seq }, { merge: true });
    tx.set(wref(id), { layout: W.LAYOUT, name: W.worldName(seq), seq, open: true, members: 0, day: W.dayNumber(), startDay: W.dayNumber(), createdAt: FieldValue.serverTimestamp() });
    for (const f of Object.values(W.newWorldForts())) tx.set(col(id, 'forts').doc(f.id), f);
    return id;
  });
  const fortId = await db().runTransaction(tx => takeFort(tx, worldId, uid, prof, true));
  if (!fortId) fail('aborted', 'The new world filled up at once. Try again.');
  return { worldId, fortId, joined: true };
}

// Takes the player out of world w (moving to another world): their forts go back to the guards, except one still
// locked in an open challenge, which stays theirs until that challenge ends. Account, rating and history stay.
async function leave(uid, prof, w) {
  await db().runTransaction(async tx => {
    const [world, forts, mem] = await Promise.all([tx.get(wref(w)), allForts(tx, w), tx.get(col(w, 'members').doc(uid))]);
    for (const f of W.fortsOf(forts, uid)) if (!f.lock) { f.owner = W.GUARD; tx.update(col(w, 'forts').doc(f.id), { owner: W.GUARD }); }
    // A retired kind of world takes nobody new; a current world with a fort freed has room again.
    if (world.exists) tx.update(wref(w), { members: FieldValue.increment(mem.exists ? -1 : 0), open: world.get('layout') === W.LAYOUT && W.hasRoom(forts) });
    if (mem.exists) tx.delete(mem.ref);
    tx.update(db().doc(`players/${uid}`), { world: FieldValue.delete() });
    event(tx, w, 'left', `${prof.name} left this world.`, [uid]);
  });
}

// Gives the player a free neutral fort in world w (a new member, or a landless one coming back). Returns the fort
// id, or null when the world has no room.
async function takeFort(tx, w, uid, prof, isNew) {
  const [world, forts, mem] = await Promise.all([tx.get(wref(w)), allForts(tx, w), tx.get(col(w, 'members').doc(uid))]);
  if (!world.exists) return null;
  if (isNew && mem.exists && W.fortsOf(forts, uid).length) return W.fortsOf(forts, uid)[0].id;
  if (!W.hasRoom(forts)) { if (world.get('open')) tx.update(wref(w), { open: false }); return null; }
  const id = W.pickStartFort(forts, prof.homeland);
  forts[id].owner = uid;
  tx.update(col(w, 'forts').doc(id), { owner: uid });
  const base = { name: prof.name, color: prof.color, emblem: prof.emblem, rating: prof.rating, homeland: prof.homeland, forts: 1, landless: false };
  if (mem.exists) tx.update(mem.ref, base);
  else tx.set(mem.ref, { ...base, uid, gold: W.RULES.startGold, joinedAt: FieldValue.serverTimestamp() });
  tx.update(wref(w), { members: FieldValue.increment(mem.exists ? 0 : 1), open: W.hasRoom(forts) });
  tx.update(db().doc(`players/${uid}`), { world: w });
  event(tx, w, isNew && !mem.exists ? 'joined' : 'returned', `${prof.name} raised a banner over ${forts[id].name}.`, [uid]);
  return id;
}

// A player who lost their last fort takes a free fort in their world, or moves to a world with room.
export const recoverPlayer = onCall(async req => {
  const uid = signedIn(req), prof = await profileOf(uid);
  const cur = (await db().doc(`players/${uid}`).get()).get('world');
  // A player in a retired kind of world is moved to a current one.
  if (cur && (await wref(cur).get()).get('layout') !== W.LAYOUT) return join(uid, prof);
  if (cur) {
    const forts = {}; (await col(cur, 'forts').get()).forEach(d => { forts[d.id] = d.data(); });
    if (W.fortsOf(forts, uid).length) return { worldId: cur, joined: false };
    const id = await db().runTransaction(tx => takeFort(tx, cur, uid, prof, false));
    if (id) return { worldId: cur, fortId: id, joined: true };
    // No free fort here: leave this world (the account, rating and history stay) and join another.
    await leave(uid, prof, cur);
  }
  return join(uid, prof);
});

// ---------------- challenges ----------------
async function treaties(tx, w, a, b) {
  const pair = W.pairId(a, b);
  const [t, al] = await Promise.all([tx.get(col(w, 'truces').doc(pair)), tx.get(col(w, 'alliances').doc(pair))]);
  return { truces: t.exists ? { [pair]: t.data() } : {}, alliances: al.exists ? { [pair]: al.data() } : {} };
}

export const createChallenge = onCall(async req => {
  const uid = signedIn(req), { worldId: w, target, from } = req.data || {};
  if (!w || !target || !from) fail('invalid-argument', 'Choose a fort to attack and a fort to attack from.');
  const prof = await profileOf(uid);
  return db().runTransaction(async tx => {
    const [tS, fS, mS] = await Promise.all([tx.get(col(w, 'forts').doc(target)), tx.get(col(w, 'forts').doc(from)), tx.get(col(w, 'members').doc(uid))]);
    if (!mS.exists) fail('failed-precondition', 'You are not in this world.');
    if (!tS.exists || !fS.exists) fail('not-found', 'There is no such fort.');
    const forts = { [target]: tS.data(), [from]: fS.data() }, defender = tS.get('owner');
    const tr = defender === W.GUARD ? {} : await treaties(tx, w, uid, defender);
    const problem = W.challengeProblem({ forts, attacker: uid, target, from, ...tr, now: now() });
    if (problem) fail('failed-precondition', problem);
    const dS = defender === W.GUARD ? null : await tx.get(col(w, 'members').doc(defender));
    const ref = col(w, 'challenges').doc();
    const ch = {
      id: ref.id, world: w, attacker: uid, defender, target, from, targetName: tS.get('name'), fromName: fS.get('name'),
      names: { [uid]: prof.name, [defender]: dS?.get('name') || `Guards of ${tS.get('name')}` },
      status: 'pending', offer: null, proposedTime: null, scheduledFor: null, game: null, outcome: null,
      history: [{ by: uid, kind: 'challenge', at: now() }], createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    };
    tx.update(tS.ref, { lock: ref.id }); tx.update(fS.ref, { lock: ref.id });
    if (defender === W.GUARD) {
      ch.status = 'playing'; ch.game = createGame(tx, ch, { [uid]: prof }, tS.get('region'));
      event(tx, w, 'battle', `${prof.name} attacks the guards of ${tS.get('name')} from ${fS.get('name')}.`, [uid]);
    } else event(tx, w, 'challenge', `${prof.name} challenges ${ch.names[defender]} for ${tS.get('name')}.`, [uid, defender]);
    tx.set(ref, ch);
    return { challengeId: ref.id, game: ch.game };
  });
});

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

// Creates the battle's online game, shaped like the games browsers create (public/online.js), plus the world's
// fields. Colours are random. The clock starts at once: both players are known to be present.
function createGame(tx, ch, profiles, theme) {
  const code = newCode(), ms = W.RULES.clockMinutes * 60000;
  const atkWhite = Math.random() < 0.5, seat = { w: atkWhite ? ch.attacker : ch.defender, b: atkWhite ? ch.defender : ch.attacker };
  const guard = { name: ch.names[W.GUARD] || 'Guards', color: '#8a8f96', emblem: 'tower', rating: W.RULES.guardRating };
  const p = s => (seat[s] === W.GUARD ? guard : profiles[seat[s]]);
  tx.create(db().doc(`games/${code}`), {
    code, createdBy: ch.attacker, createdAt: FieldValue.serverTimestamp(), status: 'active',
    players: [ch.attacker, ch.defender].filter(x => x !== W.GUARD), white: seat.w, black: seat.b,
    names: { w: p('w').name, b: p('b').name }, colors: { w: p('w').color, b: p('b').color },
    emblems: { w: p('w').emblem, b: p('b').emblem }, ratings: { w: p('w').rating, b: p('b').rating },
    clockMs: ms, clocks: { w: ms, b: ms }, moves: [], turn: 'w', lastMoveAt: FieldValue.serverTimestamp(),
    drawOffer: '', offerPlies: [], result: '', reason: '', theme: theme || 'mountains',
    world: ch.world, challenge: ch.id, attacker: ch.attacker, defender: ch.defender, target: ch.target, from: ch.from,
    guard: ch.defender === W.GUARD,
  });
  return code;
}

// The defender's and attacker's answers. action: accept | decline | cancel | offer | acceptOffer | rejectOffer |
// proposeTime | acceptTime | start. While the battle is being played only offer, acceptOffer and rejectOffer are
// allowed: an accepted tribute or truce ends the game at once ('void', reason 'settled') and no fort changes hands.
export const respondToChallenge = onCall(async req => {
  const uid = signedIn(req), { worldId: w, challengeId, action, offer, at } = req.data || {};
  if (!w || !challengeId || !action) fail('invalid-argument', 'Missing challenge or action.');
  // Presence lives outside Firestore, so it is read before the transaction.
  const cS0 = await col(w, 'challenges').doc(challengeId).get();
  if (!cS0.exists) fail('not-found', 'That challenge no longer exists.');
  const other_ = cS0.get('attacker') === uid ? cS0.get('defender') : cS0.get('attacker');
  const bothOnline = (await isOnline(uid)) && (await isOnline(other_));
  if (cS0.get('defender') === W.GUARD) fail('failed-precondition', 'A battle against the guards starts at once.');
  const profiles = { [cS0.get('attacker')]: await profileOf(cS0.get('attacker')), [cS0.get('defender')]: await profileOf(cS0.get('defender')) };

  return db().runTransaction(async tx => {
    const cRef = col(w, 'challenges').doc(challengeId), cS = await tx.get(cRef), ch = cS.data();
    const role = ch.attacker === uid ? 'attacker' : ch.defender === uid ? 'defender' : fail('permission-denied', 'This is not your challenge.');
    const playing = ch.status === 'playing';
    if (!OPEN_STATUSES.includes(ch.status)) fail('failed-precondition', `This challenge is already ${ch.status}.`);
    if (playing && !['offer', 'acceptOffer', 'rejectOffer'].includes(action)) fail('failed-precondition', 'The battle has already started.');
    const [tS, fS, aS, dS, gS] = await Promise.all([tx.get(col(w, 'forts').doc(ch.target)), tx.get(col(w, 'forts').doc(ch.from)),
      tx.get(col(w, 'members').doc(ch.attacker)), tx.get(col(w, 'members').doc(ch.defender)),
      playing && ch.game ? tx.get(db().doc(`games/${ch.game}`)) : Promise.resolve(null)]);
    if (playing && gS?.get('status') !== 'active') fail('failed-precondition', 'The battle is already over.');
    const hist = (kind, extra = {}) => [...(ch.history || []), { by: uid, kind, at: now(), ...extra }].slice(-30);
    const upd = { updatedAt: FieldValue.serverTimestamp() };
    const close = (status, text) => {
      Object.assign(upd, { status, offer: null });
      // A deal made during the battle ends the game with no result: ratings and forts stay as they are.
      if (playing && status === 'settled') tx.update(gS.ref, { status: 'over', result: 'void', reason: 'settled', drawOffer: '', settlement: text || '' });
      if (tS.get('lock') === ch.id) tx.update(tS.ref, { lock: null });
      if (fS.get('lock') === ch.id) tx.update(fS.ref, { lock: null });
      if (text) event(tx, w, status, text, [ch.attacker, ch.defender]);
    };
    const start = () => {
      if (!bothOnline) fail('failed-precondition', 'Both players must be online to start the battle.');
      Object.assign(upd, { status: 'playing', offer: null, game: createGame(tx, ch, profiles, tS.get('region')) });
      event(tx, w, 'battle', `${ch.names[ch.attacker]} and ${ch.names[ch.defender]} battle for ${ch.targetName}.`, [ch.attacker, ch.defender]);
    };
    const who = ch.names[uid];

    switch (action) {
      case 'accept':
        if (role !== 'defender') fail('permission-denied', 'Only the defender can accept.');
        upd.history = hist('accept');
        if (bothOnline) start(); else Object.assign(upd, { status: 'accepted', offer: null });
        break;
      case 'decline':
        if (role !== 'defender') fail('permission-denied', 'Only the defender can decline.');
        upd.history = hist('decline'); close('declined', `${who} refused the challenge for ${ch.targetName}. Nothing changes.`);
        break;
      case 'cancel':
        if (role !== 'attacker') fail('permission-denied', 'Only the attacker can call it off.');
        upd.history = hist('cancel'); close('cancelled', `${who} called off the attack on ${ch.targetName}.`);
        break;
      case 'offer': {
        const o = { kind: offer?.kind, gold: offer?.gold, days: offer?.days };
        const problem = W.offerProblem(o, dS.get('gold') || 0);
        if (problem) fail('invalid-argument', problem);
        const clean = o.kind === 'tribute' ? { kind: 'tribute', gold: o.gold } : { kind: 'truce', days: o.days };
        Object.assign(upd, { status: playing ? 'playing' : 'negotiating', offer: { ...clean, by: uid }, history: hist('offer', clean) });
        break;
      }
      case 'acceptOffer': case 'rejectOffer': {
        const o = ch.offer;
        if (!o || o.by === uid) fail('failed-precondition', 'There is no offer for you to answer.');
        if (action === 'rejectOffer') { Object.assign(upd, { status: playing ? 'playing' : 'pending', offer: null, history: hist('rejectOffer') }); break; }
        upd.history = hist('acceptOffer', { kind: o.kind });
        if (o.kind === 'tribute') {
          if ((dS.get('gold') || 0) < o.gold) fail('failed-precondition', 'The defender no longer has that much gold.');
          tx.update(dS.ref, { gold: FieldValue.increment(-o.gold) }); tx.update(aS.ref, { gold: FieldValue.increment(o.gold) });
          close('settled', `${ch.names[ch.defender]} paid ${ch.names[ch.attacker]} ${o.gold} gold to keep ${ch.targetName}.`);
        } else {
          const pair = W.pairId(ch.attacker, ch.defender);
          tx.set(col(w, 'truces').doc(pair), { a: ch.attacker, b: ch.defender, until: now() + o.days * 86400000, createdAt: FieldValue.serverTimestamp() });
          close('settled', `${ch.names[ch.attacker]} and ${ch.names[ch.defender]} agreed a truce for ${o.days} ${o.days === 1 ? 'day' : 'days'}.`);
        }
        break;
      }
      case 'proposeTime': {
        const t = Number(at);
        if (!(t > now() + 60000 && t < now() + 7 * 86400000)) fail('invalid-argument', 'Choose a time within the next 7 days.');
        Object.assign(upd, { proposedTime: { by: uid, at: t }, history: hist('proposeTime', { time: t }) });
        if (ch.status === 'pending' && role === 'defender') upd.status = 'accepted';
        break;
      }
      case 'acceptTime':
        if (!ch.proposedTime || ch.proposedTime.by === uid) fail('failed-precondition', 'There is no time for you to accept.');
        Object.assign(upd, { status: 'accepted', scheduledFor: ch.proposedTime.at, proposedTime: null, history: hist('acceptTime') });
        break;
      case 'start':
        if (ch.status !== 'accepted') fail('failed-precondition', 'The defender has not accepted this battle yet.');
        upd.history = hist('start'); start();
        break;
      default: fail('invalid-argument', 'Unknown action.');
    }
    tx.update(cRef, upd);
    return { status: upd.status || ch.status, game: upd.game || null };
  });
});

// ---------------- truces and alliances ----------------
export const proposeTreaty = onCall(async req => {
  const uid = signedIn(req), { worldId: w, to, kind } = req.data || {}, days = Number(req.data?.days) || W.RULES.truceDays;
  if (!['truce', 'alliance'].includes(kind)) fail('invalid-argument', 'Propose a truce or an alliance.');
  if (!to || to === uid || to === W.GUARD) fail('invalid-argument', 'Choose another player.');
  if (kind === 'truce' && !(Number.isInteger(days) && days >= 1 && days <= W.RULES.maxTruceDays)) fail('invalid-argument', `A truce lasts 1 to ${W.RULES.maxTruceDays} days.`);
  const dupe = await col(w, 'negotiations').where('status', '==', 'pending').get();
  if (dupe.docs.some(d => d.get('kind') === kind && [d.get('from'), d.get('to')].sort().join() === [uid, to].sort().join())) fail('already-exists', 'There is already an open proposal between you.');
  return db().runTransaction(async tx => {
    const [a, b] = await Promise.all([tx.get(col(w, 'members').doc(uid)), tx.get(col(w, 'members').doc(to))]);
    if (!a.exists || !b.exists) fail('failed-precondition', 'Both players must be in this world.');
    const tr = await treaties(tx, w, uid, to);
    if (kind === 'alliance' && W.allied(tr.alliances, uid, to)) fail('failed-precondition', 'You are already allied.');
    const ref = col(w, 'negotiations').doc();
    tx.set(ref, { id: ref.id, from: uid, to, kind, days: kind === 'truce' ? days : null, awaiting: to, status: 'pending',
      names: { [uid]: a.get('name'), [to]: b.get('name') }, history: [{ by: uid, kind: 'propose', days: kind === 'truce' ? days : null, at: now() }],
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    return { negotiationId: ref.id };
  });
});

// action: accept | reject | counter (a truce of a different length) | withdraw
export const respondToNegotiation = onCall(async req => {
  const uid = signedIn(req), { worldId: w, negotiationId, action } = req.data || {}, days = Number(req.data?.days);
  return db().runTransaction(async tx => {
    const ref = col(w, 'negotiations').doc(negotiationId), s = await tx.get(ref), n = s.data();
    if (!s.exists || n.status !== 'pending') fail('failed-precondition', 'This proposal is no longer open.');
    if (![n.from, n.to].includes(uid)) fail('permission-denied', 'This is not your proposal.');
    const hist = (kind, extra = {}) => [...n.history, { by: uid, kind, at: now(), ...extra }].slice(-30);
    const pair = W.pairId(n.from, n.to), names = `${n.names[n.from]} and ${n.names[n.to]}`;
    const upd = { updatedAt: FieldValue.serverTimestamp() };
    if (action === 'withdraw') Object.assign(upd, { status: 'withdrawn', history: hist('withdraw') });
    else {
      if (n.awaiting !== uid) fail('failed-precondition', 'Waiting for the other player to answer.');
      if (action === 'reject') Object.assign(upd, { status: 'rejected', history: hist('reject') });
      else if (action === 'counter') {
        if (n.kind !== 'truce' || !(Number.isInteger(days) && days >= 1 && days <= W.RULES.maxTruceDays)) fail('invalid-argument', `A truce lasts 1 to ${W.RULES.maxTruceDays} days.`);
        Object.assign(upd, { days, awaiting: n.awaiting === n.to ? n.from : n.to, history: hist('counter', { days }) });
      } else if (action === 'accept') {
        Object.assign(upd, { status: 'accepted', history: hist('accept') });
        if (n.kind === 'truce') {
          tx.set(col(w, 'truces').doc(pair), { a: n.from, b: n.to, until: now() + n.days * 86400000, createdAt: FieldValue.serverTimestamp() });
          event(tx, w, 'truce', `${names} agreed a truce for ${n.days} ${n.days === 1 ? 'day' : 'days'}.`, [n.from, n.to]);
        } else {
          tx.set(col(w, 'alliances').doc(pair), { a: n.from, b: n.to, since: FieldValue.serverTimestamp() });
          event(tx, w, 'alliance', `${names} formed an alliance.`, [n.from, n.to]);
        }
      } else fail('invalid-argument', 'Unknown action.');
    }
    tx.update(ref, upd);
    return { status: upd.status || 'pending' };
  });
});

// Either ally may end an alliance at any time (as in single player, where breaking it by attacking is treason;
// here attacking an ally is refused, so it must be ended first).
export const endAlliance = onCall(async req => {
  const uid = signedIn(req), { worldId: w, with: them } = req.data || {};
  return db().runTransaction(async tx => {
    const ref = col(w, 'alliances').doc(W.pairId(uid, them)), s = await tx.get(ref);
    if (!s.exists) fail('not-found', 'You are not allied with that player.');
    const [a, b] = await Promise.all([tx.get(col(w, 'members').doc(uid)), tx.get(col(w, 'members').doc(them))]);
    tx.delete(ref);
    event(tx, w, 'alliance-end', `${a.get('name')} ended the alliance with ${b.get('name')}.`, [uid, them]);
    return { ok: true };
  });
});

// ---------------- battle results ----------------
// Called by the referee once a world battle's game is over and judged. Applies the result to the world exactly
// once: the challenge must still be 'playing' with this game, and it is marked 'done' in the same transaction.
export async function applyWorldBattle(code, g) {
  if (!g.world || !g.challenge) return;
  const w = g.world;
  try {
    await db().runTransaction(async tx => {
      const cRef = col(w, 'challenges').doc(g.challenge), cS = await tx.get(cRef);
      if (!cS.exists || cS.get('status') !== 'playing' || cS.get('game') !== code) return;
      const ch = cS.data(), forts = await allForts(tx, w), outcome = W.battleOutcome(g);
      const { patch, moved } = W.battleChanges(forts, ch, outcome, now());
      const memRefs = [ch.attacker, ch.defender].filter(u => u !== W.GUARD).map(u => col(w, 'members').doc(u));
      const mems = await Promise.all(memRefs.map(r => tx.get(r)));
      for (const [id, p] of Object.entries(patch)) {
        tx.update(col(w, 'forts').doc(id), p);
        if (p.owner) forts[id].owner = p.owner;
      }
      for (const m of mems) {
        if (!m.exists) continue;
        const n = W.fortsOf(forts, m.id).length;
        tx.update(m.ref, { forts: n, landless: n === 0 });
      }
      tx.update(wref(w), { open: W.hasRoom(forts) });
      tx.update(cRef, { status: 'done', outcome, moved: moved || null, updatedAt: FieldValue.serverTimestamp() });
      const A = ch.names[ch.attacker], D = ch.names[ch.defender];
      const text = moved
        ? (moved.to === ch.attacker ? `${A} captured ${forts[moved.fort].name} from ${D}.` : `${D} held ${ch.targetName} and took ${forts[moved.fort].name} from ${A}.`)
        : outcome === 'draw' ? `${A} and ${D} drew the battle for ${ch.targetName}. No fort changes hands.`
        : outcome === 'void' ? `The battle for ${ch.targetName} was called off.`
        : `${D} held ${ch.targetName} against ${A}.`;
      event(tx, w, 'result', text, [ch.attacker, ch.defender].filter(u => u !== W.GUARD));
    });
  } catch (e) { logger.error('could not apply a world battle', { code, error: String(e?.message || e) }); }
}

// ---------------- the guards ----------------
// In a battle against neutral guards the server plays the guards' side, so a browser can't play both sides.
const GUARD_STRENGTH = { depth: 2, timeMs: 700, noise: 60 };
export async function guardMove(code, g, updateTime) {
  if (!g.guard || g.status !== 'active') return;
  const side = g.white === W.GUARD ? 'w' : g.black === W.GUARD ? 'b' : null;
  if (!side || g.turn !== side) return;
  const { game, illegalAt } = replay(g.moves || []);
  if (illegalAt >= 0 || game.st.t !== side || game.status()) return; // the referee ends such games
  const { move } = search(game.st, { ...GUARD_STRENGTH, keys: game.keys });
  if (!move) return;
  game.play(move);
  const elapsed = now() - (g.lastMoveAt?.toMillis?.() || now()); // the guards' thinking time counts on their clock
  const end = game.status();
  const upd = {
    moves: [...g.moves, toUci(move)], turn: other(side), [`clocks.${side}`]: Math.max(0, Math.round(g.clocks[side] - Math.max(0, elapsed))),
    lastMoveAt: FieldValue.serverTimestamp(), drawOffer: '',
  };
  if (end) Object.assign(upd, { status: 'over', result: end.result, reason: end.reason });
  try { await db().doc(`games/${code}`).update(upd, { lastUpdateTime: updateTime }); }
  catch (e) { logger.warn('guard move skipped: the game changed meanwhile', { code, error: String(e?.message || e) }); }
}

// ---------------- the daily cycle ----------------
// Every 30 minutes: pays each world's income once per server day (00:00 UTC), ends expired truces and
// challenges nobody settled in time (nothing happens to the forts), and frees forts locked by a lost game.
export const dailyWorldUpdate = onSchedule({ schedule: 'every 30 minutes', timeZone: 'Etc/UTC' }, async () => {
  const today = W.dayNumber(), t = now();
  for (const wd of (await db().collection('worlds').get()).docs) {
    const w = wd.id;
    try {
      if ((wd.get('day') ?? today) < today) {
        await db().runTransaction(async tx => {
          const s = await tx.get(wd.ref);
          if ((s.get('day') ?? today) >= today) return;
          const forts = await allForts(tx, w), pay = W.dailyIncome(forts);
          const mems = await Promise.all(Object.keys(pay).map(u => tx.get(col(w, 'members').doc(u))));
          for (const m of mems) if (m.exists) tx.update(m.ref, { gold: FieldValue.increment(pay[m.id]) });
          tx.update(wd.ref, { day: today });
          event(tx, w, 'day', `Day ${today - (s.get('startDay') ?? today) + 1} begins. Every fort paid ${W.RULES.incomePerFort} gold to its lord.`);
        });
      }
      for (const d of (await col(w, 'truces').get()).docs) if ((d.get('until') || 0) <= t) await d.ref.delete();
      const open = await col(w, 'challenges').where('status', 'in', ['pending', 'negotiating', 'accepted']).get();
      for (const d of open.docs) {
        const c = d.data(), born = c.createdAt?.toMillis?.() || t;
        const deadline = Math.max(born + W.RULES.challengeHours * 3600000, (c.scheduledFor || 0) + 2 * 3600000);
        if (t < deadline) continue;
        await db().runTransaction(async tx => {
          const s = await tx.get(d.ref); if (!['pending', 'negotiating', 'accepted'].includes(s.get('status'))) return;
          const [tS, fS] = await Promise.all([tx.get(col(w, 'forts').doc(c.target)), tx.get(col(w, 'forts').doc(c.from))]);
          if (tS.get('lock') === d.id) tx.update(tS.ref, { lock: null });
          if (fS.get('lock') === d.id) tx.update(fS.ref, { lock: null });
          tx.update(d.ref, { status: 'expired', offer: null, updatedAt: FieldValue.serverTimestamp() });
          event(tx, w, 'expired', `The challenge for ${c.targetName} expired. Nothing changes.`, [c.attacker, c.defender]);
        });
      }
      // A battle whose game vanished (deleted or never written) must not lock its forts for ever.
      const playing = await col(w, 'challenges').where('status', '==', 'playing').get();
      for (const d of playing.docs) {
        const gS = await db().doc(`games/${d.get('game')}`).get();
        if (gS.exists && gS.get('status') === 'over') await applyWorldBattle(gS.id, gS.data());
        else if (!gS.exists) await applyWorldBattle(d.get('game'), { world: w, challenge: d.id, result: 'void', attacker: d.get('attacker') });
      }
    } catch (e) { logger.error('world update failed', { world: w, error: String(e?.message || e) }); }
  }
});
