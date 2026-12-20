// New Chess Order — server code (Cloud Functions for Firebase, 2nd gen).
//
//  referee  runs after every change to an online game (games/{code}). It replays the moves with the game's own
//           rules engine, ends a game when an illegal move is played, corrects a false ending, and then records
//           the result and the rating change for both players, once, on the server.
//  sweep    runs every 10 minutes. It ends abandoned games whose clock has run out, expires challenges nobody
//           answered within 15 minutes, and deletes games that nobody joined within two days.
//  joinRealm  called by a signed-in player to take their place in the online realm (realmForts): the first call
//           creates the realm's computer forts, and each player gets one new home fort in their homeland.
//
// The security rules (firestore.rules) still check turns, clocks and who may end a game. The server's writes
// are not limited by those rules, so every write here is careful to change only what it must.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentUpdatedWithAuthContext } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { judge, flagged, flagVerdict, ratingDelta, outcomeOf, sideOf } from './referee.js';
import { seedForts, planJoin } from './realm.js';

initializeApp();
const db = getFirestore();

// Must match the location of your Cloud Firestore database: Firebase console → Firestore Database → the
// "Location" shown on the Databases tab. "nam5" (United States) → us-central1, "eur3" (Europe) → europe-west1.
const REGION = 'me-central1';
setGlobalOptions({ region: REGION, maxInstances: 5 });

const WAITING_MAX_MS = 2 * 24 * 60 * 60 * 1000;
const CHALLENGE_MAX_MS = 15 * 60 * 1000; // must match CHALLENGE_MINUTES in public/online.js

export const referee = onDocumentUpdatedWithAuthContext('games/{code}', async event => {
  const before = event.data?.before?.data(), after = event.data?.after?.data();
  if (!before || !after) return;
  const code = event.params.code;
  const movesGrew = (after.moves?.length || 0) > (before.moves?.length || 0);
  const ended = after.status === 'over'
    && (before.status !== 'over' || before.result !== after.result || before.reason !== after.reason);
  if (!movesGrew && !ended) return; // draw offers, joining, the referee's own notes

  // Who made this change: only a signed-in player counts. The server's own writes have no reporter.
  const reporter = event.authType === 'app_user' ? sideOf(after, event.authId) : null;
  const verdict = judge(after, reporter);
  const ref = db.doc(`games/${code}`);
  const sameAsStored = verdict && verdict.result === after.result && verdict.reason === after.reason;

  if (verdict && !(after.status === 'over' && sameAsStored)) {
    // End or correct the game. The write is refused if the game changed again meanwhile;
    // the trigger for that newer change will judge it instead.
    try {
      await ref.update({
        status: 'over', result: verdict.result, reason: verdict.reason, drawOffer: '',
        referee: { at: FieldValue.serverTimestamp(), from: after.status === 'over' ? `${after.result} by ${after.reason}` : 'active' },
      }, { lastUpdateTime: event.data.after.updateTime });
      logger.info('referee changed the result', { code, was: `${after.status}/${after.result}/${after.reason}`, now: verdict });
    } catch (e) {
      logger.warn('referee update skipped: the game changed meanwhile', { code, error: String(e?.message || e) });
    }
    return; // this update fires the referee again, which then records the ratings
  }
  if (after.status === 'over') await recordResults(code, after);
});

// Records the result on both players' profiles exactly once, and fixes it if a browser recorded a wrong one.
// The browsers may still try to record it themselves (public/online.js applyResult); whichever comes first wins,
// and the security rules stop the other from counting it twice.
async function recordResults(code, g) {
  for (const side of ['w', 'b']) {
    const uid = side === 'w' ? g.white : g.black;
    if (!uid) continue;
    const pRef = db.doc(`players/${uid}`), rRef = db.doc(`players/${uid}/results/${code}`);
    const want = outcomeOf(g.result, side);
    const delta = want ? ratingDelta(g, side, g.result) : 0;
    try {
      await db.runTransaction(async tx => {
        const [p, r] = await Promise.all([tx.get(pRef), tx.get(rRef)]);
        if (!p.exists) return;
        const old = r.exists ? r.data() : null;
        if (old && want && old.outcome === want && old.delta === delta) return; // already right
        if (!old && !want) return; // void game, nothing recorded
        const t = { rating: p.get('rating') ?? 1200, games: p.get('games') ?? 0, wins: p.get('wins') ?? 0, losses: p.get('losses') ?? 0, draws: p.get('draws') ?? 0 };
        const bump = (outcome, n) => { if (outcome === 'win') t.wins += n; else if (outcome === 'loss') t.losses += n; else if (outcome === 'draw') t.draws += n; };
        if (old) { t.rating -= old.delta || 0; t.games -= 1; bump(old.outcome, -1); } // undo a wrong record
        if (want) {
          t.rating += delta; t.games += 1; bump(want, 1);
          tx.set(rRef, { outcome: want, delta, opponent: g.names?.[side === 'w' ? 'b' : 'w'] || '', at: FieldValue.serverTimestamp() });
          tx.update(pRef, { ...t, lastGame: code });
        } else {
          tx.delete(rRef);
          tx.update(pRef, t);
        }
      });
    } catch (e) {
      logger.error('could not record a result', { code, side, error: String(e?.message || e) });
    }
  }
}

export const sweep = onSchedule({ schedule: 'every 10 minutes', timeZone: 'Etc/UTC' }, async () => {
  const now = Date.now();
  // Abandoned games: the side to move ran out of time and nobody recorded it.
  const active = await db.collection('games').where('status', '==', 'active').get();
  for (const d of active.docs) {
    const g = d.data();
    if (!flagged(g, now)) continue;
    const v = flagVerdict(g);
    try {
      await d.ref.update({ status: 'over', result: v.result, reason: v.reason, drawOffer: '' }, { lastUpdateTime: d.updateTime });
      logger.info('sweep ended a game on time', { code: d.id, verdict: v });
    } catch { /* a player moved or ended it meanwhile */ }
  }
  // Challenges nobody answered: mark them expired and remove the game that was waiting for them.
  const pending = await db.collection('challenges').where('status', '==', 'pending').get();
  for (const d of pending.docs) {
    const created = d.get('createdAt')?.toMillis?.() ?? 0;
    if (!created || now - created <= CHALLENGE_MAX_MS) continue;
    try {
      await d.ref.update({ status: 'expired', updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: d.updateTime });
      const g = db.doc(`games/${d.get('code')}`), gs = await g.get();
      if (gs.exists && gs.get('status') === 'waiting') await g.delete({ lastUpdateTime: gs.updateTime });
    } catch { /* answered or joined meanwhile */ }
  }
  // Games nobody joined.
  const waiting = await db.collection('games').where('status', '==', 'waiting').get();
  for (const d of waiting.docs) {
    const created = d.get('createdAt')?.toMillis?.() ?? 0;
    if (created && now - created > WAITING_MAX_MS) {
      try { await d.ref.delete({ lastUpdateTime: d.updateTime }); } catch { /* joined meanwhile */ }
    }
  }
});

// ---------------- the online realm ----------------
// realmForts/{id} holds every fort of the shared map and realmMeta/world its counters. Browsers may only read them
// (firestore.rules); every change is made here, in one transaction, so two players joining at once cannot collide.
export const joinRealm = onCall(async request => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in to join the online realm.');
  const metaRef = db.doc('realmMeta/world'), realmRef = db.doc(`realms/${uid}`), fortsCol = db.collection('realmForts');
  return db.runTransaction(async tx => {
    const [meta, realm, fortSnap] = await Promise.all([tx.get(metaRef), tx.get(realmRef), tx.get(fortsCol)]);
    if (!realm.exists) throw new HttpsError('failed-precondition', 'Create your profile and choose a homeland first.');
    let forts = {};
    if (!meta.exists) { forts = seedForts(); for (const f of Object.values(forts)) tx.set(fortsCol.doc(f.id), f); }
    else for (const d of fortSnap.docs) forts[d.id] = d.data();
    const mine = Object.values(forts).find(f => f.owner === uid);
    if (mine) return { fortId: mine.id, joined: false };
    let plan;
    try { plan = planJoin({ forts, meta: meta.exists ? meta.data() : {} }, { uid, homeland: realm.get('homeland') }); }
    catch (e) {
      if (e.message === 'region-full') throw new HttpsError('resource-exhausted', 'Your homeland has no free ground left in the realm.');
      throw e;
    }
    for (const [id, f] of Object.entries(plan.forts)) tx.set(fortsCol.doc(id), f);
    tx.set(metaRef, { ...plan.meta, updatedAt: FieldValue.serverTimestamp() });
    tx.set(db.collection('realmEvents').doc(), {
      type: 'joined', uid, fort: plan.fortId, text: `${realm.get('name')} raised a banner over ${plan.forts[plan.fortId].name}.`,
      at: FieldValue.serverTimestamp(),
    });
    logger.info('a player joined the realm', { uid, fort: plan.fortId });
    return { fortId: plan.fortId, joined: true };
  });
});
