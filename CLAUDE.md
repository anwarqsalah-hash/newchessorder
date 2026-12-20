# New Chess Order

A browser game: a 3D strategy map of forts held by rival lords, where every conquest is decided by a real game of chess (or bargained away through tribute and truces). Single-player against AI lords, plus online 1v1 chess through Firebase. English and Arabic (RTL) interface.

## Tech and layout

No build step and no bundler for the game: plain ES modules served statically from `public/`. The only package.json is the server code's, in `functions/` (see "Server code" below).

- Three.js 0.160 comes from jsDelivr via the import map in `public/index.html`.
- The Firebase SDK (12.x) is loaded lazily from gstatic in `online.js`, only when online play is opened, so offline play never depends on it.
- Hosting: Firebase Hosting (project `ncotestas`). `firebase.json` serves `public/` with `cleanUrls` and `no-cache` on `.js`/`.html`.
- Server: Cloud Functions for Firebase (2nd gen, Node 22) in `functions/`. The project is on the Blaze plan.
- CI: `.github/workflows/firebase-hosting-merge.yml` runs on push to `main`: it deploys the site to the live channel, then `npm install --prefix functions` and `firebase deploy --only functions,firestore:rules`. A preview channel is deployed on PRs (site only).

### Running locally

Any static server rooted at `public/` works (modules need http, not `file://`), e.g.:

```
npx serve public
```

or `firebase serve --only hosting` / `firebase emulators:start`.

`.claude/launch.json` defines a `static` preview server (`python -m http.server 5173 --directory public`) and `world-test`, the two-player test server (below).

Tests (no Firebase or network needed), from `functions/`:
- `node test.js`: the referee and the world rules (pure logic).
- `node --import ./sim/loader.mjs sim/world-sim.mjs`: the real server functions (`index.js`, `worlds-api.js`) run end to end on in-memory stand-ins for Firestore, Realtime Database and the Functions SDK (`sim/mocks.mjs`), with player writes firing the referee trigger as Firestore would. Covers joining, challenges, negotiation, treaties, battles and fort transfer, the guards, the daily update and full worlds.
- `world-test` (launch.json, `node --import ./functions/sim/loader.mjs functions/sim/server.mjs`): serves `public/` with `online.js` swapped for `sim/online-stub.js`, on the same in-memory server, so browser tabs at `http://localhost:5199/?as=A`, `?as=B`, `?as=C` play as three seeded players. `/api/admin` there is a test-only way to set up positions.
- The npm registry is unreachable from the development PC, so `functions/node_modules` can't be installed there and the Firebase Emulator Suite's Functions emulator can't run (`firebase.json` has the emulator config; `?emu` on localhost connects the client to it). CI installs the packages normally. There are no linters. `game.js` and `engine.js` are pure, so rules can be checked from Node: `node --input-type=module -e "const G = await import('file:///<abs path>/public/game.js'); ..."`.

## Module map (`public/`)

Dependency direction: `main.js` → `scene.js`, `game.js`, `engine.js`, `online.js`, `i18n.js`. The logic modules (`engine.js`, `game.js`) are pure: no DOM, no Three.js. Keep it that way.

| File | Role |
|---|---|
| `index.html` | All markup and CSS (inline `<style>`), import map, loading screen. Screens are toggled by `body.mode-*` classes (`mode-loading`, map, `mode-battle`, …). |
| `main.js` | The whole UI and game flow (~1400 lines): intro/profile, map HUD, challenge + negotiation modals, battle screen, AI turn driver, online lobby/battle, panels, season end, boot. Holds the global state `S` (world) and `B` (current battle). |
| `engine.js` | Chess rules + AI search. Board is a 64-element array of piece chars, `sq = rank*8 + file`, rank 0 = white's first rank; `'PNBRQK'` white, lowercase black, `''` empty. State `{ b, t, c, ep, h, n }` mirrors FEN. Exports `legalMoves`, `makeMove` (immutable, returns new state), `toSAN`, `fromFEN/toFEN`, `posKey`, `ChessGame` (history + status + draw claims), `search` (iterative-deepening negamax + alpha-beta + quiescence, PST eval, time-limited, optional `noise` for weaker play). |
| `ai-worker.js` | Web Worker wrapper around `search` so the clock and 3D stay smooth. `main.js#think` falls back to main-thread search if the worker fails or times out. |
| `game.js` | The strategy layer, pure logic: `FEATURES` flags, `DEFAULT_CONFIG` (tunable numbers, many marked [Proposed]/[Open] from the design doc), regions, 18 forts with neighbor graph, 6 AI lords with personalities, home forts, challenges with region lock and treason, negotiation AI (tribute, truce, alliance, vassalage), battle results, Elo, income, being driven out and exile, kings, day advance (`endDay`). Seasons are kept but switched off. |
| `scene.js` | `World3D`: Three.js renderer for both the procedural terrain map (forts, territory paint, labels, fly-to camera; the ground's mountain/seaside/desert look comes from the nearest forts' regions via `regionWeights`, not from map position, so every fort stands on its own region's ground) and the 3D chess board (region-themed boards and piece styles, move animation, highlights, orbit camera). |
| `pieces.js` | The chess piece designs as plain data (no Three.js): Staunton-style lathe profiles per piece, the knight's head path, relative sizes. `scene.js#pieceGeos` builds the meshes from it. |
| `materials.js` | Canvas-drawn textures for the tournament board and pieces (wood, stone), plus `isStone` and `vignette`, used by `scene.js`. |
| `online.js` | Firebase data layer only (Auth + Firestore): sign-in, `players/{uid}` profiles + `results` subcollection, `realms/{uid}` registrations with count queries, `games/{CODE}` online matches (6-char codes, moves as UCI, server-checked clocks, draw offers, Elo K=32 applied once per game), the online worlds (the world callables, `watchWorld`, `watchPlayers`, `watchRealms`) and live presence on the Realtime Database (`startPresence`, `setPresence`, `watchPresence`). |
| `firebase-config.js` | Public web config. Security relies on `firestore.rules`. |
| `i18n.js` | `t(key, vars)` string table for `en`/`ar`, language stored in `localStorage['nco-lang']`, `dir()` for RTL. Currently covers the intro, sign-in and profile screens; most in-game text in `main.js`/`game.js` is still English literals. |

## How the game works

### World (single player, `game.js`)
The rules source of truth is the design document **"New Chess Order Rules", December 13, 2026** (kept outside the repo, at `C:\Anwar\ChessGame\New Chess Order Rules-Dec13.pdf`). Values it marks *(proposed)* live in `DEFAULT_CONFIG` and are editable in the Rules panel.

The rules talk about a map of **tiles** grouped into **districts** of 5 with **chiefs**. That map does not exist yet: **each fort stands in for a tile**, and "more than half of a region's districts" is read as more than half of the region's forts. Districts and chiefs are not implemented.

- Three regions: **mountains**, **seaside**, **desert**, each with 6 forts (one capital). Regions change only the look of the board and pieces, never the chess rules.
- The player picks a name, color, emblem and homeland; they start with one humble fort (`START_FORT`), their **home fort** (`player.home`; every side has one, see `homeFortOf`). On the map, forts the player owns are labeled with the player's profile tag (emblem badge + name, built in `main.js#refresh`) instead of the fort name; other forts show an owner-color dot + fort name. The fort name stays in the inspector panel. Six AI lords (aggressive or diplomatic) own the rest of the named forts; the remainder are neutral, held by the **Free garrison** (the AI guards, rating 900).
- **Turn structure is by day.** On the player's day they can challenge a neighboring fort. `canChallenge` enforces adjacency, the **region lock** (only a king may attack forts outside their own region), shields, the garrison retry wait, daily attack/defense limits and the rating gap. `endDay` pays income (vassals pay `vassalSharePct` to their ruler), resets limits, returns exiled lords when a fort is free, lets AI lords attack (AI-vs-AI fights are resolved by rating probability, `resolveAI`), updates kings, and may return one incoming challenge against the player.
- **Battle outcome** (`applyBattle`):
  - Attacker wins: takes the fort. If it was the defender's home fort, the attacker also takes every fort the defender holds in that region, and the defender is **driven out** of the region (`driveOut`).
  - Defender wins, **or the battle is drawn** (a draw goes to the defender): the defender keeps the fort, gets a shield and `defenderReward`, and **claims one of the attacker's forts** (one bordering the contested fort, not the attacker's home if possible: `claimTarget`). Whether losing your own home this way also drives you out is still open in the rules, so it does not.
  - Against a **neutral garrison**, losing costs nothing (no fort, no rating), only a wait of `guardRetryDays` before trying that fort again (`fort.retry`).
  - A side driven out moves to its forts in another region if it has any. Otherwise a lord is exiled to a free fort elsewhere (`exileLord`), and the player picks a new region in `main.js#chooseFate` (`playerExile(s, region)`). Vassalage is never an outcome of a loss.
  - A player with no fort must never be left on the map. `chooseFate` opens from the battle result, from `startGame` and from `endDay` whenever `fortless()` is true, and the dock offers "Choose a region" instead of "End day". The save is written before the result screen, so a reload there would otherwise leave a fortless realm.
- **Negotiation before and during a battle** (`aiAccepts`, `aiOpeningOffer`, `applyDeal`; each side has `midgameOffers` in battle). An accepted deal ends the challenge or battle at once.
  - **Tribute** is always paid by the defender, capped at `tributeMaxPct` of their gold.
  - **Truce** lasts `truceDays`.
  - **Alliance** (`s.alliances`) is a lasting treaty: allies may not attack each other.
  - **Vassalage** (`setVassal`, `vassalTerms`): the lower-rated side serves the higher-rated one, keeps its forts and pays a share of income.
  - The free garrison only takes tribute or a truce.
- **Treason** (`treatyBetween`, `commitTreason`): attacking a truce partner, ally, ruler or vassal is allowed but breaks the treaty and marks the attacker as a **traitor** for `traitorDays`, shown on the topbar, the inspector and as a dagger on the map. `betrayals` counts up for good. AI lords never commit treason.
- **Kings** (`updateKings`, `s.kings`, `s.crownWatch`): a side holding more than half of its *own* region's forts for `kingDays` days in a row becomes king of that region. The title is lost on holding half or fewer. Kings may attack forts in other regions, which is how a player who was driven out can return.
- **On hold / planned for later** (per the rules doc): Coup d'État rebellions (removed; open rebellions in old saves are cancelled), Ministers of War, land deals, scheduled battles with availability windows (not applicable while every opponent is an AI that is always present). `FEATURES` in `game.js` switches off **seasons, fort upgrades and standings**. Their code (`seasonOver`, `crown`, `upgradeFort`, the Standings panel) is kept but disabled.
- Difficulty `level` (beginner/intermediate/advanced) scales both AI chess strength (`AI_STRENGTH` in `main.js`: depth, noise, time) and how often lords attack.

### Battles (`main.js` + `engine.js`)
- Random colors; clocks of `clockMin` minutes each, no increment. The board uses the defender's regional look (`battleRegion`); each side keeps its own piece style.
- Rules follow the FIDE Laws of Chess closely and the code comments cite them: automatic endings are checkmate, stalemate and dead position (`deadPosition`/`canMate`); threefold repetition and the fifty-move rule are **claims** (`claimNow`, `claimWith`), not automatic; flag fall is a draw when the opponent cannot mate. SAN uses `0-0` and `e8Q` style.

### Profile and account
- The topbar's first button (`#bProfile`, the player's emblem) opens `main.js#openProfile`. It shows the banner, rating, region and home fort, titles (king, vassal, traitor), record and betrayals, plus the account: **Sign out** (`confirmSignOut`) when signed in, **Sign in** otherwise. Sign out is also in the online lobby. The intro screen always shows the account line (`authLine` in `showIntro`), driven by `AUTH.state`: "Checking your account…" until Firebase answers (the SDK loads lazily and can take seconds on a phone), then "Signed in as …" with Sign out, or "Not signed in" with Sign in. If the service can't be reached, the line is hidden. The topbar acts wrap on narrow screens so no button falls off-screen.

### Online play
- Sign in (Google or email), create a profile, then create a game (get a code / `?join=CODE` invite link) or join one. Both clients replay the move list from Firestore snapshots. `firestore.rules` checks turns, move format, clocks (against server time) and who may end a game; the server referee (`functions/`) then checks that every move is legal chess and that every ending is true, and records results and ratings.
- Players in your territory (`main.js#loadTerritory`, `O.realmPlayers`): the lobby lists the other `realms` with the same homeland and level, with rating (from `players`) and online status. `realms/{uid}.lastSeen` is the presence heartbeat: `startSocial` sets it every minute while signed in and the page is visible; under 2.5 minutes old counts as online.
- Challenges (`challenges/{id}`): the challenger creates a waiting game, then a challenge pointing at its code (`O.sendChallenge`). The challenged player sees it through `O.watchIncoming` (a pop-up if nothing else is open, otherwise a toast and the "Challenges for you" lobby section) and accepts (joins the game) or declines. `firestore.rules` only allows a challenge between two realms with the same homeland and level, and only the challenged player may accept or decline. Unanswered challenges expire after 15 minutes (`CHALLENGE_MINUTES` in `online.js`, `CHALLENGE_MAX_MS` in `functions/index.js`: keep them equal); the server's `sweep` marks them expired and deletes their waiting game.
- **Online worlds** (persistent multiplayer; design in `docs/shared-map-plan.md`): opened from the topbar's **Online world** button (`#bRealm`, added by `main.js` so an older `index.html` still works) or the lobby. Each world has **30 forts, 10 in each region** (`functions/world.js` `REGION_FORTS`/`REGION_ROADS`: each region's six single-player forts plus four more on the same ground, and `BORDER_ROADS` across the regions) for up to 30 territory-holding players of any homeland; unclaimed forts are neutral **guards** (`'guard'`). `openWorld` needs sign-in and a `realms/{uid}` registration, then `joinWorld` puts the player in their world, the first world with room, or a new one (`world-1` "World 1", `world-2`, …; `layout: 'full'`), on a fort in their homeland when one is free. Earlier kinds of world (`w1`: 10 mixed forts; `mountains-1` etc.: one region) have no `layout` and are retired: a player still in one is moved to a current world and their forts there go back to the guards. Everything is server-authoritative: browsers only read `worlds/**`.
  - `main.js` draws a world with the same `World3D` map: while `WORLD.on`, `W.colorFn`, fort clicks and `refresh()` switch to world data (`worldRefresh`); the map is built once per visit and later updates only repaint (`W.updateMap`); a fort that changes hands flashes. No End day: the server's day starts at 00:00 UTC (`dailyWorldUpdate` pays `incomePerFort`). Nothing is saved locally.
  - Fort inspector actions: **Challenge** / **Attack the guards** (with a confirmation naming the fort each side risks), **Propose truce**, **Propose alliance** / **End alliance**, **View profile**. The dock has **Diplomacy** (open challenges, proposals, agreements), **Players** (every registered player with forts or world, rating and live status), **Activity** (the world's events) and **My map**.
  - Who can attack what: another player's fort can be challenged from **any** fort of the attacker's (players start far apart); a guards' fort only from a fort that borders it by road, which is how a player spreads (`challengeProblem`, `main.js#myAttackForts`).
  - Battle rule: **losing the chess game loses a fort.** Attacker wins → takes the contested fort; defender wins → takes the attacker's committed fort; draw or void → nothing. Against guards a loss only sets `retry` (`guardRetryHours`). Only the two committed forts can change hands; both are locked (`fort.lock`) while the challenge is open, which also stops two players fighting over the same fort.
  - Live vs offline: a challenge to an online defender who accepts starts the battle at once (both clients see the challenge turn `playing` and open `startOnlineBattle(game)`); if either is offline the challenge waits (`accepted`), a time can be proposed and agreed, and **Start battle** needs both online. Unsettled challenges expire after 24 h with no effect. Refusing changes nothing. Inside a challenge, and also during the battle itself (the **Negotiate** box on the battle screen, `main.js#worldBattleOffers`), either side can offer **tribute** (defender pays, at most half their gold) or a **truce**; accepting ends the challenge. A deal made during the battle ends the game as `void` with reason `settled` (and a `settlement` text): no fort changes hands and ratings stay. Any challenge or proposal waiting for the player pops up (also when they come back online), or shows as a toast during a battle.
  - Presence: `status/{uid}` in the Realtime Database (`online`/`offline` with `onDisconnect`, activity `available`/`battle`/`negotiating`/`away`). Without the database the game falls back to the Firestore heartbeat (`realms/{uid}.lastSeen`).
  - A player who loses their last fort is kept as a landless member (account, rating and history untouched); **Find new land** (`recoverPlayer`) takes a free fort in their world or moves them to a world with room.
## Server code (`functions/`)

- `index.js`: the Firebase wiring. `referee` runs on every update of `games/{code}`: it judges the game, records results, applies a world battle's result (`applyWorldBattle`, exactly once: the challenge must still be `playing` with that game) and plays the guards' reply in battles against neutral forts (`guardMove`; `guardOpening` handles guards playing white). `sweep` runs every 10 minutes (ends games whose clock ran out with nobody there, deletes games unjoined after 2 days). `REGION` must match the Firestore database location (and `FUNCTIONS_REGION` in `public/online.js`).
- `world.js`: the world rules, pure (tested by `test.js`): the 30 forts and roads (`newWorldForts()`, `worldId`, `worldName`), `pickStartFort`, `hasRoom`, `challengeProblem`, `battleOutcome`, `battleChanges`, `dailyIncome`, `offerProblem`, `dayNumber`, `RULES` (gold, truce length, timeouts, guard rating, clock).
- `worlds-api.js`: the world callables (`joinWorld`, `recoverPlayer`, `createChallenge`, `respondToChallenge`, `proposeTreaty`, `respondToNegotiation`, `endAlliance`), `dailyWorldUpdate` (every 30 minutes: income once per day, expired truces and challenges, forts left locked by a vanished game) and the data layout (comment at the top). Every change is one transaction. World battles are ordinary `games/{code}` documents created by the server with extra fields (`world`, `challenge`, `attacker`, `defender`, `target`, `from`, `guard`).
- `referee.js`: pure judgement, no Firebase. Replays the moves with the engine. An illegal move loses for its sender (reason `illegal move`); a false checkmate/stalemate/dead-position/draw claim loses for the claimant (`false claim`); a false illegal-move report loses for the reporter (`false illegal-move report`); `time` becomes a draw if the winner could not mate (Law 6.9). Resignation, agreement and aborted are left to `firestore.rules`.
- The server is the authority for results and ratings: `recordResults` writes `players/{uid}/results/{code}` and the profile totals for both sides, and undoes a wrong record a browser made first. `ratingDelta` must stay identical to the one in `public/online.js`.
- `engine.js` in `functions/` is a copy made by `sync-engine.mjs` before every deploy (the `predeploy` hook in `firebase.json`). Change chess rules in `public/engine.js` only, never in the copy.
- After changing `referee.js`, run `node test.js` in `functions/` and update the checks if a rule changed on purpose.
- The server's writes bypass `firestore.rules`, so each one changes only the fields it must and uses a `lastUpdateTime` precondition.
- A browser that sees an illegal move can only end the game as `void`/`illegal move`; the referee then gives the win to the other side and adds a `referee` note to the game. `main.js#onlineSnapshot` waits for that note (`awaitReferee`, up to `REFEREE_WAIT_MS`) before showing the result, so the screen shows the server's verdict. Every game the referee rewrites carries `referee`.

## Persistence
- Single-player save: `localStorage['nco-save-v1']` (whole `S` as JSON). `upgradeSave` back-fills fields for older saves: when adding fields to the world state, add a migration there.
- Other keys: `nco-lang`, `nco-cam-free`.
- The profile is created once. `main.js#showIntro` shows the "Create profile" form only when the player has no realm. A realm is either a local save or, when signed in, `realms/{uid}` (with the banner from `players/{uid}`). Otherwise it shows the realm card with **Continue**, and the form opens only through **Start a new realm**. A realm known only from the account starts a fresh world on this device, since world progress is never stored online. `registerRealm` updates the existing online profile instead of leaving the old banner.

## Gotchas
- Live presence needs a Realtime Database in project ncotestas at the `databaseURL` in `public/firebase-config.js` (europe-west1). `database.rules.json` holds its rules; CI deploys them in a separate step that is allowed to fail until the database exists.
- `firestore.rules` in this repo is the source of truth: every push to `main` deploys it. Edit rules here, not in the Firebase console, or the next push overwrites the console's version. Change rules and online data shapes together. `firestore.indexes.json` is deliberately empty and is not deployed (CI deploys `firestore:rules` only).
- `.js`/`.html` are served `no-cache`, so changes ship immediately; there is no versioned asset hashing. With `cleanUrls` the page is requested as `/`, which the `**/*.@(js|html)` glob does not match, so `firebase.json` has a separate `"/"` rule. Without it the page was cached for an hour while scripts were not.
- Because a browser can still pair a fresh `main.js` with an older `index.html`, guard any element `main.js` touches at load or in `refresh()` that a previous `index.html` did not have (see `#bProfile`, `#profEmb`). An unguarded `$('#new').onclick = …` crashes the whole boot.
- `main.js` builds UI with template strings and `innerHTML`; always pass user-controlled text (names, opponent data from Firestore) through `esc()`.
- Keep `engine.js` free of DOM access: it runs inside the Web Worker.
- The `engine.search` result for the root is randomized when `noise > 0`; do not rely on deterministic AI moves outside `noise: 0`.
