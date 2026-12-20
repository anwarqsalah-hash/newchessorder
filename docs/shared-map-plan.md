# Plan: the online realm, a shared map of real players

Status: agreed design, December 20, 2026. Not built yet.

## What the player gets

- A second map, the **online realm**, shared by everyone. Every registered player holds a fort on it, shown with their banner, and sees every other player's fort.
- The map **grows**: joining the realm raises a new fort for the player in their homeland, so there is always room. The map also has **computer forts**, held by computer guards, which anyone can attack at any time.
- You conquer forts by beating their owner in chess: a real player in a **live** battle, or a computer guard.
- The current map stays as it is: **single-player against computer lords**, for practice.

## Decisions (from the owner, December 20, 2026)

| Question | Decision |
|---|---|
| Where real players' forts live | A new shared online realm map; the current map stays single-player |
| When a battle between players starts | Live, when both players are online |
| Defender refuses a challenge | Nothing happens |
| Forts on the realm | Players' forts, plus computer forts |

## What already exists and is reused

- **Sign-in, profiles, ratings:** `players/{uid}`, `realms/{uid}` (homeland, level, banner, `lastSeen` presence).
- **Live challenges:** `challenges/{id}`, which expire after 15 minutes, with accept or decline.
- **Online battles:** `games/{code}` with server-checked clocks.
- **The referee** (`functions/referee.js`, run on every game update): it replays each game, judges the ending and records results and ratings. It is the natural place to also apply a conquest.
- **The 3D map** (`scene.js`) draws forts, banners and territory from a list of forts.
- **The rules engine** (`game.js`) has the battle outcomes (take the fort, claim the attacker's fort, driven out of a region, region lock, kings), but for one human (`'you'`). The server needs a version keyed by player id.

## How it works

### Data (Firestore, written only by server functions)

```
realmForts/{fortId}   name, region, x, z, neighbors[], owner (uid | 'computer'), level, home (true for a player's home fort),
                      shieldUntil, retry { uid: time }, battle (challenge id while one is running)
realms/{uid}          + fortCount, home (fort id), exiledFrom: the player's place in the realm, next to their banner
realmEvents/{id}      the realm's chronicle: "Hamza captured Gullreach from Dalia", visible to all
```

Browsers read all of this live (`onSnapshot`) and never write it. `firestore.rules` refuses direct writes; server functions apply every change in a transaction.

### Joining and making room

- `joinRealm` (callable function): gives the player a new fort in their homeland, placed in free ground next to existing forts of that region, with neighbors recomputed. Running it again does nothing if they already hold a fort.
- **Computer forts:** each region starts with 6. One more computer fort is added for every two players who join, so there is always something to conquer.

### Computer forts

- Attack any neighboring computer fort at any time. The battle is played against the computer in the browser, as today.
- The browser reports the game to `computerBattle` (callable function). The server replays every move for legality, checks the game fits inside the clocks, and applies the result.
  - **Win:** the fort is yours.
  - **Loss:** nothing lost, only a wait before trying that fort again (`guardRetryDays`).

  The AI moves themselves are not verified in this first version (see Risks).

### Battles between players (live)

1. On the realm map, tap a neighboring fort whose owner is **online now**. The region lock applies: only a king attacks outside their region.
2. That sends a challenge tied to the fort (`challenges/{id}` with a `fort` field). The defender gets the existing challenge pop-up.
3. The defender may **accept** (the battle starts at once as an online game) or **refuse** (nothing happens). After 15 minutes without an answer the challenge expires, which also changes nothing.
4. When the game ends, the referee judges it as today, then applies the conquest in the same transaction (the Dec 13 rules):
   - **Attacker wins:** takes the fort. If it was the defender's home fort, the attacker takes every fort the defender holds in that region, and the defender is **driven out**.
   - **Defender wins, or a draw:** the defender keeps the fort and **claims one of the attacker's forts** bordering it.
5. A player **driven out** with no fort left chooses another region (the existing "choose a region" screen) and `chooseRegion` raises a new fort for them there.

### Later phases (not in the first release)

- Deals before and during a live battle: tribute and truce.
- Shields after a defense, daily attack limits.
- Alliances, vassals, treason marks and kings on the realm.

## Phases

| Phase | Delivers | Size |
|---|---|---|
| 1. The realm map (built) | `realmForts` seeded with computer forts, `joinRealm`, a "Online realm" button opening the shared map live, every player's banner on their fort | Medium |
| 2. Computer forts | Attack a computer fort, play the guard, `computerBattle` checks and applies the result | Medium |
| 3. Live conquest | Challenge an online neighbor's fort, referee applies the conquest, driven out and choose a region | Medium |
| 4. Deals and limits | Tribute and truce offers in a challenge, shields, daily limits | Small to medium |
| 5. Kings and treaties | Region lock exceptions for kings, alliances, vassals, traitors on the realm | Medium |

After phase 1, everyone sees each other on one map. After phase 3, players conquer each other's forts.

## Risks and limits

- **Computer battles are played in the browser**, so a determined cheater could report a made-up win against a guard. The legality and clock checks stop casual cheating, and a guard only holds computer forts. Later, the guard's moves can come from the server.
- **Live-only battles** mean a player who is never online at the same time as others can't be attacked, and can't attack them. That is by design for now; scheduled battles from the rules can come later.
- **A refusal is free**, so a defender can always avoid a battle with a player. Forts still change hands through accepted battles and computer forts. If refusals block play, a cost can be added later.
- **Growth:** new forts are placed around each region's edge, so the map widens with more players. The camera and terrain size grow with it. Past a few hundred players, the realm would need to split into several worlds.
