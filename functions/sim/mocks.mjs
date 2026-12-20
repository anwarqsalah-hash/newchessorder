// In-memory stand-ins for the Firebase server SDKs, enough to run functions/*.js in Node without the network.
// Firestore: documents, collections, where/orderBy/limit, transactions (reads see committed state, writes apply on
// commit), FieldValue.serverTimestamp/increment/delete, dotted update paths and lastUpdateTime preconditions.
export const store = new Map(); // path -> { data, updateTime }
let clock = 1;
const ts = ms => ({ toMillis: () => ms, _ts: true });
const SENT = { server: Symbol('server'), del: Symbol('delete') };
export const FieldValue = {
  serverTimestamp: () => ({ _fv: SENT.server }),
  increment: n => ({ _fv: 'inc', n }),
  delete: () => ({ _fv: SENT.del }),
};
export function deepClone(v) {
  if (v && typeof v === 'object') {
    if (v._ts) return ts(v.toMillis());
    if (Array.isArray(v)) return v.map(deepClone);
    const o = {}; for (const [k, x] of Object.entries(v)) o[k] = deepClone(x); return o;
  }
  return v;
}
function resolve(v, old) {
  if (v && typeof v === 'object' && v._fv) {
    if (v._fv === SENT.server) return ts(Date.now());
    if (v._fv === 'inc') return (typeof old === 'number' ? old : 0) + v.n;
    if (v._fv === SENT.del) return SENT.del;
  }
  if (v && typeof v === 'object' && !v._ts && !Array.isArray(v)) { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = resolve(x, old?.[k]); return o; }
  return deepClone(v);
}
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function setPath(o, p, v) {
  const ks = p.split('.'); let a = o;
  for (const k of ks.slice(0, -1)) { if (typeof a[k] !== 'object' || a[k] === null) a[k] = {}; a = a[k]; }
  const last = ks[ks.length - 1];
  if (v === SENT.del) delete a[last]; else a[last] = v;
}
class Snap {
  constructor(path, rec) { this.ref = new DocRef(path); this.id = this.ref.id; this.exists = !!rec; this._d = rec ? deepClone(rec.data) : undefined; this.updateTime = rec ? rec.updateTime : null; this.createTime = this.updateTime; }
  data() { return this._d === undefined ? undefined : deepClone(this._d); }
  get(f) { return this._d === undefined ? undefined : deepClone(getPath(this._d, f)); }
}
function write(path, kind, data, opts = {}) {
  const rec = store.get(path);
  if (opts.lastUpdateTime != null && (!rec || rec.updateTime !== opts.lastUpdateTime)) throw Object.assign(new Error('FAILED_PRECONDITION: stale'), { code: 9 });
  if (kind === 'create' && rec) throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 });
  if (kind === 'update' && !rec) throw Object.assign(new Error(`NOT_FOUND: ${path}`), { code: 5 });
  if (kind === 'delete') { store.delete(path); return; }
  let base = kind === 'update' || (kind === 'set' && opts.merge) ? deepClone(rec?.data || {}) : {};
  for (const [k, v] of Object.entries(data)) {
    if (kind === 'update') setPath(base, k, resolve(v, getPath(base, k)));
    else if (opts.merge) { const r = resolve(v, base[k]); if (r === SENT.del) delete base[k]; else if (r && typeof r === 'object' && !r._ts && !Array.isArray(r) && base[k] && typeof base[k] === 'object') base[k] = { ...base[k], ...r }; else base[k] = r; }
    else { const r = resolve(v, undefined); if (r !== SENT.del) base[k] = r; }
  }
  const before = rec ? { data: deepClone(rec.data), updateTime: rec.updateTime } : null;
  store.set(path, { data: base, updateTime: ++clock });
  for (const l of listeners) l(path, before, store.get(path));
}
export const listeners = [];
class DocRef {
  constructor(path) { this.path = path; this.id = path.split('/').pop(); }
  get parent() { return new ColRef(this.path.split('/').slice(0, -1).join('/')); }
  collection(n) { return new ColRef(`${this.path}/${n}`); }
  async get() { return new Snap(this.path, store.get(this.path)); }
  async set(d, o) { write(this.path, 'set', d, o); }
  async update(d, o) { write(this.path, 'update', d, o); }
  async create(d) { write(this.path, 'create', d); }
  async delete(o) { write(this.path, 'delete', null, o); }
}
let autoId = 0;
class Query {
  constructor(path, filters = [], order = null, lim = null) { this.path = path; this.filters = filters; this.order = order; this.lim = lim; }
  where(f, op, v) { return new Query(this.path, [...this.filters, [f, op, v]], this.order, this.lim); }
  orderBy(f, dir = 'asc') { return new Query(this.path, this.filters, [f, dir], this.lim); }
  limit(n) { return new Query(this.path, this.filters, this.order, n); }
  async get() {
    const depth = this.path.split('/').length + 1;
    let docs = [...store.entries()].filter(([p]) => p.startsWith(this.path + '/') && p.split('/').length === depth).map(([p, r]) => new Snap(p, r));
    for (const [f, op, v] of this.filters) docs = docs.filter(d => {
      const x = d.get(f); const val = x && x._ts ? x.toMillis() : x;
      return op === '==' ? val === v : op === 'in' ? v.includes(val) : op === 'array-contains' ? (val || []).includes(v) : op === '<' ? val < v : op === '>' ? val > v : true;
    });
    if (this.order) { const [f, dir] = this.order; const k = d => { const x = d.get(f); return x?._ts ? x.toMillis() : x; }; docs.sort((a, b) => (k(a) > k(b) ? 1 : -1) * (dir === 'desc' ? -1 : 1)); }
    if (this.lim) docs = docs.slice(0, this.lim);
    return { docs, empty: !docs.length, size: docs.length, forEach: fn => docs.forEach(fn) };
  }
}
class ColRef extends Query {
  constructor(path) { super(path); this.id = path.split('/').pop(); }
  doc(id) { return new DocRef(`${this.path}/${id || `auto${++autoId}`}`); }
  async add(d) { const r = this.doc(); await r.set(d); return r; }
}
const db = {
  doc: p => new DocRef(p), collection: p => new ColRef(p),
  async runTransaction(fn) {
    const writes = [];
    const tx = {
      get: r => r.get(),
      set: (r, d, o) => { writes.push(() => write(r.path, 'set', d, o)); return tx; },
      update: (r, d) => { writes.push(() => write(r.path, 'update', d)); return tx; },
      create: (r, d) => { writes.push(() => write(r.path, 'create', d)); return tx; },
      delete: r => { writes.push(() => write(r.path, 'delete')); return tx; },
    };
    const out = await fn(tx);
    for (const w of writes) w();
    return out;
  },
};
export const getFirestore = () => db;
export const Timestamp = { fromMillis: ts };

// Realtime Database: just status/{uid} values the test sets.
export const presence = {};
export const getDatabase = () => ({ ref: p => ({ get: async () => ({ val: () => presence[p.split('/')[1]] ?? null }) }) });

// firebase-functions: the wrappers return the handlers so tests can call them.
export class HttpsError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
// Each function remembers the region it would be deployed to, as firebase-functions decides it at definition time.
const globalOpts = {};
const region = o => (o && typeof o === 'object' && o.region) || globalOpts.region || 'us-central1';
export const onCall = (a, b) => { const h = b || a; return Object.assign(req => h(req), { handler: h, region: region(b ? a : null) }); };
export const onSchedule = (o, h) => Object.assign(() => h({}), { handler: h, region: region(o) });
export const onDocumentUpdatedWithAuthContext = (p, h) => Object.assign(e => h(e), { handler: h, region: region(p) });
export const onDocumentCreated = (p, h) => Object.assign(e => h(e), { handler: h, region: region(p) });
export const logger = { info() {}, warn() {}, error: (...a) => console.error('  [logger.error]', ...a) };
export const setGlobalOptions = o => { Object.assign(globalOpts, o); };
export const initializeApp = () => {};
