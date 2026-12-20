# Persistent multiplayer worlds

This replaces the earlier "online realm" plan (one growing map with a fort per player). Real players now share
**worlds of 30 forts, 10 in each region**, kept by the server, where every conquest is a real chess game.

## Rules

- A world shows all three regions with 10 forts each: every region's six single-player forts plus four more on the
  same ground. 15 roads inside each region and 7 across the borders link them, so every fort is reachable and none is
  a dead end. Players of every homeland share a world; up to 30 hold land in it.
- Unclaimed forts are neutral, held by AI **guards** (rating 900). Each new player takes one free neutral fort,
  in their homeland if one is free, as far from other players as possible.
- A world is full when every fort is held. The next player opens a new world (World 2, …); existing worlds are
  never reset. Earlier kinds of world (w1 with 10 mixed forts, then one world per region) are retired: a player still
  in one is moved to a current world, and their forts there go back to the guards.
- Any player's fort can be challenged from any fort of the attacker's, wherever it is. A guards' fort can only be
  attacked from a fort next to it by road, so players spread along the roads.
- **Losing the chess game loses a fort.** The attacker commits one of their forts.
  - Attacker wins: the contested fort is theirs.
  - Defender wins: the attacker's committed fort goes to the defender.
  - Draw (or an aborted game): nothing changes hands.
  - Resigning or a confirmed flag fall is a loss. A dropped connection is not; the clock decides.
  - Against guards, a loss costs no fort, only a 12-hour wait before trying that fort again.
- Allies may not attack each other; neither may players under a truce. An alliance can be ended at any time.
- The server's day starts at 00:00 UTC. Each fort pays its lord 20 gold a day. There is no End day button.
- A player who loses their last fort keeps their account, rating and history, and can take free land again in
  their world, or in another world with room.

## Battles

- **Both online.** The attacker challenges; the defender sees it at once and accepts, refuses or negotiates.
  Accepting starts the battle immediately; both players land on the same board.
- **Defender offline.** The challenge is saved and pops up when the defender returns. Either side may propose a
  time; the battle starts only when both are online and one of them presses Start battle. A challenge nobody
  settles within 24 hours expires. Nothing is ever taken because someone was offline.
- **Negotiation inside a challenge.** Either side may offer tribute (paid by the defender, at most half their
  gold) or a truce of 1 to 14 days. Accepting an offer ends the challenge; rejecting returns to the challenge.
- **Negotiation during the battle.** The same offers can be made from the battle screen while the clocks run. An
  accepted deal ends the game at once: no fort changes hands and ratings stay as they were.
- While a challenge is open, both committed forts are locked, so no fort is fought over twice at once. Other
  players keep playing meanwhile.

## Data (Cloud Firestore, written only by server functions)

| Path | Holds |
|---|---|
| `worlds/{w}` | layout (`full`), name, seq, open, members, day, startDay (id `world-<n>`) |
| `worlds/{w}/forts/{id}` | name, region, x, z, capital, neighbors, owner (uid or `guard`), lock, retry |
| `worlds/{w}/members/{uid}` | name, color, emblem, rating, homeland, gold, forts, landless |
| `worlds/{w}/challenges/{id}` | attacker, defender, target, from, status, offer, proposedTime, scheduledFor, game, history, outcome |
| `worlds/{w}/negotiations/{id}` | truce or alliance proposals: from, to, kind, days, awaiting, status, history |
| `worlds/{w}/truces/{pair}`, `alliances/{pair}` | active agreements, one per pair of players |
| `worlds/{w}/events/{id}` | the world's activity feed |
| `players/{uid}.world` | the player's world |
| `games/{code}` | world battles are ordinary online games plus `world`, `challenge`, `attacker`, `defender`, `target`, `from`, `guard` |

Live presence is in the **Realtime Database**: `status/{uid}` = state (`online`/`offline`, kept true by
`onDisconnect`), activity (`available`, `battle`, `negotiating`, `away`), world.

## Server functions (`functions/worlds-api.js`)

`joinWorld`, `recoverPlayer`, `createChallenge`, `respondToChallenge` (accept, decline, cancel, offer, acceptOffer,
rejectOffer, proposeTime, acceptTime, start), `proposeTreaty`, `respondToNegotiation` (accept, reject, counter,
withdraw), `endAlliance`, `dailyWorldUpdate`. The `referee` trigger applies each battle's result exactly once and
plays the guards' moves. Every change is a single transaction.

## Not done yet

- Arabic text for the world screens (they are English, like most in-game text).
- Pre-moves, move sequence numbers and a connection-quality indicator. Moves already sync incrementally through
  Firestore snapshots, and the server checks every move.
- Push notifications (Firebase Cloud Messaging) for challenges while the game is closed.
- Kings, vassals and treason in worlds (single player only for now).
