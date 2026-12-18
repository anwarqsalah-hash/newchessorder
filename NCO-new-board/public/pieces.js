// New Chess Order — the chess piece designs, as plain data (no Three.js), so they can be drawn and checked anywhere.
// Classic tournament (Staunton) proportions, sized for squares 1 unit wide. Each turned piece is an outline of
// [radius, height] points spun around its centre; extras are added on top by scene.js#pieceGeos.

// A molded foot shared by every piece: wide base, a bead, then a cove up to the body.
const FOOT = [[0, 0], [0.33, 0], [0.335, 0.028], [0.325, 0.058], [0.3, 0.075], [0.3, 0.098], [0.272, 0.118], [0.25, 0.14]];

export const PROFILES = {
  // Pawn: short stem, collar, round head.
  p: [...FOOT, [0.21, 0.17], [0.15, 0.24], [0.115, 0.34], [0.175, 0.385], [0.175, 0.41], [0.105, 0.43], [0, 0.435]],
  // Rook: straight tower with a hollow top; the battlements are added separately.
  r: [...FOOT, [0.23, 0.17], [0.205, 0.24], [0.19, 0.52], [0.225, 0.55], [0.25, 0.575], [0.25, 0.72], [0.185, 0.72], [0.185, 0.665], [0, 0.665]],
  // Bishop: slim body, collar, tall pointed mitre.
  b: [...FOOT, [0.21, 0.17], [0.14, 0.28], [0.1, 0.46], [0.18, 0.5], [0.18, 0.525], [0.11, 0.545], [0.125, 0.58],
    [0.158, 0.63], [0.168, 0.69], [0.155, 0.75], [0.118, 0.81], [0.06, 0.865], [0, 0.882]],
  // Queen: tall waist, collar, a crown that flares out; the crown points and orb are added separately.
  q: [...FOOT, [0.225, 0.17], [0.155, 0.3], [0.102, 0.56], [0.205, 0.615], [0.205, 0.64], [0.122, 0.665], [0.13, 0.71],
    [0.2, 0.845], [0.21, 0.875], [0.16, 0.88], [0.12, 0.9], [0, 0.915]],
  // King: the tallest, with a domed top; the cross is added separately.
  k: [...FOOT, [0.23, 0.17], [0.162, 0.3], [0.11, 0.62], [0.215, 0.675], [0.215, 0.7], [0.13, 0.725], [0.138, 0.78],
    [0.192, 0.915], [0.192, 0.94], [0.12, 0.965], [0.05, 0.985], [0, 0.99]],
  // Knight: the round foot only; the horse's head is a separate carved shape.
  n: [...FOOT, [0.235, 0.17], [0.225, 0.2], [0, 0.205]],
};

// The knight's head in profile, facing +x (the muzzle), from the top of the foot upward.
// M = move, L = line, Q = curve (control point, end point).
export const KNIGHT_PATH = [
  ['M', -0.19, 0], ['L', 0.19, 0],
  ['Q', 0.215, 0.12, 0.105, 0.22],     // chest up into the throat
  ['Q', 0.12, 0.3, 0.3, 0.355],        // under the jaw, out to the muzzle
  ['Q', 0.375, 0.38, 0.355, 0.445],    // the muzzle
  ['Q', 0.33, 0.5, 0.235, 0.52],       // bridge of the nose
  ['Q', 0.125, 0.575, 0.085, 0.655],   // forehead
  ['L', 0.062, 0.765],                 // front of the ear
  ['L', -0.025, 0.665],                // back of the ear
  ['Q', -0.165, 0.6, -0.205, 0.44],    // back of the neck
  ['Q', -0.25, 0.24, -0.19, 0],        // down to the foot
];
export const KNIGHT_DEPTH = 0.22;      // thickness of the head
export const KNIGHT_LIFT = 0.19;       // the head sits on top of the foot

// Relative sizes, so pieces step up in height from pawn to king.
export const SCALE = { p: 1, n: 1.05, b: 1.06, r: 1, q: 1.08, k: 1.1 };
