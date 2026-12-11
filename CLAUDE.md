# New Chess Order

A browser game: a 3D strategy map of forts held by rival lords, where every conquest is decided by a real game of chess (or bargained away through tribute and truces). Single-player against AI lords, plus online 1v1 chess through Firebase. English and Arabic (RTL) interface.

## Tech and layout

No build step, no package.json, no bundler. Plain ES modules served statically from `public/`.

- Three.js 0.160 comes from jsDelivr via the import map in `public/index.html`.
- The Firebase SDK (12.x) is loaded lazily from gstatic in `online.js`, only when online play is opened, so offline play never depends on it.
- Hosting: Firebase Hosting (project `ncotestas`). `firebase.json` serves `public/` with `cleanUrls` and `no-cache` on `.js`/`.html`.
- CI: `.github/workflows/` deploys to the live channel on push to `main` and to a preview channel on PRs.

### Running locally

Any static server rooted at `public/` works (modules need http, not `file://`), e.g.:

```
npx serve public
```

or `firebase serve --only hosting` / `firebase emulators:start`.

There are no tests or linters in the repo.

## Module map (`public/`)

Dependency direction: `main.js` → `scene.js`, `game.js`, `engine.js`, `online.js`, `i18n.js`. The logic modules (`engine.js`, `game.js`) are pure: no DOM, no Three.js. Keep it that way.

| File | Role |
|---|---|
| `index.html` | All markup and CSS (inline `<style>`), import map, loading screen. Screens are toggled by `body.mode-*` classes (`mode-loading`, map, `mode-battle`, …). |
| `main.js` | The whole UI and game flow (~1400 lines): intro/profile, map HUD, challenge + negotiation modals, battle screen, AI turn driver, online lobby/battle, panels, season end, boot. Holds the global state `S` (world) and `B` (current battle). |
| `engine.js` | Chess rules + AI search. Board is a 64-element array of piece chars, `sq = rank*8 + file`, rank 0 = white's first rank; `'PNBRQK'` white, lowercase black, `''` empty. State `{ b, t, c, ep, h, n }` mirrors FEN. Exports `legalMoves`, `makeMove` (immutable, returns new state), `toSAN`, `fromFEN/toFEN`, `posKey`, `ChessGame` (history + status + draw claims), `search` (iterative-deepening negamax + alpha-beta + quiescence, PST eval, time-limited, optional `noise` for weaker play). |
| `ai-worker.js` | Web Worker wrapper around `search` so the clock and 3D stay smooth. `main.js#think` falls back to main-thread search if the worker fails or times out. |
| `game.js` | The strategy layer, pure logic: `DEFAULT_CONFIG` (tunable numbers, many marked [Proposed]/[Open] from the design doc), regions, 18 forts with neighbor graph, 6 AI lords with personalities, challenges, negotiation AI, battle results, Elo, income, vassalage/exile, day advance (`endDay`), season end and crowning. |
| `scene.js` | `World3D`: Three.js renderer for both the procedural terrain map (forts, territory paint, labels, fly-to camera) and the 3D chess board (region-themed boards and piece styles, move animation, highlights, orbit camera). |
| `online.js` | Firebase data layer only (Auth + Firestore): sign-in, `players/{uid}` profiles + `results` subcollection, `realms/{uid}` registrations with count queries, `games/{CODE}` online matches (6-char codes, moves as UCI, server-checked clocks, draw offers, Elo K=32 applied once per game). |
| `firebase-config.js` | Public web config. Security relies on `firestore.rules`. |
| `i18n.js` | `t(key, vars)` string table for `en`/`ar`, language stored in `localStorage['nco-lang']`, `dir()` for RTL. Currently covers the intro, sign-in and profile screens; most in-game text in `main.js`/`game.js` is still English literals. |

## How the game works

### World (single player, `game.js`)
- Three regions: **mountains**, **seaside**, **desert**, each with 6 forts (one capital) and its own fort/board/piece style.
- The player picks a name, color, emblem and homeland; they start with one level-0 fort (`START_FORT`). On the map, forts the player owns are labeled with the player's profile tag (emblem badge + name, built in `main.js#refresh`) instead of the fort name; other forts show an owner-color dot + fort name. The fort name stays in the inspector panel. Six AI lords (aggressive or diplomatic) own the rest of the named forts; the remainder are held by the **Free garrison** (rating 900).
- **Turn structure is by day.** On the player's day they can challenge a neighboring fort (`canChallenge` enforces adjacency, shields, truces, daily attack/defense limits, rating gap). `endDay` pays income (base + per fort; vassals pay a share to their ruler), resets limits, lets AI lords attack (AI-vs-AI fights are resolved by rating probability, `resolveAI`), and may return one incoming challenge against the player.
- **Negotiation before (and during) a battle:** tribute (always paid by the defender, capped at `tributeMaxPct` of gold) or truce. `aiAccepts`/`aiOpeningOffer` decide AI behavior from win probability, fort value and personality. Mid-battle the AI uses its search evaluation (`aiWinP`) to judge offers; each side has `midgameOffers`.
- **Battle outcome** (`applyBattle`): attacker win captures the fort (level drops by one); defender win grants a shield and reward gold; draw keeps the fort with the defender. Elo updates both sides. A lord who loses its last fort is exiled to a free fort elsewhere; the player losing everything chooses exile (`playerExile`) or vassalage (`playerVassal`), and a vassal can later rebel (`winIndependence`).
- **Season** ends after `seasonDays` or when one side holds every fort; `crown` records the ruler in `history` and a new season starts with ratings carried over.
- Difficulty `level` (beginner/intermediate/advanced) scales both AI chess strength (`AI_STRENGTH` in `main.js`: depth, noise, time) and how often lords attack.

### Battles (`main.js` + `engine.js`)
- Random colors; clocks of `clockMin` minutes each, no increment.
- Rules follow the FIDE Laws of Chess closely and the code comments cite them: automatic endings are checkmate, stalemate and dead position (`deadPosition`/`canMate`); threefold repetition and the fifty-move rule are **claims** (`claimNow`, `claimWith`), not automatic; flag fall is a draw when the opponent cannot mate. SAN uses `0-0` and `e8Q` style.

### Online play
- Sign in (Google or email), create a profile, then create a game (get a code / `?join=CODE` invite link) or join one. Both clients replay the move list from Firestore snapshots; `firestore.rules` is meant to validate writes and clocks server-side.

## Persistence
- Single-player save: `localStorage['nco-save-v1']` (whole `S` as JSON). `upgradeSave` back-fills fields for older saves: when adding fields to the world state, add a migration there.
- Other keys: `nco-lang`, `nco-cam-free`.

## Gotchas
- `firebase.json` references `firestore.rules` and `firestore.indexes.json`, but neither file is in this repo. Deploying Firestore from here will fail, and the rules the online code depends on live only in the Firebase console (or elsewhere). Recreate them here before changing online data shapes.
- `.js`/`.html` are served `no-cache`, so changes ship immediately; there is no versioned asset hashing.
- `main.js` builds UI with template strings and `innerHTML`; always pass user-controlled text (names, opponent data from Firestore) through `esc()`.
- Keep `engine.js` free of DOM access: it runs inside the Web Worker.
- The `engine.search` result for the root is randomized when `noise > 0`; do not rely on deterministic AI moves outside `noise: 0`.
