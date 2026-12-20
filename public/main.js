// New Chess Order — screens, game flow and battles.
import { World3D, REGION_CENTER, STYLE_OF } from './scene.js';
import * as G from './game.js';
import { ChessGame, legalMoves, inCheck, kingSq, canMate, search, other } from './engine.js';
import * as O from './online.js';
import * as I from './i18n.js';
const { t } = I;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'nco-save-v1';
const save = () => { try { if (S) localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage unavailable */ } };
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mode = m => { const inWorld = document.body.classList.contains('in-world'); document.body.className = 'mode-' + m + (inWorld ? ' in-world' : ''); };

const EMB = {
  tower: '<path fill-rule="evenodd" d="M4 22V10.5l2-1.2V4h2.6v2.2h1.9V4h3v2.2h1.9V4H18v5.3l2 1.2V22h-5.6v-3.6a2.4 2.4 0 0 0-4.8 0V22zM11 10.3h2v3.4h-2z"/><path d="M3 22h18v1H3z" opacity=".55"/>',
  crescent: '<path d="M13.6 2.6A9.4 9.4 0 1 0 21 17.4 7.6 7.6 0 1 1 13.6 2.6z"/><path d="M16.90 6.10L17.69 8.31L20.04 8.38L18.18 9.82L18.84 12.07L16.90 10.75L14.96 12.07L15.62 9.82L13.76 8.38L16.11 8.31z"/>',
  star: '<path fill-rule="evenodd" d="M12.00 2.00L14.83 5.16L19.07 4.93L18.84 9.17L22.00 12.00L18.84 14.83L19.07 19.07L14.83 18.84L12.00 22.00L9.17 18.84L4.93 19.07L5.16 14.83L2.00 12.00L5.16 9.17L4.93 4.93L9.17 5.16zM8.6 12a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0z"/><path d="M10.4 12a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0z"/>',
  falcon: '<path fill-rule="evenodd" d="M12 2.6c1.3 0 2.2.9 2.5 2.1l6 3.1c1.4.8 2.1 2.3 2 4-2.1-1.5-4.5-2.2-6.8-2.2l-1.1 4.6 3.1 5.6-3.6-1.5L12 21.4l-2.1-3.1-3.6 1.5 3.1-5.6-1.1-4.6c-2.3 0-4.7.7-6.8 2.2-.1-1.7.6-3.2 2-4l6-3.1c.3-1.2 1.2-2.1 2.5-2.1zM11.3 5.3h1.4v1.4h-1.4z"/>',
  lion: '<path fill-rule="evenodd" d="M12.00 1.60L14.12 4.28L17.30 3.02L17.80 6.40L21.18 6.90L19.92 10.08L22.60 12.20L19.92 14.32L21.18 17.50L17.80 18.00L17.30 21.38L14.12 20.12L12.00 22.80L9.88 20.12L6.70 21.38L6.20 18.00L2.82 17.50L4.08 14.32L1.40 12.20L4.08 10.08L2.82 6.90L6.20 6.40L6.70 3.02L9.88 4.28zM5.8 12.6a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0 -12.4 0z"/><path d="M8.649999999999999 11.2a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0zM13.25 11.2a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0z"/><path d="M10.2 14.1h3.6L12 16z"/><path d="M12 16v1.2M10.4 17.5c.9.6 2.3.6 3.2 0" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>',
  horse: '<path fill-rule="evenodd" d="M6.5 22h11.8v-2.1c0-3.4-1.1-6.4-2.9-8.9l1.6-3.6-2.1-.9-.6-3.1-2 2.1C8.9 5.9 6.2 8.2 5.6 11.6l-.6 3.2 2.8.5 2.6-2.3 1.7.7C9.7 15.7 7.4 18.1 6.5 20.4zM11.1 8.4a.95.95 0 1 0 0 1.9.95.95 0 1 0 0-1.9z"/><path d="M5.5 22.4h13.6v1.2H5.5z" opacity=".55"/>',
  swords: '<g transform="rotate(-42 12 12) translate(12 12) scale(1.06) translate(-12 -12)"><path d="M12 1.6l1.3 2.3v10.6h-2.6V3.9z"/><path d="M7.6 14.5h8.8v1.9H7.6z"/><path d="M11.1 16.4h1.8v3.5h-1.8z"/><circle cx="12" cy="21.2" r="1.5"/></g><g transform="rotate(42 12 12) translate(12 12) scale(1.06) translate(-12 -12)"><path d="M12 1.6l1.3 2.3v10.6h-2.6V3.9z"/><path d="M7.6 14.5h8.8v1.9H7.6z"/><path d="M11.1 16.4h1.8v3.5h-1.8z"/><circle cx="12" cy="21.2" r="1.5"/></g>',
  crown: '<path fill-rule="evenodd" d="M3.2 17.6L2 7.6l5.4 4.1L12 3.6l4.6 8.1L22 7.6l-1.2 10zM11 12.6l1-1.6 1 1.6-1 1.6z"/><path d="M3.2 19h17.6v2.6H3.2z"/><path d="M0.7 6.4a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM10.7 2.6a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM20.7 6.4a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0z"/>',
  palm: '<path d="M10.6 22.4c.4-3.6.8-7.2 1.2-10.6h.6c.5 3.4.9 7 1.2 10.6z"/><path d="M12 11.6C10.2 7.9 6.2 6.9 2.4 8.9c3.4-.4 6.4.8 9.6 2.7z"/><path d="M12 11.6c1.8-3.7 5.8-4.7 9.6-2.7-3.4-.4-6.4.8-9.6 2.7z"/><path d="M12 11.4C11.2 7.6 8.2 5.2 4.6 5.3c3 1 5.5 3.1 7.4 6.1z"/><path d="M12 11.4c.8-3.8 3.8-6.2 7.4-6.1-3 1-5.5 3.1-7.4 6.1z"/><path d="M12 11.2c-.9-3.4-.4-6.4 1.5-8.6-.4 3-.4 5.8-1.5 8.6z"/><path d="M9.85 12.9a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0zM12.149999999999999 12.9a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0 -2.1 0z"/>',
  wave: '<path d="M2.5 13.5C2.5 7.7 6.8 3.5 12.3 3.5c3.6 0 6.3 1.9 7 4.6-1.4-1-3-1.4-4.5-1-2.4.6-3.4 3-2.4 4.9.8 1.4 2.5 1.8 3.7 1-.5 2.1-2.5 3.5-5.2 3.5H2.5z"/><path d="M2 18.6c2.4 0 3-1.8 5-1.8s2.6 1.8 5 1.8 3-1.8 5-1.8 2.6 1.8 5 1.8V21H2z"/>',
};
const LORD_EMB = { rashid: 'tower', dalia: 'star', yusuf: 'wave', marwa: 'crescent', tariq: 'falcon', salma: 'palm', free: 'tower' };
const ICON = {
  shield: '<svg viewBox="0 0 24 24" fill="#8fd6ff"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/></svg>',
  swords: '<svg viewBox="0 0 24 24" fill="none" stroke="#ff6b5a" stroke-width="2.4"><path d="M4 4l10 10M14 18l4-4M20 4L10 14M10 18l-4-4M4 20l3-3M20 20l-3-3"/></svg>',
  crown: '<svg viewBox="0 0 24 24" fill="#d6ae55"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z"/></svg>',
  dove: '<svg viewBox="0 0 24 24" fill="#f2ecdd"><path d="M3 13c4 0 6-2 8-6 1 3 3 4 6 4l4-2-2 4c-1 4-5 7-10 7l-3 2 1-4c-2-1-3-3-4-5z"/></svg>',
  gold: '<svg viewBox="0 0 24 24" fill="#d6ae55"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 10h5a2 2 0 0 1 0 4H9" stroke="#3b2c08" stroke-width="2" fill="none"/></svg>',
  fort: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 21V10h3V7h3v3h2V5h2v5h2V7h3v3h3v11h-7v-5h-4v5z"/></svg>',
  rating: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>',
  traitor: '<svg viewBox="0 0 24 24" fill="#ff6b5a"><path d="M14.5 2.5l2 2-8.6 8.6-2-2zM5.2 12.4l6.4 6.4-1.4 1.4-1.6-1.6-3 3-1.6-1.6 3-3-1.6-1.6z"/></svg>',
  king: '<svg viewBox="0 0 24 24" fill="#f4d27a" stroke="#6b4e12" stroke-width="1"><path d="M3 8l4.5 3.5L12 4l4.5 7.5L21 8l-2 11H5z"/><circle cx="12" cy="15" r="1.6" fill="#9c2235"/></svg>',
  ally: '<svg viewBox="0 0 24 24" fill="none" stroke="#8fd6ff" stroke-width="2.2"><path d="M3 12l4-4 4 3 3-3 7 6M7 15l3 3M10 13l4 4M13 11l4 4"/></svg>',
};
const emb = (id, color, emblem) => `<span class="emb" style="background:${esc(color)};color:${lum(color) > 0.6 ? '#1b1a16' : '#fff'}"><svg viewBox="0 0 24 24">${EMB[emblem] || EMB.tower}</svg></span>`;
function lum(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255; }

let S = null;      // saved game state
let B = null;      // live battle
let introPreview = null;
// The online world (shared by real players) while it is open; see the "persistent multiplayer worlds" section.
const WORLD = { on: false, id: null, forts: {}, members: {}, challenges: {}, negotiations: {}, truces: {}, alliances: {}, events: {}, players: {}, realms: {}, presence: null, unsubs: [], selected: null };

const W = new World3D($('#world'), $('#labels'));
W.colorFn = id => (WORLD.on ? worldColor(id) : G.colorFor(S || introPreview, id));
W.onFortClick = id => { if (!document.body.classList.contains('mode-map')) return; if (WORLD.on) worldSelect(id); else select(id); };

// ---------------- toasts, modal ----------------
function toast(text, kind = '') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 4200);
}
let modalClose = null;
function openModal(html, { wide = false, dismiss = true, onClose = null, localized = false } = {}) {
  const box = $('#mbox');
  box.className = 'box panel' + (wide ? ' wide' : '');
  // Screens translated so far follow the chosen language; the rest stay in English.
  box.dir = localized ? I.dir() : 'ltr'; box.lang = localized ? I.lang() : 'en';
  box.innerHTML = (dismiss ? `<button class="close" data-x aria-label="${localized && I.isAr() ? 'إغلاق' : 'Close'}">×</button>` : '') + html;
  $('#modal').classList.add('on');
  modalClose = dismiss ? () => { closeModal(); onClose?.(); } : null;
  box.querySelector('[data-x]')?.addEventListener('click', modalClose);
  box.querySelector('button:not([data-x]), input')?.focus();
  return box;
}
function closeModal() { $('#modal').classList.remove('on'); $('#mbox').innerHTML = ''; modalClose = null; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && modalClose) modalClose(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && modalClose) modalClose(); });

// ---------------- intro ----------------
const LAND_ART = {
  mountains: '<svg viewBox="0 0 120 80"><rect width="120" height="80" fill="#bcd0e0"/><path d="M0 70L28 26l14 18 22-34 24 36 12-12 20 36z" fill="#6f7a86"/><path d="M28 26l7 11-7-3-6 4zM64 10l9 14-9-4-8 5z" fill="#fff"/><path d="M0 80V66l40-6 40 8 40-6v18z" fill="#eef3f6"/><path d="M52 58v-9h3v-3h3v3h3v-6h3v6h3v9z" fill="#4c535c"/></svg>',
  seaside: '<svg viewBox="0 0 120 80"><rect width="120" height="80" fill="#9fd0ef"/><rect y="50" width="120" height="30" fill="#2f6ea5"/><path d="M0 56c10-3 20 3 30 0s20 3 30 0 20 3 30 0 20 3 30 0" stroke="#e8f3fa" stroke-width="2" fill="none"/><path d="M58 50V30h26v20z" fill="#efe9dc"/><path d="M56 30l15-10 15 10z" fill="#2f5f8f"/><path d="M90 50V18h6v32z" fill="#fff"/><circle cx="93" cy="16" r="4" fill="#ffd660"/><path d="M14 48h16l-2 4H16zM22 48V36l7 10z" fill="#f3ede0"/></svg>',
  desert: '<svg viewBox="0 0 120 80"><rect width="120" height="80" fill="#f3c98a"/><circle cx="96" cy="20" r="9" fill="#fff1c9"/><path d="M0 60c20-12 40-12 60 0s40 10 60-2v22H0z" fill="#d9a85f"/><path d="M0 70c25-8 45-6 70 2s35 2 50-2v10H0z" fill="#c48a48"/><path d="M36 60V40h28v20z" fill="#b9875a"/><path d="M40 40a10 10 0 0 1 20 0z" fill="#d6a93a"/><path d="M26 60V46h6v14zM68 60V46h6v14z" fill="#a8774d"/></svg>',
};

// ---------------- accounts on the first screens ----------------
// state: 'checking' until the accounts service answers, then 'in', 'out' or 'offline'.
const AUTH = { user: null, state: 'checking' };
let introRedraw = null;

// Players per homeland and level, written under each homeland card. The player's chosen level is in bold.
async function showRealmCounts(el, level) {
  if (!O.configured()) return;
  let c;
  try { await O.init(); c = await O.realmCounts(); } catch { el.querySelectorAll('.cnt').forEach(p => p.remove()); return; }
  for (const p of el.querySelectorAll('.cnt')) {
    const h = c[p.dataset.cnt] || {};
    p.innerHTML = `<b>${esc(t('players'))}:</b> ` + O.REALM_LEVELS.map(l => {
      const txt = `${esc(I.levelText(l, G.LEVELS[l]).name)} ${h[l] ?? 0}`;
      return l === level ? `<strong class="me">${txt}</strong>` : `<span>${txt}</span>`;
    }).join(' · ');
  }
}

// Resolves true once the player is signed in, false if they close the sign-in window,
// or 'offline' when the accounts service cannot be reached, so the game still starts without a connection.
function signInFirst() {
  return new Promise(async res => {
    try { await O.init(); await O.authReady(); } catch { toast(t('offlineStart'), 'alert'); return res('offline'); }
    if (O.user()) return res(true);
    let done = false;
    openSignIn({ title: t('signRealmTitle'), lede: t('signRealmLede'), after: () => { done = true; res(true); }, onCancel: () => { if (!done) res(false); } });
  });
}

// Saves the realm for the counts, and creates the online player profile from the same name and banner.
async function registerRealm(prof) {
  await O.saveRealm({ name: prof.name, homeland: prof.homeland, level: prof.level, emblem: prof.emblem, color: prof.color });
  O.touchRealm().catch(() => {});
  // One banner per account: a new realm updates the existing profile rather than leaving the old name behind.
  if (!(await O.getProfile())) await O.createProfile({ name: prof.name, color: prof.color, emblem: prof.emblem });
  else await O.updateProfile({ name: prof.name, color: prof.color, emblem: prof.emblem });
  ON.profile = await O.getProfile();
}

function confirmSignOut() {
  const box = openModal(`<h2>${t('signOutQ')}</h2><p class="lead">${t('signOutLede')}</p>
    <div class="actions"><button class="btn ghost" id="soNo">${t('cancel')}</button><button class="btn red" id="soYes">${t('signOut')}</button></div>`, { localized: true });
  box.querySelector('#soNo').onclick = closeModal;
  box.querySelector('#soYes').onclick = async () => {
    try { await O.signOut(); } catch { /* already signed out */ }
    ON.profile = null; closeModal(); toast(t('signedOut'));
    if (document.body.className !== 'mode-intro') { W.showMap(); showIntro(); } else introRedraw?.();
  };
}

function updateAuthUI() {
  if (document.body.className === 'mode-intro') introRedraw?.();
  if (profileOpen && $('#mbox .prof')) openProfile();
}

// The player's profile, opened from the topbar: their banner and standing, and the account with Sign out (or Sign in).
let profileOpen = false;
function openProfile() {
  if (!S) return;
  const p = S.player, r = p.record || { w: 0, l: 0, d: 0 };
  const home = G.homeFortOf(S, 'you'), region = G.REGIONS[p.homeland];
  const titles = [
    G.isKing(S, 'you') ? `${ICON.king} King of the ${region.name.toLowerCase()}` : '',
    p.status === 'vassal' ? `Vassal of ${esc(G.nameOf(S, p.ruler))}` : '',
    G.isTraitor(S, 'you') ? `${ICON.traitor} Traitor until day ${p.traitorUntil}` : '',
  ].filter(Boolean).map(x => `<span class="otitle">${x}</span>`).join('');
  const who = AUTH.user ? esc(t('signedInAs', { n: AUTH.user.displayName || AUTH.user.email || '' }))
    : AUTH.state === 'checking' ? t('checkingAcct') : 'Not signed in. Your realm is saved on this device only.';
  const acct = !O.configured() ? '' : `<div class="acct"><span>${who}</span>${AUTH.user
    ? `<button class="btn red sm" id="pfOut">${t('signOut')}</button>`
    : `<button class="btn gold sm" id="pfIn">${t('signIn')}</button>`}</div>`;
  const box = openModal(`<div class="prof">
    <h2>Your profile</h2>
    <div class="owner">${emb('you', p.color, p.emblem)}<div><b>${esc(p.name)}</b><span class="mute">Rating ${p.rating} · ${region.name}${home ? `, ${esc(home.name)}` : ''}</span>${titles}</div></div>
    <p class="mute" style="margin:0">Record: ${r.w} wins, ${r.l} losses, ${r.d} draws${p.betrayals ? ` · ${p.betrayals} ${p.betrayals === 1 ? 'betrayal' : 'betrayals'} on record` : ''}</p>
    ${acct}
    <div class="actions"><button class="btn ghost" id="pfClose">Close</button></div></div>`, { onClose: () => { profileOpen = false; } });
  profileOpen = true;
  box.querySelector('#pfClose').onclick = () => { profileOpen = false; closeModal(); };
  box.querySelector('#pfOut')?.addEventListener('click', () => { profileOpen = false; confirmSignOut(); });
  box.querySelector('#pfIn')?.addEventListener('click', () => { profileOpen = false; openOnline({ after: () => { closeModal(); openProfile(); } }); });
}

function showIntro() {
  mode('intro');
  const saved = load();
  const prof = { name: '', emblem: 'tower', color: G.PLAYER_COLORS[0], homeland: 'mountains', level: 'intermediate' };
  const el = $('#intro');
  const langSwitch = () => `<div class="langsw" role="group" aria-label="Language / اللغة">
      <button data-lang="en" lang="en" dir="ltr" aria-pressed="${!I.isAr()}">English</button><button data-lang="ar" lang="ar" dir="rtl" aria-pressed="${I.isAr()}">العربية</button></div>`;
  const bindLang = redraw => el.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { I.setLang(b.dataset.lang); redraw(); });
  const setDir = () => { el.dir = I.dir(); el.lang = I.lang(); };
  // Who is signed in, with a way out, shown on the first screens.
  // The account is always visible here: who is signed in with Sign out, or Sign in, or that it is still being checked.
  const authLine = () => {
    if (!O.configured() || AUTH.state === 'offline') return '';
    if (AUTH.user) return `<p class="authline"><span>${esc(t('signedInAs', { n: AUTH.user.displayName || AUTH.user.email || '' }))}</span><button class="btn sm" id="introOut">${t('signOut')}</button></p>`;
    if (AUTH.state === 'checking') return `<p class="authline"><span>${t('checkingAcct')}</span></p>`;
    return `<p class="authline"><span>${t('notSignedIn')}</span><button class="btn sm" id="introIn">${t('signIn')}</button></p>`;
  };
  const bindAuth = () => {
    $('#introOut')?.addEventListener('click', confirmSignOut);
    $('#introIn')?.addEventListener('click', () => openSignIn({ title: t('signIn'), after: () => introRedraw?.() }));
  };
  // The profile is created once. A player who already has a realm, saved on this device or registered to the
  // signed-in account, sees it with Continue; the form only opens again if they choose to start a new realm.
  let formOpen = false;
  let acct = { uid: null, realm: null, profile: null, loading: false };
  const loadAccount = () => {
    const id = AUTH.user?.uid || null;
    if (!id) { acct = { uid: null, realm: null, profile: null, loading: false }; return; }
    if (id === acct.uid || acct.loading) return;
    acct = { uid: null, realm: null, profile: null, loading: true };
    Promise.all([O.getRealm(id), O.getProfile(id)])
      .then(([realm, profile]) => { acct = { uid: id, realm, profile, loading: false }; }, () => { acct = { uid: id, realm: null, profile: null, loading: false }; })
      .then(() => { if (document.body.className === 'mode-intro' && introRedraw === stepProfile) stepProfile(); });
  };
  const accountRealm = () => {
    const r = acct.uid && acct.uid === AUTH.user?.uid ? acct.realm : null;
    if (!r?.homeland || !G.REGIONS[r.homeland]) return null;
    const p = acct.profile || {};
    return { name: p.name || r.name, emblem: p.emblem || r.emblem || 'tower', color: p.color || r.color || G.PLAYER_COLORS[0], homeland: r.homeland, level: G.LEVELS[r.level] ? r.level : 'intermediate' };
  };
  const stepProfile = () => {
    setDir(); introRedraw = stepProfile; loadAccount();
    const local = saved?.player || null, online = local ? null : accountRealm();
    const known = local || online;
    const checking = !known && acct.loading;
    const showForm = !checking && (!known || formOpen);
    const card = local
      ? `<div class="owner">${emb('you', local.color, local.emblem)}<div><b>${esc(local.name)}</b><span class="mute">${G.FEATURES.seasons ? t('seasonDay', { s: saved.season, d: saved.day }) : t('dayN', { d: saved.day })}</span></div><button class="btn gold" id="cont" style="margin-inline-start:auto">${t('cont')}</button></div>`
      : online ? `<div class="owner">${emb('you', online.color, online.emblem)}<div><b>${esc(online.name)}</b><span class="mute">${esc(I.region(online.homeland, G.REGIONS[online.homeland]).name)}</span></div><button class="btn gold" id="contAcct" style="margin-inline-start:auto">${t('cont')}</button></div><p class="mute">${t('realmFresh')}</p>` : '';
    const friend = O.configured() ? `<button class="btn ghost" id="introOnline">${t('playFriend')}</button>` : '';
    el.innerHTML = `
      ${langSwitch()}
      ${authLine()}
      <h1>${t('title')}</h1>
      <p class="lede">${t('lede')}</p>
      ${card}
      ${checking ? `<p class="mute">${t('checkingRealm')}</p>` : ''}
      ${known && !showForm ? `<div class="actions"><button class="btn ghost" id="newRealm">${t('newRealm')}</button>${friend}</div><p class="mute">${t('orNew')}</p>` : ''}
      ${showForm ? `
      ${known ? `<p class="mute">${t('orNew')}</p>` : ''}
      <label class="f" for="nm">${t('yourName')}</label>
      <input type="text" id="nm" maxlength="24" autocomplete="nickname" dir="auto" placeholder="${esc(t('namePh'))}" value="${esc(prof.name)}">
      <label class="f">${t('emblem')}</label>
      <div class="picks" id="embs">${G.EMBLEMS.map(e => `<button class="pick" aria-label="${esc(I.emblemName(e))}" aria-pressed="${e === prof.emblem}" data-e="${e}">${emb('you', prof.color, e)}</button>`).join('')}</div>
      <label class="f">${t('banner')}</label>
      <div class="picks" id="cols">${G.PLAYER_COLORS.map(c => `<button class="swatch" aria-label="${esc(t('colour', { c }))}" aria-pressed="${c === prof.color}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
      <label class="f">${t('level')}</label>
      <div class="lvls" id="lvls">${Object.entries(G.LEVELS).map(([k, l0]) => { const l = I.levelText(k, l0); return `<button class="lvl" data-v="${k}" aria-pressed="${k === prof.level}"><b>${l.name}</b><span>${l.blurb}</span></button>`; }).join('')}</div>
      <div class="actions"><button class="btn gold" id="next">${t('createProfile')}</button>${known ? `<button class="btn ghost" id="closeForm">${t('cancel')}</button>` : friend}</div>
      <p class="reason" id="err" hidden></p>` : ''}`;
    bindLang(stepProfile); bindAuth();
    $('#introOnline')?.addEventListener('click', () => openOnline());
    $('#newRealm')?.addEventListener('click', () => {
      // Start from the current banner, so a new realm keeps the player's name and colours unless they change them.
      Object.assign(prof, { name: known.name, emblem: known.emblem, color: known.color });
      formOpen = true; stepProfile(); $('#nm')?.focus();
    });
    $('#closeForm')?.addEventListener('click', () => { formOpen = false; stepProfile(); });
    $('#contAcct')?.addEventListener('click', () => startGame(G.newWorld(online, { ...G.DEFAULT_CONFIG, level: online.level }), true));
    $('#cont')?.addEventListener('click', () => {
      // A signed-in player continuing an older realm is registered too, so the homeland counts include them.
      if (O.configured() && AUTH.user && saved.player?.homeland) registerRealm({ name: saved.player.name, homeland: saved.player.homeland, level: saved.config?.level || 'intermediate', emblem: saved.player.emblem, color: saved.player.color }).catch(() => {});
      startGame(saved);
    });
    if (!showForm) return;
    $('#nm').oninput = e => { prof.name = e.target.value; };
    el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { prof.emblem = b.dataset.e; el.querySelectorAll('[data-e]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    // Picking a colour repaints the emblem shields, so players see their banner as they build it.
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { prof.color = b.dataset.c; stepProfile(); el.querySelector(`[data-c="${prof.color}"]`)?.focus(); });
    el.querySelectorAll('#lvls [data-v]').forEach(b => b.onclick = () => { prof.level = b.dataset.v; el.querySelectorAll('#lvls [data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    $('#next').onclick = () => {
      prof.name = $('#nm').value.trim();
      if (prof.name.length < 2) { const er = $('#err'); er.hidden = false; er.textContent = t('needName'); $('#nm').focus(); return; }
      stepLand();
    };
  };
  const stepLand = () => {
    setDir(); introRedraw = stepLand;
    el.innerHTML = `
      ${langSwitch()}
      ${authLine()}
      <h1>${t('homeTitle')}</h1>
      <p class="lede">${t('homeLede')}</p>
      <div class="lands">${Object.entries(G.REGIONS).map(([k, r0]) => { const r = I.region(k, r0); return `
        <button class="land" data-l="${k}" aria-pressed="${k === prof.homeland}">${LAND_ART[k]}<div><h3>${r.name}</h3><p>${r.blurb}</p><p>${I.isAr() ? `${r.fort}، ${r.board}، ${r.pieces}.` : `${r.fort}, ${r.board.toLowerCase()}, ${r.pieces.toLowerCase()}.`}</p>${O.configured() ? `<p class="cnt" data-cnt="${k}">${t('counting')}</p>` : ''}</div></button>`; }).join('')}</div>
      <div class="actions"><button class="btn ghost" id="back">${t('back')}</button><button class="btn gold" id="go">${t('raise')}</button></div>`;
    bindLang(stepLand); bindAuth();
    showRealmCounts(el, prof.level);
    const focus = k => { prof.homeland = k; el.querySelectorAll('.land').forEach(x => x.setAttribute('aria-pressed', x.dataset.l === k)); W.flyTo(REGION_CENTER[k], 62); };
    el.querySelectorAll('.land').forEach(b => { b.onclick = () => focus(b.dataset.l); b.onfocus = () => focus(b.dataset.l); });
    focus(prof.homeland);
    $('#back').onclick = stepProfile;
    $('#go').onclick = async () => {
      // On the website, register the realm under the player's account so it is counted.
      if (O.configured()) {
        const signed = await signInFirst();
        if (!signed) return;
        if (signed === true) try { await registerRealm(prof); } catch (e) { toast(t('regFail', { e: e?.message || e }), 'alert'); }
      }
      startGame(G.newWorld(prof, { ...G.DEFAULT_CONFIG, level: prof.level }), true);
    };
  };
  stepProfile();
}

function startGame(state, fresh = false) {
  S = G.upgradeSave(state);
  W.buildMap(S);
  mode('map');
  refresh();
  const home = G.fortsOf(S, 'you')[0];
  if (home) { W.flyTo(home, 46); select(home.id); }
  if (fresh && home) toast(t('welcome', { f: home.name }), 'win');
  if (fortless()) return setTimeout(() => chooseFate(), 400);
  for (const ch of Object.values(S.challenges)) if (['negotiating', 'scheduled'].includes(ch.state) && ch.defender === 'you') setTimeout(() => openIncoming(ch), 600);
}

// ---------------- map HUD ----------------
let selected = null;
function select(id) {
  selected = id; W.selectFort(id);
  if (id) {
    const f = S.forts[id];
    W.flyTo(f, Math.min(56, Math.max(38, W.mapCam.position.distanceTo(W.mapCtl.target))));
    if (S.tutorialStep === 0 && f.owner !== 'you') { S.tutorialStep = 1; }
  }
  refresh();
}

function refresh() {
  if (WORLD.on) return worldRefresh();
  if (!S) return;
  const p = S.player, mine = G.fortsOf(S, 'you');
  $('#stats').innerHTML = `
    <span class="chip">${ICON.sun}Day ${S.day}${G.FEATURES.seasons ? ` of ${S.config.seasonDays}` : ''}</span>
    <span class="chip">${ICON.gold}${p.gold} gold</span>
    <span class="chip">${ICON.fort}${mine.length} ${mine.length === 1 ? 'fort' : 'forts'}</span>
    <span class="chip">${ICON.rating}${p.rating}</span>
    <button class="chip lvchip" id="lvChip" title="Change level in Rules">${levelName(S.config.level)}</button>
    ${G.isKing(S, 'you') ? `<span class="chip">${ICON.king}King of the ${G.REGIONS[p.homeland].name.toLowerCase()}</span>` : G.daysToCrown(S, 'you') != null ? `<span class="chip" title="Keep more than half of your region's forts">${ICON.king}Crowned in ${G.daysToCrown(S, 'you')} ${G.daysToCrown(S, 'you') === 1 ? 'day' : 'days'}</span>` : ''}
    ${p.status === 'vassal' ? `<span class="chip">Vassal of ${esc(G.nameOf(S, p.ruler))}</span>` : ''}
    ${G.isTraitor(S, 'you') ? `<span class="chip" title="${p.betrayals} ${p.betrayals === 1 ? 'betrayal' : 'betrayals'} on record">${ICON.traitor}Traitor until day ${p.traitorUntil}</span>` : ''}`;
  $('#lvChip').onclick = () => $('#bRules').click();
  const pe = $('#profEmb'); if (pe) pe.innerHTML = emb('you', p.color, p.emblem);
  $('#bStand').hidden = !G.FEATURES.standings;
  const unread = S.notes.filter(n => !n.read).length;
  $('#noteCount').innerHTML = unread ? `<span class="badge">${unread}</span>` : '';
  for (const f of Object.values(S.forts)) {
    const o = G.ownerOf(S, f.owner);
    const tie = f.owner !== 'you' && G.treatyBetween(S, 'you', f.owner);
    const icons = (f.owner !== 'free' && G.kingOf(S, f.region) === f.owner && G.homeFortOf(S, f.owner)?.id === f.id ? ICON.king : f.capital ? ICON.crown : '')
      + (G.isTraitor(S, f.owner) ? ICON.traitor : '') + (f.shieldUntil > S.day ? ICON.shield : '') + (f.challenge ? ICON.swords : '')
      + (tie ? (tie.type === 'truce' ? ICON.dove : ICON.ally) : '');
    const cls = [f.owner === 'you' ? 'mine' : '', G.canChallenge(S, 'you', f.id).ok ? 'target' : '', selected === f.id ? 'sel' : ''].join(' ');
    // Your own forts carry your profile tag (emblem, colour and name) instead of the fort name.
    const tag = f.owner === 'you'
      ? `${emb('you', p.color, p.emblem)}<b>${esc(p.name)}</b><span class="sr">, ${esc(f.name)}</span>`
      : `<i style="background:${esc(o.color)}"></i>${esc(f.name)}`;
    W.setLabel(f.id, tag + icons, cls);
  }
  W.updateMap(S);
  renderInspector(); renderDock(); save();
}

function renderInspector() {
  const el = $('#inspector');
  if (!selected || !S.forts[selected]) { el.classList.remove('on'); return; }
  const f = S.forts[selected], owner = G.ownerOf(S, f.owner), R = G.REGIONS[f.region];
  const mine = f.owner === 'you', can = G.canChallenge(S, 'you', f.id);
  const p = G.winProb(S.player.rating, owner.rating);
  const tie = !mine && G.treatyBetween(S, 'you', f.owner);
  const isHome = f.owner !== 'free' && G.homeFortOf(S, f.owner)?.id === f.id;
  const chips = [
    isHome ? `<span class="chip">${ICON.fort}Home fort</span>` : '',
    f.capital ? `<span class="chip">${ICON.crown}Capital</span>` : '',
    G.FEATURES.upgrades ? `<span class="chip">Level ${f.level}${f.level === 0 ? ', humble' : ''}</span>` : '',
    f.shieldUntil > S.day ? `<span class="chip">${ICON.shield}Shield until day ${f.shieldUntil}</span>` : '',
    f.challenge ? `<span class="chip">${ICON.swords}Under challenge</span>` : '',
    tie?.type === 'truce' ? `<span class="chip">${ICON.dove}Truce until day ${tie.until}</span>` : '',
    tie?.type === 'alliance' ? `<span class="chip">${ICON.ally}Your ally</span>` : '',
    f.ruler ? `<span class="chip">Vassal of ${esc(G.nameOf(S, f.ruler))}</span>` : '',
    f.owner === 'free' && (f.retry?.you || 0) > S.day ? `<span class="chip">Retry on day ${f.retry.you}</span>` : '',
  ].join('');
  const ownerEmblem = f.owner === 'you' ? S.player.emblem : LORD_EMB[f.owner];
  const ownerTitle = [
    f.owner !== 'free' && G.isKing(S, f.owner) ? `${ICON.king}King of the ${G.REGIONS[G.homeRegion(S, f.owner)].name.toLowerCase()}` : '',
    G.isTraitor(S, f.owner) ? `${ICON.traitor}Traitor until day ${owner.traitorUntil}` : '',
    f.owner !== 'free' && owner.betrayals ? `${owner.betrayals} ${owner.betrayals === 1 ? 'betrayal' : 'betrayals'} on record` : '',
  ].filter(Boolean).map(x => `<span class="otitle">${x}</span>`).join('');
  let actions = '';
  if (mine) {
    const cost = S.config.upgradeCosts[f.level];
    if (G.FEATURES.upgrades) actions = cost != null
      ? `<button class="btn gold" id="iUp" ${S.player.gold < cost ? 'disabled' : ''}>Upgrade the look, ${cost} gold</button><p class="mute" style="font-size:14px">Upgrades change how the fort looks. They give no battle advantage.</p>`
      : '<p class="mute">This fort is fully upgraded.</p>';
    if (isHome) actions += `<p class="mute" style="font-size:14px">Your home fort. Lose it in defense and you are driven out of the ${G.REGIONS[f.region].name.toLowerCase()}, with every fort you hold here.</p>`;
  } else if (f.challenge && S.challenges[f.challenge]?.attacker === 'you') {
    actions = `<button class="btn gold" id="iOpen">Open your challenge</button>`;
  } else if (can.ok && can.treason) {
    actions = `<button class="btn red" id="iAtk">Break the ${{ alliance: 'alliance', vassal: 'vassalage', truce: 'truce' }[can.treason.type]} and attack</button><p class="reason">This is treason: you will be marked as a traitor for ${S.config.traitorDays} days, on your profile and on the map.</p>`;
  } else if (can.ok) {
    actions = `<button class="btn red" id="iAtk">Challenge for ${esc(f.name)}</button>${f.owner === 'free' ? '<p class="mute" style="font-size:14px">Losing to a garrison costs nothing but a short wait.</p>' : `<p class="mute" style="font-size:14px">If you lose, ${esc(owner.name)} claims one of your forts.</p>`}`;
  } else {
    actions = `<p class="reason">${esc(can.reason)}</p>`;
  }
  el.innerHTML = `
    <button class="close" id="iX" aria-label="Close">×</button>
    <h2>${esc(f.name)}</h2>
    <p class="sub">${R.name}, ${R.fort.toLowerCase()}</p>
    <div class="row">${chips}</div>
    <div class="owner">${emb(f.owner, owner.color, ownerEmblem)}<div><b>${esc(mine ? S.player.name + ' (you)' : owner.name)}</b><span class="mute">Rating ${owner.rating}${f.owner !== 'you' && f.owner !== 'free' ? `, ${G.fortsOf(S, f.owner).length} forts, ${owner.personality}` : ''}</span>${ownerTitle}</div></div>
    ${!mine ? `<div class="odds"><span class="mute">Your estimated chance to win a battle here</span> <b>${Math.round(p * 100)}%</b><div class="track"><i style="width:${p * 100}%"></i></div></div>` : ''}
    ${actions}
    <p class="mute" style="margin:14px 0 0;font-size:14px">Borders</p>
    <div class="nbrs">${f.neighbors.map(n => `<button data-n="${n}"><span style="color:${esc(G.colorFor(S, S.forts[n].owner))}">●</span> ${esc(S.forts[n].name)}</button>`).join('')}</div>`;
  el.classList.add('on');
  $('#iX').onclick = () => select(null);
  $('#iUp')?.addEventListener('click', () => { if (G.upgradeFort(S, f.id)) { toast(`${f.name} now looks like a level ${f.level} fort.`); refresh(); } });
  $('#iAtk')?.addEventListener('click', () => openChallenge(f.id));
  $('#iOpen')?.addEventListener('click', () => { const c = S.challenges[f.challenge]; c.state === 'scheduled' ? openLobby(c) : openNegotiation(c); });
  el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => select(b.dataset.n));
}

function pendingForPlayer() {
  return Object.values(S.challenges).find(c => ['negotiating', 'scheduled'].includes(c.state) && (c.defender === 'you' || c.attacker === 'you'));
}

function renderDock() {
  const p = S.player, pend = pendingForPlayer();
  const left = S.config.attacksPerDay - p.attacksToday;
  let hint;
  if (fortless()) {
    $('#hint').innerHTML = 'You hold no fort, so there is no income and nothing to attack. <b>Choose a region</b> to start again.';
    $('#dockActs').innerHTML = '<button class="btn gold" id="dFate">Choose a region</button>';
    $('#dFate').onclick = () => chooseFate();
    return;
  }
  if (S.tutorialStep === 0) hint = 'This is your humble fort. <b>Dashed roads</b> show which forts border yours. Select a neighbouring fort.';
  else if (S.tutorialStep === 1) hint = 'Free garrisons are the weakest defenders. Select one that borders you and press <b>Challenge</b>.';
  else if (pend) hint = pend.defender === 'you' ? `<b>${esc(G.nameOf(S, pend.attacker))}</b> is challenging you for ${esc(S.forts[pend.fort].name)}. Answer before the day ends.` : `Your challenge for ${esc(S.forts[pend.fort].name)} is still open.`;
  else hint = `${left > 0 ? `${left} ${left === 1 ? 'attack' : 'attacks'} left today.` : 'No attacks left today.'} End the day to collect gold. Rivals may move against you.`;
  $('#hint').innerHTML = hint;
  $('#dockActs').innerHTML = (pend ? '<button class="btn gold" id="dOpen">Open challenge</button>' : '') +
    `<button class="btn" id="dEnd" ${pend ? 'disabled title="Answer your open challenge first"' : ''}>End day ${S.day}</button>`;
  $('#dOpen')?.addEventListener('click', () => pend.defender === 'you' ? openIncoming(pend) : openNegotiation(pend));
  $('#dEnd').onclick = endDay;
}

function endDay() {
  if (pendingForPlayer()) return;
  if (fortless()) return chooseFate();
  const gold = S.player.gold;
  const incoming = G.endDay(S);
  if (G.seasonOver(S)) return seasonEnd();
  const earned = S.player.gold - gold;
  toast(earned > 0 ? `Day ${S.day} begins. Your treasury collected ${earned} gold.` : `Day ${S.day} begins.`);
  refresh();
  if (incoming) setTimeout(() => openIncoming(incoming), 500);
}

// ---------------- challenge and negotiation ----------------
const TYPES = [
  { id: 'standard', name: 'Standard battle', d: `${'{m}'} minutes each, standard chess` },
  { id: 'ministers', name: 'Ministers of War', d: 'Rules pending. Proposed for capitals.', locked: true },
  { id: 'coup', name: 'Coup d’État', d: 'On hold. Kept for later as the rebellion battle.', locked: true },
];

function openChallenge(fid) {
  const f = S.forts[fid], d = G.ownerOf(S, f.owner);
  const p = G.winProb(S.player.rating, d.rating);
  const can = G.canChallenge(S, 'you', fid), board = G.REGIONS[G.battleRegion(S, { defender: f.owner, fort: fid })].board;
  const stakes = f.owner === 'free'
    ? `Win and the fort is yours. Lose and it costs nothing: you can try again on day ${S.day + S.config.guardRetryDays}.`
    : `Win and you take the fort${G.homeFortOf(S, f.owner)?.id === fid ? ' and all its territory, since it is their home fort' : ''}. Lose or draw and ${esc(d.name)} keeps it and claims one of your forts.`;
  const box = openModal(`
    <h2>Challenge for ${esc(f.name)}</h2>
    <p class="lead">${esc(d.name)} holds this ${G.REGIONS[f.region].fort.toLowerCase()}. The battle is fought on the defender’s ${board.toLowerCase()}.</p>
    ${can.treason ? `<p class="reason" style="margin:0 0 12px">Treason: this attack breaks your ${{ alliance: 'alliance', vassal: 'vassalage', truce: 'truce' }[can.treason.type]} with ${esc(d.name)}. Everyone will see it, and you will be marked as a traitor for ${S.config.traitorDays} days.</p>` : ''}
    ${vsBlock('you', f.owner)}
    <p class="mute" style="margin:0">Battle type</p>
    <div class="types">${TYPES.map(t => `<button class="type" data-t="${t.id}" aria-pressed="${t.id === 'standard'}" ${t.locked ? 'disabled' : ''}><b>${t.name}</b><span>${t.d.replace('{m}', S.config.clockMin)}</span></button>`).join('')}</div>
    <p>Your estimated chance to win: <b>${Math.round(p * 100)}%</b>. ${stakes} A challenge opens a negotiation window first. You can still fight if no deal is struck.</p>
    <div class="actions"><button class="btn ghost" data-cancel>Cancel</button><button class="btn red" id="send">${can.treason ? 'Commit treason and attack' : 'Send challenge'}</button></div>`);
  box.querySelector('[data-cancel]').onclick = closeModal;
  $('#send').onclick = () => {
    const ch = G.openChallenge(S, 'you', fid, 'standard');
    if (S.tutorialStep < 2) S.tutorialStep = 2;
    G.note(S, `You challenged ${d.name} for ${f.name}.`, 'info', fid);
    refresh(); openNegotiation(ch, true);
  };
}

function vsBlock(a, d) {
  const side = id => {
    const o = G.ownerOf(S, id), em = id === 'you' ? S.player.emblem : LORD_EMB[id];
    const style = id === 'free' ? null : G.homeRegion(S, id);
    return `<div class="side">${emb(id, o.color, em)}<b>${esc(id === 'you' ? S.player.name : o.name)}</b><small>Rating ${o.rating}${style ? `, ${G.REGIONS[style].pieces.toLowerCase()}` : ''}</small></div>`;
  };
  return `<div class="vs">${side(a)}<span class="x">vs</span>${side(d)}</div>`;
}

const offerText = (o, ch) => {
  const you = o.from === 'you', who = you ? 'You' : G.nameOf(S, o.from), v = (a, b) => (you ? a : b);
  if (o.type === 'truce') return `${who} ${v('propose', 'proposes')} a truce: no attacks between you for ${S.config.truceDays * 24} hours.`;
  if (o.type === 'alliance' || o.type === 'vassal') return dealText(o, who, v);
  if (o.from === ch.defender) return `${who} ${v('offer', 'offers')} ${o.amount} gold in tribute to cancel the attack.`;
  return `${who} ${v('demand', 'demands')} ${o.amount} gold in tribute to call off the attack.`;
};

// Alliance and vassalage wording, shared by the negotiation window and the battle panel.
function dealText(o, who, v) {
  if (o.type === 'alliance') return `${who} ${v('propose', 'proposes')} an alliance: allies may not attack each other. The challenge ends.`;
  const vassal = o.vassal === 'you' ? 'you' : G.nameOf(S, o.vassal);
  if (o.vassal === o.from) return `${who} ${v('offer', 'offers')} to become ${o.from === 'you' ? 'their' : 'your'} vassal, paying ${S.config.vassalSharePct}% of ${o.from === 'you' ? 'your' : 'their'} income. The challenge ends.`;
  return `${who} ${v('demand', 'demands')} that ${vassal} become ${o.from === 'you' ? 'your' : 'their'} vassal, paying ${S.config.vassalSharePct}% of ${o.vassal === 'you' ? 'your' : 'their'} income. The challenge ends.`;
}

// Shared negotiation view for outgoing and incoming challenges.
function openNegotiation(ch, fresh = false) {
  const f = S.forts[ch.fort], aiId = ch.attacker === 'you' ? ch.defender : ch.attacker;
  const youAttack = ch.attacker === 'you';
  const ai = G.ownerOf(S, aiId);
  const pAi = G.winProb(ai.rating, S.player.rating);
  const myOffers = () => ch.offers.filter(o => o.from === 'you').length;
  let composing = { type: 'tribute', amount: 0 };
  const maxT = G.maxTribute(S, ch.defender), vt = G.vassalTerms(S, ch.attacker, ch.defender);
  composing.amount = Math.max(10, Math.min(maxT, Math.round(G.fortValue(f) * 0.4)));

  const render = () => {
    const pending = ch.offers.find(o => o.status === 'pending' && o.to === 'you');
    const waiting = ch.offers.find(o => o.status === 'pending' && o.from === 'you');
    const free = false;
    const box = openModal(`
      <h2>${youAttack ? 'Challenge' : 'Defend'}: ${esc(f.name)}</h2>
      <p class="lead">${youAttack ? `You challenged ${esc(ai.name)}.` : `${esc(ai.name)} challenged you.`} The window closes at the end of day ${S.day}. Agree a deal or fight a ${S.config.clockMin}+${S.config.clockMin} battle.</p>
      ${vsBlock(ch.attacker, ch.defender)}
      <div class="thread" id="thr">${ch.offers.length ? ch.offers.map(o => `<div class="msg ${o.from === 'you' ? 'you' : 'them'}">${esc(offerText(o, ch))}<div class="st">${{ pending: o.from === 'you' ? 'Waiting for an answer' : 'Waiting for you', accepted: 'Accepted', rejected: 'Rejected', countered: 'Countered' }[o.status]}</div></div>`).join('') : `<div class="msg them mute">${free ? 'A free garrison does not negotiate. Its captain waits for battle.' : youAttack ? 'No offers yet.' : 'No offers yet.'}</div>`}</div>
      ${pending ? `<div class="pending">${esc(offerText(pending, ch))}<div class="row" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn gold sm" id="acc">Accept</button><button class="btn sm" id="rej">Reject</button></div></div>` : ''}
      ${!free && !waiting && myOffers() < 3 ? `
      <div class="compose">
        <div class="seg" id="seg">
          <button data-k="tribute" aria-pressed="${composing.type === 'tribute'}">${youAttack ? 'Demand tribute' : 'Offer tribute'}</button>
          <button data-k="truce" aria-pressed="${composing.type === 'truce'}">Truce</button>
          <button data-k="alliance" aria-pressed="${composing.type === 'alliance'}" ${aiId === 'free' ? 'disabled title="A free garrison makes no alliances"' : ''}>Alliance</button>
          <button data-k="vassal" aria-pressed="${composing.type === 'vassal'}" ${vt.reason ? `disabled title="${esc(vt.reason)}"` : ''}>Vassalage</button>
          <button disabled title="Planned for later">Land deal</button>
        </div>
        ${composing.type === 'tribute' ? `<label>Tribute: <b id="amtv">${composing.amount}</b> gold <span class="mute">(limit ${maxT}, ${S.config.tributeMaxPct}% of the defender’s gold)</span><input type="range" id="amt" min="${Math.min(10, maxT)}" max="${Math.max(10, maxT)}" step="5" value="${composing.amount}" ${maxT < 10 ? 'disabled' : ''}></label>`
          : composing.type === 'truce' ? `<p class="mute" style="margin:0">Neither side may attack the other for ${S.config.truceDays * 24} hours. The challenge ends.</p>`
          : composing.type === 'alliance' ? '<p class="mute" style="margin:0">A lasting treaty: allies may not attack each other. Breaking it by attacking is treason. The challenge ends.</p>'
          : `<p class="mute" style="margin:0">${vt.vassal === 'you' ? `You become a vassal of ${esc(ai.name)}: you keep your forts, pay ${S.config.vassalSharePct}% of your income and may not attack them.` : `${esc(ai.name)} becomes your vassal: they keep their forts, pay you ${S.config.vassalSharePct}% of their income and may not attack you.`} The weaker side by rating is always the vassal. The challenge ends.</p>`}
        <div><button class="btn gold sm" id="sendO" ${composing.type === 'tribute' && maxT < 10 ? 'disabled' : ''}>Send offer</button> <span class="mute" style="font-size:14px">${3 - myOffers()} offers left</span></div>
      </div>` : ''}
      ${waiting ? `<p class="mute">${esc(ai.name)} is considering your offer…</p>` : ''}
      <div class="actions">
        <button class="btn red" id="fight">${youAttack ? 'Go to battle' : 'Defend in battle'}</button>
        ${youAttack ? '<button class="btn ghost" id="later">Decide later</button><button class="btn ghost" id="withdraw">Withdraw challenge</button>' : ''}
      </div>`, { dismiss: youAttack, onClose: refresh });
    box.querySelectorAll('#seg [data-k]').forEach(b => b.onclick = () => { composing.type = b.dataset.k; render(); });
    const amt = box.querySelector('#amt'); if (amt) amt.oninput = () => { composing.amount = +amt.value; $('#amtv').textContent = amt.value; };
    $('#sendO')?.addEventListener('click', () => {
      const o = { type: composing.type, from: 'you', to: aiId, amount: composing.type === 'tribute' ? composing.amount : 0, demand: youAttack && composing.type === 'tribute', payerIsSender: !youAttack, status: 'pending' };
      if (o.type === 'vassal') { o.vassal = vt.vassal; o.demand = vt.vassal !== 'you'; }
      ch.offers.forEach(x => { if (x.status === 'pending') x.status = 'countered'; });
      ch.offers.push(o); render(); aiRespond(o);
    });
    $('#acc')?.addEventListener('click', () => { pending.status = 'accepted'; settle(pending); });
    $('#rej')?.addEventListener('click', () => { pending.status = 'rejected'; render(); maybeAiOffer(); });
    $('#fight').onclick = () => { ch.offers.forEach(x => { if (x.status === 'pending') x.status = 'rejected'; }); ch.state = 'scheduled'; save(); openLobby(ch); };
    $('#later')?.addEventListener('click', () => { closeModal(); refresh(); });
    $('#withdraw')?.addEventListener('click', () => { G.closeChallenge(S, ch, 'cancelled'); G.note(S, `You withdrew your challenge for ${f.name}.`, 'info', f.id); closeModal(); refresh(); });
    const thr = $('#thr'); thr.scrollTop = thr.scrollHeight;
  };
  const settle = o => {
    G.applyDeal(S, ch, o);
    closeModal(); refresh();
    toast({ truce: `Truce agreed with ${ai.name}.`, alliance: `You are now allied with ${ai.name}.`, vassal: o.vassal === 'you' ? `You are now a vassal of ${ai.name}.` : `${ai.name} is now your vassal.` }[o.type] || `Tribute settled: ${o.amount} gold.`, 'win');
  };
  const aiRespond = async o => {
    await sleep(1100);
    if (ch.state !== 'negotiating' || o.status !== 'pending') return;
    if (G.aiWouldAccept(S, ch, o, pAi)) { o.status = 'accepted'; save(); settle(o); return; }
    o.status = 'rejected'; save();
    const aiCount = ch.offers.filter(x => x.from === aiId).length;
    if (aiCount < 3 && o.type === 'tribute') {
      const fair = youAttack ? Math.round((1 - pAi) * G.fortValue(f) * 0.45) : Math.round(pAi * G.fortValue(f) * 0.75);
      const amt = Math.min(G.maxTribute(S, ch.defender), Math.max(10, fair));
      if (amt >= 10 && amt !== o.amount) {
        o.status = 'countered';
        ch.offers.push({ type: 'tribute', from: aiId, to: 'you', amount: amt, demand: !youAttack, payerIsSender: youAttack, status: 'pending' });
      }
    }
    if (document.body.classList.contains('mode-map') && $('#modal').classList.contains('on')) render();
  };
  const maybeAiOffer = () => {
    if (ch.offers.filter(x => x.from === aiId).length >= 3) return;
    const op = G.aiOpeningOffer(S, ch, aiId, pAi);
    if (!op) return;
    if (ch.offers.some(x => x.from === aiId && x.type === op.type && x.amount === op.amount)) return;
    setTimeout(() => {
      if (ch.state !== 'negotiating') return;
      ch.offers.push({ ...op, to: 'you', payerIsSender: op.from === ch.defender, status: 'pending' }); save(); render();
    }, 900);
  };
  render();
  if (fresh) maybeAiOffer();
}

function openIncoming(ch) {
  if (ch.state !== 'negotiating' && ch.state !== 'scheduled') return;
  if (ch.state === 'scheduled') return openLobby(ch);
  const fresh = !ch.offers.length;
  openNegotiation(ch, fresh);
}

// Common names for time controls: under 15 minutes each is blitz, 15 to 59 is rapid.
const tcLabel = min => (min < 15 ? 'Blitz' : min < 60 ? 'Rapid' : 'Standard play');

// A short guide to the Official Rules of Chess (Eric Schiller, Cardoza) as this game applies them.
function openLaws(onClose = null) {
  const inBattle = B && !B.over;
  openModal(`<div class="laws">
    <h2>Rules of Chess</h2>
    <p class="lead">Every battle follows the Official Rules of Chess, the World Championship rules that conform to FIDE’s laws. ${inBattle ? 'Your clock keeps running while you read.' : ''}</p>
    <h3>The aim (Article 1)</h3>
    <p>White moves first, then the players alternate. You win by checkmating the opponent’s king: attacking it so that it has no legal escape. You may never leave or put your own king under attack, and kings are never captured.</p>
    <h3>The board (Article 2)</h3>
    <p>Eight files (a to h) and eight ranks (1 to 8), with a light square in each player’s near right corner. Each side starts with a king, a queen, two rooks, two bishops, two knights and eight pawns.</p>
    <h3>How the pieces move (Article 3)</h3>
    <ul>
      <li><b>Bishop:</b> any distance along a diagonal.</li>
      <li><b>Rook:</b> any distance along its file or rank.</li>
      <li><b>Queen:</b> any distance along a file, rank or diagonal. Bishops, rooks and queens cannot jump over pieces.</li>
      <li><b>Knight:</b> to the nearest squares not on its own rank, file or diagonal (an L shape), jumping over anything in between.</li>
      <li><b>Pawn:</b> one square straight ahead into an empty square, or two from its starting square if both are empty. It captures one square diagonally forward.</li>
      <li><b>En passant:</b> if a pawn moves two squares and lands beside an enemy pawn, that enemy pawn may capture it as if it had moved one square, but only on the very next move.</li>
      <li><b>Promotion:</b> a pawn reaching the far rank must become a queen, rook, bishop or knight of the same colour, chosen freely.</li>
      <li><b>King:</b> one square in any direction, never onto an attacked square.</li>
      <li><b>Castling:</b> the king moves two squares towards a rook and the rook jumps to the square the king crossed. Not allowed if the king or that rook has moved, if any piece stands between them, or if the king is in check, would cross an attacked square or would land in check.</li>
    </ul>
    <h3>How a game ends (Articles 5 and 9)</h3>
    <ul>
      <li><b>Win:</b> by checkmate, by the opponent’s resignation, or on time (below).</li>
      <li><b>Stalemate:</b> the player to move has no legal move and is not in check. Drawn at once.</li>
      <li><b>Dead position:</b> neither side can checkmate by any series of legal moves, for example king against king and bishop. Drawn at once.</li>
      <li><b>Agreement:</b> a draw offer that the opponent accepts. It stays open until accepted, declined or answered with a move. Offers are marked (=) in the move list.</li>
      <li><b>Threefold repetition:</b> the same position, with the same player to move and the same possible moves, for the third time. The player to move may claim a draw, either when it has appeared or by announcing the move that would repeat it.</li>
      <li><b>Fifty-move rule:</b> the last 50 moves by each player had no pawn move and no capture. The player to move may claim a draw.</li>
    </ul>
    <p>When a claim is possible, <b>Claim draw</b> lights up, and you are asked before playing a move that would allow one.</p>
    <h3>The clock (Article 6)</h3>
    <p>Each player has a fixed time for the whole game. Whoever runs out first loses, unless the opponent could not checkmate by any series of legal moves, in which case the game is drawn. ${S ? `This game is ${tcLabel(S.config.clockMin).toLowerCase()} at ${S.config.clockMin} minutes each.` : ''} If both clocks ever showed no time and it could not be told which ran out first, the game would be drawn (Article 10.4).</p>
    <h3>Points (Article 11)</h3>
    <p>A win scores 1, a draw ½, a loss 0.</p>
    <h3>Notation (E1 to E12)</h3>
    <p>Moves are written in algebraic notation: K, Q, R, B, N for the pieces (pawns have no letter), x for a capture, 0-0 and 0-0-0 for castling, e8Q for a promotion (en passant captures need no special mark), + for check and # for checkmate.</p>
    <h3>Handled for you</h3>
    <p>The game only offers legal moves and presses the clock for you, so touch-move, illegal-move penalties, scoresheets and the arbiter’s rules for over-the-board play are not needed here.</p>
    <p class="src">Summarised from The Official Rules of Chess by International Arbiter Eric Schiller (Cardoza Publishing), the rules used in the 2000 World Chess Championship.</p>
  </div>`, { wide: true, onClose });
}

// ---------------- lobby and battle ----------------
function openLobby(ch) {
  const f = S.forts[ch.fort];
  const box = openModal(`
    <h2>Battle for ${esc(f.name)}</h2>
    <p class="lead">Played under the Official Rules of Chess. ${tcLabel(S.config.clockMin)}: ${S.config.clockMin} minutes each with no added time. Running out of time loses, unless your opponent cannot checkmate by any series of legal moves. A draw goes to the defender. Colours are drawn at random.</p>
    ${vsBlock(ch.attacker, ch.defender)}
    <p>Board: <b>${G.REGIONS[G.battleRegion(S, ch)].board}</b>, the defender’s regional look. Each side keeps its own pieces.</p>
    <div class="actions"><button class="btn gold" id="ready">I’m ready</button></div>
    <p class="mute" id="rdy" aria-live="polite"></p>`, { dismiss: false });
  $('#ready').onclick = async () => {
    $('#ready').disabled = true;
    $('#rdy').textContent = `Waiting for ${G.nameOf(S, ch.attacker === 'you' ? ch.defender : ch.attacker)}…`;
    await sleep(700);
    for (const n of [3, 2, 1]) { $('#rdy').textContent = `Both sides ready. Starting in ${n}…`; await sleep(600); }
    closeModal(); startBattle({ ch });
  };
}

// Opponent strength from the chosen level and the opponent's rating.
function AI_STRENGTH(rating, level = 'intermediate') {
  if (level === 'beginner') return { depth: 1, noise: rating < 1200 ? 260 : 180, timeMs: 600 };
  if (level === 'advanced') return { depth: rating < 1000 ? 3 : 4, noise: Math.max(0, Math.min(40, (1800 - rating) / 20)), timeMs: 2600 };
  return { depth: rating < 1000 ? 1 : rating < 1400 ? 2 : 3, noise: Math.max(5, Math.min(160, (1800 - rating) / 4)), timeMs: 1800 };
}
const levelName = l => G.LEVELS[l]?.name || 'Intermediate';

let worker = null, reqId = 0;
try { worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' }); } catch { worker = null; }
const pendingReq = new Map();
if (worker) {
  worker.onmessage = e => { const r = pendingReq.get(e.data.id); if (r) { pendingReq.delete(e.data.id); r(e.data); } };
  worker.onerror = () => { worker = null; for (const [, r] of pendingReq) r(null); pendingReq.clear(); };
}
function think(st, opts) {
  // If the background worker fails, search on the main thread so the opponent never stalls.
  if (worker) return new Promise(res => { const id = ++reqId; pendingReq.set(id, res); worker.postMessage({ id, st, opts }); setTimeout(() => { if (pendingReq.has(id)) { pendingReq.delete(id); res(search(st, { ...opts, timeMs: 400 })); } }, opts.timeMs + 4000); })
    .then(r => r || search(st, { ...opts, timeMs: Math.min(opts.timeMs, 800) }));
  return new Promise(res => setTimeout(() => res(search(st, opts)), 30));
}

function startBattle({ ch = null, practice = null }) {
  const me = Math.random() < 0.5 ? 'w' : 'b';
  let oppId, theme, myRegion, oppRegion, rating, role, title;
  if (ch) {
    oppId = ch.attacker === 'you' ? ch.defender : ch.attacker;
    const f = S.forts[ch.fort];
    theme = G.battleRegion(S, ch); role = ch.attacker === 'you' ? 'attacker' : 'defender';
    myRegion = S.player.homeland; oppRegion = G.homeRegion(S, oppId) || f.region;
    rating = G.ownerOf(S, oppId).rating;
    title = `Battle for ${f.name}`;
  } else {
    oppId = 'practice'; theme = practice.theme; role = 'practice'; myRegion = S?.player.homeland || 'mountains';
    oppRegion = practice.oppRegion; rating = practice.rating; title = 'Practice battle';
  }
  const styles = { [me]: STYLE_OF[myRegion], [other(me)]: STYLE_OF[oppRegion] };
  const ms = (S?.config.clockMin || 5) * 60000;
  B = {
    ch, practice, me, ai: other(me), oppId, role, theme, title, rating, strength: AI_STRENGTH(rating, practice ? practice.level : S.config.level),
    game: new ChessGame(), clocks: { w: ms, b: ms }, sel: -1, targets: [], last: null,
    pending: null, offersLeft: { you: S?.config.midgameOffers ?? 3, ai: S?.config.midgameOffers ?? 3 }, muted: false,
    over: false, evalAi: 0, animating: false, thinking: false, drawAsks: 0, offerPlies: new Set(), claimToasted: -1, startedAt: performance.now(),
  };
  mode('battle'); closeModal();
  W.showBattle({ theme, styles, orientation: me });
  W.setPosition(B.game.st.b);
  W.setMarks({});
  $('#bTitle').textContent = title;
  renderBattle();
  toast(`You play ${me === 'w' ? 'white and move first' : 'black. Your opponent moves first'}.`);
  if (B.game.st.t === B.ai) aiTurn();
}

function opp() {
  if (B.online) { const g = B.online.g, o = B.ai; return { name: g?.names[o] || 'Opponent', color: g?.colors[o] || '#5e6b64', emblem: g?.emblems[o] || 'tower', rating: g?.ratings[o] || 1200 }; }
  if (B.oppId === 'practice') return { name: 'Practice opponent', color: '#5e6b64', emblem: 'tower', rating: B.rating };
  const o = G.ownerOf(S, B.oppId); return { name: o.name, color: o.color, emblem: LORD_EMB[B.oppId], rating: o.rating };
}
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function renderCards() {
  const g = B.online?.g;
  const o = opp(), me = g ? { name: g.names[B.me], color: g.colors[B.me], emblem: g.emblems[B.me], rating: g.ratings[B.me] } : S ? S.player : { name: 'You', color: '#e4572e', emblem: 'tower', rating: 1200 };
  const turn = B.game.st.t;
  const card = (who, side) => {
    const ms = B.clocks[side], run = !B.over && turn === side;
    return `${emb(who === 'me' ? 'you' : B.oppId, who === 'me' ? me.color : o.color, who === 'me' ? me.emblem : o.emblem)}
      <div><b>${esc(who === 'me' ? me.name : o.name)}</b><small>${side === 'w' ? 'White' : 'Black'}, rating ${who === 'me' ? me.rating : o.rating}</small>${who === 'opp' && B.thinking ? '<div class="thinking">Thinking…</div>' : ''}</div>
      <span class="clock ${run ? 'run' : ''} ${ms < 30000 ? 'low' : ''}" data-clock="${side}">${fmt(ms)}</span>`;
  };
  $('#pTop').innerHTML = card('opp', B.ai);
  $('#pBot').innerHTML = card('me', B.me);
}

function renderBattle() {
  renderCards();
  const g = B.game, st = g.st;
  let status = B.over ? 'Battle over.' : st.t === B.me ? 'Your move.' : `${opp().name} to move.`;
  if (!B.over && inCheck(st)) status += ' Check!';
  $('#status').textContent = status; $('#sideStatus').textContent = status;
  let mv = '';
  const cell = i => (g.san[i] ? esc(g.san[i]) + (B.offerPlies.has(i) ? ' (=)' : '') : '');
  for (let i = 0; i < g.san.length; i += 2) mv += `<span class="no">${i / 2 + 1}.</span><span>${cell(i)}</span><span>${cell(i + 1)}</span>`;
  $('#moves').innerHTML = mv || '<span class="mute" style="grid-column:1/-1">No moves yet.</span>';
  $('#moves').scrollTop = 1e6;
  renderOffers();
  $('#bDraw').disabled = B.over; $('#bResign').disabled = B.over;
  const claim = !B.over && st.t === B.me && !B.animating ? g.claimNow() : null;
  $('#bClaim').disabled = !claim;
  if (claim && B.claimToasted !== g.san.length) { B.claimToasted = g.san.length; toast(`You may claim a draw by ${claim}.`); }
}

// Negotiation terms for the current battle. Practice games use a pretend fort and treasury.
const attacking = () => B.role !== 'defender';
function negCtx() {
  if (B.ch) return { maxT: G.maxTribute(S, B.ch.defender), value: G.fortValue(S.forts[B.ch.fort]), diplomatic: G.ownerOf(S, B.oppId).personality !== 'aggressive' };
  return { maxT: 100, value: 120, diplomatic: true };
}
// Who would be the vassal in a vassalage deal this battle, or null when one is not possible.
function battleVassal() {
  if (!B.ch) return B.rating > S.player.rating ? 'you' : B.oppId;
  const vt = G.vassalTerms(S, B.ch.attacker, B.ch.defender);
  return vt.vassal || null;
}

function offerLabel(o) {
  const name = o.from === 'you' ? 'You' : opp().name;
  if (o.type === 'truce') return `${name} ${o.from === 'you' ? 'propose' : 'proposes'} a truce. The battle ends and the defender keeps the fort.`;
  if (o.type === 'alliance' || o.type === 'vassal') return dealText(o, name, (a, b) => (o.from === 'you' ? a : b)).replace('The challenge ends.', 'The battle ends.');
  if (o.from === 'you') return attacking() ? `You demand ${o.amount} gold to end the battle.` : `You offer ${o.amount} gold to end the battle.`;
  return attacking() ? `${name} offers ${o.amount} gold to end the battle.` : `${name} demands ${o.amount} gold to end the battle.`;
}

let draftOffer = null;
function renderOffers() {
  if (B.online) return renderOnlineOffers();
  const box = $('#offerBox');
  const p = B.pending, left = B.offersLeft.you;
  let html = `<div class="row" style="justify-content:space-between"><b>Negotiate</b><span class="mute" style="font-size:14px">${left} of ${S.config.midgameOffers} offers left</span></div>${B.ch ? '' : '<span class="mute" style="font-size:13px">Practice: a deal ends the game, nothing changes on the map.</span>'}`;
  if (p && p.to === 'you') html += `<div class="pending">${esc(offerLabel(p))}<div class="mute" style="font-size:13px">Expires when you move. Clocks keep running.</div><div class="row" style="display:flex"><button class="btn gold sm" id="oAcc">Accept</button><button class="btn sm" id="oRej">Reject</button></div></div>`;
  else if (p && p.from === 'you') html += `<div class="pending">${esc(offerLabel(p))}<div class="mute" style="font-size:13px">Waiting for an answer.</div></div>`;
  else if (draftOffer) {
    const maxT = negCtx().maxT;
    const noPact = B.oppId === 'free';
    html += `<div class="seg"><button data-dk="tribute" aria-pressed="${draftOffer.type === 'tribute'}" ${maxT < 10 ? 'disabled' : ''}>${attacking() ? 'Demand tribute' : 'Offer tribute'}</button><button data-dk="truce" aria-pressed="${draftOffer.type === 'truce'}">Truce</button><button data-dk="alliance" aria-pressed="${draftOffer.type === 'alliance'}" ${noPact ? 'disabled' : ''}>Alliance</button><button data-dk="vassal" aria-pressed="${draftOffer.type === 'vassal'}" ${noPact || !battleVassal() ? 'disabled' : ''}>Vassalage</button></div>
      ${draftOffer.type === 'vassal' ? `<span class="mute" style="font-size:13px">${battleVassal() === 'you' ? 'You would serve them' : 'They would serve you'}: the weaker side by rating is the vassal.</span>` : ''}
      ${draftOffer.type === 'tribute' ? `<label style="font-size:14px">${draftOffer.amount} gold<input type="range" id="dAmt" min="10" max="${Math.max(10, maxT)}" step="5" value="${draftOffer.amount}"></label>` : ''}
      <div class="row" style="display:flex">${draftOffer.confirm ? `<span style="font-size:14px">Send this offer?</span><button class="btn gold sm" id="dYes">Yes, send</button><button class="btn sm" id="dNo">Cancel</button>` : `<button class="btn gold sm" id="dSend">Send</button><button class="btn sm" id="dNo">Cancel</button>`}</div>`;
  } else html += `<div class="row" style="display:flex"><button class="btn sm" id="oNew" ${left < 1 || B.over ? 'disabled' : ''}>Make an offer</button></div>`;
  html += `<label class="toggle"><input type="checkbox" id="oMute" ${B.muted ? 'checked' : ''}>Mute offers from ${esc(opp().name)}</label>`;
  box.innerHTML = html;
  $('#oAcc')?.addEventListener('click', () => { const o = B.pending; B.pending = null; dealEnd(o); });
  $('#oRej')?.addEventListener('click', () => { B.pending = null; toast('Offer rejected.'); renderOffers(); });
  $('#oNew')?.addEventListener('click', () => { const c = negCtx(); draftOffer = { type: c.maxT >= 10 ? 'tribute' : 'truce', amount: Math.max(10, Math.min(c.maxT, Math.round(c.value * 0.4))) }; renderOffers(); });
  box.querySelectorAll('[data-dk]').forEach(b => b.onclick = () => { draftOffer.type = b.dataset.dk; draftOffer.confirm = false; renderOffers(); });
  const r = $('#dAmt'); if (r) r.oninput = () => { draftOffer.amount = +r.value; r.parentElement.firstChild.textContent = r.value + ' gold'; };
  $('#dSend')?.addEventListener('click', () => { draftOffer.confirm = true; renderOffers(); });
  $('#dNo')?.addEventListener('click', () => { draftOffer = null; renderOffers(); });
  $('#dYes')?.addEventListener('click', () => {
    const o = { ...draftOffer, from: 'you', to: B.oppId }; draftOffer = null;
    if (o.type === 'vassal') o.vassal = battleVassal();
    B.offersLeft.you--; B.pending = o; renderOffers(); aiConsiderOffer(o);
  });
  $('#oMute').onchange = e => { B.muted = e.target.checked; if (B.muted && B.pending?.to === 'you') B.pending = null; renderOffers(); };
}

const aiWinP = () => 1 / (1 + Math.pow(10, -B.evalAi / 350));

// The AI answers an offer. Returns true if the battle ended in a deal.
function aiDecide(o) {
  if (!B || B.over || B.pending !== o) return false;
  if (G.aiAccepts({ type: o.type, amount: o.amount, aiIsAttacker: !attacking(), pAi: aiWinP(), aiIsVassal: o.vassal === B.oppId, ...negCtx() })) { B.pending = null; dealEnd(o); return true; }
  B.pending = null; toast(`${opp().name} rejected your offer.`); renderOffers(); return false;
}

async function aiConsiderOffer(o) {
  await sleep(1300);
  aiDecide(o);
}

function maybeAiOffer() {
  if (B.over || B.pending || B.muted || B.offersLeft.ai < 1) return;
  const p = aiWinP();
  if (p > 0.22 || Math.random() > 0.4 || B.game.san.length < 12) return;
  const c = negCtx();
  let o;
  if (attacking()) { // AI defends and is losing: offers tribute
    const amt = Math.min(c.maxT, Math.round((1 - p) * c.value * 0.45));
    if (amt < 10) return;
    o = { type: 'tribute', amount: amt, from: B.oppId, to: 'you' };
  } else o = { type: 'truce', from: B.oppId, to: 'you' };
  B.offersLeft.ai--; B.pending = o;
  toast(`${opp().name} sent an offer.`); renderOffers();
}

function dealEnd(o) {
  if (B.over) return;
  const deal = o.type === 'tribute' ? { type: 'tribute', amount: o.amount } : { type: o.type, vassal: o.vassal };
  if (B.ch) G.applyDeal(S, B.ch, deal);
  finishBattle({ deal: o });
}

W.onSquareClick = (sq, under = [sq]) => {
  if (!B || B.over || B.animating || B.game.st.t !== B.me) return;
  if (B.online && (!B.online.g || B.online.g.status !== 'active' || B.online.sending)) return;
  const st = B.game.st;
  // With a piece selected, any square under the pointer that it can move to wins, so clicking
  // a red-ringed enemy piece captures it even when the click also touches the board behind it.
  if (B.sel >= 0) { const hit = under.find(q => B.targets.some(t => t.sq === q)); if (hit != null) sq = hit; }
  const tgt = B.targets.filter(t => t.sq === sq);
  if (B.sel >= 0 && tgt.length) {
    if (tgt.length > 1) return choosePromotion(tgt.map(t => t.m));
    return playerMove(tgt[0].m);
  }
  const p = st.b[sq];
  if (p && (p === p.toUpperCase() ? 'w' : 'b') === B.me) {
    B.sel = sq;
    B.targets = legalMoves(st).filter(m => m.from === sq).map(m => ({ sq: m.to, cap: !!m.cap, m }));
    const caps = B.targets.some(t => t.cap);
    $('#status').textContent = !B.targets.length ? 'That piece has no legal move. Choose another.'
      : caps ? 'Click a dot to move there, or click a piece with a red ring to capture it.' : 'Click a dot to move there.';
  } else { B.sel = -1; B.targets = []; }
  paintMarks();
};

function paintMarks() {
  const st = B.game.st;
  W.setMarks({ selected: B.sel, targets: B.targets, last: B.last, check: inCheck(st) ? kingSq(st.b, st.t) : -1 });
}

function choosePromotion(moves) {
  const sym = B.me === 'w' ? { q: '♕', r: '♖', b: '♗', n: '♘' } : { q: '♛', r: '♜', b: '♝', n: '♞' };
  const box = openModal(`<h2>Promote your pawn</h2><div class="promo">${moves.map(m => `<button data-p="${m.promo}" aria-label="${{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[m.promo]}">${sym[m.promo]}</button>`).join('')}</div>`);
  box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { closeModal(); playerMove(moves.find(m => m.promo === b.dataset.p)); });
}

function applyMove(m, done) {
  B.animating = true;
  B.game.play(m);
  B.last = { from: m.from, to: m.to }; B.sel = -1; B.targets = [];
  W.animateMove(m, B.game.st.b, () => { B.animating = false; paintMarks(); if (B && !B.over) renderBattle(); done?.(); });
  renderBattle();
}

function playerMove(m, asked = false) {
  if (B.online) return onlinePlayerMove(m, asked);
  const claim = !asked && B.game.claimWith(m);
  if (claim) {
    const box = openModal(`<h2>Claim a draw?</h2>
      <p class="lead">This move would give ${claim === 'threefold repetition' ? 'the same position for the third time' : 'fifty moves by each player with no pawn move and no capture'}. Under Law ${claim === 'threefold repetition' ? '9.2' : '9.3'} you may announce the move and claim a draw instead of playing on.</p>
      <div class="actions"><button class="btn gold" id="cYes">Claim the draw</button><button class="btn ghost" id="cNo">Just play the move</button></div>`, { dismiss: false });
    box.querySelector('#cYes').onclick = () => { closeModal(); B.game.play(m); B.last = { from: m.from, to: m.to }; W.setPosition(B.game.st.b); paintMarks(); finishBattle({ winner: 'draw', reason: `your claim (${claim})` }); };
    box.querySelector('#cNo').onclick = () => { closeModal(); playerMove(m, true); };
    return;
  }
  if (B.pending && B.pending.to === 'you') { B.pending = null; toast('The offer expired when you moved.'); }
  applyMove(m, () => { if (!checkEnd()) aiTurn(); });
}

async function aiTurn() {
  if (!B || B.over) return;
  const token = B;
  if (B.pending && B.pending.to === B.oppId) { await sleep(1400); if (token !== B || B.over) return; }
  const aiClaim = c => c && B.evalAi <= 30;
  if (aiClaim(B.game.claimNow())) { await sleep(900); if (token !== B || B.over) return; return finishBattle({ winner: 'draw', reason: `${opp().name}’s claim (${B.game.claimNow()})` }); }
  B.thinking = true; renderCards();
  const moveNo = B.game.san.length;
  const minThink = 600 + Math.random() * (moveNo < 8 ? 900 : 2600);
  const t0 = performance.now();
  const r = await think(B.game.st, { depth: B.strength.depth, timeMs: B.strength.timeMs, noise: B.strength.noise, keys: B.game.keys.slice(0, -1) });
  const wait = minThink - (performance.now() - t0);
  if (wait > 0) await sleep(wait);
  if (token !== B || B.over) return;
  B.thinking = false;
  if (!r || !r.move) { checkEnd(); return; }
  if (B.pending && B.pending.to === B.oppId && aiDecide(B.pending)) return;
  const mv = legalMoves(B.game.st).find(x => x.from === r.move.from && x.to === r.move.to && (x.promo || '') === (r.move.promo || ''));
  if (!mv) return;
  B.evalAi = Math.max(-2000, Math.min(2000, r.score || 0));
  const cw = B.game.claimWith(mv);
  if (aiClaim(cw)) { B.game.play(mv); B.last = { from: mv.from, to: mv.to }; W.setPosition(B.game.st.b); paintMarks(); return finishBattle({ winner: 'draw', reason: `${opp().name}’s claim (${cw})` }); }
  applyMove(mv, () => { if (!checkEnd()) maybeAiOffer(); });
}

function checkEnd() {
  const s = B.game.status();
  if (!s) return false;
  finishBattle({ winner: s.result, reason: s.reason });
  return true;
}

// Clocks tick on the render loop.
W.onFrame = dt => {
  if (!B || B.over || !document.body.classList.contains('mode-battle')) return; // a world battle also has 'in-world'
  if (B.online) return onlineClockTick();
  const t = B.game.st.t;
  B.clocks[t] -= dt * 1000;
  const el = document.querySelector(`[data-clock="${t}"]`);
  if (el) { el.textContent = fmt(B.clocks[t]); el.classList.toggle('low', B.clocks[t] < 30000); }
  if (B.clocks[t] <= 0) {
    B.clocks[t] = 0;
    const winner = other(t);
    if (!canMate(B.game.st.b, winner)) finishBattle({ winner: 'draw', reason: 'time, but the opponent could not checkmate by any series of legal moves' });
    else finishBattle({ winner, reason: 'time' });
  }
};

$('#bResign').onclick = () => {
  if (B.over) return;
  if (B.online) {
    const g = B.online.g; if (!g || g.status !== 'active') return;
    const early = g.moves.length < 2;
    const box = openModal(`<h2>${early ? 'Leave this game?' : 'Resign this game?'}</h2><p class="lead">${early ? 'Neither player has made a move each yet, so you can abort with no rating change.' : `${esc(opp().name)} wins and ratings change.`}</p><div class="actions"><button class="btn ghost" data-k>Keep playing</button>${early ? '<button class="btn" id="yesA">Abort game</button>' : ''}<button class="btn red" id="yesR">Resign</button></div>`);
    box.querySelector('[data-k]').onclick = closeModal;
    box.querySelector('#yesA')?.addEventListener('click', () => { closeModal(); O.endGame(g, 'void', 'aborted').catch(e => toast(`Could not abort (${e?.message || e}).`, 'alert')); });
    $('#yesR').onclick = () => { closeModal(); O.endGame(B.online.g, B.ai, 'resignation').catch(e => toast(`Could not resign (${e?.message || e}).`, 'alert')); };
    return;
  }
  const box = openModal(`<h2>Resign this battle?</h2><p class="lead">${B.role === 'attacker' ? (B.oppId === 'free' ? 'The garrison keeps the fort. It costs you nothing but a short wait.' : 'The defender keeps the fort and claims one of yours.') : B.role === 'defender' ? 'The attacker takes the fort.' : 'The practice game ends.'}</p><div class="actions"><button class="btn ghost" data-k>Keep playing</button><button class="btn red" id="yesR">Resign</button></div>`);
  box.querySelector('[data-k]').onclick = closeModal;
  $('#yesR').onclick = () => { closeModal(); finishBattle({ winner: B.ai, reason: 'resignation' }); };
};
$('#bDraw').onclick = async () => {
  if (B.over) return;
  if (B.online) {
    const g = B.online.g; if (!g || g.status !== 'active') return;
    if (g.drawOffer) return toast(g.drawOffer === B.me ? 'Your draw offer is still open.' : 'Your opponent has offered a draw: accept or decline it in the panel.');
    if (B.drawAsks >= 3) return toast('You have offered a draw three times this game.');
    B.drawAsks++;
    let i = B.game.san.length - 1; if (i >= 0 && (i % 2 === 0 ? 'w' : 'b') !== B.me) i--;
    return O.offerDraw(g, i).then(() => toast('Draw offered.')).catch(e => toast(`Could not offer a draw (${e?.message || e}).`, 'alert'));
  }
  if (B.drawAsks >= 2) return toast('You have already offered a draw twice this battle.');
  B.drawAsks++; toast('Draw offered.');
  // Notation E12 and Law 9.1: mark the offer (=) after the offering player's own latest move.
  let i = B.game.san.length - 1; if (i >= 0 && (i % 2 === 0 ? 'w' : 'b') !== B.me) i--;
  if (i >= 0) B.offerPlies.add(i); renderBattle();
  await sleep(1200);
  if (B.over) return;
  const p = aiWinP();
  if ((Math.abs(B.evalAi) < 60 && B.game.san.length > 30) || p < 0.3) finishBattle({ winner: 'draw', reason: 'agreement' });
  else toast(`${opp().name} declined the draw.`);
};
$('#bClaim').onclick = () => {
  if (!B || B.over || B.game.st.t !== B.me) return;
  const c = B.game.claimNow(); if (!c) return;
  if (B.online) return O.endGame(B.online.g, 'draw', c).catch(e => toast(`Could not claim (${e?.message || e}).`, 'alert'));
  finishBattle({ winner: 'draw', reason: `your claim (${c})` });
};
$('#bLaws').onclick = () => openLaws();
$('#bView').onclick = () => W.resetBattleCamera();
// Top view: straight down over the board, like a printed diagram. Added by script next to Reset view,
// so an older cached index.html without the button cannot break the page. The choice is remembered.
{
  const vb = $('#bView');
  if (vb && !$('#bTop')) {
    const tb = document.createElement('button');
    tb.className = 'btn sm'; tb.id = 'bTop'; tb.title = 'Look straight down on the board';
    vb.insertAdjacentElement('beforebegin', tb);
    const set = on => { W.setTopView(on); tb.textContent = on ? '3D view' : 'Top view'; tb.setAttribute('aria-pressed', on); };
    let top = false; try { top = localStorage.getItem('nco-top-view') === '1'; } catch { /* storage unavailable */ }
    set(top);
    tb.onclick = () => { top = !top; set(top); try { localStorage.setItem('nco-top-view', top ? '1' : '0'); } catch { /* storage unavailable */ } };
  }
}
// On wide screens the battle's side panel sits over the right of the canvas: centre the board in the space left of it.
{
  const wide = matchMedia('(min-width: 861px)');
  const inset = () => W.setBattleInset?.(wide.matches ? ($('#side')?.offsetWidth || 300) + 24 : 0);
  addEventListener('resize', inset); inset();
}
// The board view is locked by default; the choice is remembered on this device.
const camPref = () => { try { return localStorage.getItem('nco-cam-free') === '1'; } catch { return false; } };
function applyCam(on) {
  W.setBattleCameraFree(on);
  const b = $('#bCam'); b.textContent = on ? 'Lock view' : 'Unlock view'; b.setAttribute('aria-pressed', on);
}
applyCam(camPref());
$('#bCam').onclick = () => {
  const on = !W.camFree; applyCam(on);
  try { localStorage.setItem('nco-cam-free', on ? '1' : '0'); } catch { /* storage unavailable */ }
  if (!on) W.resetBattleCamera();
  toast(on ? 'View unlocked: drag to turn the board, scroll to zoom.' : 'View locked.');
};
$('#sideToggle').onclick = () => { const s = $('#side'); s.classList.toggle('open'); $('#sideToggle').setAttribute('aria-expanded', s.classList.contains('open')); };

function finishBattle({ winner = null, reason = '', deal = null }) {
  if (B.over) return;
  B.over = true; B.thinking = false; renderBattle();
  const f = B.ch ? S.forts[B.ch.fort] : null;
  let title, line, kind;
  if (!B.ch && deal) {
    title = { truce: 'Truce agreed', alliance: 'Alliance formed', vassal: 'Vassalage agreed' }[deal.type] || 'Deal struck';
    line = deal.type === 'tribute' ? `Practice game ended: the defender paid ${deal.amount} gold. Nothing changes on the map.` : `Practice game ended with a ${deal.type === 'vassal' ? 'vassalage' : deal.type} deal. Nothing changes on the map.`;
    return showResult(title, line, null, '');
  }
  if (!B.ch) {
    title = winner === 'draw' ? 'Draw' : winner === B.me ? 'You won' : 'You lost';
    line = `Practice game ended by ${reason}.`;
    return showResult(title, line, null, winner === B.me ? 'win' : 'loss');
  }
  const before = S.player.rating, ch = B.ch;
  let events = [];
  if (deal) {
    const other = G.nameOf(S, ch.attacker === 'you' ? ch.defender : ch.attacker);
    title = { truce: 'Truce agreed', alliance: 'Alliance formed', vassal: 'Vassalage agreed' }[deal.type] || 'Tribute paid';
    line = deal.type === 'truce' ? `The battle ends. ${f.name} stays with ${G.nameOf(S, ch.defender)}, and neither side may attack the other for ${S.config.truceDays * 24} hours.`
      : deal.type === 'alliance' ? `The battle ends. You and ${other} are allies: neither may attack the other.`
      : deal.type === 'vassal' ? (deal.vassal === 'you' ? `The battle ends. You keep your forts as a vassal of ${other} and pay ${S.config.vassalSharePct}% of your income.` : `The battle ends. ${other} keeps their forts as your vassal and pays you ${S.config.vassalSharePct}% of their income.`)
      : `${G.nameOf(S, ch.defender)} paid ${deal.amount} gold. The battle ends and the attack is cancelled. Ratings are unchanged.`;
    kind = 'deal';
  } else {
    const attColor = B.role === 'attacker' ? B.me : B.ai;
    const result = winner === 'draw' ? 'draw' : winner === attColor ? 'attacker' : 'defender';
    const noteMark = S.nextId;
    events = G.applyBattle(S, ch, result, reason);
    // A draw goes to the defender.
    const youWon = (result === 'attacker' && ch.attacker === 'you') || (result !== 'attacker' && ch.defender === 'you');
    if (result === 'draw') title = ch.defender === 'you' ? 'Draw: the fort is yours' : 'Draw: the defender wins';
    else if (youWon) title = ch.attacker === 'you' ? `You captured ${f.name}` : `${f.name} holds`;
    else title = ch.attacker === 'you' ? `${f.name} holds` : `You lost ${f.name}`;
    // The realm's notes from this battle say exactly what changed hands.
    line = S.notes.filter(n => n.id >= noteMark).reverse().map(n => n.text).join(' ') || `The battle ended by ${reason}.`;
    kind = youWon ? 'win' : 'loss';
  }
  if (S.tutorialStep < 9) S.tutorialStep = 9;
  const delta = S.player.rating - before;
  save();
  showResult(title, line, delta, kind, events.find(e => e.type === 'drivenOut' && e.who === 'you'));
}

function showResult(title, line, delta, kind, eliminated) {
  setTimeout(() => {
    const box = openModal(`
      <div class="big">${esc(title)}</div>
      <p class="lead" style="margin-top:12px;font-size:18px">${esc(line)}</p>
      ${delta != null ? `<p>Rating: <b>${S.player.rating}</b> <span class="mute">(${delta >= 0 ? '+' : ''}${delta})</span></p>` : ''}
      <div class="actions"><button class="btn gold" id="rBack">${S ? 'Return to map' : 'Back'}</button></div>`, { dismiss: false });
    $('#rBack').onclick = () => {
      closeModal();
      const f = B?.ch ? B.ch.fort : null; B = null;
      if (WORLD.on) { W.showMap(); mode('map'); return refresh(); }
      W.showMap(); mode(S ? 'map' : 'intro');
      if (!S) return showIntro();
      refresh(); if (f) { select(f); }
      if (eliminated) chooseFate(eliminated);
      else if (G.seasonOver(S)) seasonEnd();
    };
  }, kind ? 700 : 300);
}

// Driven out with nothing left: choose another region and start again. Vassalage is never an outcome after a loss.
// Also offered whenever the player is found holding no fort (for example after a reload on the result screen),
// so a fortless realm can never be left running empty days.
const fortless = () => !!S && !G.fortsOf(S, 'you').length;
function chooseFate(ev = {}) {
  if (!fortless()) return;
  const region = G.REGIONS[ev.region] ? ev.region : G.REGIONS[S.player.exiledFrom] ? S.player.exiledFrom : S.player.homeland;
  const by = ev.by && ev.by !== 'free' ? G.nameOf(S, ev.by) : null;
  const lost = G.REGIONS[region].name.toLowerCase();
  const choices = Object.entries(G.REGIONS).filter(([k]) => k !== region);
  const box = openModal(`
    <h2>You were driven out of the ${esc(lost)}</h2>
    <p class="lead">${by ? `${esc(by)} took your fort.` : 'You hold no fort.'} Your profile and rating stay. Choose another region and start again with a humble fort. You can return to the ${esc(lost)} only as the king of another region, to claim your land back.</p>
    <div class="types" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      ${choices.map(([k, r]) => `<button class="type" data-r="${k}"><b>${r.name}</b><span>${r.blurb}</span></button>`).join('')}
    </div>`, { dismiss: false });
  box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { closeModal(); const f = G.playerExile(S, b.dataset.r); W.buildMap(S); refresh(); select(f.id); });
}

// ---------------- persistent multiplayer worlds ----------------
// A world's name from its id: 'mountains-2' → 'Mountains 2' (the first mixed worlds were 'w1', …).
const worldLabel = id => { const m = /^([a-z]+)-(\d+)$/.exec(id || ''); return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}` : String(id || '').replace(/^w(\d+)$/, 'World $1'); };

// A shared world: 30 forts, 10 in each region (functions/world.js). The server owns every change; this screen shows the world live
// and sends the player's choices to the server functions (online.js). It is drawn with the same World3D map as
// single player: while WORLD.on, W.colorFn, fort clicks and refresh() switch to world data, and nothing is saved.
const GUARD = 'guard', GUARD_COLOR = '#8a8f96';
const STATUS_TEXT = { online: 'Online', offline: 'Offline', battle: 'In battle', negotiating: 'Negotiating', available: 'Available', away: 'Away' };
const STATUS_COLOR = { available: '#5fd38a', battle: '#ff6b5a', negotiating: '#e9b730', away: '#9aa3a0', offline: '#6b7370' };
const worldColor = id => (id === GUARD ? GUARD_COLOR : WORLD.members[id]?.color || '#9a9a9a');
const wMine = () => Object.values(WORLD.forts).filter(f => f.owner === O.uid());
const wName = id => (id === GUARD ? 'Guards' : WORLD.members[id]?.name || WORLD.players[id]?.name || 'A player');
const wPair = (a, b) => [a, b].sort().join('__');
const wAllied = id => !!WORLD.alliances[wPair(O.uid(), id)];
const wTruce = id => { const t = WORLD.truces[wPair(O.uid(), id)]; return t && t.until > Date.now() ? t : null; };
const fmtWhen = ms => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });

// A player's live status: from the Realtime Database when it is there, else from the Firestore heartbeat.
function presenceOf(uid) {
  if (uid === GUARD) return { key: 'available', online: true };
  const p = WORLD.presence?.[uid];
  if (p) return p.state === 'online' ? { key: p.activity || 'available', online: true, at: p.at } : { key: 'offline', online: false, at: p.at };
  const at = WORLD.realms[uid]?.lastSeen?.toMillis?.();
  return at && at > Date.now() - ONLINE_MS ? { key: 'available', online: true, at } : { key: 'offline', online: false, at };
}
const statusLine = uid => {
  const p = presenceOf(uid);
  if (p.online) return p.key === 'available' ? 'Online · Available' : `Online · ${STATUS_TEXT[p.key]}`;
  if (!p.at) return 'Offline';
  const m = Math.round((Date.now() - p.at) / 60000);
  return `Offline · last seen ${m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`} ago`;
};
const dot = uid => `<i class="pres" style="background:${STATUS_COLOR[presenceOf(uid).key] || STATUS_COLOR.available}" title="${esc(statusLine(uid))}"></i>`;

async function openWorld() {
  if (!O.configured()) return onlineNote('Online world', t('notOn'), null, true);
  onlineBusy('Opening your world…');
  try { await O.init(); await O.authReady(); } catch (e) { return onlineNote('Online world', t('noConnect', { e: e?.message || e }), null, true); }
  if (!O.user()) return openSignIn({ title: 'Sign in to enter your world', lede: 'Worlds are shared by up to ten real players who fight for ten forts with real chess games. Sign in to take your fort.', after: openWorld });
  try {
    // Joining needs your registered realm (homeland and banner); a single-player save can register it now.
    if (!(await O.getRealm())) {
      if (!S) return onlineNote('Online world', 'Create your profile and choose a homeland on the first screen, then come back.');
      await registerRealm({ name: S.player.name, homeland: S.player.homeland, level: S.config.level, emblem: S.player.emblem, color: S.player.color });
    }
    const r = await O.joinWorld();
    closeModal();
    enterWorld(r.worldId, r.fortId, r.joined);
  } catch (e) { onlineNote('Online world', `Could not open your world (${O.callError(e)}).`); }
}

function enterWorld(worldId, focus, joined) {
  if (WORLD.on) leaveWorld({ quiet: true });
  Object.assign(WORLD, { on: true, id: worldId, world: null, forts: {}, members: {}, challenges: {}, negotiations: {}, truces: {}, alliances: {},
    events: {}, built: false, selected: focus || null, focus: focus || null, joined, loaded: new Set(), owners: {}, seenCh: new Set(), seenNeg: new Set(), seenEv: new Set(), openPanel: null });
  W.showMap(); mode('map'); document.body.classList.add('in-world');
  W.selectFort(null);
  WORLD.unsubs = [
    O.watchWorld(worldId, onWorldData, e => toast(`The world could not be loaded (${e?.message || e}).`, 'alert')),
    O.watchPlayers(p => { WORLD.players = p; worldRefresh(); }, () => {}),
    O.watchRealms(r => { WORLD.realms = r; worldRefresh(); }, () => {}),
  ];
  O.watchPresence(p => { WORLD.presence = p; if (!WORLD.on) return; worldRefresh(); if (WORLD.openPanel && !document.activeElement?.matches?.('input')) WORLD.openPanel(); }).then(u => WORLD.unsubs.push(u));
  O.setPresence({ world: worldId, activity: document.visibilityState === 'hidden' ? 'away' : 'available' });
  WORLD.timer = setInterval(() => WORLD.on && worldRefresh(), 30000); // "last seen" ages with time
  worldRefresh();
}

function leaveWorld({ quiet = false } = {}) {
  if (!WORLD.on) return;
  WORLD.unsubs.forEach(u => u?.()); WORLD.unsubs = []; clearInterval(WORLD.timer);
  WORLD.on = false;
  O.setPresence({ world: '' });
  document.body.classList.remove('in-world');
  for (const id of Object.keys(WORLD.forts)) if (!S?.forts[id]) W.removeLabel(id);
  WORLD.forts = {};
  if (quiet) return;
  if (S) { W.buildMap(S); W.selectFort(selected); refresh(); const h = selected ? S.forts[selected] : G.homeFortOf(S, 'you'); if (h) W.flyTo(h); }
  else showIntro();
}

// The map's view of the world: same shape as the single-player state, so World3D draws it unchanged.
function worldState() {
  const forts = {};
  for (const f of Object.values(WORLD.forts)) forts[f.id] = { shieldUntil: 0, challenge: f.lock ? { id: f.lock } : null, level: f.capital ? 3 : 2, ...f };
  return { forts, day: 0 };
}

function onWorldData(kind, data, changes) {
  if (!WORLD.on) return;
  const first = !WORLD.loaded.has(kind); WORLD.loaded.add(kind);
  if (kind === 'world') { WORLD.world = data; return worldRefresh(); }
  WORLD[kind] = data;
  if (kind === 'forts') {
    const st = worldState();
    if (!WORLD.built) {
      for (const id of Object.keys(W.labels)) if (!st.forts[id]) W.removeLabel(id); // the single-player map's other forts
      if (!W.terrain) W.buildTerrain(G.mapForts()); // the ground of all three regions, as in single player
      W.buildMap(st); WORLD.built = true;
    } else W.updateMap(st); // only the forts' colours change
    for (const f of Object.values(data)) {
      const was = WORLD.owners[f.id];
      if (!first && was && was !== f.owner) WORLD.flash = { ...(WORLD.flash || {}), [f.id]: Date.now() + 3000 };
      WORLD.owners[f.id] = f.owner;
    }
    if (WORLD.focus && data[WORLD.focus]) {
      const f = data[WORLD.focus]; WORLD.focus = null; W.selectFort(f.id); W.flyTo(f, 46);
      if (WORLD.joined) toast(`You raised your banner over ${f.name}. Welcome to ${WORLD.world?.name || 'your world'}.`);
    }
    if (WORLD.flash) setTimeout(() => WORLD.on && worldRefresh(), 3100);
  }
  if (kind === 'challenges') onChallenges(data, first);
  if (kind === 'negotiations') onNegotiations(data, first);
  if (kind === 'events' && !first) {
    for (const c of changes) if (c.type === 'added' && !WORLD.seenEv.has(c.id)) {
      const e = data[c.id]; WORLD.seenEv.add(c.id);
      if (e && !['day'].includes(e.type) && !document.querySelector('#modal.on')) toast(e.text);
    }
  } else if (kind === 'events') Object.keys(data).forEach(id => WORLD.seenEv.add(id));
  if (WORLD.openPanel) WORLD.openPanel();
  worldRefresh();
}

// New challenges for me pop up; a battle that starts takes both players to the board.
function onChallenges(data, first) {
  const me = O.uid();
  for (const c of Object.values(data)) {
    if (c.status === 'playing' && c.game && (c.attacker === me || c.defender === me) && !WORLD.started?.has(c.game)) {
      (WORLD.started ||= new Set()).add(c.game);
      if (!B) { closeModal(); WORLD.openPanel = null; startOnlineBattle(c.game); }
      continue;
    }
    if (c.status === 'playing') {
      // An offer made during the battle shows in the battle's Negotiate box.
      if (B?.online?.g?.challenge === c.id) {
        const key = `${c.id}:${(c.history || []).length}`;
        if (c.offer && c.offer.by !== me && !WORLD.seenCh.has(key)) { WORLD.seenCh.add(key); toast(`${c.names[c.offer.by]} made an offer. See Negotiate.`, 'alert'); }
        renderOffers();
      }
      continue;
    }
    // Anything in this challenge waiting for my answer: a new challenge, an offer, a proposed time.
    const mine = c.attacker === me || c.defender === me;
    const waiting = mine && ((c.defender === me && c.status === 'pending' && !c.offer) || (c.offer && c.offer.by !== me) || (c.proposedTime && c.proposedTime.by !== me));
    const key = `${c.id}:${(c.history || []).length}`;
    if (waiting && !WORLD.seenCh.has(key)) {
      WORLD.seenCh.add(key); // on first load too: a player coming back sees what waited for them
      const who = c.names[c.attacker === me ? c.defender : c.attacker];
      const what = c.offer && c.offer.by !== me ? `${who} made an offer for ${c.targetName}.` : c.proposedTime && c.proposedTime.by !== me ? `${who} proposed a time for the battle for ${c.targetName}.` : `${who} challenges you for ${c.targetName}.`;
      if (B) toast(`${what} Answer after this battle.`, 'alert');
      else if (WORLD.openPanel?.challenge === c.id) WORLD.openPanel();
      else if (!document.querySelector('#modal.on')) openWorldChallenge(c.id);
      else toast(what, 'alert');
    }
  }
}
function onNegotiations(data, first) {
  const me = O.uid();
  for (const n of Object.values(data)) {
    if (n.awaiting === me && !WORLD.seenNeg.has(`${n.id}:${n.history.length}`)) {
      WORLD.seenNeg.add(`${n.id}:${n.history.length}`);
      if (!B && !document.querySelector('#modal.on')) openTreaty(n.id);
      else toast(`${n.names[n.from === me ? n.to : n.from]} sent you a ${n.kind} proposal.`);
    }
  }
}

function worldRefresh() {
  if (!WORLD.on) return;
  const me = O.uid(), mine = wMine(), all = Object.values(WORLD.forts), mem = WORLD.members[me];
  const holders = new Set(all.map(f => f.owner).filter(o => o !== GUARD));
  const online = [...holders].filter(u => presenceOf(u).online).length;
  $('#stats').innerHTML = `
    <span class="chip">${ICON.fort}${esc(WORLD.world?.name || 'Online world')}</span>
    <span class="chip">${ICON.sun}Day ${WORLD.world ? WORLD.world.day - (WORLD.world.startDay ?? WORLD.world.day) + 1 : '…'}</span>
    <span class="chip">${ICON.gold}${mem?.gold ?? '…'} gold</span>
    <span class="chip">${mine.length} of ${all.length || 10} forts</span>
    <span class="chip">${holders.size} ${holders.size === 1 ? 'lord' : 'lords'}, ${online} online</span>`;
  const now = Date.now();
  for (const f of all) {
    const guard = f.owner === GUARD, m = WORLD.members[f.owner];
    const marks = (f.lock ? ICON.swords : '') + (!guard && f.owner !== me && wAllied(f.owner) ? ICON.ally : '') + (!guard && f.owner !== me && wTruce(f.owner) ? ICON.dove : '');
    const tag = guard ? `<i style="background:${GUARD_COLOR}"></i>${esc(f.name)}`
      : `${emb(f.owner, m?.color || '#9a9a9a', m?.emblem || 'tower')}<b>${esc(m?.name || 'A player')}</b>${dot(f.owner)}<span class="sr">, ${esc(f.name)}</span>`;
    const cls = [f.owner === me ? 'mine' : '', WORLD.selected === f.id ? 'sel' : '', WORLD.flash?.[f.id] > now ? 'flash' : ''].join(' ');
    W.setLabel(f.id, tag + marks, cls);
  }
  worldInspector();
  const pendingMine = Object.values(WORLD.challenges).filter(c => (c.attacker === me || c.defender === me) && c.status !== 'playing');
  const toAnswer = pendingMine.filter(c => (c.defender === me && c.status === 'pending') || (c.offer && c.offer.by !== me) || (c.proposedTime && c.proposedTime.by !== me) || c.status === 'accepted').length
    + Object.values(WORLD.negotiations).filter(n => n.awaiting === me).length;
  $('#hint').innerHTML = !WORLD.built ? 'Loading your world…'
    : !mine.length ? 'You hold no fort in this world. Your account, rating and history are kept. <b>Find new land</b> to return.'
    : toAnswer ? `You have <b>${toAnswer}</b> ${toAnswer === 1 ? 'thing' : 'things'} to answer. Open <b>Diplomacy</b>.`
    : 'Select any player\'s fort to challenge it, or a guards\' fort next to yours. <b>Losing a battle loses a fort</b>: the one you commit, or the one you defend.';
  $('#dockActs').innerHTML = (mine.length ? '' : '<button class="btn gold" id="dLand">Find new land</button>')
    + `<button class="btn${toAnswer ? ' gold' : ''}" id="dDip">Diplomacy${toAnswer ? ` (${toAnswer})` : ''}</button>`
    + '<button class="btn" id="dPlayers">Players</button><button class="btn" id="dFeed">Activity</button>'
    + `<button class="btn ghost" id="dBack">${S ? 'My map' : 'Leave'}</button>`;
  $('#dLand')?.addEventListener('click', recoverLand);
  $('#dDip').onclick = openDiplomacy;
  $('#dPlayers').onclick = openPlayers;
  $('#dFeed').onclick = openFeed;
  $('#dBack').onclick = () => leaveWorld();
}

function worldSelect(id) {
  WORLD.selected = id; W.selectFort(id);
  if (id && WORLD.forts[id]) W.flyTo(WORLD.forts[id], Math.min(56, Math.max(38, W.mapCam.position.distanceTo(W.mapCtl.target))));
  worldRefresh();
}

const myBorderForts = f => (f.neighbors || []).map(n => WORLD.forts[n]).filter(x => x && x.owner === O.uid());
// The forts I may attack fort f from: any of mine against a player, only a bordering one against the guards.
const myAttackForts = f => f.owner === GUARD ? myBorderForts(f) : Object.values(WORLD.forts).filter(x => x.owner === O.uid());

function worldInspector() {
  const el = $('#inspector'), f = WORLD.forts[WORLD.selected];
  if (!f) { el.classList.remove('on'); return; }
  const me = O.uid(), guard = f.owner === GUARD, m = WORLD.members[f.owner], R = G.REGIONS[f.region];
  const from = myAttackForts(f), lockCh = f.lock && WORLD.challenges[f.lock];
  const owner = guard
    ? `<div class="owner"><span class="emb" style="background:${GUARD_COLOR};color:#fff"><svg viewBox="0 0 24 24">${EMB.tower}</svg></span><div><b>Neutral guards</b><span class="mute">Rating ${900}. Losing to them costs no fort, only a wait.</span></div></div>`
    : `<div class="owner">${emb(f.owner, m?.color || '#9a9a9a', m?.emblem || 'tower')}<div><b>${esc(m?.name || 'A player')}${f.owner === me ? ' (you)' : ''}</b><span class="mute">Rating ${m?.rating ?? '…'} · ${m?.forts ?? '?'} ${m?.forts === 1 ? 'fort' : 'forts'}</span><span class="mute" style="display:block">${dot(f.owner)} ${esc(statusLine(f.owner))}</span></div></div>`;
  const chips = [f.capital ? `<span class="chip">${ICON.crown}Capital</span>` : '', f.lock ? `<span class="chip">${ICON.swords}${lockCh?.status === 'playing' ? 'Battle in progress' : 'Contested'}</span>` : '',
    !guard && f.owner !== me && wAllied(f.owner) ? `<span class="chip">${ICON.ally}Your ally</span>` : '',
    !guard && f.owner !== me && wTruce(f.owner) ? `<span class="chip">${ICON.dove}Truce until ${esc(fmtWhen(wTruce(f.owner).until))}</span>` : ''].join('');
  let acts = '', note = '';
  if (f.owner === me) note = from.length ? '' : '';
  else if (!from.length) note = guard ? 'None of your forts borders this one. Attack the guards from a fort next to theirs.' : 'You hold no fort to commit. Find new land first.';
  else if (f.lock) note = 'This fort is already contested.';
  else if (guard) {
    const wait = f.retry?.[me] || 0;
    if (wait > Date.now()) note = `The guards beat you back. Try again after ${fmtWhen(wait)}.`;
    else acts += '<button class="btn gold" id="iAtk">Attack the guards</button>';
  } else if (wAllied(f.owner)) note = 'You are allied. End the alliance before attacking.';
  else if (wTruce(f.owner)) note = 'You have a truce with this lord.';
  else acts += '<button class="btn gold" id="iAtk">Challenge</button>';
  if (!guard && f.owner !== me) {
    if (!wTruce(f.owner) && !wAllied(f.owner)) acts += '<button class="btn" id="iTruce">Propose truce</button>';
    acts += wAllied(f.owner) ? '<button class="btn ghost" id="iEndAl">End alliance</button>' : '<button class="btn" id="iAlly">Propose alliance</button>';
    acts += '<button class="btn ghost" id="iProf">View profile</button>';
  }
  el.innerHTML = `<button class="close" id="iX" aria-label="Close">×</button>
    <h2>${esc(f.name)}</h2>
    <div class="sub">${esc(R?.name || f.region)}, ${esc((R?.fort || 'fort').toLowerCase())} · borders ${(f.neighbors || []).length} forts</div>
    <div class="row">${chips}</div>
    ${owner}
    ${f.owner === me ? `<p class="mute">Your fort. If you commit it to an attack and lose, the defender takes it.</p>` : ''}
    ${note ? `<p class="mute">${esc(note)}</p>` : ''}
    ${acts ? `<div class="actions" style="flex-wrap:wrap">${acts}</div>` : ''}`;
  el.classList.add('on');
  $('#iX').onclick = () => worldSelect(null);
  $('#iAtk')?.addEventListener('click', () => confirmChallenge(f.id));
  $('#iTruce')?.addEventListener('click', () => proposeTreatyUI(f.owner, 'truce'));
  $('#iAlly')?.addEventListener('click', () => proposeTreatyUI(f.owner, 'alliance'));
  $('#iEndAl')?.addEventListener('click', () => worldCall(() => O.endAlliance(WORLD.id, f.owner), 'Alliance ended.'));
  $('#iProf')?.addEventListener('click', () => openPlayerCard(f.owner));
}

// Runs a server call with a busy state and plain error messages.
async function worldCall(fn, okText) {
  try { const r = await fn(); if (okText) toast(okText); return r; }
  catch (e) { toast(O.callError(e), 'alert'); return null; }
}

// The battle confirmation: which fort each side risks.
function confirmChallenge(target) {
  const f = WORLD.forts[target], from = myAttackForts(f), guard = f.owner === GUARD, opp = wName(f.owner);
  if (!from.length) return;
  let pick = from.find(x => !x.lock)?.id || from[0].id;
  const online = presenceOf(f.owner).online;
  const render = () => {
    const c = WORLD.forts[pick];
    const box = openModal(`<h2>${guard ? 'Attack the guards' : 'Challenge'} for ${esc(f.name)}</h2>
      ${from.length > 1 ? `<p class="mute olp">Attack from</p><div class="seg" id="cFrom">${from.map(x => `<button data-v="${x.id}" aria-pressed="${x.id === pick}" ${x.lock ? 'disabled' : ''}>${esc(x.name)}</button>`).join('')}</div>` : ''}
      <div class="notes" style="margin:12px 0">
        <p><b>You win:</b> ${esc(f.name)} becomes yours.</p>
        <p><b>You lose:</b> ${guard ? 'nothing but time: you may try this fort again after a wait.' : `${esc(opp)} takes <b>${esc(c.name)}</b>, the fort you commit.`}</p>
        <p><b>Draw:</b> nobody's fort changes hands.</p>
      </div>
      <p class="mute">${guard ? 'The battle starts at once against the guards, who are always ready.'
        : online ? `${esc(opp)} is online. If they accept, the battle starts at once.` : `${esc(opp)} is offline. They will see your challenge when they return; it expires after 24 hours. You can agree a time.`}</p>
      <p class="mute" style="font-size:14px">Each side has ${10} minutes on the clock. Resigning or running out of time loses the battle.</p>
      <div class="actions"><button class="btn gold" id="cGo">${guard ? 'Attack now' : 'Send challenge'}</button><button class="btn ghost" id="cNo">Cancel</button></div>`);
    box.querySelectorAll('#cFrom [data-v]').forEach(b => b.onclick = () => { pick = b.dataset.v; render(); });
    $('#cNo').onclick = closeModal;
    $('#cGo').onclick = async () => {
      $('#cGo').disabled = true;
      const r = await worldCall(() => O.createChallenge(WORLD.id, target, pick));
      if (!r) { $('#cGo') && ($('#cGo').disabled = false); return; }
      closeModal();
      if (r.game) { (WORLD.started ||= new Set()).add(r.game); startOnlineBattle(r.game); }
      else toast(`Challenge sent to ${opp}.`);
    };
  };
  render();
}

// The negotiation window for one challenge, kept live while it is open.
function openWorldChallenge(id) {
  O.setPresence({ activity: 'negotiating' });
  const draw = () => {
    const c = WORLD.challenges[id];
    if (!c) { // settled, refused, expired or started elsewhere: the activity feed says how
      if (WORLD.openPanel === draw) { closeModal(); WORLD.openPanel = null; }
      O.setPresence({ activity: 'available' }); return;
    }
    const me = O.uid(), role = c.attacker === me ? 'attacker' : 'defender', them = role === 'attacker' ? c.defender : c.attacker;
    const ident = u => `<div class="owner" style="margin:6px 0">${emb(u, worldColor(u), WORLD.members[u]?.emblem || 'tower')}<div><b>${esc(c.names[u] || wName(u))}${u === me ? ' (you)' : ''}</b><span class="mute">${u === c.attacker ? `attacks from ${esc(c.fromName)}` : `defends ${esc(c.targetName)}`} · ${esc(statusLine(u))}</span></div></div>`;
    const offer = c.offer, offerText = o => (o.kind === 'tribute' ? `${o.gold} gold in tribute to call the battle off` : `a truce of ${o.days} ${o.days === 1 ? 'day' : 'days'} instead of a battle`);
    const hist = (c.history || []).slice().reverse().map(h => {
      const who = esc(c.names[h.by] || wName(h.by)), what = {
        challenge: 'sent the challenge', accept: 'accepted the battle', decline: 'refused the challenge', cancel: 'called it off', start: 'started the battle',
        offer: `offered ${h.kind === 'tribute' ? `${h.gold} gold` : `a ${h.days}-day truce`}`, acceptOffer: 'accepted the offer', rejectOffer: 'rejected the offer',
        proposeTime: `proposed ${h.time ? esc(fmtWhen(h.time)) : 'a time'}`, acceptTime: 'agreed the time' }[h.kind] || h.kind;
      return `<li><b>${who}</b> ${what} <span class="mute">${esc(new Date(h.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span></li>`;
    }).join('');
    const both = presenceOf(c.attacker).online && presenceOf(c.defender).online;
    let state = '', acts = '';
    if (offer && offer.by !== me) {
      state = `<b>${esc(c.names[offer.by])}</b> offers ${offerText(offer)}.`;
      acts = '<button class="btn gold" data-a="acceptOffer">Accept offer</button><button class="btn" data-a="rejectOffer">Reject</button>';
    } else if (offer) state = `You offered ${offerText(offer)}. Waiting for an answer.`;
    else if (c.status === 'pending') state = role === 'defender' ? `${esc(c.names[c.attacker])} wants ${esc(c.targetName)}.` : 'Waiting for the defender to answer.';
    else if (c.status === 'accepted') state = c.scheduledFor ? `Battle agreed for ${esc(fmtWhen(c.scheduledFor))}. Start when you are both online.` : 'Battle accepted. Start when you are both online.';
    if (c.proposedTime && c.proposedTime.by !== me) { state += ` They propose to play at <b>${esc(fmtWhen(c.proposedTime.at))}</b>.`; acts += '<button class="btn" data-a="acceptTime">Agree the time</button>'; }
    else if (c.proposedTime) state += ` You proposed ${esc(fmtWhen(c.proposedTime.at))}.`;
    if (role === 'defender' && c.status === 'pending' && !(offer && offer.by !== me)) acts = `<button class="btn gold" data-a="accept">${presenceOf(c.attacker).online ? 'Accept and play now' : 'Accept the battle'}</button><button class="btn" data-a="decline">Refuse</button>` + acts;
    if (c.status === 'accepted') acts = `<button class="btn gold" data-a="start" ${both ? '' : 'disabled title="Both players must be online"'}>Start battle</button>` + acts;
    if (role === 'attacker') acts += '<button class="btn ghost" data-a="cancel">Call off the attack</button>';
    const keep = ['nGold', 'nDays', 'nTime'].map(k => [k, $('#' + k)?.value]);
    const box = openModal(`<h2>Battle for ${esc(c.targetName)}</h2>
      ${ident(c.attacker)}${ident(c.defender)}
      <div class="notes" style="margin:10px 0"><p>If the attacker wins, they take <b>${esc(c.targetName)}</b>. If the defender wins, they take <b>${esc(c.fromName)}</b>. A draw changes nothing.</p></div>
      <p class="lead" style="font-size:17px">${state}</p>
      <div class="actions" style="flex-wrap:wrap">${acts}</div>
      <h3 class="olh">Counteroffer</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input class="inp" id="nGold" type="number" min="1" step="1" placeholder="Gold" style="width:96px" aria-label="Tribute in gold"><button class="btn sm" data-o="tribute">Offer tribute</button>
        <input class="inp" id="nDays" type="number" min="1" max="14" value="3" style="width:70px" aria-label="Truce days"><button class="btn sm" data-o="truce">Offer truce (days)</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px">
        <input class="inp" id="nTime" type="datetime-local" aria-label="Battle time"><button class="btn sm" data-o="time">Propose a time</button>
      </div>
      <p class="mute" style="font-size:13px">Tribute is paid by the defender, at most half their gold.</p>
      <h3 class="olh">History</h3><ul class="notes" style="padding-left:18px">${hist}</ul>`, { wide: true, onClose: () => { WORLD.openPanel = null; O.setPresence({ activity: 'available' }); } });
    const act = async (action, extra) => {
      box.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const r = await worldCall(() => O.respondToChallenge(WORLD.id, id, action, extra));
      if (r?.game) { closeModal(); WORLD.openPanel = null; (WORLD.started ||= new Set()).add(r.game); startOnlineBattle(r.game); return; }
      if (r && ['decline', 'cancel', 'acceptOffer'].includes(action)) { closeModal(); WORLD.openPanel = null; O.setPresence({ activity: 'available' }); return; }
      if (WORLD.openPanel === draw) draw();
    };
    for (const [k, v] of keep) if (v != null && $('#' + k)) $('#' + k).value = v;
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(b.dataset.a));
    box.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
      const o = b.dataset.o;
      if (o === 'tribute') act('offer', { offer: { kind: 'tribute', gold: Math.round(Number($('#nGold').value)) } });
      else if (o === 'truce') act('offer', { offer: { kind: 'truce', days: Math.round(Number($('#nDays').value)) } });
      else act('proposeTime', { at: new Date($('#nTime').value).getTime() });
    });
  };
  draw.challenge = id;
  WORLD.openPanel = draw;
  draw();
}

function proposeTreatyUI(to, kind) {
  const box = openModal(`<h2>Propose ${kind === 'truce' ? 'a truce' : 'an alliance'}</h2>
    <p class="lead">${kind === 'truce' ? `Neither of you may attack the other until the truce ends.` : 'Allies may not attack each other while the alliance lasts. Either ally may end it.'} ${esc(wName(to))} must accept.</p>
    ${kind === 'truce' ? '<label class="mute">Days <input class="inp" id="tDays" type="number" min="1" max="14" value="3" style="width:80px"></label>' : ''}
    <div class="actions"><button class="btn gold" id="tGo">Send proposal</button><button class="btn ghost" id="tNo">Cancel</button></div>`);
  $('#tNo').onclick = closeModal;
  $('#tGo').onclick = async () => {
    const r = await worldCall(() => O.proposeTreaty(WORLD.id, to, kind, kind === 'truce' ? Math.round(Number($('#tDays').value)) : undefined));
    if (r) { closeModal(); toast(`Proposal sent to ${wName(to)}.`); }
  };
}

function openTreaty(id) {
  const draw = () => {
    const n = WORLD.negotiations[id];
    if (!n) { if (WORLD.openPanel === draw) { closeModal(); WORLD.openPanel = null; } return; }
    const me = O.uid(), them = n.from === me ? n.to : n.from, mine = n.awaiting === me;
    const what = n.kind === 'truce' ? `a truce of <b>${n.days} ${n.days === 1 ? 'day' : 'days'}</b>` : 'an <b>alliance</b>';
    const box = openModal(`<h2>${n.kind === 'truce' ? 'Truce' : 'Alliance'} with ${esc(n.names[them])}</h2>
      <div class="owner">${emb(them, worldColor(them), WORLD.members[them]?.emblem || 'tower')}<div><b>${esc(n.names[them])}</b><span class="mute">${esc(statusLine(them))}</span></div></div>
      <p class="lead">${mine ? `${esc(n.names[them])} proposes ${what}.` : `You proposed ${what}. Waiting for an answer.`}</p>
      <div class="actions" style="flex-wrap:wrap">${mine ? '<button class="btn gold" data-a="accept">Accept</button><button class="btn" data-a="reject">Reject</button>' : ''}
        ${n.kind === 'truce' && mine ? '<input class="inp" id="tDays" type="number" min="1" max="14" value="' + n.days + '" style="width:70px" aria-label="Days"><button class="btn" data-a="counter">Counter (days)</button>' : ''}
        ${n.from === me ? '<button class="btn ghost" data-a="withdraw">Withdraw</button>' : ''}</div>`, { onClose: () => { WORLD.openPanel = null; } });
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const a = b.dataset.a, r = await worldCall(() => O.respondToNegotiation(WORLD.id, id, a, a === 'counter' ? Math.round(Number($('#tDays').value)) : undefined));
      if (r && a !== 'counter') { closeModal(); WORLD.openPanel = null; toast(a === 'accept' ? 'Agreed.' : 'Done.'); }
    });
  };
  WORLD.openPanel = draw;
  draw();
}

// Everything waiting on either side: challenges, proposals, agreements.
function openDiplomacy() {
  const draw = () => {
    const me = O.uid();
    const chs = Object.values(WORLD.challenges).filter(c => (c.attacker === me || c.defender === me));
    const negs = Object.values(WORLD.negotiations).filter(n => n.from === me || n.to === me);
    const treaties = [...Object.values(WORLD.alliances).map(a => ({ ...a, kind: 'alliance' })), ...Object.values(WORLD.truces).filter(t => t.until > Date.now()).map(t => ({ ...t, kind: 'truce' }))]
      .filter(t => t.a === me || t.b === me);
    const chRow = c => `<button class="row-btn" data-c="${c.id}">${ICON.swords}<span><b>${esc(c.targetName)}</b> · ${c.attacker === me ? `you attack ${esc(c.names[c.defender])}` : `${esc(c.names[c.attacker])} attacks you`}<br><span class="mute">${esc({ pending: 'Waiting for an answer', negotiating: 'Negotiating', accepted: c.scheduledFor ? `Agreed for ${fmtWhen(c.scheduledFor)}` : 'Accepted, start when both online', playing: 'Battle in progress' }[c.status])}</span></span></button>`;
    const negRow = n => `<button class="row-btn" data-n="${n.id}">${n.kind === 'truce' ? ICON.dove : ICON.ally}<span><b>${n.kind === 'truce' ? `Truce, ${n.days} days` : 'Alliance'}</b> · ${esc(n.names[n.from === me ? n.to : n.from])}<br><span class="mute">${n.awaiting === me ? 'Waiting for your answer' : 'Waiting for them'}</span></span></button>`;
    const trRow = t => { const them = t.a === me ? t.b : t.a; return `<div class="row-btn">${t.kind === 'truce' ? ICON.dove : ICON.ally}<span><b>${t.kind === 'truce' ? 'Truce' : 'Alliance'}</b> with ${esc(wName(them))}<br><span class="mute">${t.kind === 'truce' ? `Until ${esc(fmtWhen(t.until))}` : 'Until either of you ends it'}</span></span></div>`; };
    const box = openModal(`<h2>Diplomacy</h2>
      <h3 class="olh">Challenges</h3><div class="list">${chs.map(chRow).join('') || '<p class="mute">No open challenges.</p>'}</div>
      <h3 class="olh">Proposals</h3><div class="list">${negs.map(negRow).join('') || '<p class="mute">No open proposals.</p>'}</div>
      <h3 class="olh">Agreements</h3><div class="list">${treaties.map(trRow).join('') || '<p class="mute">No truces or alliances.</p>'}</div>`, { wide: true, onClose: () => { WORLD.openPanel = null; } });
    box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const c = WORLD.challenges[b.dataset.c];
      if (c.status === 'playing' && !B) { closeModal(); WORLD.openPanel = null; startOnlineBattle(c.game); } else openWorldChallenge(c.id);
    });
    box.querySelectorAll('[data-n]').forEach(b => b.onclick = () => openTreaty(b.dataset.n));
  };
  WORLD.openPanel = draw;
  draw();
}

// Every registered player: this world's lords first, then everyone else with their world.
function openPlayers() {
  const draw = () => {
    const me = O.uid(), ids = new Set([...Object.keys(WORLD.players || {}), ...Object.keys(WORLD.members)]);
    const rows = [...ids].map(u => {
      const p = WORLD.players[u] || {}, m = WORLD.members[u];
      return { u, name: m?.name || p.name || 'Player', color: m?.color || p.color || '#9a9a9a', emblem: m?.emblem || p.emblem || 'tower', rating: p.rating ?? m?.rating ?? 1200,
        here: !!m, forts: m ? Object.values(WORLD.forts).filter(f => f.owner === u).length : null, world: p.world, pres: presenceOf(u) };
    }).sort((a, b) => (b.here - a.here) || (b.pres.online - a.pres.online) || (b.forts ?? -1) - (a.forts ?? -1) || a.name.localeCompare(b.name));
    const row = r => `<button class="prow" data-u="${r.u}">${emb(r.u, r.color, r.emblem)}<span class="pn"><b>${esc(r.name)}${r.u === me ? ' (you)' : ''}</b><span class="mute">${r.here ? `${r.forts} ${r.forts === 1 ? 'fort' : 'forts'}` : r.world ? `In ${esc(worldLabel(r.world))}` : 'No territory'} · rating ${r.rating}</span></span><span class="ps">${dot(r.u)}<span class="mute">${esc(statusLine(r.u))}</span></span></button>`;
    const box = openModal(`<h2>Players</h2>
      <p class="mute">${rows.filter(r => r.pres.online).length} of ${rows.length} registered players are online${WORLD.presence ? '' : ' (status updates every minute)'}.</p>
      <div class="plist">${rows.map(row).join('')}</div>`, { wide: true, onClose: () => { WORLD.openPanel = null; } });
    box.querySelectorAll('[data-u]').forEach(b => b.onclick = () => openPlayerCard(b.dataset.u));
  };
  WORLD.openPanel = draw;
  draw();
}

function openPlayerCard(u) {
  WORLD.openPanel = null;
  const p = WORLD.players[u] || {}, m = WORLD.members[u], me = O.uid(), forts = Object.values(WORLD.forts).filter(f => f.owner === u);
  const box = openModal(`<div class="owner">${emb(u, m?.color || p.color || '#9a9a9a', m?.emblem || p.emblem || 'tower')}<div><b style="font-size:22px">${esc(m?.name || p.name || 'Player')}</b><span class="mute">${dot(u)} ${esc(statusLine(u))}</span></div></div>
    <p>Rating <b>${p.rating ?? m?.rating ?? 1200}</b> · ${p.wins ?? 0} wins, ${p.losses ?? 0} losses, ${p.draws ?? 0} draws</p>
    <p class="mute">${m ? `In this world: ${forts.length ? forts.map(f => esc(f.name)).join(', ') : 'no fort'}${m.gold != null && u === me ? ` · ${m.gold} gold` : ''}` : p.world ? `Plays in ${esc(worldLabel(p.world))}.` : 'Holds no territory yet.'}</p>
    ${u !== me && m ? `<p class="mute">${wAllied(u) ? 'Your ally.' : wTruce(u) ? `Truce until ${esc(fmtWhen(wTruce(u).until))}.` : ''}</p>` : ''}
    <div class="actions" style="flex-wrap:wrap">${forts.length ? '<button class="btn" id="pcFly">Show on map</button>' : ''}${u !== me && m && !wAllied(u) && !wTruce(u) ? '<button class="btn" id="pcTruce">Propose truce</button>' : ''}${u !== me && m && !wAllied(u) ? '<button class="btn" id="pcAlly">Propose alliance</button>' : ''}</div>`);
  $('#pcFly')?.addEventListener('click', () => { closeModal(); worldSelect(forts[0].id); });
  $('#pcTruce')?.addEventListener('click', () => proposeTreatyUI(u, 'truce'));
  $('#pcAlly')?.addEventListener('click', () => proposeTreatyUI(u, 'alliance'));
}

function openFeed() {
  const draw = () => {
    const evs = Object.values(WORLD.events).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
    openModal(`<h2>${esc(WORLD.world?.name || 'World')} activity</h2>
      <ul class="notes feed">${evs.map(e => `<li>${esc(e.text)} <span class="mute">${e.at?.toMillis ? esc(new Date(e.at.toMillis()).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })) : ''}</span></li>`).join('') || '<li class="mute">Nothing has happened yet.</li>'}</ul>`,
      { wide: true, onClose: () => { WORLD.openPanel = null; } });
  };
  WORLD.openPanel = draw;
  draw();
}

async function recoverLand() {
  const r = await worldCall(() => O.recoverPlayer());
  if (!r) return;
  if (r.worldId !== WORLD.id) enterWorld(r.worldId, r.fortId, true);
  else { WORLD.focus = r.fortId; toast('You have land again.'); }
}

// The topbar button, added here so an older cached index.html without it still works.
{
  const ob = $('#bOnline');
  if (ob && !$('#bRealm')) {
    const b = document.createElement('button');
    b.className = 'btn'; b.id = 'bRealm'; b.title = 'A shared world of ten forts and real players';
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 21V10l4-3 4 3 4-3 4 3v11M4 21h16M9 21v-5h6v5M8 7V3l3 2-3 2M16 7V3l3 2-3 2"/></svg><span class="lbl">Online world</span>`;
    ob.insertAdjacentElement('beforebegin', b);
    b.onclick = () => (WORLD.on ? leaveWorld() : openWorld());
  }
}

// ---------------- online play ----------------
// Sign-in, player profile, invite by link or code, and live 1v1 battles on the same 3D board.
// Both browsers check every incoming move with the rules engine; firestore.rules enforces turns, clocks and endings.
const ON = { profile: null, waitUnsub: null, chUnsub: null, incoming: [], seen: new Set(), social: null };
const TIMES = [3, 5, 10, 15, 30];

function onlineBusy(msg) {
  openModal(`<h2>${t('playOnline')}</h2><p class="lead">${esc(msg)}</p><div class="bar"><i></i></div>`, { dismiss: false, localized: true });
}
function onlineNote(title, msg, back = null, localized = false) {
  const box = openModal(`<h2>${esc(title)}</h2><p class="lead">${esc(msg)}</p>${back ? `<div class="actions"><button class="btn" id="onBack">${localized ? t('back') : 'Back'}</button></div>` : ''}`, { localized });
  if (back) box.querySelector('#onBack').onclick = back;
}

async function openOnline(opts = {}) {
  if (!O.configured()) {
    return onlineNote(t('playOnline'), t('notOn'), null, true);
  }
  onlineBusy(t('connecting'));
  try { await O.init(); await O.authReady(); } catch (e) {
    return onlineNote(t('playOnline'), t('noConnect', { e: e?.message || e }), null, true);
  }
  if (!O.user()) return openSignIn(opts);
  try { ON.profile = await O.getProfile(); } catch (e) { return onlineNote(t('playOnline'), t('noProfile', { e: e?.message || e }), null, true); }
  if (!ON.profile) return openProfileEdit({ first: true, then: () => openOnline(opts) });
  if (opts.join) return doJoin(opts.join);
  openOnlineLobby();
}

function openSignIn(opts) {
  openModal(`<div class="langsw" role="group" aria-label="Language / اللغة"><button data-lang="en" lang="en" dir="ltr" aria-pressed="${!I.isAr()}">English</button><button data-lang="ar" lang="ar" dir="rtl" aria-pressed="${I.isAr()}">العربية</button></div>
    <h2>${opts.title || t('signTitle')}</h2>
    <p class="lead">${opts.lede || t('signLede')}</p>
    <button class="btn gold" id="gIn" style="width:100%">${t('google')}</button>
    <p class="mute" style="text-align:center;margin:16px 0 4px">${t('orEmail')}</p>
    <form id="eForm" class="cfg" style="grid-template-columns:minmax(0,1fr)">
      <label>${t('email')}<input type="email" id="eMail" dir="ltr" autocomplete="email" required></label>
      <label>${t('password')}<input type="password" id="ePass" dir="ltr" autocomplete="current-password" minlength="6" required></label>
      <button type="submit" hidden></button>
    </form>
    <div class="actions"><button class="btn" id="eIn">${t('signIn')}</button><button class="btn ghost" id="eUp">${t('createAccount')}</button><button class="btn ghost sm" id="eReset">${t('forgot')}</button></div>
    <p class="reason" id="aErr" hidden></p>`, { localized: true, onClose: opts.onCancel || null });
  $('#mbox').querySelectorAll('[data-lang]').forEach(b => b.onclick = () => {
    const keep = [$('#eMail').value, $('#ePass').value];
    I.setLang(b.dataset.lang); openSignIn(opts); [$('#eMail').value, $('#ePass').value] = keep;
  });
  const err = m => { const e = $('#aErr'); e.hidden = !m; e.textContent = m || ''; };
  const run = async fn => { err(''); try { await fn(); closeModal(); opts.after ? opts.after() : openOnline(opts); } catch (e) { err(O.authError(e)); } };
  const creds = () => [$('#eMail').value.trim(), $('#ePass').value];
  $('#gIn').onclick = () => run(O.signInGoogle);
  $('#eForm').onsubmit = e => { e.preventDefault(); run(() => O.signInEmail(...creds())); };
  $('#eIn').onclick = () => run(() => O.signInEmail(...creds()));
  $('#eUp').onclick = () => run(() => O.signUpEmail(...creds()));
  $('#eReset').onclick = async () => {
    const m = $('#eMail').value.trim();
    if (!m) return err(t('typeEmail'));
    try { await O.resetPassword(m); err(''); toast(t('resetSent')); } catch (e) { err(O.authError(e)); }
  };
}

function openProfileEdit({ first = false, then = null, keep = null } = {}) {
  const p = keep || {
    name: ON.profile?.name || '',
    color: ON.profile?.color || S?.player.color || G.PLAYER_COLORS[0],
    emblem: ON.profile?.emblem || S?.player.emblem || G.EMBLEMS[0],
  };
  const draw = () => openModal(`<div class="langsw" role="group" aria-label="Language / اللغة"><button data-lang="en" lang="en" dir="ltr" aria-pressed="${!I.isAr()}">English</button><button data-lang="ar" lang="ar" dir="rtl" aria-pressed="${I.isAr()}">العربية</button></div>
    <h2>${first ? t('profFirst') : t('profEdit')}</h2>
    <p class="lead">${first ? t('profFirstLede') : t('profEditLede')}</p>
    <div class="cfg" style="grid-template-columns:minmax(0,1fr)"><label>${t('playerName')}<input type="text" id="pfName" maxlength="24" dir="auto" autocomplete="nickname" value="${esc(p.name)}"></label></div>
    <p class="mute" style="margin:14px 0 6px">${t('emblem')}</p>
    <div class="picks">${G.EMBLEMS.map(e => `<button class="pick" aria-label="${esc(I.emblemName(e))}" aria-pressed="${e === p.emblem}" data-e="${e}">${emb('you', p.color, e)}</button>`).join('')}</div>
    <p class="mute" style="margin:14px 0 6px">${t('banner')}</p>
    <div class="picks">${G.PLAYER_COLORS.map(c => `<button class="swatch" aria-label="${esc(t('colour', { c }))}" aria-pressed="${c === p.color}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
    <div class="actions"><button class="btn gold" id="pfSave">${first ? t('createProfile') : t('save')}</button>${first ? '' : `<button class="btn ghost" id="pfBack">${t('back')}</button>`}</div>
    <p class="reason" id="pfErr" hidden></p>`, { dismiss: !first, localized: true });
  const box = draw();
  box.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { p.name = $('#pfName').value; I.setLang(b.dataset.lang); openProfileEdit({ first, then, keep: p }); });
  box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { p.emblem = b.dataset.e; box.querySelectorAll('[data-e]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { p.name = $('#pfName').value; p.color = b.dataset.c; openProfileEdit({ first, then, keep: p }); });
  box.querySelector('#pfBack')?.addEventListener('click', openOnlineLobby);
  $('#pfSave').onclick = async () => {
    p.name = $('#pfName').value.trim();
    const er = $('#pfErr');
    if (p.name.length < 2) { er.hidden = false; er.textContent = t('nameLen'); return; }
    $('#pfSave').disabled = true;
    try {
      await (first ? O.createProfile(p) : O.updateProfile(p));
      ON.profile = await O.getProfile();
      closeModal(); then ? then() : openOnlineLobby();
    } catch (e) { $('#pfSave').disabled = false; er.hidden = false; er.textContent = t('saveFail', { e: e?.message || e }); }
  };
}

const gameLine = g => {
  const side = O.sideOf(g), o = side === 'w' ? 'b' : 'w';
  const who = g.names[o] ? `against ${g.names[o]}` : 'waiting for an opponent';
  const state = g.status === 'waiting' ? 'Not started' : g.turn === side ? 'Your move' : 'Their move';
  return `${who} · ${Math.round(g.clockMs / 60000)} min · ${state}`;
};

async function openOnlineLobby() {
  const p = ON.profile;
  const pick = { minutes: S?.config.clockMin && TIMES.includes(S.config.clockMin) ? S.config.clockMin : 10, colour: 'random', theme: S?.player.homeland || 'mountains' };
  const box = openModal(`<h2>Play online</h2>
    <div class="owner">${emb('you', p.color, p.emblem)}<div><b>${esc(p.name)}</b><span class="mute" id="olStats">Rating ${p.rating} · ${p.wins} wins, ${p.losses} losses, ${p.draws} draws</span></div>
      <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" id="olEdit">Edit</button><button class="btn sm ghost" id="olOut">Sign out</button></div></div>
    <div class="actions" style="margin:4px 0 12px"><button class="btn gold" id="olRealm">Enter your online world</button></div>
    <p class="mute olp">Time for each player</p>
    <div class="seg" id="olT">${TIMES.map(t => `<button data-v="${t}" aria-pressed="${t === pick.minutes}">${t} min</button>`).join('')}</div>
    <div id="olInc"></div>
    <h3 class="olh" id="olTerrH">Players in your territory</h3>
    <div class="notes" id="olPlayers"><p class="mute">Loading players…</p></div>
    <h3 class="olh">Invite a friend</h3>
    <p class="mute olp">Your colour</p>
    <div class="seg" id="olC">${[['random', 'Random'], ['w', 'White'], ['b', 'Black']].map(([v, l]) => `<button data-v="${v}" aria-pressed="${v === pick.colour}">${l}</button>`).join('')}</div>
    <p class="mute olp">Board</p>
    <div class="seg" id="olB">${Object.entries(G.REGIONS).map(([k, r]) => `<button data-v="${k}" aria-pressed="${k === pick.theme}">${r.board}</button>`).join('')}</div>
    <div class="actions" style="margin-top:16px"><button class="btn gold" id="olNew">Create game and get a link</button></div>
    <h3 class="olh">Join with a code</h3>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" id="olCode" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="Six-letter code" aria-label="Game code"><button class="btn" id="olJoin">Join</button></div>
    <h3 class="olh">Your games</h3>
    <div class="notes" id="olGames"><p class="mute">Loading…</p></div>
    <p class="reason" id="olErr" hidden></p>
    <p class="mute" style="font-size:13px;margin-top:16px">Online battles follow the Official Rules of Chess. Ratings start at 1200 and move after each finished game.</p>`, { wide: true });
  const err = t => { const e = $('#olErr'); e.hidden = !t; e.textContent = t || ''; };
  const seg = (id, key, num) => box.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { pick[key] = num ? +b.dataset.v : b.dataset.v; box.querySelectorAll(`#${id} button`).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  seg('olT', 'minutes', true); seg('olC', 'colour'); seg('olB', 'theme');
  $('#olEdit').onclick = () => openProfileEdit();
  $('#olRealm').onclick = () => { closeModal(); openWorld(); };
  $('#olOut').onclick = async () => { await O.signOut(); ON.profile = null; closeModal(); toast('Signed out.'); };
  $('#olNew').onclick = async () => {
    err(''); $('#olNew').disabled = true;
    try { openWaiting(await O.createGame({ ...pick, profile: ON.profile })); } catch (e) { $('#olNew').disabled = false; err(`Could not create the game (${e?.message || e}).`); }
  };
  renderIncoming();
  loadTerritory(pick);
  const join = () => { const c = O.cleanCode($('#olCode').value); if (c.length !== 6) return err('Game codes have six letters and numbers.'); doJoin(c); };
  $('#olJoin').onclick = join;
  $('#olCode').onkeydown = e => { if (e.key === 'Enter') join(); };
  let games = [];
  try { games = await O.myGames(); } catch (e) { const el = $('#olGames'); if (el) el.innerHTML = `<p class="mute">Could not load your games (${esc(e?.message || e)}).</p>`; return; }
  const el = $('#olGames'); if (!el) return;
  const open = games.filter(g => g.status !== 'over');
  el.innerHTML = open.length ? open.map(g => `<button class="note" data-g="${esc(g.id)}"><span class="d">${esc(g.id)}</span><span>${esc(gameLine(g))}</span></button>`).join('') : '<p class="mute">No open games. Create one or join with a code.</p>';
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { closeModal(); startOnlineBattle(b.dataset.g); });
  // Record any finished games whose result was not saved yet (for example after closing the tab at the end).
  let changed = false;
  for (const g of games.filter(x => x.status === 'over')) { try { if (await O.applyResult(g)) changed = true; } catch { /* retried next time */ } }
  if (changed) { ON.profile = await O.getProfile(); const st = $('#olStats'); if (st) st.textContent = `Rating ${ON.profile.rating} · ${ON.profile.wins} wins, ${ON.profile.losses} losses, ${ON.profile.draws} draws`; }
}

function stopWaiting() { ON.waitUnsub?.(); ON.waitUnsub = null; ON.chUnsub?.(); ON.chUnsub = null; }
function openWaiting(code, opts = {}) {
  stopWaiting();
  if (opts.challenge) return openChallengeWaiting(code, opts.challenge);
  const link = `${location.origin}${location.pathname}?join=${code}`;
  const box = openModal(`<h2>Waiting for your opponent</h2>
    <p class="lead">Send this link or code to the person you want to play. The game starts as soon as they join, and white’s clock starts then.</p>
    <div class="big" style="letter-spacing:.14em">${esc(code)}</div>
    <p class="mute" style="word-break:break-all;margin:10px 0 0">${esc(link)}</p>
    <div class="actions"><button class="btn gold" id="wCopy">Copy invite link</button>${navigator.share ? '<button class="btn" id="wShare">Share</button>' : ''}<button class="btn ghost" id="wCancel">Cancel game</button></div>
    <p class="mute" style="font-size:14px">You can close this window: the game stays under Your games until someone joins.</p>`, { onClose: stopWaiting });
  $('#wCopy').onclick = () => navigator.clipboard.writeText(link).then(() => toast('Invite link copied.')).catch(() => toast('Copy did not work here: select the link and copy it.'));
  box.querySelector('#wShare')?.addEventListener('click', () => navigator.share({ title: 'New Chess Order', text: `Play me at New Chess Order. Game code ${code}`, url: link }).catch(() => {}));
  $('#wCancel').onclick = async () => { stopWaiting(); try { await O.cancelGame({ id: code }); } catch { /* already started */ } closeModal(); openOnlineLobby(); };
  ON.waitUnsub = O.watchGame(code, g => {
    if (!g) { stopWaiting(); return; }
    if (g.status !== 'waiting') { stopWaiting(); closeModal(); startOnlineBattle(code); }
  }, () => {});
}

// ---------------- players in your territory and challenges ----------------
const ONLINE_MS = 150000; // seen in the last two and a half minutes counts as online now
function seenText(r) {
  const at = r.lastSeen?.toMillis?.();
  if (!at) return 'Not seen recently';
  const ago = Date.now() - at;
  if (ago < ONLINE_MS) return 'Online now';
  const m = Math.round(ago / 60000);
  return m < 60 ? `Last seen ${m} min ago` : m < 1440 ? `Last seen ${Math.round(m / 60)} h ago` : `Last seen ${Math.round(m / 1440)} days ago`;
}

async function loadTerritory(pick) {
  const list = $('#olPlayers'), head = $('#olTerrH');
  if (!list) return;
  let realm, rows;
  try {
    realm = await O.getRealm();
    if (!realm) { list.innerHTML = '<p class="mute">Choose a homeland and level on the first screen to see the players in your territory.</p>'; return; }
    rows = await O.realmPlayers(realm.homeland, realm.level);
  } catch (e) { list.innerHTML = `<p class="mute">Could not load players (${esc(e?.message || e)}).</p>`; return; }
  if (!$('#olPlayers')) return; // the lobby was closed meanwhile
  const region = G.REGIONS[realm.homeland]?.name || realm.homeland, level = I.levelText(realm.level, G.LEVELS[realm.level]).name;
  if (head) head.textContent = `Players in ${region}, ${level}`;
  const mine = ON.profile?.rating ?? 1200, online = r => (r.lastSeen?.toMillis?.() || 0) > Date.now() - ONLINE_MS;
  rows.sort((a, b) => online(b) - online(a) || Math.abs((a.rating ?? mine) - mine) - Math.abs((b.rating ?? mine) - mine));
  if (!rows.length) { list.innerHTML = `<p class="mute">No other players in ${esc(region)} at ${esc(level)} level yet. Invite a friend below.</p>`; return; }
  list.innerHTML = rows.map(r => `<div class="note" style="align-items:center;cursor:default">
      ${emb(r.id, r.color || '#888888', r.emblem || 'tower')}
      <div style="flex:1;min-width:0"><b style="display:block">${esc(r.name)}</b><span class="mute" style="font-size:14px">${r.rating != null ? `Rating ${r.rating}, ` : ''}<span style="color:${online(r) ? 'var(--green)' : 'inherit'}">${seenText(r)}</span></span></div>
      <button class="btn sm gold" data-ch="${esc(r.id)}">Challenge</button></div>`).join('');
  list.querySelectorAll('[data-ch]').forEach(b => b.onclick = async () => {
    const r = rows.find(x => x.id === b.dataset.ch);
    list.querySelectorAll('[data-ch]').forEach(x => { x.disabled = true; });
    try {
      const c = await O.sendChallenge(r, { minutes: pick.minutes, profile: ON.profile, homeland: realm.homeland });
      openWaiting(c.code, { challenge: { id: c.id, name: r.name, minutes: pick.minutes } });
    } catch (e) {
      list.querySelectorAll('[data-ch]').forEach(x => { x.disabled = false; });
      toast(`Could not send the challenge (${e?.message || e}).`, 'alert');
    }
  });
}

function openChallengeWaiting(code, ch) {
  const box = openModal(`<h2>Challenge sent</h2>
    <p class="lead">Waiting for ${esc(ch.name)} to accept: ${ch.minutes} minutes each, on your territory’s board. The game starts as soon as they accept. Unanswered challenges expire after ${O.CHALLENGE_MINUTES} minutes.</p>
    <div class="bar"><i></i></div>
    <div class="actions"><button class="btn ghost" id="wCancel">Withdraw challenge</button></div>`, { onClose: stopWaiting });
  const giveUp = async () => { try { await O.cancelGame({ id: code }); } catch { /* already started or gone */ } };
  box.querySelector('#wCancel').onclick = async () => {
    stopWaiting();
    await O.cancelChallenge({ id: ch.id }).catch(() => {});
    await giveUp(); closeModal(); openOnlineLobby();
  };
  ON.waitUnsub = O.watchGame(code, g => {
    if (g && g.status !== 'waiting') { stopWaiting(); closeModal(); startOnlineBattle(code); }
  }, () => {});
  ON.chUnsub = O.watchChallenge(ch.id, c => {
    if (!c || !['declined', 'expired'].includes(c.status)) return;
    stopWaiting(); giveUp();
    onlineNote('Challenge not accepted', c.status === 'declined' ? `${ch.name} declined your challenge.` : `${ch.name} did not answer in time.`, openOnlineLobby);
  });
}

async function answerChallenge(c, accept) {
  ON.seen.add(c.id);
  if (!accept) {
    try { await O.declineChallenge(c); toast(`Challenge from ${c.fromName} declined.`); } catch (e) { toast(`Could not decline (${e?.message || e}).`, 'alert'); }
    renderIncoming(); return;
  }
  onlineBusy(t('joining'));
  try {
    if (!ON.profile) ON.profile = await O.getProfile();
    startOnlineBattle(await O.acceptChallenge(c, ON.profile));
  } catch (e) {
    onlineNote('Could not accept', `${e?.message || e}. The challenge may have been withdrawn.`, openOnlineLobby);
  }
}

const challengeLine = c => `${esc(c.fromName)}, rating ${esc(c.fromRating)}, challenges you: ${esc(c.minutes)} minutes each.`;

// The challenges waiting for your answer, shown at the top of the online lobby.
function renderIncoming() {
  const el = $('#olInc');
  if (!el) return;
  const list = ON.incoming;
  el.innerHTML = list.length ? `<h3 class="olh">Challenges for you</h3><div class="notes">${list.map(c => `<div class="note" style="align-items:center;cursor:default">
      ${emb('them', c.fromColor || '#888888', c.fromEmblem || 'tower')}<span style="flex:1">${challengeLine(c)}</span>
      <button class="btn sm gold" data-acc="${esc(c.id)}">Accept</button><button class="btn sm" data-dec="${esc(c.id)}">Decline</button></div>`).join('')}</div>` : '';
  el.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => answerChallenge(list.find(c => c.id === b.dataset.acc), true));
  el.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => answerChallenge(list.find(c => c.id === b.dataset.dec), false));
}

// A new challenge pops up when nothing else is open; during a battle or another window it waits in the lobby.
function onIncoming(list) {
  ON.incoming = list;
  renderIncoming();
  for (const c of list) {
    if (ON.seen.has(c.id)) continue;
    ON.seen.add(c.id);
    if (B || $('#modal')?.classList.contains('on')) { toast(`${c.fromName} challenged you. Open Play online to answer.`); continue; }
    const box = openModal(`<h2>You have been challenged</h2>
      <div class="owner">${emb('them', c.fromColor || '#888888', c.fromEmblem || 'tower')}<div><b>${esc(c.fromName)}</b><span class="mute">Rating ${esc(c.fromRating)}, from your territory</span></div></div>
      <p class="lead">${esc(c.minutes)} minutes each. Colours are drawn at random. The game starts as soon as you accept.</p>
      <div class="actions"><button class="btn gold" id="icAcc">Accept and play</button><button class="btn" id="icDec">Decline</button></div>`);
    box.querySelector('#icAcc').onclick = () => answerChallenge(c, true);
    box.querySelector('#icDec').onclick = () => { closeModal(); answerChallenge(c, false); };
  }
}

// While signed in: mark yourself online every minute and listen for challenges.
function startSocial(u) {
  if (ON.social) { clearInterval(ON.social.timer); ON.social.unsub?.(); ON.social = null; }
  ON.incoming = []; renderIncoming();
  if (!u) return;
  O.startPresence(WORLD.on ? WORLD.id : ''); // live presence (Realtime Database), when it exists
  const touch = () => { if (document.visibilityState === 'visible') O.touchRealm().catch(() => {}); };
  touch();
  ON.social = { timer: setInterval(touch, 60000), unsub: O.watchIncoming(onIncoming) };
}
document.addEventListener('visibilitychange', () => {
  if (ON.social && document.visibilityState === 'visible') O.touchRealm().catch(() => {});
  if (!B) O.setPresence({ activity: document.visibilityState === 'hidden' ? 'away' : 'available' });
});

async function doJoin(code) {
  onlineBusy(t('joining'));
  try { startOnlineBattle(await O.joinGame(code, ON.profile)); } catch (e) {
    onlineNote('Could not join', e?.message || String(e), openOnlineLobby);
  }
}

function startOnlineBattle(code) {
  O.setPresence({ activity: 'battle' });
  B = {
    online: { id: code, g: null, unsub: null, first: true, lastAt: null, turnStart: performance.now(), flagTry: 0, sending: false, illegal: false },
    ch: null, practice: null, me: 'w', ai: 'b', oppId: 'online', role: 'online', theme: 'mountains', title: 'Online battle', rating: 1200,
    game: new ChessGame(), clocks: { w: 0, b: 0 }, sel: -1, targets: [], last: null, pending: null, offersLeft: { you: 0, ai: 0 }, muted: false,
    over: false, evalAi: 0, animating: false, thinking: false, drawAsks: 0, offerPlies: new Set(), claimToasted: -1, startedAt: performance.now(),
  };
  const token = B;
  B.online.unsub = O.watchGame(code, g => { if (B === token) onlineSnapshot(g); }, e => { if (B === token) toast(`Connection problem: ${e?.message || e}`, 'alert'); });
}

function leaveOnline(msg) {
  B?.online?.unsub?.(); B = null;
  O.setPresence({ activity: 'available' });
  W.showMap(); mode(S || WORLD.on ? 'map' : 'intro'); if (!S && !WORLD.on) showIntro(); else refresh();
  if (msg) onlineNote('Play online', msg);
}

// Replays the server's move list into the local game, checking every move with the rules engine.
function replayOnline(g, instant, draw = true) {
  const have = B.game.moves.length;
  const mismatch = g.moves.length < have || B.game.moves.some((m, i) => O.toUci(m) !== g.moves[i]);
  if (mismatch) { B.game = new ChessGame(); B.last = null; instant = true; }
  const fresh = g.moves.slice(B.game.moves.length);
  for (let k = 0; k < fresh.length; k++) {
    const m = legalMoves(B.game.st).find(x => O.toUci(x) === fresh[k]);
    if (!m) {
      B.online.illegal = true;
      if (g.status === 'active') O.endGame(g, 'void', 'illegal move').catch(() => {});
      toast('Your opponent sent a move that is not legal. The game is stopped while the referee checks it.', 'alert');
      return false;
    }
    if (!instant && k === fresh.length - 1 && !B.animating) applyMove(m);
    else {
      B.game.play(m); B.last = { from: m.from, to: m.to };
      // A move that arrives during another animation is drawn straight away, so the board never falls behind.
      if (!instant) { W.setPosition(B.game.st.b); paintMarks(); }
    }
  }
  if (draw && (instant || mismatch)) { W.setPosition(B.game.st.b); paintMarks(); }
  return true;
}

function onlineSnapshot(g) {
  const L = B.online;
  if (!g) return leaveOnline('This game no longer exists. It may have been cancelled.');
  if (g.status === 'waiting') {
    if (L.first) { L.unsub(); B = null; if (g.createdBy === O.uid()) openWaiting(g.id); else onlineNote('Play online', 'This game has not started yet.'); }
    return;
  }
  const side = O.sideOf(g);
  if (!side) return leaveOnline('You are not one of the two players in this game.');
  const prevOffer = L.g?.drawOffer;
  learnSkew(g);
  if (L.first) {
    L.first = false;
    B.me = side; B.ai = other(side); B.theme = g.theme;
    L.g = g;
    if (!replayOnline(g, true, false) && g.status !== 'over') return;
    const styles = { [side]: STYLE_OF[S?.player.homeland || g.theme] || STYLE_OF[g.theme], [other(side)]: STYLE_OF[g.theme] };
    mode('battle'); closeModal();
    W.showBattle({ theme: g.theme, styles, orientation: side });
    W.setPosition(B.game.st.b); paintMarks();
    $('#bTitle').textContent = 'Online battle';
    const at = g.lastMoveAt?.toMillis?.();
    L.lastAt = at;
    // A game opened mid-way catches up with the time that passed; a game that has just begun starts its clock now
    // (this device's clock error is not known yet, and a fast clock would otherwise cost the first player time).
    L.turnStart = (g.moves || []).length ? wallTurnStart(g) : performance.now();
    if (g.status === 'active') toast(`You play ${side === 'w' ? 'white' : 'black'} against ${g.names[other(side)]}.`);
  } else {
    L.g = g;
    if (!replayOnline(g, false) && g.status !== 'over') return;
    const at = g.lastMoveAt?.toMillis?.();
    // A new turn starts when this screen hears about it. The server's time of the move (through this device's clock,
    // corrected by its measured lead: wallTurnStart) is used instead only when the page is in the background or the
    // move evidently arrived more than 3 seconds late; a device clock that is a little fast no longer costs time.
    // Coming back to the page catches up the same way (visibilitychange).
    if (at !== L.lastAt) {
      L.lastAt = at;
      const now = performance.now(), wall = wallTurnStart(g);
      L.turnStart = document.visibilityState !== 'visible' || wall < now - 3000 ? Math.min(now, wall) : now;
    }
  }
  B.clocks = { ...g.clocks };
  B.offerPlies = new Set(g.offerPlies || []);
  if (g.drawOffer === B.ai && prevOffer !== B.ai && g.status === 'active') toast(`${g.names[B.ai]} offers a draw.`);
  if (g.status === 'over') {
    // A browser that sees an illegal move can only stop the game ('void'); the server referee then gives the win to
    // the other side (functions/referee.js) and marks the game with a 'referee' note. Wait for that verdict.
    if (g.result === 'void' && g.reason === 'illegal move' && !g.referee) return awaitReferee(g);
    clearTimeout(L.refTimer);
    return finishOnline(g);
  }
  renderBattle();
}

const REFEREE_WAIT_MS = 20000;
function awaitReferee(g) {
  const L = B.online;
  B.thinking = false; renderBattle();
  if (L.refTimer) return;
  const token = B;
  L.refTimer = setTimeout(() => { if (B === token && !B.over) finishOnline(L.g || g); }, REFEREE_WAIT_MS);
}

function onlinePlayerMove(m, asked = false) {
  const L = B.online;
  if (!L.g || L.g.status !== 'active' || L.sending) return;
  const claim = !asked && B.game.claimWith(m);
  if (claim) {
    const box = openModal(`<h2>Claim a draw?</h2>
      <p class="lead">This move would give ${claim === 'threefold repetition' ? 'the same position for the third time' : 'fifty moves by each player with no pawn move and no capture'}. Under Law ${claim === 'threefold repetition' ? '9.2' : '9.3'} you may announce the move and claim a draw instead of playing on.</p>
      <div class="actions"><button class="btn gold" id="cYes">Claim the draw</button><button class="btn ghost" id="cNo">Just play the move</button></div>`, { dismiss: false });
    box.querySelector('#cYes').onclick = () => { closeModal(); onlineSend(m, { result: 'draw', reason: claim }); };
    box.querySelector('#cNo').onclick = () => { closeModal(); onlinePlayerMove(m, true); };
    return;
  }
  onlineSend(m, null);
}

// When the current turn began, on this screen's timer, according to the server's time of the last move
// and this device's clock, corrected by how far this device's clock runs ahead of the server's (B.online.skew).
// Without the correction a device whose clock is fast was charged that difference on every turn.
function wallTurnStart(g) {
  const at = g.lastMoveAt?.toMillis?.();
  if (!at) return performance.now();
  return performance.now() - Math.max(0, Math.min(g.clocks[g.turn], Date.now() - (B?.online?.skew || 0) - at));
}
// Learns the clock difference from this device's own moves: the server stamps a move a little after this device
// sent it, so (sent - stamped) is the device's lead minus the upload delay. The largest sample is the closest.
function learnSkew(g) {
  const L = B.online;
  if (g.pending || !L.sentAt || (g.moves || []).length !== L.sentPly) return;
  const at = g.lastMoveAt?.toMillis?.(); if (!at) return;
  const sample = L.sentAt - at; L.sentAt = null;
  L.skew = Math.max(L.skew ?? sample, sample);
}

// Coming back to the tab (for example from WhatsApp) catches the clock up with the time that passed.
document.addEventListener('visibilitychange', () => {
  const L = B?.online;
  if (document.visibilityState === 'visible' && L?.g && L.g.status === 'active') L.turnStart = Math.min(L.turnStart, wallTurnStart(L.g));
});

function onlineSend(m, end, retry = false) {
  const L = B.online, g = L.g;
  if (!retry) L.turnStart = Math.min(L.turnStart, wallTurnStart(g));
  const left = Math.max(0, g.clocks[B.me] - (performance.now() - L.turnStart) - (retry ? 6000 : 0));
  if (!retry) applyMove(m);
  B.clocks[B.me] = left; L.turnStart = performance.now();
  if (!end) { const s = B.game.status(); if (s) end = { result: s.result, reason: s.reason }; }
  L.sending = true; L.sentAt = Date.now(); L.sentPly = g.moves.length + 1;
  O.sendMove(g, O.toUci(m), left, end)
    .then(() => { L.sending = false; })
    .catch(e => {
      L.sending = false;
      const denied = String(e?.code).includes('permission');
      // The server checks the reported clock against its own. If this screen's clock ran a little behind,
      // send the same move once more with a more cautious time instead of losing it.
      if (denied && !retry && B?.online === L && L.g === g && left > 7000) return onlineSend(m, end, true);
      toast(denied ? (left <= 7000 ? 'Your move was not accepted: your time has run out.' : 'Your move was not accepted because the game changed on the server. The board has been brought up to date.') : `Your move was not sent (${e?.code || ''} ${e?.message || e}). Check your connection and try again.`, 'alert');
      if (B?.online === L && L.g) { B.game = new ChessGame(); replayOnline(L.g, true); renderBattle(); }
    });
}

// Clocks for online games come from the server's last move time, so both screens agree.
function onlineClockTick() {
  const L = B.online;
  if (!L.g || L.g.status !== 'active') return;
  const t = B.game.st.t;
  B.clocks[t] = L.g.clocks[t] - (performance.now() - L.turnStart);
  const el = document.querySelector(`[data-clock="${t}"]`);
  if (el) { el.textContent = fmt(B.clocks[t]); el.classList.toggle('low', B.clocks[t] < 30000); }
  if (B.clocks[t] > 0 || t !== L.g.turn) return;
  B.clocks[t] = 0;
  // Ask the server to record the fallen flag; it refuses until its own clock agrees, so retry every two seconds.
  if (performance.now() - L.flagTry < 2000) return;
  L.flagTry = performance.now();
  const winner = other(t);
  O.endGame(L.g, canMate(B.game.st.b, winner) ? winner : 'draw', 'time').catch(() => {});
}

// What a world battle's result does to the forts, for the result screen (the server applies it: worlds-api.js).
function worldStakesLine(g) {
  const name = id => WORLD.forts[id]?.name || id, me = O.uid(), r = g.result;
  if (r === 'void') return 'No fort changes hands.';
  if (r === 'draw') return 'A draw: no fort changes hands.';
  const winner = r === 'w' ? g.white : g.black, atkWon = winner === g.attacker;
  if (g.guard) return atkWon ? `${name(g.target)} is yours.` : `You keep ${name(g.from)}; the guards hold ${name(g.target)} for now.`;
  if (atkWon) return g.attacker === me ? `${name(g.target)} is yours.` : `You lost ${name(g.target)}.`;
  return g.defender === me ? `You held ${name(g.target)} and took ${name(g.from)}.` : `You lost ${name(g.from)}, the fort you committed.`;
}
function onlineReason(g, won) {
  if (g.reason === 'time' && g.result === 'draw') return 'time, but the opponent could not checkmate by any series of legal moves';
  if (g.reason === 'illegal move') return won ? 'your opponent’s illegal move' : 'an illegal move: the referee found that a move sent from your side was not legal';
  if (g.reason === 'false claim') return won ? 'your opponent’s false claim: the ending they declared was not true' : 'a false claim: the referee found that the ending declared from your side was not true';
  if (g.reason === 'false illegal-move report') return won ? 'your opponent’s false report of an illegal move' : 'a false report: the referee found that every move was legal';
  return g.reason;
}

async function finishOnline(g) {
  if (B.over) return;
  B.over = true; B.thinking = false; renderBattle();
  O.setPresence({ activity: 'available' });
  B.online.unsub?.();
  const side = B.me, r = g.result;
  let title, line, kind = '';
  if (r === 'void') {
    title = g.reason === 'settled' ? 'Battle ended by agreement' : 'Game stopped';
    line = g.reason === 'settled' ? `${g.settlement || 'The two sides made a deal.'} Ratings are unchanged.` : g.reason === 'aborted' ? 'The game was aborted before both players had moved. Ratings are unchanged.' : 'An illegal move was detected and the game was stopped. The referee has not given its verdict yet; the result and ratings will appear under Your games in Play online.';
  } else if (r === 'draw') { title = 'Draw'; line = `Drawn by ${onlineReason(g)}.`; }
  else if (r === side) { title = 'You won'; kind = 'win'; line = `Victory by ${onlineReason(g, true)}.`; }
  else { title = 'You lost'; kind = 'loss'; line = `Defeat by ${onlineReason(g, false)}.`; }
  if (g.world) line += ' ' + worldStakesLine(g);
  if (r !== 'void') {
    try {
      const res = await O.applyResult(g);
      if (res) { line += ` Your rating is now ${res.rating} (${res.delta >= 0 ? '+' : ''}${res.delta}).`; ON.profile = await O.getProfile(); }
    } catch { line += ' Your rating could not be updated just now. It will be saved next time you open Play online.'; }
  }
  showResult(title, line, null, kind);
}

// A world battle against another player: offers that end the battle with no fort changing hands. The server keeps
// the offer on the challenge (worlds/{w}/challenges/{id}.offer); accepting ends the game as 'settled'.
let battleDraft = null;
function worldBattleOffers(g) {
  const ch = WORLD.on && WORLD.challenges?.[g.challenge];
  if (!ch || ch.status !== 'playing' || B.over) return '';
  const me = O.uid(), defender = ch.defender === me, o = ch.offer, oppName = esc(opp().name), fort = esc(ch.targetName || 'the fort');
  const maxGold = Math.floor(((WORLD.members[ch.defender]?.gold) || 0) * 0.5);
  const label = x => x.kind === 'tribute'
    ? (x.by === ch.defender ? `${x.by === me ? 'You offer' : `${oppName} offers`} ${x.gold} gold` : `${x.by === me ? 'You demand' : `${oppName} demands`} ${x.gold} gold`) + ` to end the battle. ${esc(ch.names?.[ch.defender] || 'The defender')} keeps ${fort}.`
    : `${x.by === me ? 'You propose' : `${oppName} proposes`} a truce of ${x.days} ${x.days === 1 ? 'day' : 'days'}. The battle ends and nobody's fort changes hands.`;
  let h = '<div style="margin-top:10px"><b>Negotiate</b></div>';
  if (o && o.by !== me) h += `<div class="pending">${label(o)}<div class="mute" style="font-size:13px">The clocks keep running.</div><div class="row" style="display:flex"><button class="btn gold sm" id="wnAcc">Accept</button><button class="btn sm" id="wnRej">Reject</button></div></div>`;
  else if (o) h += `<div class="pending">${label(o)}<div class="mute" style="font-size:13px">Waiting for ${oppName} to answer.</div></div>`;
  else if (battleDraft) {
    const d = battleDraft;
    h += `<div class="seg"><button data-wk="tribute" aria-pressed="${d.kind === 'tribute'}" ${maxGold < 1 ? 'disabled' : ''}>${defender ? 'Offer tribute' : 'Demand tribute'}</button><button data-wk="truce" aria-pressed="${d.kind === 'truce'}">Truce</button></div>
      ${d.kind === 'tribute' ? `<label style="font-size:14px">Gold (at most ${maxGold}) <input type="number" id="wnGold" min="1" max="${maxGold}" value="${Math.min(d.gold, maxGold) || 1}" style="width:90px"></label>` : `<label style="font-size:14px">Days (1 to 14) <input type="number" id="wnDays" min="1" max="14" value="${d.days}" style="width:70px"></label>`}
      <div class="row" style="display:flex"><button class="btn gold sm" id="wnSend">Send offer</button><button class="btn sm" id="wnCancel">Cancel</button></div>`;
  } else h += `<span class="mute" style="font-size:13px">End the battle with a deal: tribute (the defender pays) or a truce. No fort changes hands.</span><div class="row" style="display:flex"><button class="btn sm" id="wnNew">Make an offer</button></div>`;
  return h;
}
function bindWorldBattleOffers(g) {
  const ch = WORLD.challenges?.[g.challenge]; if (!ch) return;
  const send = (action, extra) => worldCall(() => O.respondToChallenge(WORLD.id, ch.id, action, extra));
  $('#wnNew')?.addEventListener('click', () => { battleDraft = { kind: 'tribute', gold: 20, days: 3 }; renderOffers(); });
  $('#wnCancel')?.addEventListener('click', () => { battleDraft = null; renderOffers(); });
  document.querySelectorAll('[data-wk]').forEach(b => b.onclick = () => { battleDraft.kind = b.dataset.wk; renderOffers(); });
  $('#wnGold')?.addEventListener('input', e => { battleDraft.gold = +e.target.value; });
  $('#wnDays')?.addEventListener('input', e => { battleDraft.days = +e.target.value; });
  $('#wnSend')?.addEventListener('click', async () => {
    const d = battleDraft, offer = d.kind === 'tribute' ? { kind: 'tribute', gold: Math.round(d.gold) } : { kind: 'truce', days: Math.round(d.days) };
    if (await send('offer', { offer })) { battleDraft = null; toast('Offer sent.'); renderOffers(); }
  });
  $('#wnAcc')?.addEventListener('click', () => send('acceptOffer'));
  $('#wnRej')?.addEventListener('click', () => send('rejectOffer').then(r => r && toast('Offer rejected. The battle goes on.')));
}

function renderOnlineOffers() {
  const box = $('#offerBox'), g = B.online.g;
  let html = '<b>Draw offers</b>';
  if (g?.drawOffer === B.ai && !B.over) html += `<div class="pending">${esc(opp().name)} offers a draw.<div class="mute" style="font-size:13px">Making a move declines it.</div><div class="row" style="display:flex"><button class="btn gold sm" id="dAcc">Accept draw</button><button class="btn sm" id="dDec">Decline</button></div></div>`;
  else if (g?.drawOffer === B.me && !B.over) html += '<div class="pending">You offered a draw. Waiting for an answer.</div>';
  else html += '<span class="mute" style="font-size:14px">Online game. Each move reaches your opponent instantly.</span>';
  if (g?.world && !g.guard) html += worldBattleOffers(g);
  box.innerHTML = html;
  if (g?.world && !g.guard) bindWorldBattleOffers(g);
  $('#dAcc')?.addEventListener('click', () => O.endGame(B.online.g, 'draw', 'agreement').catch(e => toast(`Could not accept (${e?.message || e}).`, 'alert')));
  $('#dDec')?.addEventListener('click', () => O.declineDraw(B.online.g).catch(() => {}));
}

// ---------------- panels ----------------
$('#bNotes').onclick = () => {
  const box = openModal(`<h2>Notifications</h2><p class="lead">Challenges, deals and battles across the realm.</p>
    <div class="notes">${S.notes.length ? S.notes.map(n => `<button class="note ${n.kind}" data-ref="${esc(n.ref || '')}"><span class="d">Day ${n.day}</span><span>${esc(n.text)}</span></button>`).join('') : '<p class="mute">Nothing yet. Challenge a fort or end the day.</p>'}</div>`);
  S.notes.forEach(n => { n.read = true; }); refresh();
  box.querySelectorAll('.note').forEach(b => b.onclick = () => { closeModal(); if (b.dataset.ref && S.forts[b.dataset.ref]) select(b.dataset.ref); });
};

$('#bStand').onclick = () => {
  const st = G.standings(S);
  openModal(`<h2>Season ${S.season} standings</h2><p class="lead">Day ${S.day} of ${S.config.seasonDays}. The lord holding the most territory at the end is crowned. Ruling the whole map ends the season early.</p>
    <table><thead><tr><th>#</th><th>Lord</th><th class="n">Forts</th><th class="n">Capitals</th><th class="n">Rating</th></tr></thead><tbody>
    ${st.map((r, i) => `<tr><td>${i + 1}</td><td><span style="color:${esc(r.color)}">●</span> ${esc(r.id === 'you' ? S.player.name + ' (you)' : r.name)}</td><td class="n">${r.forts}</td><td class="n">${r.capitals}</td><td class="n">${r.rating}</td></tr>`).join('')}
    </tbody></table>
    <h3 style="margin-top:22px;font-size:24px">Past rulers</h3>
    ${S.history.length ? `<table><tbody>${S.history.map(h => `<tr><td>Season ${h.season}</td><td>${esc(h.ruler)}</td><td class="n">${h.forts} forts</td></tr>`).join('')}</tbody></table>` : '<p class="mute">No season has ended yet.</p>'}
    <p class="mute" style="font-size:14px">Your record: ${S.player.record.w} wins, ${S.player.record.l} losses, ${S.player.record.d} draws.</p>`, { wide: true });
};

$('#bOnline').onclick = () => openOnline();
// Guarded: a browser can briefly hold an older index.html without this button, and boot must not crash on it.
if ($('#bProfile')) $('#bProfile').onclick = openProfile;
// Keep the profile panel and the first screen in step with the signed-in account.
if (O.configured()) O.init().then(() => O.onUser(u => { AUTH.user = u; AUTH.state = u ? 'in' : 'out'; updateAuthUI(); startSocial(u); }))
  .catch(() => { AUTH.state = 'offline'; updateAuthUI(); });

$('#bPractice').onclick = () => {
  const P = { theme: S.forts[G.fortsOf(S, 'you')[0]?.id]?.region || 'mountains', oppRegion: 'desert', level: S.config.level };
  const box = openModal(`<h2>Tutorials and practice</h2>
    <p class="lead">Battles follow the Official Rules of Chess, including castling, en passant, promotion, draw claims and the clock. This is ${tcLabel(S.config.clockMin).toLowerCase()}: ${S.config.clockMin} minutes each with no added time. Practice games change nothing on the map, and you can rehearse offers: you play the attacker.</p>
    <p style="margin:-6px 0 14px"><button class="btn sm ghost" id="pLaws">Read the rules of chess</button></p>
    <p class="mute" style="margin:0">Board</p>
    <div class="seg" id="pt">${Object.entries(G.REGIONS).map(([k, r]) => `<button data-v="${k}" aria-pressed="${k === P.theme}">${r.board}</button>`).join('')}</div>
    <p class="mute" style="margin:12px 0 0">Level</p>
    <div class="seg" id="pr">${Object.entries(G.LEVELS).map(([v, l]) => `<button data-v="${v}" aria-pressed="${v === P.level}">${l.name}</button>`).join('')}</div>
    <div class="types" style="margin-top:18px">
      <div class="type" aria-pressed="true"><b>Standard battle</b><span>Official Rules of Chess. Ready to play.</span></div>
      <div class="type" style="opacity:.6"><b>Ministers of War</b><span>A Minister piece with Radar, no check, victory by elimination. Full rules still to be attached.</span></div>
      <div class="type" style="opacity:.6"><b>Coup d’État</b><span>On hold. The rebellion battle, Loyalists against Revolutionaries, is kept for later.</span></div>
    </div>
    <div class="actions"><button class="btn gold" id="pGo">Start practice</button></div>`, { wide: true });
  const seg = (id, key, num) => box.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { P[key] = num ? +b.dataset.v : b.dataset.v; box.querySelectorAll(`#${id} button`).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  seg('pt', 'theme'); seg('pr', 'level');
  $('#pLaws').onclick = () => openLaws(() => $('#bPractice').click());
  $('#pGo').onclick = () => { P.rating = { beginner: 1000, intermediate: 1350, advanced: 1650 }[P.level]; P.oppRegion = Object.keys(G.REGIONS).filter(r => r !== S.player.homeland)[Math.floor(Math.random() * 2)]; startBattle({ practice: P }); };
};

const CFG_FIELDS = [
  ['clockMin', 'Battle clock, minutes each', 'Proposed'], ['midgameOffers', 'Offers per player per battle', 'Proposed'],
  ['truceDays', 'Truce length, days', 'Proposed'], ['tributeMaxPct', 'Tribute limit, % of payer’s gold', 'Proposed'],
  ['vassalSharePct', 'Vassal share, %', 'Proposed'], ['attacksPerDay', 'Attacks per day', 'Open'],
  ['defensesPerDay', 'Defenses per day', 'Open'], ['ratingRange', 'Rating range for attacks', 'Open'],
  ['guardRetryDays', 'Wait after losing to a garrison, days', 'Proposed'], ['traitorDays', 'Traitor mark, days', 'Proposed'],
  ['kingDays', 'Days holding most of your region to be crowned', 'Proposed'], ['shieldDays', 'Shield after a defense, days', 'Open'],
  ['defenderReward', 'Reward for a defense, gold', 'Open'], ['incomePerFort', 'Income per fort per day', 'Open'],
  ['baseIncome', 'Base income per day', 'Open'],
  ...(G.FEATURES.seasons ? [['seasonDays', 'Season length, days', 'Open']] : []),
];
$('#bRules').onclick = () => {
  const box = openModal(`<h2>Rules settings</h2>
    <p class="lead">Values the design document marks as proposed or open. Changes apply from now on in this game.</p>
    <p style="margin:0 0 6px;font-weight:500">Level</p>
    <div class="lvls" id="cLvl">${Object.entries(G.LEVELS).map(([k, l]) => `<button class="lvl" data-v="${k}" aria-pressed="${k === S.config.level}"><b>${l.name}</b><span>${l.blurb}</span></button>`).join('')}</div>
    <div class="cfg" style="margin-top:18px">${CFG_FIELDS.map(([k, l, t]) => `<label>${l} <span><span class="tag ${t === 'Open' ? 'open' : ''}">${t}</span></span><input type="number" min="1" max="999" data-k="${k}" value="${S.config[k]}"></label>`).join('')}</div>
    <div class="actions"><button class="btn gold" id="cSave">Save settings</button><button class="btn ghost" id="cReset">Restore defaults</button><button class="btn ghost" id="cNew" style="margin-left:auto">Start a new game</button></div>`, { wide: true });
  let lvl = S.config.level;
  box.querySelectorAll('#cLvl [data-v]').forEach(b => b.onclick = () => { lvl = b.dataset.v; box.querySelectorAll('#cLvl [data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#cSave').onclick = () => {
    S.config.level = lvl;
    box.querySelectorAll('[data-k]').forEach(i => { const v = Math.round(+i.value); if (v > 0) S.config[i.dataset.k] = v; });
    closeModal(); toast('Settings saved.'); refresh();
  };
  $('#cReset').onclick = () => { S.config = { ...G.DEFAULT_CONFIG }; closeModal(); toast('Defaults restored.'); refresh(); };
  $('#cNew').onclick = () => {
    const b2 = openModal(`<h2>Start a new game?</h2><p class="lead">This replaces your saved game, including your rating and season history.</p><div class="actions"><button class="btn ghost" data-k>Keep playing</button><button class="btn red" id="wipe">Start over</button></div>`);
    b2.querySelector('[data-k]').onclick = closeModal;
    $('#wipe').onclick = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } location.reload(); };
  };
};

function seasonEnd() {
  const c = G.crown(S);
  save();
  openModal(`<div class="big">${esc(c.id === 'you' ? 'You are crowned' : c.ruler + ' is crowned')}</div>
    <p class="lead" style="margin-top:12px;font-size:18px">Season ${c.season} ends on day ${Math.min(c.day, S.config.seasonDays)} with ${c.forts} forts held by ${esc(c.id === 'you' ? 'you' : c.ruler)}. The name is recorded among past rulers and the map resets.</p>
    <div class="actions"><button class="btn gold" id="ns">Start season ${S.season + 1}</button></div>`, { dismiss: false });
  $('#ns').onclick = () => {
    closeModal();
    const prof = { name: S.player.name, emblem: S.player.emblem, color: S.player.color, homeland: S.player.homeland };
    const next = G.newWorld(prof, S.config, S);
    for (const id of Object.keys(W.fortObjs)) if (!next.forts[id]) W.removeLabel(id);
    startGame(next);
  };
}

// ---------------- boot ----------------
introPreview = G.newWorld({ name: '', emblem: 'tower', color: '#888', homeland: 'mountains' });
introPreview.forts.cedarpass.owner = 'free';
W.buildMap(introPreview);
for (const f of Object.values(introPreview.forts)) W.setLabel(f.id, `<i style="background:${esc(G.colorFor(introPreview, f.owner))}"></i>${esc(f.name)}`, '');
showIntro();
// An invite link (?join=CODE) opens the online game straight away.
{
  const code = O.cleanCode(new URLSearchParams(location.search).get('join'));
  if (code.length === 6) {
    try { history.replaceState(null, '', location.pathname); } catch { /* address bar not writable here */ }
    setTimeout(() => openOnline({ join: code }), 500);
  }
}
