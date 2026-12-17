// New Chess Order — standard chess rules engine and AI search.
// Squares: sq = rank*8 + file, rank 0 = rank 1 (white's side). Pieces: 'PNBRQK' white, 'pnbrqk' black, '' empty.
export const FILES = 'abcdefgh';
export const colorOf = p => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
export const sqName = s => FILES[s & 7] + ((s >> 3) + 1);
export const other = c => (c === 'w' ? 'b' : 'w');

const KN = [], KG = [], RAYS = [];
const DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]; // 0-3 diagonal, 4-7 straight
for (let s = 0; s < 64; s++) {
  const f = s & 7, r = s >> 3;
  const inb = (a, b) => a >= 0 && a < 8 && b >= 0 && b < 8;
  KN[s] = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].filter(([x, y]) => inb(f + x, r + y)).map(([x, y]) => (r + y) * 8 + f + x);
  KG[s] = DIRS.filter(([x, y]) => inb(f + x, r + y)).map(([x, y]) => (r + y) * 8 + f + x);
  RAYS[s] = DIRS.map(([x, y]) => { const o = []; let a = f + x, b = r + y; while (inb(a, b)) { o.push(b * 8 + a); a += x; b += y; } return o; });
}

export function startState() {
  return fromFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
}

export function fromFEN(fen) {
  const [pos, t, c, ep, h, n] = fen.trim().split(/\s+/);
  const b = new Array(64).fill('');
  pos.split('/').forEach((row, i) => {
    let f = 0; const r = 7 - i;
    for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { b[r * 8 + f] = ch; f++; } }
  });
  return {
    b, t: t || 'w',
    c: { K: c.includes('K'), Q: c.includes('Q'), k: c.includes('k'), q: c.includes('q') },
    ep: ep && ep !== '-' ? FILES.indexOf(ep[0]) + (+ep[1] - 1) * 8 : -1,
    h: +(h || 0), n: +(n || 1),
  };
}

export function toFEN(st) {
  let out = '';
  for (let r = 7; r >= 0; r--) {
    let e = 0;
    for (let f = 0; f < 8; f++) { const p = st.b[r * 8 + f]; if (!p) e++; else { if (e) out += e; e = 0; out += p; } }
    if (e) out += e; if (r) out += '/';
  }
  const c = (st.c.K ? 'K' : '') + (st.c.Q ? 'Q' : '') + (st.c.k ? 'k' : '') + (st.c.q ? 'q' : '') || '-';
  return `${out} ${st.t} ${c} ${st.ep >= 0 ? sqName(st.ep) : '-'} ${st.h} ${st.n}`;
}

// Position identity for repetition (Law 9.2): same side to move, same pieces on the same squares,
// same castling rights, and an en passant square only when an en passant capture is actually possible.
export const posKey = st => {
  const [pos, t, c] = toFEN(st).split(' ');
  const ep = st.ep >= 0 && legalMoves(st).some(m => m.flag === 'ep') ? sqName(st.ep) : '-';
  return `${pos} ${t} ${c} ${ep}`;
};

export function attacked(b, sq, by) {
  const f = sq & 7, r = sq >> 3;
  if (by === 'w') {
    if (r > 0 && ((f > 0 && b[sq - 9] === 'P') || (f < 7 && b[sq - 7] === 'P'))) return true;
  } else if (r < 7 && ((f > 0 && b[sq + 7] === 'p') || (f < 7 && b[sq + 9] === 'p'))) return true;
  const N = by === 'w' ? 'N' : 'n', K = by === 'w' ? 'K' : 'k', B = by === 'w' ? 'B' : 'b', R = by === 'w' ? 'R' : 'r', Q = by === 'w' ? 'Q' : 'q';
  for (const t of KN[sq]) if (b[t] === N) return true;
  for (const t of KG[sq]) if (b[t] === K) return true;
  const rays = RAYS[sq];
  for (let d = 0; d < 8; d++) {
    const ray = rays[d];
    for (let i = 0; i < ray.length; i++) {
      const p = b[ray[i]];
      if (!p) continue;
      if (p === Q || p === (d < 4 ? B : R)) return true;
      break;
    }
  }
  return false;
}

export const kingSq = (b, c) => b.indexOf(c === 'w' ? 'K' : 'k');
export const inCheck = (st, c = st.t) => attacked(st.b, kingSq(st.b, c), other(c));

function pseudo(st, capsOnly = false) {
  const { b, t } = st, mv = [];
  const own = p => p && colorOf(p) === t, foe = p => p && colorOf(p) !== t;
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (!own(p)) continue;
    const k = p.toLowerCase();
    if (k === 'p') {
      const dir = t === 'w' ? 8 : -8, r = s >> 3, f = s & 7;
      const startR = t === 'w' ? 1 : 6, lastR = t === 'w' ? 6 : 1;
      const push = (to, cap, flag) => {
        if (r === lastR) for (const pr of 'qrbn') mv.push({ from: s, to, p, cap, promo: pr, flag });
        else mv.push({ from: s, to, p, cap, flag });
      };
      const one = s + dir;
      if (!capsOnly && !b[one]) {
        push(one, '');
        if (r === startR && !b[one + dir]) mv.push({ from: s, to: one + dir, p, cap: '', flag: 'double' });
      } else if (capsOnly && !b[one] && r === lastR) push(one, '');
      for (const df of [-1, 1]) {
        if (f + df < 0 || f + df > 7) continue;
        const to = one + df;
        if (foe(b[to])) push(to, b[to]);
        else if (to === st.ep) mv.push({ from: s, to, p, cap: t === 'w' ? 'p' : 'P', flag: 'ep' });
      }
    } else if (k === 'n' || k === 'k') {
      for (const to of (k === 'n' ? KN : KG)[s]) {
        if (own(b[to])) continue;
        if (capsOnly && !b[to]) continue;
        mv.push({ from: s, to, p, cap: b[to] });
      }
      if (k === 'k' && !capsOnly) {
        const opp = other(t), home = t === 'w' ? 4 : 60;
        if (s === home && !attacked(b, s, opp)) {
          const [KR, QR, R] = t === 'w' ? ['K', 'Q', 'R'] : ['k', 'q', 'r'];
          if (st.c[KR] && !b[s + 1] && !b[s + 2] && b[s + 3] === R && !attacked(b, s + 1, opp) && !attacked(b, s + 2, opp))
            mv.push({ from: s, to: s + 2, p, cap: '', flag: 'K' });
          if (st.c[QR] && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === R && !attacked(b, s - 1, opp) && !attacked(b, s - 2, opp))
            mv.push({ from: s, to: s - 2, p, cap: '', flag: 'Q' });
        }
      }
    } else {
      const ds = k === 'b' ? [0, 1, 2, 3] : k === 'r' ? [4, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
      for (const d of ds) for (const to of RAYS[s][d]) {
        const q = b[to];
        if (own(q)) break;
        if (!(capsOnly && !q)) mv.push({ from: s, to, p, cap: q });
        if (q) break;
      }
    }
  }
  return mv;
}

export function makeMove(st, m) {
  const b = st.b.slice(), t = st.t;
  b[m.to] = m.promo ? (t === 'w' ? m.promo.toUpperCase() : m.promo) : m.p;
  b[m.from] = '';
  if (m.flag === 'ep') b[m.to + (t === 'w' ? -8 : 8)] = '';
  if (m.flag === 'K') { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = ''; }
  if (m.flag === 'Q') { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = ''; }
  const c = { ...st.c };
  if (m.p === 'K') c.K = c.Q = false;
  if (m.p === 'k') c.k = c.q = false;
  for (const s of [m.from, m.to]) {
    if (s === 0) c.Q = false; if (s === 7) c.K = false; if (s === 56) c.q = false; if (s === 63) c.k = false;
  }
  return {
    b, t: other(t), c,
    ep: m.flag === 'double' ? (m.from + m.to) >> 1 : -1,
    h: m.p.toLowerCase() === 'p' || m.cap ? 0 : st.h + 1,
    n: st.n + (t === 'b' ? 1 : 0),
  };
}

export function legalMoves(st, capsOnly = false) {
  const t = st.t;
  return pseudo(st, capsOnly).filter(m => {
    const nb = makeMove(st, m).b;
    return !attacked(nb, kingSq(nb, t), other(t));
  });
}

// Laws 1.3, 5.2b, 6.9 and 9.6: could side c checkmate the other king by ANY series of legal moves,
// even with the opponent's help? The opponent's own pieces count, because they can block their king in.
const sqColor = s => ((s >> 3) + (s & 7)) & 1;
export function canMate(b, c) {
  let knights = 0; const myB = new Set(), theirB = new Set(); let theirOther = false;
  for (let s = 0; s < 64; s++) {
    const p = b[s]; if (!p) continue;
    const k = p.toLowerCase();
    if (colorOf(p) === c) {
      if (k === 'p' || k === 'r' || k === 'q') return true;
      if (k === 'n') knights++;
      if (k === 'b') myB.add(sqColor(s));
    } else if (k === 'b') theirB.add(sqColor(s));
    else if (k !== 'k') theirOther = true;
  }
  if (knights >= 2 || myB.size === 2 || (knights && myB.size)) return true;
  // A lone knight mates only if the other side has some piece to hem its own king in.
  if (knights === 1) return theirOther || theirB.size > 0;
  // Bishops on one colour need blockers on the other colour: any opposing piece except same-coloured bishops.
  if (myB.size === 1) { const col = [...myB][0]; return theirOther || [...theirB].some(x => x !== col); }
  return false;
}

// Law 5.2b / 9.6: a dead position, where neither player can checkmate by any series of legal moves.
export const deadPosition = b => !canMate(b, 'w') && !canMate(b, 'b');

export function toSAN(st, m) {
  const k = m.p.toLowerCase();
  let s;
  // Algebraic notation as in the Official Rules of Chess (E1-E12): 0-0, 0-0-0, e8Q, + and #. En passant needs no mark (E11).
  if (m.flag === 'K') s = '0-0';
  else if (m.flag === 'Q') s = '0-0-0';
  else {
    s = '';
    if (k === 'p') { if (m.cap) s += FILES[m.from & 7]; }
    else {
      s += m.p.toUpperCase();
      const amb = legalMoves(st).filter(o => o.p === m.p && o.to === m.to && o.from !== m.from);
      if (amb.length) {
        if (!amb.some(o => (o.from & 7) === (m.from & 7))) s += FILES[m.from & 7];
        else if (!amb.some(o => (o.from >> 3) === (m.from >> 3))) s += (m.from >> 3) + 1;
        else s += sqName(m.from);
      }
    }
    if (m.cap) s += 'x';
    s += sqName(m.to);
    if (m.promo) s += m.promo.toUpperCase();
  }
  const ns = makeMove(st, m);
  if (inCheck(ns)) s += legalMoves(ns).length ? '+' : '#';
  return s;
}

// A full game with history, used by the battle screen.
export class ChessGame {
  constructor(st = startState()) { this.st = st; this.keys = [posKey(st)]; this.san = []; this.moves = []; }
  legal() { return legalMoves(this.st); }
  play(m) {
    const san = toSAN(this.st, m);
    this.st = makeMove(this.st, m);
    this.keys.push(posKey(this.st));
    this.san.push(san); this.moves.push(m);
    return san;
  }
  // Returns null while play continues, or {result:'w'|'b'|'draw', reason}.
  // Only the automatic endings of Law 5 end the game: checkmate, stalemate and a dead position.
  // Threefold repetition and the fifty-move rule are draws on a correct claim (Laws 9.2 and 9.3), see claimNow().
  status() {
    const st = this.st;
    if (!legalMoves(st).length) return inCheck(st) ? { result: other(st.t), reason: 'checkmate' } : { result: 'draw', reason: 'stalemate' };
    if (deadPosition(st.b)) return { result: 'draw', reason: 'dead position' };
    return null;
  }
  reps(key) { return this.keys.filter(x => x === key).length; }
  // Law 9.2b / 9.3b: can the player having the move claim a draw in the current position?
  claimNow() {
    if (this.reps(this.keys[this.keys.length - 1]) >= 3) return 'threefold repetition';
    if (this.st.h >= 100) return 'the fifty-move rule';
    return null;
  }
  // Law 9.2a / 9.3a: would playing move m let its player claim a draw before making it?
  claimWith(m) {
    const ns = makeMove(this.st, m);
    if (this.reps(posKey(ns)) + 1 >= 3) return 'threefold repetition';
    if (ns.h >= 100) return 'the fifty-move rule';
    return null;
  }
}

// ---------- Search ----------
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// Piece-square tables from white's view, index [rank 7..0][file] flattened so PST[k][(7-r)*8+f]
const PST = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};

export function evaluate(st) {
  let s = 0;
  const b = st.b;
  for (let q = 0; q < 64; q++) {
    const p = b[q]; if (!p) continue;
    const k = p.toLowerCase(), f = q & 7, r = q >> 3;
    if (p === k) s -= VAL[k] + PST[k][r * 8 + f];          // black: mirror rank
    else s += VAL[k] + PST[k][(7 - r) * 8 + f];
  }
  return st.t === 'w' ? s : -s;
}

const MATE = 100000;
const order = ms => ms.sort((a, b) => ((b.cap ? 10 * VAL[b.cap.toLowerCase()] - VAL[b.p.toLowerCase()] : 0) + (b.promo ? 800 : 0))
  - ((a.cap ? 10 * VAL[a.cap.toLowerCase()] - VAL[a.p.toLowerCase()] : 0) + (a.promo ? 800 : 0)));

class Timeout extends Error {}

export function search(st, { depth = 3, timeMs = 2000, noise = 0, keys = [] } = {}) {
  const deadline = Date.now() + timeMs;
  let nodes = 0;
  const seen = new Set(keys);

  function qs(s, a, bt, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw new Timeout();
    const stand = evaluate(s);
    if (stand >= bt) return stand;
    if (stand > a) a = stand;
    if (ply > 6) return stand;
    for (const m of order(legalMoves(s, true))) {
      const v = -qs(makeMove(s, m), -bt, -a, ply + 1);
      if (v >= bt) return v;
      if (v > a) a = v;
    }
    return a;
  }
  function nega(s, d, a, bt, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw new Timeout();
    const ms = legalMoves(s);
    if (!ms.length) return inCheck(s) ? -MATE + ply : 0;
    if (s.h >= 100) return 0;
    if (d <= 0) return qs(s, a, bt, 0);
    let best = -Infinity;
    for (const m of order(ms)) {
      const v = -nega(makeMove(s, m), d - 1, -bt, -a, ply + 1);
      if (v > best) best = v;
      if (v > a) a = v;
      if (a >= bt) break;
    }
    return best;
  }

  const root = order(legalMoves(st));
  if (!root.length) return { move: null, score: 0 };
  let best = root[0], bestScore = -Infinity;
  try {
    for (let d = 1; d <= depth; d++) {
      let dBest = null, dScore = -Infinity, a = -Infinity;
      const list = [best, ...root.filter(m => m !== best)];
      for (const m of list) {
        const ns = makeMove(st, m);
        // Moves within `noise` of the best get an exact score, so random variety never promotes a cut-off bound.
        let v = seen.has(posKey(ns)) ? 0 : -nega(ns, d - 1, -Infinity, -(a - noise), 1);
        if (noise) v += Math.random() * noise;
        if (v > dScore) { dScore = v; dBest = m; }
        if (v > a) a = v;
      }
      best = dBest; bestScore = dScore;
      if (Math.abs(bestScore) > MATE - 100) break;
    }
  } catch (e) { if (!(e instanceof Timeout)) throw e; }
  return { move: best, score: bestScore, nodes };
}

export const sameMove = (a, b) => a && b && a.from === b.from && a.to === b.to && (a.promo || '') === (b.promo || '');
