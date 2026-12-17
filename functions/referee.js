// New Chess Order — the referee's judgement. Pure logic: no Firebase, no network, so it can be tested with `node test.js`.
// It uses the same rules engine as the game (engine.js, copied from public/ on every deploy).
import { ChessGame, legalMoves, canMate, other } from './engine.js';

export const toUci = m => 'abcdefgh'[m.from & 7] + ((m.from >> 3) + 1) + 'abcdefgh'[m.to & 7] + ((m.to >> 3) + 1) + (m.promo || '');
export const moverOf = i => (i % 2 === 0 ? 'w' : 'b');
export const sideOf = (g, uid) => (uid && g.white === uid ? 'w' : uid && g.black === uid ? 'b' : null);

// Replays the stored moves from the start. illegalAt is the index of the first illegal move, or -1.
export function replay(moves = []) {
  const game = new ChessGame();
  for (let i = 0; i < moves.length; i++) {
    const m = legalMoves(game.st).find(x => toUci(x) === moves[i]);
    if (!m) return { game, illegalAt: i };
    game.play(m);
  }
  return { game, illegalAt: -1 };
}

// What the game document should say. `reporter` is the side ('w' or 'b') of the player who made the last write, if known.
// Returns {result, reason}, or null for an active game that may continue.
export function judge(g, reporter = null) {
  const moves = g.moves || [];
  const { game, illegalAt } = replay(moves);

  // An illegal move loses the game for the player who sent it. (The browsers alone could only stop such a game
  // without a result, which let a losing player escape by sending a bad move.)
  if (illegalAt >= 0) return { result: other(moverOf(illegalAt)), reason: 'illegal move' };

  if (g.status !== 'over') {
    // Checkmate, stalemate and a dead position end the game automatically (Laws 5.1a, 5.2a, 5.2b),
    // even if the browser failed to say so.
    const s = game.status();
    return s ? { result: s.result, reason: s.reason } : null;
  }

  const claimed = { result: g.result, reason: g.reason };
  const lastMover = moves.length ? moverOf(moves.length - 1) : null;
  // A false ending loses for the player who declared it, when we know who that was.
  const falseClaim = side => (side ? { result: other(side), reason: 'false claim' } : claimed);

  switch (g.reason) {
    case 'checkmate':
    case 'stalemate':
    case 'dead position': {
      const s = game.status();
      if (s && s.reason === g.reason) return { result: s.result, reason: s.reason };
      return falseClaim(reporter || lastMover); // these are declared together with the move that made them
    }
    case 'threefold repetition':
    case 'the fifty-move rule': {
      const ok = g.reason === 'threefold repetition'
        ? game.reps(game.keys[game.keys.length - 1]) >= 3
        : game.st.h >= 100;
      return ok ? { result: 'draw', reason: g.reason } : falseClaim(reporter);
    }
    case 'time': {
      // The security rules already confirmed the flag fell, using the server's clock.
      // Law 6.9: it is a draw if the opponent could not checkmate by any series of legal moves.
      const winner = other(g.turn);
      return { result: canMate(game.st.b, winner) ? winner : 'draw', reason: 'time' };
    }
    case 'illegal move':
      // A report of an illegal move when every move was legal: the reporter loses.
      return reporter ? { result: other(reporter), reason: 'false illegal-move report' } : claimed;
    default:
      // Resignation, agreement, aborted, and the referee's own verdicts: the security rules already check these.
      return claimed;
  }
}

// The result for a game whose flag has fallen, used by the clean-up sweep.
export function flagVerdict(g) {
  const { game, illegalAt } = replay(g.moves || []);
  if (illegalAt >= 0) return { result: other(moverOf(illegalAt)), reason: 'illegal move' };
  const winner = other(g.turn);
  return { result: canMate(game.st.b, winner) ? winner : 'draw', reason: 'time' };
}

// Has the side to move run out of time, by the server's clock? `now` in milliseconds.
export function flagged(g, now, graceMs = 15000) {
  const at = g.lastMoveAt?.toMillis?.() ?? (typeof g.lastMoveAt === 'number' ? g.lastMoveAt : null);
  if (g.status !== 'active' || at == null) return false;
  return now > at + (g.clocks?.[g.turn] ?? 0) + graceMs;
}

// Rating change for one side (Elo, K = 32), from the ratings both players had when the game began.
// Must match ratingDelta() in public/online.js.
export function ratingDelta(g, side, result) {
  const o = side === 'w' ? 'b' : 'w';
  const score = result === 'draw' ? 0.5 : result === side ? 1 : 0;
  const expected = 1 / (1 + Math.pow(10, ((g.ratings?.[o] || 1200) - (g.ratings?.[side] || 1200)) / 400));
  return Math.max(-32, Math.min(32, Math.round(32 * (score - expected))));
}

// 'win' | 'loss' | 'draw' for one side, or null when the game counts for nothing (void).
export function outcomeOf(result, side) {
  if (!['w', 'b', 'draw'].includes(result)) return null;
  return result === 'draw' ? 'draw' : result === side ? 'win' : 'loss';
}
