// New Chess Order — 3D layer: the war-table world map and the themed battle board.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PROFILES, KNIGHT_PATH, KNIGHT_DEPTH, KNIGHT_LIFT, SCALE } from './pieces.js';

const MAP_W = 150, MAP_D = 110;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; } return s; }
const coastX = z => -53 + 3 * Math.sin(z * 0.11) + 2 * Math.sin(z * 0.05 + 1);

// Which region the ground at (x, z) belongs to, as blend weights. It follows the forts' own regions (nearest forts win,
// with a soft edge), so a fort is always drawn on its region's ground: Gullreach and Harborlight lie far north
// but are seaside forts, and must not stand in mountain snow. The far northern rim stays mountain.
let SITES = [];
const EDGE = 4;
function regionWeights(x, z) {
  const d = { mountains: Infinity, seaside: Infinity, desert: Infinity };
  for (const s of SITES) { const k = Math.hypot(x - s.x, z - s.z); if (k < d[s.region]) d[s.region] = k; }
  if (!SITES.length) { const m = smooth(-6, -26, z), s = smooth(-14, -30, x) * (1 - m); return { m, s, d: Math.max(0, 1 - m - s) }; }
  const lo = Math.min(d.mountains, d.seaside, d.desert);
  let m = Math.exp((lo - d.mountains) / EDGE), s = Math.exp((lo - d.seaside) / EDGE), de = Math.exp((lo - d.desert) / EDGE);
  const t = m + s + de; m /= t; s /= t; de /= t;
  const rim = smooth(-38, -50, z);
  return { m: m + (1 - m) * rim, s: s * (1 - rim), d: de * (1 - rim) };
}

function rawHeight(x, z) {
  let h = 0.6 + fbm(x * 0.05, z * 0.05) * 1.2;
  const m = regionWeights(x, z).m;
  const ridge = 1 - Math.abs(fbm(x * 0.06 + 10, z * 0.06) * 2 - 1);
  h += m * (ridge * ridge * 9 + fbm(x * 0.12, z * 0.12) * 2) + smooth(-40, -53, z) * 9;
  const d = smooth(-2, 12, z) * smooth(-26, -10, x);
  h += d * (0.8 * Math.sin(x * 0.3 + z * 0.12) * Math.sin(z * 0.25 + x * 0.05) + 0.6);
  const cx = coastX(z), sea = smooth(cx + 3, cx - 5, x);
  h = h * (1 - sea) - 3 * sea;
  const edge = Math.max(smooth(MAP_W / 2 - 5, MAP_W / 2, Math.abs(x)), smooth(MAP_D / 2 - 5, MAP_D / 2, Math.abs(z)));
  if (h > 0.3) h = lerp(h, 0.3, edge);
  return h;
}

export const REGION_CENTER = { mountains: { x: 10, z: -26 }, seaside: { x: -36, z: 0 }, desert: { x: 18, z: 14 } };
export const STYLE_OF = { mountains: 'rock', seaside: 'sailor', desert: 'caravan' };

const col = h => new THREE.Color(h);
const C = {
  alpine: col('#6c7d55'), rock: col('#827d74'), snow: col('#f1f4f6'), grass: col('#77a556'), beach: col('#dcc893'),
  sand: col('#ddb46c'), sand2: col('#c9944f'), seabed: col('#9c9168'), border: col('#1d1a16'),
};

// Piece sets, one per homeland. Light pieces are a warm ivory and dark pieces a deep tone, so each side
// stands apart from both square colours on every board. [colour, roughness, metalness]
const PIECE_STYLE = {
  rock:    { seg: 12, flat: true,  w: ['#ece4d4', 0.75, 0], b: ['#2b3038', 0.7, 0], tw: ['#9c917c', 0.8, 0], tb: ['#151a20', 0.8, 0] },
  sailor:  { seg: 40, flat: false, w: ['#f5ecda', 0.28, 0], b: ['#14294a', 0.3, 0.05], tw: ['#1f3d6b', 0.35, 0.1], tb: ['#d2a646', 0.28, 0.85] },
  caravan: { seg: 28, flat: false, w: ['#fbf0d8', 0.45, 0], b: ['#3d2113', 0.45, 0], tw: ['#2a9d8f', 0.35, 0.2], tb: ['#d9ac40', 0.28, 0.8] },
};
// Boards: squares in the middle of the light range, so ivory pieces are lighter and dark pieces darker than any
// square. grain: the texture drawn on squares and frame. line: the thin inlay between squares. edge: the inner border.
const BOARD_THEME = {
  mountains: { light: '#cfd8df', dark: '#647d8f', line: '#3d4852', edge: '#8c99a5', frame: '#4a4f57', grain: 'stone', rough: 0.62,
    ink: '#e8edf2', sky: '#c3d1dd', fog: [16, 48], ground: '#e4eaee', sun: ['#fff4e6', 2.3], amb: 0.55 },
  seaside:   { light: '#dbe5ec', dark: '#3a77a6', line: '#1d3e5a', edge: '#c9a24a', frame: '#7e5734', grain: 'tile', rough: 0.32,
    ink: '#f6ead4', sky: '#9ccbea', fog: [18, 60], ground: '#1f5f86', sun: ['#fffaf0', 2.5], amb: 0.5 },
  desert:    { light: '#e6c896', dark: '#a46c3b', line: '#5b3618', edge: '#d1a545', frame: '#5e3a20', grain: 'sandstone', rough: 0.8,
    ink: '#f2d58c', sky: '#f0c995', fog: [16, 52], ground: '#d6a965', sun: ['#ffdcae', 2.4], amb: 0.5 },
};

// Soft grain for squares and frame: near-white with gentle variation, multiplied by the square's colour.
function grainTexture(kind, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  let a = seed * 9301 + 49297; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#ececec'; x.fillRect(0, 0, 256, 256);
  if (kind === 'stone') {            // marble veins
    x.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      x.strokeStyle = `rgba(${rnd() < 0.5 ? '90,90,95' : '255,255,255'},${0.06 + rnd() * 0.08})`; x.lineWidth = 1 + rnd() * 3;
      x.beginPath(); let px = rnd() * 256, py = rnd() * 256; x.moveTo(px, py);
      for (let k = 0; k < 6; k++) { px += (rnd() - 0.3) * 70; py += (rnd() - 0.5) * 70; x.lineTo(px, py); }
      x.stroke();
    }
  } else if (kind === 'sandstone') { // layered strata and grit
    for (let y = 0; y < 256; y += 3) { x.fillStyle = `rgba(120,80,40,${rnd() * 0.07})`; x.fillRect(0, y, 256, 2 + rnd() * 3); }
  } else {                           // glazed tile: faint wash and a soft highlight
    const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.06)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  }
  for (let i = 0; i < 2200; i++) { const v = rnd() < 0.5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},${rnd() * 0.06})`; x.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function knightShape() {
  const sh = new THREE.Shape();
  for (const [k, ...v] of KNIGHT_PATH) { if (k === 'M') sh.moveTo(...v); else if (k === 'L') sh.lineTo(...v); else sh.quadraticCurveTo(...v); }
  return sh;
}

function lathe(pts, seg) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }


export class World3D {
  constructor(canvas, labelLayer) {
    this.canvas = canvas; this.labelLayer = labelLayer;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.mode = 'map'; this.tweens = []; this.clock = new THREE.Clock();
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this.onFortClick = null; this.onSquareClick = null; this.onFrame = null;
    this.fortObjs = {}; this.labels = {};
    this.initMap(); this.initBattle(); this.bindPointer();
    this.resize(); addEventListener('resize', () => this.resize());
    r.setAnimationLoop(() => this.frame());
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    for (const cam of [this.mapCam, this.batCam]) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
    this.fitBattleCamera?.();
  }

  // ---------------- World map ----------------
  initMap() {
    const s = this.mapScene = new THREE.Scene();
    s.background = col('#0f1c19');
    s.fog = new THREE.Fog('#0f1c19', 150, 260);
    const cam = this.mapCam = new THREE.PerspectiveCamera(42, 1, 0.5, 600);
    cam.position.set(0, 72, 78);
    const ctl = this.mapCtl = new OrbitControls(cam, this.canvas);
    ctl.target.set(0, 0, 0); ctl.enableDamping = true; ctl.dampingFactor = 0.08;
    ctl.minDistance = 22; ctl.maxDistance = 150; ctl.minPolarAngle = 0.25; ctl.maxPolarAngle = 1.2;
    ctl.screenSpacePanning = false;
    s.add(new THREE.HemisphereLight('#dfe9f2', '#3b3020', 0.9));
    const sun = new THREE.DirectionalLight('#fff1dc', 2.4);
    sun.position.set(-40, 70, 30); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 65, bottom: -65, near: 10, far: 200 });
    sun.shadow.bias = -0.0005; sun.shadow.camera.updateProjectionMatrix();
    s.add(sun);
    this.mapRoot = new THREE.Group(); s.add(this.mapRoot);
    this.fortRoot = new THREE.Group(); s.add(this.fortRoot);
    this.roadRoot = new THREE.Group(); s.add(this.roadRoot);
  }

  heightAt(x, z) {
    let h = rawHeight(x, z);
    for (const f of this.baseForts || []) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < 6.5) h = lerp(h, f.plateau, smooth(6.5, 3.2, d));
    }
    return h;
  }

  buildTerrain(forts) {
    SITES = forts.map(f => ({ x: f.x, z: f.z, region: f.region }));
    this.baseForts = forts.map(f => ({ x: f.x, z: f.z, plateau: Math.max(0.9, rawHeight(f.x, f.z)) }));
    const g = new THREE.PlaneGeometry(MAP_W, MAP_D, 150, 110);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
    this.terrainBase = new Float32Array(p.count * 3);
    const c = new THREE.Color(), n = new THREE.Color();
    const nrm = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), slope = 1 - nrm.getY(i);
      const { m: mw, s: sw, d: dw } = regionWeights(x, z);
      const k = fbm(x * 0.2, z * 0.2);
      c.copy(C.alpine).lerp(C.rock, clamp(slope * 3 + (y - 3) * 0.15, 0, 1));
      if (y > 6.5 - k * 2) c.lerp(C.snow, smooth(6.5 - k * 2, 8 - k * 2, y));
      const m = c.clone();
      const sea = c.copy(C.grass).lerp(C.alpine, k * 0.5).clone();
      const des = c.copy(C.sand).lerp(C.sand2, k).clone();
      n.setRGB(0, 0, 0).add(m.multiplyScalar(mw)).add(sea.multiplyScalar(sw)).add(des.multiplyScalar(dw));
      if (y < 0.55 && x < -30) n.lerp(C.beach, smooth(0.55, 0.2, y));
      if (y < -0.2) n.copy(C.seabed).lerp(col('#5d6e66'), smooth(-0.2, -2.5, y));
      this.terrainBase.set([n.r, n.g, n.b], i * 3);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: false });
    const t = this.terrain = new THREE.Mesh(g, mat);
    t.receiveShadow = true; this.mapRoot.add(t);

    // table skirt and felt
    const wood = new THREE.MeshStandardMaterial({ color: '#3b2a1d', roughness: 0.8 });
    const H = 9, top = 0.3;
    for (const [w, x, z, ry] of [[MAP_W, 0, MAP_D / 2, 0], [MAP_W, 0, -MAP_D / 2, Math.PI], [MAP_D, MAP_W / 2, 0, Math.PI / 2], [MAP_D, -MAP_W / 2, 0, -Math.PI / 2]]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wood);
      wall.position.set(x, top - H / 2, z); wall.rotation.y = ry; this.mapRoot.add(wall);
    }
    const rim = new THREE.Mesh(new THREE.BoxGeometry(MAP_W + 3, 1.2, MAP_D + 3), new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.7 }));
    rim.position.y = top - H - 0.6; this.mapRoot.add(rim);
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: '#13261f', roughness: 1 }));
    felt.rotation.x = -Math.PI / 2; felt.position.y = top - H - 1.2; felt.receiveShadow = true; this.mapRoot.add(felt);

    const water = this.water = new THREE.Mesh(new THREE.PlaneGeometry(MAP_W, MAP_D),
      new THREE.MeshStandardMaterial({ color: '#2a7aa6', roughness: 0.15, metalness: 0.15, transparent: true, opacity: 0.86 }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0; this.mapRoot.add(water);
    this.decorate(forts);
  }

  decorate(forts) {
    const rand = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
    const near = (x, z, r) => forts.some(f => Math.hypot(f.x - x, f.z - z) < r);
    const pines = [], palms = [], rocks = [];
    for (let i = 0; i < 2600 && pines.length < 260; i++) {
      const x = (rand() - 0.5) * (MAP_W - 8), z = -52 + rand() * 50, y = this.heightAt(x, z);
      if (y > 0.8 && y < 6 && !near(x, z, 4.5) && rand() < regionWeights(x, z).m) pines.push([x, y, z, 0.7 + rand() * 0.6]);
    }
    for (let i = 0; i < 3000 && palms.length < 90; i++) {
      const x = (rand() - 0.5) * (MAP_W - 8), z = (rand() - 0.5) * (MAP_D - 8), y = this.heightAt(x, z);
      const coast = x < -30 && y > 0.4 && y < 2.2, oasis = Math.hypot(x - 8, z - 8) < 9;
      if ((coast && rand() < 0.15) || (oasis && rand() < 0.6)) if (!near(x, z, 3.5)) palms.push([x, y, z, 0.8 + rand() * 0.5]);
    }
    for (let i = 0; i < 2000 && rocks.length < 70; i++) {
      const x = -10 + rand() * 70, z = -2 + rand() * 50, y = this.heightAt(x, z);
      if (y > 0.4 && !near(x, z, 4)) rocks.push([x, y, z, 0.3 + rand() * 0.7]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    const inst = (geo, mat, list, fn) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => { fn(it, i); m.setMatrixAt(i, m4.compose(ps, q, sc)); });
      m.castShadow = true; m.receiveShadow = true; this.mapRoot.add(m); return m;
    };
    const pineGeo = new THREE.ConeGeometry(0.75, 2.2, 6); pineGeo.translate(0, 1.1, 0);
    inst(pineGeo, new THREE.MeshStandardMaterial({ color: '#2d4a33', roughness: 0.9, flatShading: true }), pines,
      ([x, y, z, s]) => { ps.set(x, y - 0.1, z); q.identity(); sc.set(s, s * (0.9 + (x * 7 % 1) * 0.3), s); });
    const trunk = new THREE.CylinderGeometry(0.08, 0.13, 2, 5); trunk.translate(0, 1, 0);
    const crown = new THREE.IcosahedronGeometry(0.8, 0); crown.scale(1, 0.35, 1); crown.translate(0, 2.05, 0);
    const palmFn = ([x, y, z, s]) => { ps.set(x, y - 0.05, z); q.setFromAxisAngle(new THREE.Vector3(1, 0, 0.4).normalize(), (x % 1) * 0.25); sc.setScalar(s); };
    inst(trunk, new THREE.MeshStandardMaterial({ color: '#7a5a37', roughness: 0.9 }), palms, palmFn);
    inst(crown, new THREE.MeshStandardMaterial({ color: '#3f7f3a', roughness: 0.8, flatShading: true }), palms, palmFn);
    inst(new THREE.DodecahedronGeometry(0.6, 0), new THREE.MeshStandardMaterial({ color: '#a7764a', roughness: 1, flatShading: true }), rocks,
      ([x, y, z, s]) => { ps.set(x, y, z); q.setFromEuler(new THREE.Euler(x, z, 0)); sc.set(s, s * 0.6, s); });

    // boats on the western sea
    this.boats = [];
    const hullM = new THREE.MeshStandardMaterial({ color: '#5b3b24', roughness: 0.8 }), sailM = new THREE.MeshStandardMaterial({ color: '#f3ede0', side: THREE.DoubleSide });
    for (const [x, z] of [[-64, -30], [-60, -4], [-67, 14], [-62, 32], [-70, -15]]) {
      const b = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.9), hullM); hull.position.y = 0.15; b.add(hull);
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(1.2, 0); sh.lineTo(0, 2); sh.lineTo(0, 0);
      const sail = new THREE.Mesh(new THREE.ShapeGeometry(sh), sailM); sail.position.set(-0.4, 0.4, 0); b.add(sail);
      b.position.set(x, 0, z); b.rotation.y = x * 0.3; b.traverse(o => { o.castShadow = true; });
      this.mapRoot.add(b); this.boats.push(b);
    }
  }

  // Rebuild roads and fort models. Call when the fort list changes.
  buildMap(state) {
    const forts = Object.values(state.forts);
    if (!this.terrain) this.buildTerrain(forts);
    this.roadRoot.clear();
    const done = new Set();
    const roadMat = new THREE.LineDashedMaterial({ color: '#f5e6c0', dashSize: 0.9, gapSize: 0.7, transparent: true, opacity: 0.75 });
    for (const f of forts) for (const nId of f.neighbors) {
      const k = [f.id, nId].sort().join('|'); if (done.has(k)) continue; done.add(k);
      const n = state.forts[nId], pts = [];
      for (let i = 0; i <= 30; i++) {
        const t = i / 30, x = lerp(f.x, n.x, t), z = lerp(f.z, n.z, t);
        pts.push(new THREE.Vector3(x, Math.max(this.heightAt(x, z), 0.05) + 0.25, z));
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), roadMat);
      line.computeLineDistances(); this.roadRoot.add(line);
    }
    for (const id of Object.keys(this.fortObjs)) if (!state.forts[id]) { this.fortRoot.remove(this.fortObjs[id].group); delete this.fortObjs[id]; }
    this.updateMap(state);
  }

  updateMap(state) {
    const forts = Object.values(state.forts);
    for (const f of forts) {
      const ownerColor = this.colorFn(f.owner);
      const key = [f.region, f.level, f.capital, ownerColor].join('|');
      let o = this.fortObjs[f.id];
      if (!o || o.key !== key) {
        if (o) this.fortRoot.remove(o.group);
        const group = this.makeFort(f, ownerColor);
        group.position.set(f.x, this.heightAt(f.x, f.z), f.z);
        this.fortRoot.add(group);
        o = this.fortObjs[f.id] = { group, key, flag: group.userData.flag, shield: group.userData.shield, alert: group.userData.alert, sel: group.userData.sel };
        group.traverse(m => { m.userData.fort = f.id; });
      }
      o.shield.visible = f.shieldUntil > state.day;
      o.alert.visible = !!f.challenge;
    }
    this.paintTerritory(state);
  }

  paintTerritory(state) {
    if (!this.terrain) return;
    const forts = Object.values(state.forts), p = this.terrain.geometry.attributes.position, cAttr = this.terrain.geometry.attributes.color;
    const colors = {}; for (const f of forts) colors[f.id] = col(this.colorFn(f.owner));
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      c.setRGB(this.terrainBase[i * 3], this.terrainBase[i * 3 + 1], this.terrainBase[i * 3 + 2]);
      if (y > -0.1) {
        let a = null, b = null, da = 1e9, db = 1e9;
        for (const f of forts) {
          const d = Math.hypot(x - f.x, z - f.z);
          if (d < da) { db = da; b = a; da = d; a = f; } else if (d < db) { db = d; b = f; }
        }
        if (a && da < 20) {
          const w = 0.34 * smooth(20, 12, da);
          c.lerp(colors[a.id], w);
          if (b && b.owner !== a.owner && db - da < 0.9) c.lerp(C.border, 0.55 * smooth(20, 12, da));
        }
      }
      cAttr.setXYZ(i, c.r, c.g, c.b);
    }
    cAttr.needsUpdate = true;
  }

  makeFort(f, ownerColor) {
    const g = new THREE.Group();
    const R = f.region, L = f.level;
    const pal = {
      mountains: { wall: '#9b9890', roof: '#3d4450', trim: '#6d6a63' },
      seaside: { wall: '#ece6d8', roof: '#2f5f8f', trim: '#c9bfa8' },
      desert: { wall: '#bf8b5a', roof: '#9c6a3e', trim: '#d9b07a' },
    }[R];
    const M = k => new THREE.MeshStandardMaterial({ color: pal[k], roughness: 0.85, flatShading: R !== 'seaside' });
    const wall = M('wall'), roof = M('roof'), trim = M('trim');
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const tower = (x, z, h, r = 0.55) => {
      if (R === 'desert') {
        add(new THREE.BoxGeometry(r * 1.8, h, r * 1.8), wall, x, h / 2, z);
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.BoxGeometry(0.28, 0.3, 0.28), wall, x + dx * r * 0.7, h + 0.15, z + dz * r * 0.7);
      } else {
        add(new THREE.CylinderGeometry(r, r * 1.1, h, R === 'seaside' ? 16 : 7), wall, x, h / 2, z);
        add(new THREE.ConeGeometry(r * 1.25, r * 1.8, R === 'seaside' ? 16 : 7), roof, x, h + r * 0.9, z);
      }
    };
    // foundation
    add(new THREE.CylinderGeometry(3.2, 3.5, 0.5, R === 'desert' ? 4 : 10), trim, 0, 0.1, 0).rotation.y = Math.PI / 4;
    if (L === 0) {
      tower(0, 0, 2.2, 0.6);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(new THREE.CylinderGeometry(0.09, 0.11, 0.9, 4), trim, Math.cos(a) * 1.8, 0.75, Math.sin(a) * 1.8); }
    } else {
      const keepH = 2.4 + L * 0.7;
      if (R === 'desert') {
        add(new THREE.BoxGeometry(2, keepH, 2), wall, 0, keepH / 2, 0);
        if (f.capital || L >= 3) add(new THREE.SphereGeometry(0.95, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: f.capital ? '#d6a93a' : '#e3d3b4', roughness: 0.4, metalness: f.capital ? 0.6 : 0 }), 0, keepH, 0);
      } else {
        add(new THREE.BoxGeometry(1.8, keepH, 1.8), wall, 0, keepH / 2, 0);
        add(new THREE.ConeGeometry(1.45, 1.4, 4), roof, 0, keepH + 0.7, 0).rotation.y = Math.PI / 4;
      }
      const ring = L >= 2 ? 2.4 : 1.6, n = L >= 2 ? 4 : 2;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.PI / 4; tower(Math.cos(a) * ring, Math.sin(a) * ring, 1.6 + L * 0.35, 0.45); }
      if (L >= 2) for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2, w = add(new THREE.BoxGeometry(ring * 1.35, 0.9, 0.3), wall, Math.cos(a + Math.PI / 4 + Math.PI / 4) * ring * 0.72, 0.6, Math.sin(a + Math.PI / 2) * ring * 0.72);
        w.position.set(Math.cos(a) * ring * 0.72, 0.6, Math.sin(a) * ring * 0.72); w.rotation.y = -a + Math.PI / 2;
      }
      if (R === 'seaside' && (f.capital || L >= 3)) {
        tower(2.6, -1.4, 4.2, 0.4);
        const lamp = add(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff2b0', emissive: '#ffd660', emissiveIntensity: 2 }), 2.6, 4.4, -1.4);
        lamp.castShadow = false;
      }
      if (f.capital && R !== 'desert') add(new THREE.TorusGeometry(0.45, 0.1, 6, 12), new THREE.MeshStandardMaterial({ color: '#d6a93a', metalness: 0.7, roughness: 0.35 }), 0, keepH + 1.55, 0).rotation.x = Math.PI / 2;
    }
    // banner
    const poleH = (L === 0 ? 3.4 : 4.4 + L * 0.7);
    add(new THREE.CylinderGeometry(0.05, 0.05, poleH, 5), new THREE.MeshStandardMaterial({ color: '#2b2620' }), 0.0, poleH / 2 + 0.2, 0.0).position.x = L === 0 ? 0.75 : 0;
    const flagG = new THREE.PlaneGeometry(1.5, 0.9, 6, 2); flagG.translate(0.75, 0, 0);
    const flag = new THREE.Mesh(flagG, new THREE.MeshStandardMaterial({ color: ownerColor, side: THREE.DoubleSide, roughness: 0.7 }));
    flag.position.set(L === 0 ? 0.75 : 0, poleH - 0.25, 0); flag.castShadow = true; g.add(flag);
    // owner ring on the ground
    const ringM = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.1, 40), new THREE.MeshBasicMaterial({ color: ownerColor, transparent: true, opacity: 0.85 }));
    ringM.rotation.x = -Math.PI / 2; ringM.position.y = 0.38; g.add(ringM);
    // states
    const shield = new THREE.Mesh(new THREE.SphereGeometry(4.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#8fd6ff', transparent: true, opacity: 0.18, emissive: '#3aa0d8', emissiveIntensity: 0.4, depthWrite: false }));
    g.add(shield);
    const alert = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.9, 40), new THREE.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.8, depthWrite: false }));
    alert.rotation.x = -Math.PI / 2; alert.position.y = 0.42; g.add(alert);
    const sel = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.16, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffd76a' }));
    sel.rotation.x = Math.PI / 2; sel.position.y = 0.5; sel.visible = false; g.add(sel);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 7, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 3; hit.userData.hit = true; g.add(hit);
    g.userData = { flag, shield, alert, sel };
    return g;
  }

  selectFort(id) {
    for (const [k, o] of Object.entries(this.fortObjs)) o.sel.visible = k === id;
    this.selected = id;
  }

  flyTo(pos, dist = 48) {
    const ctl = this.mapCtl, cam = this.mapCam;
    const t0 = ctl.target.clone(), c0 = cam.position.clone();
    const t1 = new THREE.Vector3(pos.x, 0, pos.z);
    const dir = c0.clone().sub(t0).normalize();
    const c1 = t1.clone().add(dir.multiplyScalar(dist));
    this.tweens.push({ dur: 0.9, t: 0, fn: k => { ctl.target.lerpVectors(t0, t1, k); cam.position.lerpVectors(c0, c1, k); } });
  }

  // ---------------- Battle ----------------
  initBattle() {
    const s = this.batScene = new THREE.Scene();
    const cam = this.batCam = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
    const ctl = this.batCtl = new OrbitControls(cam, this.canvas);
    // The battle view starts locked so clicks and taps on pieces never turn the board.
    // No damping: when the view is unlocked, the board stops the moment you let go.
    ctl.enableDamping = false; ctl.enablePan = false; ctl.minDistance = 7; ctl.maxDistance = 22;
    ctl.minPolarAngle = 0.15; ctl.maxPolarAngle = 1.25; ctl.enabled = false;
    this.camFree = false; ctl.enableRotate = false; ctl.enableZoom = false;
    this.batHemi = new THREE.HemisphereLight('#ffffff', '#555', 0.8); s.add(this.batHemi);
    const sun = this.batSun = new THREE.DirectionalLight('#fff', 2.5);
    sun.position.set(6, 14, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
    sun.shadow.bias = -0.0004; sun.shadow.camera.updateProjectionMatrix(); s.add(sun);
    this.board = new THREE.Group(); s.add(this.board);
    this.env = new THREE.Group(); s.add(this.env);
    this.pieceRoot = new THREE.Group(); s.add(this.pieceRoot);
    this.squares = []; this.marks = [];
    const sqG = new THREE.BoxGeometry(0.975, 0.12, 0.975); // the gaps show the inlay beneath as fine lines
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(sqG, new THREE.MeshStandardMaterial({ roughness: 0.6, envMapIntensity: 0.5 }));
      const f = i & 7, r = i >> 3;
      m.position.set(f - 3.5, -0.06, 3.5 - r); m.receiveShadow = true; m.userData.sq = i;
      this.board.add(m); this.squares.push(m);
      const tint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      tint.rotation.x = -Math.PI / 2; tint.position.set(f - 3.5, 0.004, 3.5 - r); this.board.add(tint);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), new THREE.MeshBasicMaterial({ color: '#16241f', transparent: true, opacity: 0.55, depthWrite: false }));
      dot.rotation.x = -Math.PI / 2; dot.position.set(f - 3.5, 0.008, 3.5 - r); dot.visible = false; this.board.add(dot);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 32), new THREE.MeshBasicMaterial({ color: '#c0392b', transparent: true, opacity: 0.85, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(f - 3.5, 0.009, 3.5 - r); ring.visible = false; this.board.add(ring);
      this.marks.push({ tint, dot, ring });
    }
    this.inlay = new THREE.Mesh(new THREE.BoxGeometry(8.02, 0.1, 8.02), new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    this.inlay.position.y = -0.075; this.inlay.receiveShadow = true; this.board.add(this.inlay);
    this.edge = new THREE.Mesh(new THREE.BoxGeometry(8.26, 0.1, 8.26), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.4, envMapIntensity: 0.8 }));
    this.edge.position.y = -0.08; this.edge.receiveShadow = true; this.board.add(this.edge);
    this.frame3 = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.34, 9.1), new THREE.MeshStandardMaterial({ roughness: 0.7, envMapIntensity: 0.4 }));
    this.frame3.position.y = -0.22; this.frame3.receiveShadow = true; this.frame3.castShadow = true; this.board.add(this.frame3);
    this.coordRoot = new THREE.Group(); this.board.add(this.coordRoot);
    this.pieces = new Map(); // sq -> mesh
    this.geoCache = {};
    // Soft studio reflections, so polished and metal trims read as real materials.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.topView = false;
  }

  pieceMats(style, side) {
    const k = style + side;
    if (this.matCache?.[k]) return this.matCache[k];
    this.matCache = this.matCache || {};
    const S = PIECE_STYLE[style], [c, r, m] = S[side], [tc, tr, tm] = S['t' + side];
    return (this.matCache[k] = {
      body: new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: S.flat, envMapIntensity: 0.7 }),
      trim: new THREE.MeshStandardMaterial({ color: tc, roughness: tr, metalness: tm, flatShading: S.flat, envMapIntensity: 1 }),
    });
  }

  // Classic tournament shapes (outlines in pieces.js), turned on a lathe, with the details each piece is known by.
  pieceGeos(style, type) {
    const key = style + type;
    if (this.geoCache[key]) return this.geoCache[key];
    const seg = PIECE_STYLE[style].seg, parts = [];
    const add = (geo, x, y, z, trim = false) => { geo.translate(x, y, z); parts.push({ geo, trim }); };
    parts.push({ geo: lathe(PROFILES[type], seg), trim: false });
    const round = (r, y, trim = false) => add(new THREE.SphereGeometry(r, Math.max(seg, 12), Math.max(8, seg >> 1)), 0, y, 0, trim);
    switch (type) {
      case 'p': round(0.13, 0.55); break;
      case 'r': // six upright battlements around the rim, each square to the tower
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2, b = new THREE.BoxGeometry(0.12, 0.085, 0.065);
          b.rotateY(-a - Math.PI / 2); add(b, Math.cos(a) * 0.218, 0.762, Math.sin(a) * 0.218);
        }
        break;
      case 'b': { // the mitre's diagonal cut and the bead on top
        const slit = new THREE.BoxGeometry(0.026, 0.13, 0.335); slit.rotateZ(0.62);
        add(slit, 0, 0.73, 0, true); round(0.046, 0.925, true); break;
      }
      case 'q': // a crown of points and an orb
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * Math.PI * 2, c = new THREE.ConeGeometry(0.032, 0.085, 8);
          add(c, Math.cos(a) * 0.185, 0.915, Math.sin(a) * 0.185, true);
        }
        round(0.058, 0.955, true); break;
      case 'k': // an upright cross
        add(new THREE.BoxGeometry(0.068, 0.22, 0.068), 0, 1.1, 0, true);
        add(new THREE.BoxGeometry(0.19, 0.065, 0.068), 0, 1.12, 0, true); break;
      case 'n': { // the carved head, eyes and a short mane
        const h = new THREE.ExtrudeGeometry(knightShape(), { depth: KNIGHT_DEPTH, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 3, curveSegments: 10 });
        h.translate(0, KNIGHT_LIFT, -KNIGHT_DEPTH / 2); parts.push({ geo: h, trim: false });
        for (const z of [-1, 1]) add(new THREE.SphereGeometry(0.026, 10, 8), 0.175, KNIGHT_LIFT + 0.515, z * (KNIGHT_DEPTH / 2 + 0.022), true);
        for (let i = 0; i < 4; i++) {
          const t = i / 3, m = new THREE.BoxGeometry(0.06, 0.055, KNIGHT_DEPTH * 0.55); m.rotateZ(0.9 - t * 0.5);
          add(m, -0.04 - t * 0.15, KNIGHT_LIFT + 0.64 - t * 0.19, 0, true);
        }
        break;
      }
    }
    // a thin band on the bead of the foot
    add(new THREE.TorusGeometry(0.312, 0.017, 8, Math.max(seg, 24)).rotateX(Math.PI / 2), 0, 0.087, 0, true);
    return (this.geoCache[key] = parts);
  }

  makePiece(p, styles) {
    const side = p === p.toUpperCase() ? 'w' : 'b', type = p.toLowerCase(), style = styles[side];
    const mats = this.pieceMats(style, side), g = new THREE.Group();
    for (const part of this.pieceGeos(style, type)) {
      const m = new THREE.Mesh(part.geo, part.trim ? mats.trim : mats.body);
      m.castShadow = true; m.receiveShadow = true; g.add(m);
    }
    g.scale.setScalar(SCALE[type]);
    // Knights show their profile to the players, turned a little toward the opponent, as on a real board.
    if (type === 'n') g.rotation.y = side === 'w' ? 0.35 : Math.PI + 0.35;
    g.userData.piece = p;
    return g;
  }

  showBattle({ theme, styles, orientation }) {
    this.mode = 'battle'; this.styles = styles; this.orientation = orientation;
    this.mapCtl.enabled = false; this.batCtl.enabled = true;
    for (const el of Object.values(this.labels)) el.style.display = 'none';
    const T = BOARD_THEME[theme];
    const grain = grainTexture(T.grain, theme.length);
    this.squares.forEach((m, i) => {
      const mat = m.material, light = ((i & 7) + (i >> 3)) % 2;
      mat.color.set(light ? T.light : T.dark); mat.roughness = T.rough;
      mat.map?.dispose(); mat.map = grain.clone(); mat.map.needsUpdate = true;
      mat.map.repeat.set(0.5, 0.5); mat.map.offset.set(((i * 37) % 8) / 8, ((i * 53) % 8) / 8); // each square shows a different patch
      mat.needsUpdate = true;
    });
    this.inlay.material.color.set(T.line); this.edge.material.color.set(T.edge);
    this.frame3.material.color.set(T.frame);
    this.frame3.material.map?.dispose(); this.frame3.material.map = grainTexture(T.grain, 7); this.frame3.material.needsUpdate = true;
    this.batScene.background = col(T.sky);
    this.batScene.fog = new THREE.Fog(T.sky, T.fog[0], T.fog[1]);
    this.batSun.color.set(T.sun[0]); this.batSun.intensity = T.sun[1]; this.batHemi.intensity = T.amb;
    this.batSun.position.set(theme === 'desert' ? -9 : 6, theme === 'desert' ? 9 : 14, 8);
    this.buildCoords(T.ink);
    this.buildEnv(theme, T);
    for (const m of this.pieces.values()) this.pieceRoot.remove(m);
    this.pieces.clear();
    this.resetBattleCamera();
  }

  resetBattleCamera() {
    const s = this.orientation === 'b' ? -1 : 1;
    this.batCtl.minPolarAngle = this.topView ? 0 : 0.15;
    if (this.topView) { this.batCtl.target.set(0, 0, 0); this.batCam.position.set(0, 13.5, 0.02 * s); }
    else { this.batCtl.target.set(0, 0, 0.4 * s); this.batCam.position.set(0, 10.5, 9.6 * s); }
    this.fitBattleCamera();
    this.batCtl.update();
  }

  // Straight down over the board, like a printed diagram, or the usual 3D angle.
  setTopView(on) { this.topView = !!on; this.resetBattleCamera(); }

  // Let the player turn and zoom the battle view, or lock it in place.
  setBattleCameraFree(on) {
    this.camFree = !!on;
    this.batCtl.enableRotate = this.camFree; this.batCtl.enableZoom = this.camFree;
  }

  fitBattleCamera() {
    if (!this.batCam) return;
    const a = this.batCam.aspect;
    this.batCam.fov = a < 0.8 ? 58 : a < 1.2 ? 48 : 40;
    this.batCam.updateProjectionMatrix();
  }

  buildCoords(ink) {
    this.coordRoot.clear();
    const tex = t => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'); x.fillStyle = ink; x.font = '600 44px Alegreya Sans, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 32, 34);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
    };
    const flip = this.orientation === 'b';
    const place = (t, x, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: tex(t), transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; if (flip) m.rotation.z = Math.PI; m.position.set(x, -0.045, z); this.coordRoot.add(m);
    };
    for (let i = 0; i < 8; i++) {
      place('abcdefgh'[i], i - 3.5, flip ? -4.27 : 4.27);
      place(String(i + 1), flip ? 4.27 : -4.27, 3.5 - i);
    }
  }

  // The surroundings stay quiet and further back, so the board is the clearest thing on screen.
  buildEnv(theme, T) {
    this.env.clear(); this.snow = null; this.waves = null;
    const rand = (() => { let a = 11; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
    const ground = new THREE.PlaneGeometry(120, 120, 90, 90); ground.rotateX(-Math.PI / 2);
    const gp = ground.attributes.position;
    // A square table under the board, a shade darker than the frame.
    const tableC = col(T.frame).multiplyScalar(0.62);
    const table = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.6, 10.4), new THREE.MeshStandardMaterial({ color: tableC, roughness: 0.85, envMapIntensity: 0.3 }));
    table.position.y = -1.2; table.receiveShadow = true; this.env.add(table);
    if (theme === 'seaside') {
      const gm = new THREE.MeshStandardMaterial({ color: T.ground, roughness: 0.25, metalness: 0.1, envMapIntensity: 0.4 });
      const w = new THREE.Mesh(ground, gm); w.position.y = -2.4; this.env.add(w); this.waves = w;
      for (const [x, z] of [[-26, -34], [30, -40]]) {
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(2.4, 0); sh.lineTo(0, 4); sh.lineTo(0, 0);
        const b = new THREE.Group();
        b.add(new THREE.Mesh(new THREE.BoxGeometry(5, 1, 1.8), new THREE.MeshStandardMaterial({ color: '#5b3b24' })));
        const sail = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: '#f3ede0', side: THREE.DoubleSide })); sail.position.set(-0.8, 0.5, 0); b.add(sail);
        b.position.set(x, -2, z); b.rotation.y = x; this.env.add(b);
      }
    } else {
      for (let i = 0; i < gp.count; i++) {
        const x = gp.getX(i), z = gp.getZ(i), d = Math.hypot(x, z);
        let y = theme === 'desert' ? Math.sin(x * 0.18 + z * 0.07) * Math.sin(z * 0.15) * 1.6 + fbm(x * 0.05, z * 0.05) * 2 : fbm(x * 0.08, z * 0.08) * 1.6;
        y *= smooth(10, 18, d);
        if (theme === 'mountains') y += smooth(30, 58, d) * (10 + fbm(x * 0.06, z * 0.06) * 16);
        gp.setY(i, y - 2.4);
      }
      ground.computeVertexNormals();
      const g = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ color: T.ground, roughness: 1, flatShading: theme === 'mountains', envMapIntensity: 0.2 }));
      g.receiveShadow = true; this.env.add(g);
      if (theme === 'mountains') {
        const pine = new THREE.ConeGeometry(0.9, 3.2, 7); pine.translate(0, 1.6, 0);
        const pm = new THREE.MeshStandardMaterial({ color: '#3a5646', flatShading: true });
        for (let i = 0; i < 22; i++) {
          const a = rand() * Math.PI * 2, d = 17 + rand() * 16, m = new THREE.Mesh(pine, pm);
          m.position.set(Math.cos(a) * d, -2.4 + fbm(Math.cos(a) * d * 0.08, Math.sin(a) * d * 0.08) * 1.6 * smooth(10, 18, d) + smooth(30, 58, d) * 10, Math.sin(a) * d);
          m.scale.setScalar(0.7 + rand() * 0.7); this.env.add(m);
        }
        const N = 260, pos = new Float32Array(N * 3);
        for (let i = 0; i < N; i++) pos.set([(rand() - 0.5) * 34, rand() * 14, (rand() - 0.5) * 34], i * 3);
        const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.snow = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.06, transparent: true, opacity: 0.6, depthWrite: false }));
        this.env.add(this.snow);
      } else {
        const trunk = new THREE.CylinderGeometry(0.14, 0.22, 4, 6); trunk.translate(0, 2, 0);
        const leaf = new THREE.ConeGeometry(0.5, 2.6, 4); leaf.rotateZ(Math.PI / 2); leaf.translate(1.3, 0, 0);
        const tm = new THREE.MeshStandardMaterial({ color: '#7a5a37' }), lm = new THREE.MeshStandardMaterial({ color: '#4d7f45', flatShading: true });
        for (let i = 0; i < 8; i++) {
          const a = rand() * Math.PI * 2, d = 16 + rand() * 12, p = new THREE.Group();
          const t = new THREE.Mesh(trunk, tm); t.rotation.z = (rand() - 0.5) * 0.3; p.add(t);
          for (let j = 0; j < 6; j++) { const l = new THREE.Mesh(leaf, lm); l.position.y = 4; l.rotation.y = j / 6 * Math.PI * 2; l.rotation.z = -0.35; p.add(l); }
          p.position.set(Math.cos(a) * d, -2.4 + (Math.sin(Math.cos(a) * d * 0.18 + Math.sin(a) * d * 0.07) * Math.sin(Math.sin(a) * d * 0.15) * 1.6) * smooth(10, 18, d), Math.sin(a) * d);
          p.scale.setScalar(0.8 + rand() * 0.4); this.env.add(p);
        }
      }
    }
  }

  setPosition(board) {
    // A new position cancels the board update of any move animation still running.
    this.animSeq = (this.animSeq || 0) + 1;
    for (const m of this.pieces.values()) this.pieceRoot.remove(m);
    this.pieces.clear();
    board.forEach((p, sq) => { if (p) this.placeNew(p, sq); });
  }

  placeNew(p, sq) {
    const m = this.makePiece(p, this.styles);
    m.position.set((sq & 7) - 3.5, 0, 3.5 - (sq >> 3));
    m.traverse(o => { o.userData.sq = sq; });
    this.pieceRoot.add(m); this.pieces.set(sq, m);
    return m;
  }

  // Animate a move, then reconcile with the resulting board.
  animateMove(m, boardAfter, onDone) {
    const mover = this.pieces.get(m.from);
    const capSq = m.flag === 'ep' ? m.to + (m.p === 'P' ? -8 : 8) : m.to;
    const victim = this.pieces.get(capSq);
    const to = new THREE.Vector3((m.to & 7) - 3.5, 0, 3.5 - (m.to >> 3));
    let rook = null;
    const seq = (this.animSeq = (this.animSeq || 0) + 1);
    // The moving piece (and a castling rook) leave the piece map while they travel, so remove them
    // from the scene here: left behind, they sat invisibly on top of the new piece and answered clicks
    // with their old square, which made pieces that had moved impossible to capture.
    const finish = () => {
      if (mover) this.pieceRoot.remove(mover);
      if (rook) this.pieceRoot.remove(rook);
      if (seq === this.animSeq) this.setPosition(boardAfter);
      onDone?.();
    };
    if (!mover) return finish();
    this.pieces.delete(m.from);
    const from = mover.position.clone(), knight = m.p.toLowerCase() === 'n';
    if (victim && victim !== mover) {
      this.pieces.delete(capSq);
      this.tweens.push({ dur: 0.35, delay: 0.22, t: 0, fn: k => { victim.position.y = -k * 0.6; victim.scale.setScalar(Math.max(0.01, 1 - k)); }, end: () => this.pieceRoot.remove(victim) });
    }
    rook = null; let rFrom, rTo;
    if (m.flag === 'K' || m.flag === 'Q') {
      const rs = m.flag === 'K' ? m.from + 3 : m.from - 4, rt = m.flag === 'K' ? m.from + 1 : m.from - 1;
      rook = this.pieces.get(rs); this.pieces.delete(rs);
      if (rook) { rFrom = rook.position.clone(); rTo = new THREE.Vector3((rt & 7) - 3.5, 0, 3.5 - (rt >> 3)); }
    }
    this.tweens.push({
      dur: 0.42, t: 0, fn: k => {
        mover.position.lerpVectors(from, to, k);
        mover.position.y = Math.sin(k * Math.PI) * (knight ? 0.9 : 0.25);
        if (rook) rook.position.lerpVectors(rFrom, rTo, k);
      }, end: finish,
    });
  }

  setMarks({ selected = -1, targets = [], last = null, check = -1 } = {}) {
    this.marks.forEach((mk, i) => {
      const t = targets.find(x => x.sq === i);
      mk.dot.visible = !!t && !t.cap; mk.ring.visible = !!t && t.cap;
      let c = null, o = 0;
      if (last && (i === last.from || i === last.to)) { c = '#f2c94c'; o = 0.38; }
      if (i === selected) { c = '#7bd389'; o = 0.55; }
      if (i === check) { c = '#ff3b2f'; o = 0.6; }
      if (c) mk.tint.material.color.set(c); mk.tint.material.opacity = o;
    });
    for (const [sq, m] of this.pieces) m.position.y = sq === selected ? 0.18 : 0;
  }

  showMap() {
    this.mode = 'map'; this.mapCtl.enabled = true; this.batCtl.enabled = false;
    for (const el of Object.values(this.labels)) el.style.display = '';
  }

  // ---------------- input and loop ----------------
  bindPointer() {
    let down = null;
    const cv = this.canvas;
    cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) { down = null; return; }
      down = null; this.pick(e, true);
    });
    cv.addEventListener('pointermove', e => { if (!down && e.pointerType === 'mouse') this.pick(e, false); });
  }

  pick(e, click) {
    const r = this.canvas.getBoundingClientRect();
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (this.mode === 'map') {
      this.ray.setFromCamera(this.ptr, this.mapCam);
      const hits = this.ray.intersectObjects(this.fortRoot.children, true).filter(h => h.object.userData.fort);
      const id = hits[0]?.object.userData.fort || null;
      this.canvas.style.cursor = id ? 'pointer' : 'grab';
      if (click) this.onFortClick?.(id);
    } else {
      this.ray.setFromCamera(this.ptr, this.batCam);
      const hits = this.ray.intersectObjects([...this.pieceRoot.children, ...this.squares], true).filter(h => h.object.userData.sq != null);
      // Every square under the pointer, nearest first: a click on a tall piece also passes over squares
      // behind it, and the game picks the one that makes sense (for example the piece you can capture).
      const sqs = [...new Set(hits.map(h => h.object.userData.sq))];
      const sq = sqs.length ? sqs[0] : null;
      this.canvas.style.cursor = sq != null ? 'pointer' : this.camFree ? 'grab' : 'default';
      if (click && sq != null) this.onSquareClick?.(sq, sqs);
    }
  }

  setLabel(id, html, cls) {
    let el = this.labels[id];
    if (!el) {
      el = this.labels[id] = document.createElement('button');
      el.className = 'flabel'; el.type = 'button';
      el.addEventListener('click', () => this.onFortClick?.(id));
      this.labelLayer.appendChild(el);
    }
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
    el.className = 'flabel ' + (cls || '');
    if (this.mode !== 'map') el.style.display = 'none';
  }

  removeLabel(id) { this.labels[id]?.remove(); delete this.labels[id]; }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05), time = this.clock.elapsedTime;
    this.tweens = this.tweens.filter(tw => {
      if (tw.delay > 0) { tw.delay -= dt; return true; }
      tw.t += dt; const k = Math.min(1, tw.t / tw.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      tw.fn(e); if (k >= 1) { tw.end?.(); return false; } return true;
    });
    if (this.mode === 'map') {
      this.mapCtl.update();
      const t = this.mapCtl.target; t.x = clamp(t.x, -60, 60); t.z = clamp(t.z, -45, 45); t.y = 0;
      for (const o of Object.values(this.fortObjs)) {
        if (o.flag) o.flag.rotation.y = Math.sin(time * 2 + o.group.position.x) * 0.25;
        if (o.alert.visible) o.alert.material.opacity = 0.45 + Math.sin(time * 5) * 0.35;
        if (o.sel.visible) o.sel.rotation.z = time * 0.6;
      }
      this.boats?.forEach((b, i) => { b.position.y = Math.sin(time * 1.5 + i) * 0.15; b.rotation.z = Math.sin(time + i) * 0.06; });
      if (this.water) this.water.material.opacity = 0.84 + Math.sin(time) * 0.03;
      this.renderer.render(this.mapScene, this.mapCam);
      this.positionLabels();
    } else {
      this.batCtl.update();
      if (this.snow) {
        const p = this.snow.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 0.8; if (y < -1) y = 13; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(time + i) * dt * 0.15); }
        p.needsUpdate = true;
      }
      if (this.waves) {
        const p = this.waves.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * 0.4 + time * 1.4) * 0.12 + Math.cos(z * 0.35 + time) * 0.12); }
        p.needsUpdate = true; this.waves.geometry.computeVertexNormals();
      }
      this.renderer.render(this.batScene, this.batCam);
    }
    this.onFrame?.(dt);
  }

  positionLabels() {
    const v = new THREE.Vector3(), w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    for (const [id, el] of Object.entries(this.labels)) {
      const o = this.fortObjs[id]; if (!o) continue;
      v.copy(o.group.position); v.y += 7.2; v.project(this.mapCam);
      const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      el.style.visibility = vis ? 'visible' : 'hidden';
      el.style.transform = `translate(-50%,-100%) translate(${(v.x * 0.5 + 0.5) * w}px,${(-v.y * 0.5 + 0.5) * h}px)`;
    }
  }
}
