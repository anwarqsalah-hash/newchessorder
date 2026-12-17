# Plan: a shared online map

Status: proposal, December 14, 2026. Nothing here is built yet.

## Goal

Real players live on the same map. They own forts, challenge each other, negotiate, and fight each other in chess battles, under the Dec 13 rules. Today, each player has a private map on their own device, and every rival on it is an AI lord. The 6 registered players never meet.

Single-player stays as it is. It becomes the offline or practice mode, and the shared map is a new mode beside it.

## What changes, in one picture

| | Today (single-player) | Shared map |
|---|---|---|
| Where the world lives | `localStorage` on one device | Firestore, one copy for everyone |
| Who applies the rules | The player's own browser (`game.js`) | The server (Cloud Functions running the same `game.js`) |
| What a day is | Each press of "End day" | A real day on the clock: a scheduled job runs at a fixed hour |
| Rivals | 6 AI lords | Real players, plus AI guards on neutral forts |
| Battles against players | Played at once against the AI | Scheduled for a time both can attend, at least 12 hours after the challenge (rules: "Scheduled battles") |
| Negotiation | The AI answers at once | The other player answers when they are next on, with a deadline |
| Seeing changes | Instant, local | Live updates from Firestore (`onSnapshot`) |

## The key decision: the server must apply the rules

In a shared world, every result changes other people's forts and gold. If browsers wrote those results themselves, anyone could open the developer console and give themselves every fort. Firestore security rules can check simple things, like who may write a field. They cannot run `applyBattle`, territory capture, kings or exile.

So all game actions go through **Cloud Functions**: challenge, offer, accept, battle result, join, choose a region. Browsers only read the world, and the security rules refuse every direct write.

`game.js` and `engine.js` are already pure, with no DOM, so the server can import the very same files. The rules exist in one place and cannot drift apart.

**Cost:** Cloud Functions need the Firebase **Blaze** plan (pay as you go, a card on file). At this size, tens of players and a few hundred actions a day, usage stays well inside the free monthly allowance that Blaze includes. A budget alert should be set at a few dollars.

The only alternative, client-written results with light checks, is simple but easy to cheat. It is not recommended for a game about taking other people's land.

## Data model (Firestore)

```
worlds/{worldId}                  day, dayStartsAt, config, kings, crownWatch, capacity, playerCount
worlds/{worldId}/forts/{fortId}   owner (uid | 'free'), region, level, shieldUntil, retry, ruler
worlds/{worldId}/members/{uid}    name, emblem, color, homeland, home, gold, attacksToday, defensesToday,
                                  status, ruler, traitorUntil, betrayals, exiledFrom, availability
worlds/{worldId}/challenges/{id}  attacker, defender, fort, state, offers[], deadline, scheduledAt,
                                  misses, gameId, result
worlds/{worldId}/treaties/{id}    type (truce | alliance | vassal), a, b, until
worlds/{worldId}/events/{id}      the shared chronicle (today's S.notes), with who may see each event
players/{uid}                     the global profile and rating (as today)
games/{code}                      the chess games (as today, reused for scheduled battles)
```

Each fort is its own document, so two battles on different forts never overwrite each other. Every change goes through a Firestore transaction inside a function.

## Several worlds, not one

The map has 18 forts. That suits about 8 to 12 players. Past that, there are no free forts to start on. The plan is to **run several worlds of the same map**: a new player joins a world that has room in their chosen region, and a new world opens when the others are full.

The rules' tiles and districts map, which is still open, would raise capacity later. Worlds can start before that is settled.

## Time

- **The world day** turns over at a fixed hour, for example 00:00 UTC. It is run by a scheduled function that calls the server version of `endDay`: income and vassal shares, truce expiry, daily limit reset, exile returns, kings.
- AI lord attacks are dropped from the shared world (see "AI on the shared map").
- **No "End day" button** on the shared map. The dock shows when the next day starts.

## Battles between players

The rules (Dec 13, "Scheduled battles"):

1. A challenge opens a negotiation. The defender has a deadline to answer offers, for example 12 hours.
2. If no deal is made, the battle is **scheduled** in a slot both players marked as available, at least 12 hours after the challenge. Availability windows are a new profile setting.
3. Both players get reminders: in-app, by email, and push notifications later.
4. At the time, both open the battle. It is a normal online game (`games/{code}`), reusing today's online battle screen, clocks and draw rules, with `clockMin` from the world config.
5. When the game ends, a function **replays every move with `engine.js`**, checks the ending and the clocks, then applies `applyBattle` to the world. The result cannot be faked.
6. **Missed battle:** the defender gets one reschedule. A second miss is a forfeit. Whether a forfeit costs the fort is still open in the rules.
7. Negotiation during the battle (`midgameOffers`) goes through the same offer function. An accepted deal ends the game.

## AI on the shared map

- **Neutral garrisons stay.** The rules: "AI guards on neutral tiles can be fought at any time." The player fights them at once, as today.
- The weak spot is that the AI plays in the player's browser, so a cheater could send a made-up game. Two layers are planned:
  - **First release:** the server replays the moves for legality and checks they fit inside the clocks. It also limits garrison attempts per day (`guardRetryDays` already does this). A garrison only guards a neutral fort, so the damage is bounded.
  - **Later:** the AI's moves come from a function, so the server knows the AI really played them.
- **AI lords:** dropped from the shared map. With real players and garrisons, a world feels alive. AI lords would also have to be "available" for scheduled battles and fought in the browser, which reopens the cheating problem. They stay in single-player.

## What the code needs

1. **`game.js` for many players.** Today the player is the special id `'you'` with its own `s.player`. The shared map needs every player keyed by uid in one `members` map, with AI lords as just another kind of member. This is the biggest refactor. Single-player then uses the same shape, with one human member and six AI members, so both modes run the same rules. Node scenario tests cover it, as for the Dec 13 changes.
2. **A `functions/` folder** (Node, Cloud Functions 2nd gen):
   - `joinWorld`, `chooseRegion`
   - `challenge`, `offer`, `answerOffer`
   - `scheduleBattle`, `reportResult`
   - `dailyTick` (scheduled)
   - `garrisonResult`
   Each one is a thin wrapper that loads the world, calls `game.js` and saves in one transaction.
3. **`firestore.rules` and `firestore.indexes.json` in the repo.** Today they live only in the console (see `CLAUDE.md`, Gotchas). They become: read-only for world data, writes only from functions, and the existing rules for `players` and `games`.
4. **`main.js`:**
   - a "Shared realm" entry on the first screen;
   - the map reading from Firestore snapshots instead of `S`;
   - the action buttons calling functions;
   - an availability setting in the profile;
   - a "your scheduled battles" list;
   - the next-day countdown.
   The existing panels (inspector, negotiation modal, battle screen, profile) are reused.
5. **Local testing** with the Firebase Emulator Suite (Firestore, Functions, Auth), so nothing touches the live data until it is ready.
6. **CI:** the deploy workflow also deploys rules and functions. The service account needs those roles.

## Phases

Each phase ends in something that works and can be played or tested.

| Phase | Delivers | Size |
|---|---|---|
| 0. Foundations | Rules and indexes in the repo, emulators, Blaze plan with a budget alert, empty `functions/` deploying from CI | Small |
| 1. Many-player rules | `game.js` keyed by member id, single-player unchanged for the player, Node tests | Large |
| 2. A world to join | Worlds and forts in Firestore, `joinWorld`, the shared map drawn live, `dailyTick` paying income | Medium |
| 3. Garrisons | Claim neutral forts on the shared map (fight at once, replay check) | Small |
| 4. Challenges and deals | Challenge another player, offers with deadlines, truces, alliances, vassalage, treason marks | Medium |
| 5. Scheduled battles | Availability windows, scheduling, reminders, battle through `games/`, server-checked result, missed battles | Large |
| 6. Kings and exile | Region lock, kings, being driven out and choosing a region, all server-side | Small (rules already exist) |
| 7. Polish | Push notifications, more worlds, name moderation, a spectator view of battles | Ongoing |

After phase 3, players already see each other on one map, although they can't fight each other yet. After phase 5 the core of the rules document is playable between real people.

## Decisions needed from you

1. **Blaze plan:** OK to switch the Firebase project to pay as you go, with a budget alert, so the server can apply the rules?
2. **Day turnover:** which hour and time zone, for example midnight in Saudi Arabia (21:00 UTC)?
3. **World size:** how many players per world before a new one opens, for example 10?
4. **AI lords** on the shared map: none (recommended), or keep some as placeholders while there are few players?
5. **Forfeit:** does a second missed battle cost the fort? It is open in the rules.
6. **Battle length** for scheduled battles: the rules propose 5 minutes each; single-player uses `clockMin`.
