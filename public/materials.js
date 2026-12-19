// New Chess Order — real-looking materials for the battle board, drawn in code (no image files):
// wood with grain for boards and pieces, polished marble and slate for the mountain set.
import * as THREE from 'three';

const cache = new Map();
const rng = seed => { let a = (seed * 2654435761) % 2147483647 || 1; return () => (a = (a * 16807) % 2147483647) / 2147483647; };

// Smooth value noise and turbulence, for marble veins.
function makeNoise(seed) {
  const r = rng(seed), P = new Float32Array(256 * 256);
  for (let i = 0; i < P.length; i++) P[i] = r();
  const at = (x, y) => P[((y & 255) << 8) | (x & 255)];
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y) => { let s = 0, amp = 0.5, f = 1; for (let i = 0; i < 5; i++) { s += amp * Math.abs(n(x * f, y * f) * 2 - 1); f *= 2; amp *= 0.5; } return s; };
}

const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

function finish(canvas, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// Wood: long grain lines that wander slightly, broad tone bands, and fine pores. Grain runs along the texture's height.
export function woodTexture(name, base, grain, seed = 1) {
  const key = `w:${name}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), r = rng(seed + 7);
  x.fillStyle = base; x.fillRect(0, 0, S, S);
  const [gr, gg, gb] = hex(grain);
  for (let i = 0; i < 14; i++) { // broad bands of slightly different tone
    x.fillStyle = `rgba(${gr},${gg},${gb},${0.03 + r() * 0.06})`;
    x.fillRect(r() * S, 0, 10 + r() * 60, S);
  }
  for (let i = 0; i < 170; i++) { // grain lines
    const x0 = r() * S, amp = 2 + r() * 7, f = 0.004 + r() * 0.012, ph = r() * 6.3;
    x.strokeStyle = `rgba(${gr},${gg},${gb},${0.05 + r() * 0.22})`; x.lineWidth = 0.4 + r() * 1.8;
    x.beginPath();
    for (let y = -4; y <= S + 4; y += 8) { const px = x0 + Math.sin(y * f + ph) * amp + Math.sin(y * 0.05 + i) * 0.6; y < 0 ? x.moveTo(px, y) : x.lineTo(px, y); }
    x.stroke();
  }
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${gr},${gg},${gb},${r() * 0.18})`; x.fillRect(r() * S, r() * S, 1, 1 + r() * 3); }
  const t = finish(c); cache.set(key, t); return t;
}

// Marble: turbulent veins through a soft base.
export function marbleTexture(name, base, vein, seed = 1, strength = 1) {
  const key = `m:${name}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), img = x.createImageData(S, S), turb = makeNoise(seed);
  const b = hex(base), v = hex(vein), ang = 0.6 + seed * 0.37;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = px / S * 4, w = py / S * 4;
    const s = Math.sin((u * Math.cos(ang) + w * Math.sin(ang)) * 1.6 + turb(u * 0.6, w * 0.6) * 3.2);
    let k = Math.pow(1 - Math.abs(s), 5) * strength * 0.8; // soft, wide veins
    k = Math.min(1, k + turb(u * 1.5 + 9, w * 1.5) * 0.08);
    const i = (py * S + px) * 4;
    img.data[i] = b[0] + (v[0] - b[0]) * k; img.data[i + 1] = b[1] + (v[1] - b[1]) * k; img.data[i + 2] = b[2] + (v[2] - b[2]) * k; img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = finish(c); cache.set(key, t); return t;
}

// A soft dark vignette for the background, so the lit board is the brightest thing on screen.
export function vignette(inner, outer) {
  const key = `v:${inner}:${outer}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'), g = x.createRadialGradient(256, 210, 20, 256, 256, 380);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t); return t;
}

// The named materials used by boards and piece sets.
const WOOD = {
  maple: ['#e2c391', '#c09060'], mapleGold: ['#e6c080', '#c08a4a'], walnut: ['#6a3f24', '#3a2011'], walnutDark: ['#4a2b18', '#26130a'],
  rosewood: ['#7b3a20', '#3c160a'], rosewoodDark: ['#4f2212', '#250c04'], boxwood: ['#e4c896', '#c4a06a'], sheesham: ['#4a2314', '#200b04'], ebony: ['#2a2421', '#100c0a'],
  tableWood: ['#2b1c12', '#170e08'],
};
const STONE = {
  marbleWhite: ['#e9e6df', '#9a9ba0', 0.75], verde: ['#3f5349', '#a9bbb0', 0.65], frameStone: ['#3a3d41', '#6b7076', 0.6],
  // Board squares: ivory and teal, polished, with only a faint stone grain.
  squareIvory: ['#f4eedd', '#e0d7c0', 0.2], squareTeal: ['#2f7472', '#245c5b', 0.2],
  frameBlack: ['#161616', '#2c2c2c', 0.35], // the board frame: polished black stone
  pieceMarble: ['#e2dfd8', '#a3a4a9', 0.6], pieceSlate: ['#3c3f43', '#8a9096', 0.5], // charcoal marble: dark, but not so black that the polish hides the shapes
};

export function texture(name, seed = 1) {
  if (WOOD[name]) return woodTexture(name, ...WOOD[name], seed);
  const [b, v, s] = STONE[name];
  return marbleTexture(name, b, v, seed, s);
}
export const isStone = name => !!STONE[name];
