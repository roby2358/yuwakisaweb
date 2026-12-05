# ONTOLOGY.md — Warrior quests

This is the implementation reference for the quest system's first version. It follows the
main `ONTOLOGY.md` in the project root and uses its tags: **[D]** decided by the designer,
**[P]** proposed by Claude pending review, **[T]** tunable number (value only in the Numbers
table).

**Built so far:** the skill point rules, the shared shatter and spawn-to-threat routines
and POI ids that are never reused (the "Built" lists under "Changes to the main game"), and the quest system's state and
arithmetic in `quests.js`: the `Quests` class with its slots, renown and levels, the curves
and the windfall draw, saved with the game, the Clear template with its three quests
(Cleanse, Relieve, Cull: identify, setup and the goal), the Haul template with its two
(Deliver, Courier: identify and the goal), the Fetch template with its three (Fetch, Gather and Rescue: identify, setup, the pickups taken and the goal back at the giver), the timeout (`questTimeout`, over `questCtx.pathCosts`) and the quest lifecycle
(a settlement's offers worked out, accept, the goal check, complete, abandon and lapse, with their log lines), all checked by `node test/quests.js`, and the offer panel
(the Quests button of the haven and village dialogs, the offer cards and Accept, in quest_views.js; its text checked by `node test/text.js`), the quest journal (the fourth side panel, key J, with Abandon and its confirm) and the quest marker. Those are
marked **Built** where they are stated (§1 Quests, Slot and QuestDef, §3 Levels, Quest catalogue and Slot lifecycle,
§4 New game, Rolling and expiring slots, Opening the offer panel, Working out an offer, Windfall, Clear template, Haul template, Fetch template,
Accept, Timeout, Checking the goal, Complete, Abandon and timeout, Curves, the §6 constants in
`quests.js`, and §7 openQuests, acceptOffer, questJournal, abandonQuest, "What an offer card shows", "What the journal shows", the quest marker, and the reward and lapse dialogs with the owed quest notices behind them). Nothing of the quest system is unbuilt.
The system is a fantasy-themed copy of Star Warrior's `missions/missions.js`. The code wins where it and this file disagree.

`MISSIONS.md` beside this file is the design discussion: every quest type considered, the
reasoning, and what comes after the first version. Where the two differ, build from this
file. The player reads "quest" and "renown"; the code is expected to say `Quests`.

The save record carries `quests` (the main `ONTOLOGY.md`, Save record).

---

## §0 Purpose [D]

Quests give the warrior work to take from the settlements. A quest sends the warrior
somewhere for a reason, pays on completion, and builds a land-wide renown that opens
harder and better-paid work.

*Serves:* "Windfall" (a boosted reward on a simple job), "Living map" (settlements are
never spent; their offers turn over), "Defiance against entropy" (Cleanse, Relieve), G-4,
G-3 (which offer to take, and whether the trip is worth the turns).

### In the first version [D]

The rules behind every line here are built, and so are the offer panel, the journal, the
marker and the reward and lapse dialogs.

- Three templates, eight quests: **Clear** (Cleanse, Relieve, Cull), **Haul** (Deliver, Courier) and **Fetch** (Fetch, Gather, Rescue).
- Standing offers at havens and villages, read only at the settlement.
- One active quest at a time.
- Renown, as points and a level, on the same scale as quest level.
- Rewards paid on the spot, shown in a dialog: gold, renown, skill points, sometimes a magic item. Windfall boosts, unmarked.
- An offer panel and a quest journal side panel, a marker on the anchor hex (a Fetch or Gather: on each pickup not yet taken, then on the giver; a Rescue: a figure on the stranded party's hex and a circle taking in RESCUE_RADIUS, then the ring on the giver), and a lapse dialog.
- Skill points with no ceiling on what is owned (a change to the main game, under "Changes to the main game"). Built.

### Not in the first version [D]

Hut offers, ruin finds, visions and mandatory quests, the Hunt and Explore templates, the
opposed and constrained modifiers, Seal, Defend, re-opening a breach, reading offers away
from the source. They are described in `MISSIONS.md`.

---

## §1 Entities

### Quests (persistent class; `quests.js`, loaded before `index.js`)

*Serves:* G-7 (one named home for quest state). Built.

| Field | Type | Notes |
|---|---|---|
| renown | int | Points. Starts at 0; never below RENOWN_FLOOR. |
| slots | Map<poi id, Slot[]> | One entry per haven and village; length from SLOTS_BY_POI. The key is the settlement's `id`, which no other POI ever gets. |
| active | Quest \| null | The one accepted quest. |

`toJSON()` / static `fromJSON(data, questCtx)`; the save record carries `quests` as
`{ renown, slots, active }`, `slots` written as a list of `[poi id, Slot[]]` pairs. Renown
changes only through `addRenown(points)`, which holds it at RENOWN_FLOOR. Like actions and
enemy AI, the class reaches the game through an injected `questCtx` built in index.js
(it exposes the live `world`, `em`, `player`, `victory` and `turn`, and `pathCosts(from)`, under "Timeout"). `dealSlots()` deals the new game's slots,
`slotsAt(poi)` reads a settlement's, `rollSlot(slot)`, `emptySlot(slot)` and `expireSlots()` are the rolling
rules of §4, and `offerLevels()` / `canAccept(level)` apply §3 Levels at the current renown
level.

### Slot

Built (the states are `SLOT_STATE` in `quests.js`); `Quests.offersAt(poi)` puts a slot in state 'offer'.

| Field | Type | Notes |
|---|---|---|
| state | 'none' \| 'random' \| 'offer' | The two placeholders and a concrete offer. |
| expiresTurn | int | Never shown to the player. |
| offer | Offer \| absent | Present only in state 'offer'. |

### Offer

Built: `QuestGenerator.workOutOffer(poi, levels, standing)` makes one.

| Field | Type | Notes |
|---|---|---|
| questId | id in QUEST_DEFS | cleanse, relieve, cull, deliver, courier, fetch, gather, rescue. |
| level | 0..QUEST_LEVEL_MAX | Sets reach, difficulty and the abandon cost. |
| rewardLevel | int ≥ level | level + windfall boost; may pass QUEST_LEVEL_MAX. |
| wording | int 0..WORDING_RANGE-1 | Which variant of the brief the offer reads as; drawn once. |
| magicItem | bool | Whether a magic item comes with the rewards; rolled once, at the reward level's chance. |
| anchor | {q, r} | The point the goal is measured from, or the dropoff (a fetch quest: the giver's hex). |
| anchorPoiId | poi id | The settlement at the anchor; read it with `world.poiById`. |
| needsSetup | bool | False when identify found a target already on the map. A fetch quest: whether its guard is above 0. |
| pickups | {q, r}[] | Fetch template only: the marked hexes to go to. |
| guard | number | Fetch template only: the share of the threat budget its guard is spawned to, drawn once from the def's guard shares. Never shown. |

### Quest (the active quest)

Built: `Quests.accept` makes it. An Offer plus:

| Field | Type | Notes |
|---|---|---|
| sourcePoiId | poi id | Where it was accepted; read it with `world.poiById`. |
| timeoutTurn | int | |
| taken | bool[] | Fetch template only: one flag per pickup, all false at accept. |
| blockedTurn | int \| null | Fetch template only: the turn the def's blocked line ("clear the way first") was last said, null at accept. It keeps that line to once a turn. |

The clear and haul goals are conditions on the world or on where the warrior is and keep no
progress; a fetch quest's `taken` is the only progress a quest records (its `blockedTurn` is bookkeeping for a log line).

### QuestDef (template data, `QUEST_DEFS`)

Built for all eight quests (`QUEST_DEFS`, `QUEST_TEMPLATES` and `questTemplate(id)`,
which gives a quest's template and throws on an unknown id or template, in `quests.js`;
their names, briefs, goal lines and the "tight" tag are the `quest_` entries of `text.js`).

| Field | Notes |
|---|---|
| id | |
| nameKey, briefKey, goalKey | Text keys in `text.js`. The brief takes `{anchor}` (the anchor settlement named: "this haven", "the village to the north-east") and carries 20 variants. The goal line takes `{base}` and what the template's `goalFacts` gives (Clear: `{n}` left; Haul: nothing; Fetch: `{n}` pickups left, or for a Rescue the enemies within RESCUE_RADIUS of the party). The line shown is the template's `goalKey(quest)`: the def's goalKey, or for a fetch quest with every pickup taken its `params.returnKey`. A fetch brief's `{anchor}` is the giver. |
| template | 'clear' \| 'haul' \| 'fetch'. Dispatches identify, setup and goal through `QUEST_TEMPLATES`. |
| sources | POI types that may offer it. |
| params | Clear: `filter` (an entry of `CLEAR_FILTERS`: `shattered`, `enemies`, `peakWildlife`), `radius`, `anchors` (POI types it may be anchored on). Haul: none. Fetch: `pickupCount(level)` (Fetch: 1; Gather: `QUEST_CURVES.gatherCount`), `guardShares`, `guardMinDistance` (the guard is spawned no nearer a pickup than this: 0 for Fetch and Gather, 1 for Rescue, whose party's hex stays free), `clearRadius` (a pickup is taken only with no enemy within it; 0 for Fetch and Gather, RESCUE_RADIUS for Rescue), `goalCount(gctx, quest)` (the goal line's `{n}` while a pickup is left), `figures(quest)` (the hexes the map draws a figure on: none, or a Rescue's party not yet taken), `returnKey` (the goal line once everything is taken), `takenKey` (the log line of a pickup taken), `blockedKey` (the log line of a pickup stepped on with an enemy within the clear radius; null for Fetch and Gather, where that cannot happen). |
| timeout | `{ travelFactor, base }`: the normal pair (TIMEOUT_TRAVEL_FACTOR, TIMEOUT_BASE), or Courier's tight pair (TIGHT_TRAVEL_FACTOR, TIGHT_BASE). |
| goldFactor | Multiplies the reward gold. 1 for all but Courier (TIGHT_GOLD_FACTOR). |
| countKey | Text key of the words that open the offer card's distance line with the count of the hexes the quest leads out to (`{n}`), or null for a card that names no count. Gather: `quest_card_gather_count`; null for the rest. |
| tagKey | Text key of the tag beside the name, or null. Courier's reads "tight". |

### Derived

- `renownLevel()` = −1 if renown < 0, else the largest R in 0..QUEST_LEVEL_MAX with RENOWN_FOR_LEVEL(R) ≤ renown.
- `isAt(poi)` = the warrior is on the POI's hex. Built (`Quests.isAt`).

---

## §2 Invariants

- At most one active quest. [D]
- `renown ≥ RENOWN_FLOOR`. [D]
- Every haven has SLOTS_BY_POI.haven slots and every village SLOTS_BY_POI.village, from new game on. [D]
- An offer's level is within 1 of the renown level at the moment it was worked out, clamped to 0..QUEST_LEVEL_MAX. [D]
- Working out an offer changes nothing on the map. Setup runs only on accept. [D]
- A quest owns nothing on the map. Abandoning or timing out removes the quest and its marker and nothing else. [D]
- A slot in state 'offer' never changes its offer; it only expires, is accepted or is withdrawn on accept. [D]
- Haven and village hexes are never shattered and never damaged by a quest. [D]
- Nothing shown to the player says an offer is a windfall. [D]

---

## §3 Domain structure

### Levels [D]

Built: `QuestGenerator.offerLevels(R)` and `QuestGenerator.offerAcceptable(level, R)` in `quests.js`.

Quest level and renown level are one scale, 0 to QUEST_LEVEL_MAX. Renown level can also
read −1.

```
offerLevels(R) = {R − 1, R, R + 1} clamped to 0..QUEST_LEVEL_MAX, duplicates dropped
  R = −1 → {0}        R = 0 → {0, 1}        R = top → {top − 1, top}
```

An offer can be accepted when its level ≤ max(0, R), R being the renown level at the
moment of accepting. The level above is shown but locked, and a warrior at −1 can still
take level 0 quests. A locked offer still in its slot when renown rises becomes acceptable.

### Quest catalogue [D]

Built: all seven rows.

| Quest | Template | Offered by | Anchor | Filter and radius |
|---|---|---|---|---|
| Cleanse | clear | haven, village | a settlement in reach | shattered hexes within CLEANSE_RADIUS |
| Relieve | clear | haven, village | a settlement in reach | any enemy within RELIEVE_RADIUS |
| Cull | clear | village | a village in reach | wildlife of tier ≥ peak tier within CULL_RADIUS |
| Deliver | haul | haven, village | another settlement in reach | (dropoff) |
| Courier | haul, tight | haven, village | another settlement in reach | (dropoff) |
| Fetch | fetch | haven, village | the giver | (one pickup hex between FETCH_MIN_REACH_SHARE × reach and reach of the giver; §4 "Fetch template") |
| Gather | fetch | haven, village | the giver | (gatherCount(level) pickup hexes in the same band, taken in any order; §4 "Fetch template") |
| Rescue | fetch | haven, village | the giver | (one pickup hex in the same band, a stranded party, taken only with no enemy within RESCUE_RADIUS; §4 "Fetch template") |

"A settlement in reach" is a haven or village within `reach(level)` hexes of the source
that the warrior can walk to from it,
the source included for the clear quests and excluded for the haul quests. Reach at levels
0 and 1 is LOW_REACH, which equals POI_MIN_DIST, the closest two POIs may stand. So a
level 0 or 1 clear quest is about the source itself, and no haul quest is offered at those
levels, unless another settlement stands exactly LOW_REACH hexes away; that settlement can
then be the anchor of a low-level clear quest or the dropoff of a low-level haul. [D]

Cleanse counts shattered hexes only; distressed hexes are not a target. [P]

### Slot lifecycle [D]

Built: every arrow. The "panel opened" arrow is `Quests.offersAt(poi)`, which the offer panel (`QuestViews.showOffers`) calls each time it draws.

```
none   ──expires──▶ roll
random ──expires──▶ roll
random ──panel opened at its source──▶ offer, or none if nothing can be offered
offer  ──expires──▶ roll
offer  ──accepted──▶ empty
offer  ──withdrawn on accept (no target left and no room for one, or a fetch pickup hex no longer usable)──▶ empty
roll: state = chance(SLOT_RANDOM_CHANCE) ? random : none; new expiresTurn
empty: state = none; expiresTurn = turn + rand(NONE_TURNS)   # no quest follows an accepted one at once
```

### Quest lifecycle [D]

Built in the `Quests` class (`accept`, `checkQuest`, `abandon`, `checkTimeout`), with the abandon confirm and the reward and lapse dialogs in quest_views.js (§7 Events).

```
offer ──accept (at its source, no active quest)──▶ active
active ──goal met──▶ completed (rewards, the reward dialog)
active ──Abandon confirmed──▶ abandoned (renown loss)
active ──turn ≥ timeoutTurn──▶ abandoned (the same, with the lapse dialog)
```

---

## §4 Rules

### New game [D]

Built (`initGame`: `new Quests(questCtx)`, `dealSlots()`).

```
renown = 0; active = null
each haven and village: SLOTS_BY_POI[type] slots, each rolled
```

### Rolling and expiring slots [D]

Built (`Quests.rollSlot`, `expireSlots`; `advanceTurn` calls `expireSlots` right after `turn++`).

```
roll(slot):
  if chance(SLOT_RANDOM_CHANCE): state = random; expiresTurn = turn + rand(RANDOM_TURNS)
  else:                          state = none;   expiresTurn = turn + rand(NONE_TURNS)
  offer removed
on turn advance, after the turn number rises: each slot with expiresTurn ≤ turn: roll(slot)
```

### Opening the offer panel [D]

Built: `Quests.offersAt(poi)`, which resolves the settlement's 'random' slots and returns its
slots in state 'offer'; it throws when the warrior is not at `poi`. The panel is `QuestViews.showOffers(poi, notice)` in quest_views.js,
opened by the Quests button of the haven and village dialogs: one card per offer (§7 "What an offer card shows"), or the
"nothing on offer" line, with a Done button.

```
legal: the warrior is at a haven or village
each of its slots in state random:
  offer = workOutOffer(poi)
  if offer: state = offer; expiresTurn = turn + rand(OFFER_TURNS)
  else:     state = none;  expiresTurn = turn + rand(NONE_TURNS)
show every slot in state offer; none → "nothing on offer"
```
Opening the panel, Done and Accept cost no MP. [P] Built.

### Working out an offer [D]

Built: `QuestGenerator.workOutOffer(poi, levels, standing)`, null for nothing.

```
workOutOffer(poi):
  level = uniform draw from offerLevels(renownLevel())
  for each def in shuffle(defs whose sources include poi.type):
    found = identify(def, poi, level)                  # changes nothing
    if found and no standing offer here has this quest on found's anchor:
      rewardLevel = level + windfallBoost()
      wording = rand(0 .. WORDING_RANGE − 1)
      magicItem = chance(rewardItemChance(rewardLevel))
      return { questId, level, rewardLevel, wording, magicItem, ...found }
  return nothing
```

### Windfall [D]

*Serves:* "Windfall". Built: `QuestGenerator.windfallBoost()`, called by `workOutOffer`.
```
windfallBoost(): one weighted draw from WINDFALL_BOOSTS, whose +0 entry carries the rest of the weight
```
Only the rewards use rewardLevel. Reach, difficulty, timeout and the abandon cost use
level. The amounts shown are the boosted ones.

### Clear template [D]

*Serves:* G-4, "Defiance against entropy".

Built: `QUEST_TEMPLATES.clear` in `quests.js`, with `identify(gctx, def, poi, level)`,
`identifyAt(gctx, def, offer)` (the same for a standing offer's own settlement and no other, which accept
uses), `setup(gctx, quest)`, `goalMet(gctx, quest)` and `goalFacts(gctx, quest)` (`{ n }`,
how many matches are left). Each def's `params.filter` is an entry of `CLEAR_FILTERS`
(`shattered`, `enemies`, `peakWildlife`), which gives `matches`, `hasRoom` and `setup`.
`Quests` calls it: `identify` from `QuestGenerator.workOutOffer`, `identifyAt` and `setup` from `accept`, `goalMet` from `checkQuest`.
```
matches(def, anchor) = the things within def.radius of the anchor that pass def.filter
  cleanse: hexes whose terrain is a shattered one
  relieve: enemies
  cull:    wildlife (a creature of the run's tiers, not chaos) whose tier ≥ peakTier(level)

identify(def, poi, level):
  bases = settlements within reach(level) of poi that the warrior can walk to from it,
          poi included, of a type def allows as anchor
  any base with matches present → that base (random among them), needsSetup false
  else any base where setup has room → that base (random), needsSetup true
  else nothing

setup, cleanse:
  shatter cleanseHexes(level) hexes within CLEANSE_RADIUS of the anchor that can shatter,
    through the routine chaos enemies use
  spawn chaos from CHAOS_SPAWN_POOL on free hexes within CLEANSE_RADIUS
    until Σattack ≥ threatBudget(level) × CLEANSE_CHAOS_SHARE, at least one
setup, relieve / cull:
  spawn wildlife around peakTier(level) (spawnTierWeights) on free hexes within the radius
    until Σattack ≥ threatBudget(level), at least one; cull spawns only tiers ≥ peakTier(level)

goalMet(quest): matches(def, anchor) is empty
```
Relieve and Cull spawn at the full threat budget within the radius even when the anchor is
the settlement the warrior is standing in, as it nearly always is at levels 0 and 1. To be watched in playtest. [D]

"Setup has room" means at least one hex that can shatter (cleanse) or one free passable
hex (relieve, cull) within the radius. A haven or village hex is never free: setup puts no
enemy on a settlement, which stays a refuge. [P] Cleanse's
room is the hexes that can shatter alone: with none free, it shatters and spawns no chaos. Where free hexes run out before the budget is
reached, setup stops there.

The goal is live. It does not remember what setup made: later arrivals count against it,
and anything that empties the area completes it, luring a Relieve's or Cull's enemies out
past the radius included. [D]

Setup shatters through
`GameWorld.canShatter(hex)` (the hex's terrain, or a distressed hex's base, has a shattered
version, and the hex is not a haven or village hex) and `shatterHex(hex)` (the hex turns
shattered; every hex within SHATTER_RADIUS, settlements skipped, gains one shatteredCount
and turns distressed if it can). `ChaosAI.tryTerrainShatter` calls the same pair, so there
is one place shattering is done. Setup spawns through
`EnemyManager.freeHexesAround(world, q, r, radius, playerPos)` (passable, no enemy, not
under the player) and `spawnToThreat(pickType, hexes, budget)`, which a ruin search
(`GameEngine.spawnRuinCreatures`) uses for its guard: the hexes are filled in random order, each enemy
with its own hex as home, until the summed attack reaches the budget or the hexes run out,
at least one for a budget above 0, and the spawned enemies are returned. [D]

WRAITH_CAP is not applied to Cleanse's chaos. [P]

### Haul template [D]

```
identify(def, poi, level):
  bases = settlements within reach(level) of poi that the warrior can walk to from it, poi excluded
  none → nothing; else a random one, needsSetup false
setup: none (the parcel is implied by the active quest)
goalMet(quest): the warrior is on the anchor hex
```
A settlement is never removed, so a haul offer is never withdrawn.

Built: `QUEST_TEMPLATES.haul` in `quests.js`. `identifyAt` always finds the dropoff;
`goalFacts` gives nothing.

### Fetch template [D]

*Serves:* G-3, "Windfall"; the gentle quest for a low-level warrior.

Three quests go out to one or more marked hexes and come back to the giver. All three are built:

| Quest | Pickups | Guard share | Pickup needs | On the map |
|---|---|---|---|---|
| Fetch | 1 | one of FETCH_GUARD_SHARES | stepping on the hex | a ring on the hex |
| Gather | gatherCount(level) | one of FETCH_GUARD_SHARES, split over the pickups | stepping on each hex | a ring on each hex not yet taken |
| Rescue | 1 (a stranded party) | one of RESCUE_GUARD_SHARES (never none) | stepping on the hex with no enemy within RESCUE_RADIUS | a figure on the hex and a circle taking in RESCUE_RADIUS |

Offered by havens and villages at every level. The anchor is the giver itself (the dropoff).

```
identify(def, poi, level):
  hexes = passable hexes with no POI and no prize, the warrior can walk to from poi,
          at distance FETCH_MIN_REACH_SHARE × reach(level) .. reach(level) from poi
          (unlimited reach counts as MAP_REACH_LEVEL × POI_SPAN for the lower bound)
  fewer than the def's pickup count → nothing
  pickups = that many, drawn at random; guard = uniform draw from the def's guard shares
  needsSetup = guard > 0
setup (on accept): around each pickup, spawn wildlife around peakTier(level) on free hexes
  within FETCH_GUARD_RADIUS (rescue: never the party's own hex) until Σattack ≥ threatBudget(level) × guard / pickups, at least one each
on entering a pickup hex not yet taken (checked with the goal):
  rescue: only if no enemy stands within RESCUE_RADIUS; otherwise a log line says to clear the way first
          (at most once per turn) and the party stays
  taken; log line
goalMet: every pickup taken and the warrior is on the giver's hex
```

- The offer carries `pickups` and `guard`; the active quest adds `taken` (one flag per pickup). All saved.
- The guard share is rolled once with the offer and never shown: not on the card, not in the journal. [D]
- The stranded party cannot be harmed and enemies ignore it; the quest fails only by its timeout, the normal one. After it is taken the figure leaves the map and the party is simply with the warrior. [D]
- Rewards are the level's normal ones, paid at the giver. [D]
- Timeout: travel is twice the path cost to the farthest pickup. [P]
- The card names the count for a Gather and gives distance and direction to the farthest pickup. The journal's goal line counts pickups left, then reads "return to" the giver; its distance and direction, and the marker, follow the nearest pickup not yet taken, then the giver. [P]
- Identify runs again at accept: a pickup hex that is no longer usable withdraws the offer. [P]

Numbers [T]: FETCH_MIN_REACH_SHARE, FETCH_GUARD_SHARES and FETCH_GUARD_RADIUS are in `quests.js` and the §6 table. So are Gather's GATHER_BASE and GATHER_LEVELS_PER_ITEM: gatherCount(level) = GATHER_BASE + floor(level / GATHER_LEVELS_PER_ITEM), which is 2 pickups at levels 0 and 1 and 7 at level 10. So are Rescue's RESCUE_GUARD_SHARES (0.5, 1) and RESCUE_RADIUS (2).

Built: `QUEST_TEMPLATES.fetch`, `QUEST_DEFS.fetch`, `QUEST_DEFS.gather` and `QUEST_DEFS.rescue` in `quests.js`. The template reads everything that differs
between its three quests from the def's params: `pickupCount(level)` (Fetch: 1; Gather: `QUEST_CURVES.gatherCount`), `guardShares` (FETCH_GUARD_SHARES for those two, RESCUE_GUARD_SHARES for Rescue), `guardMinDistance`,
`clearRadius` (0: stepping on the hex is enough, since no enemy shares the warrior's hex), `goalCount`, `figures`, `returnKey`, `takenKey` and `blockedKey`.

- `identify(gctx, def, poi, level)`: one search from the giver (`pathCosts`); a pickup hex is passable, holds no POI
  and no prize (gold deposit, skill gem, magic item), has a walking route from the giver, and lies in the band above
  (level 0 and 1: 5 to 10 hexes; unlimited reach: from 49.5 hexes out). It returns the giver as anchor, `pickups`,
  `guard` and `needsSetup = guard > 0`.
- `identifyAt(gctx, def, offer)`: every pickup of the offer must still be such a hex (the distance is not looked at
  again), else null and accept withdraws the offer. Its result carries `taken`, all false, and `blockedTurn`, null,
  which is how accept adds them to the quest.
- `setup(gctx, quest)`: for each pickup, `spawnToThreat` with wildlife weights around the peak tier
  (`spawnTierWeights`) on the free hexes within FETCH_GUARD_RADIUS of it, never a haven or village hex, to
  threatBudget(level) × guard / pickups, on those of the hexes at least the def's `guardMinDistance` from the pickup. So a
  Fetch's or a Gather's pickup hex may itself hold a guard, and a Rescue's never does at setup. Accept calls it only when the guard is above 0.
- `advance(gctx, quest)`: the warrior on a pickup hex not yet taken, with no enemy within the def's clear radius,
  takes it; it returns one log line (`{ key: def.params.takenKey, vars }`) per pickup taken. With an enemy within
  the clear radius the pickup stays, and the def's `blockedKey` line is returned instead unless `quest.blockedTurn`
  is already this turn, which it then becomes. `Quests.advance()`
  calls it for the active quest, and `QuestViews.checkGoal()` in quest_views.js calls that before the goal check and writes the lines.
- `goalMet`: every flag of `taken` set and the warrior on the anchor (the giver's) hex.
- `goalKey` / `goalFacts`: the def's goal line with `{n}` from the def's `goalCount` (the pickups left; a Rescue: the enemies within the clear radius of the party), then the def's `returnKey` line with nothing to count.
- `markHexes(quest)`: every pickup not yet taken, then the giver's hex alone. `rangeHexes(quest)`: the def's clear radius while a pickup is left, then 0. `figureHexes(quest)`: the def's `figures(quest)`.
- `destinations(offer)`: the pickups; `tripLegs`: 2. The timeout and the card read these (§4 "Timeout", §7).

Gather is a second def on this template and adds no rule to it: its params give the count (`QUEST_CURVES.gatherCount`),
the same guard shares and clear radius as Fetch, and its own goal, return and taken lines; its def's `countKey` gives
the card its count. The pickups are drawn together, each on its own hex, and nothing spaces them apart; `advance`
takes whichever the warrior stands on, so they are taken in any order. With fewer usable hexes in the band than the
count, `identify` returns null and nothing is offered. The guard's budget is one share for the whole quest, split
evenly over the pickups (at least one creature at each when the share is above 0). The save holds nothing new: a
Gather's `pickups` and `taken` are longer arrays.

Rescue is a third def on this template. Its params: one pickup (the stranded party), RESCUE_GUARD_SHARES (so the guard
is never none and `needsSetup` is always true), `guardMinDistance` 1, `clearRadius` RESCUE_RADIUS, a goal count of
the enemies of any kind within RESCUE_RADIUS of the party, the party's hex as its figure until taken, and its own
goal ("Clear the way to the stranded party (enemies near: n), then lead them home to"), return ("Lead them home to"),
taken and blocked lines. The party is no entity: it is a pickup hex and a drawn figure, so nothing can harm it, no
enemy sees it, and an enemy may walk onto its hex (the warrior then has to kill or shift it to step there). FETCH_GUARD_RADIUS
equals RESCUE_RADIUS, so the whole guard starts inside the radius that holds the party; enemies that wander in later
hold it too, and ones that wander out stop counting. Once taken, nothing holds the party: the quest pays at the giver
whatever stands near. If no free hex lies around the party at accept, no guard is spawned and stepping on the hex takes it.

The other two templates share the same six members for a quest about its anchor alone (`ANCHOR_ONLY` in
`quests.js`: nothing to advance, the def's goal line, the anchor as the one marked hex and destination, no figure, one leg).

### Accept [D]

```
legal: at the offer's source; no active quest; the slot is in state offer;
       offer.level ≤ max(0, renownLevel())
found = identify again for this quest, level and anchor
  fetch: a pickup hex no longer usable → withdraw the offer (slot emptied), say so, stop; else needsSetup = guard > 0
  target gone and setup has no room → withdraw the offer (slot emptied), say so, stop
  target gone, setup has room → needsSetup = true
  a target has appeared → needsSetup = false
if needsSetup: setup
active = offer + { sourcePoiId, timeoutTurn = turn + timeout(quest) }
empty(slot)
```
The legality checks come first, so a locked offer is never withdrawn by trying it. A
refusal carries a text key for why (not at the source, a quest already active, locked,
withdrawn).

Built: `Quests.whyNotAccept(poi, offer)` gives the text key of the first legality check that
fails (`why_quest_not_here`, `why_quest_active`, `why_quest_locked`, which takes `{level}`, the renown level the offer needs), or null.
`Quests.accept(poi, slot)` returns `{ accepted: true, quest, turns }` (turns: the timeout
from now, measured after setup) or `{ accepted: false, why, offer }`, `why` being one of
those keys or `why_quest_withdrawn`; it throws on a slot that is not the settlement's or
not in state 'offer'. The target is identified again through the template's `identifyAt(gctx, def, offer)`,
on the offer's own anchor (and, for a fetch quest, its own pickups); what that returns is laid over the offer, so a template can add fields to the quest there (`taken`). `QuestViews.accept(poi, slot)` in quest_views.js calls it and writes the
accepted or the withdrawn log line; the panel's Accept button calls that, closes on an
accepted quest, and on a refusal draws itself again with the refusal's line above the list.

### Timeout [D]

```
travel  = ceil(tripLegs × pathCost(source → farthest destination) / PLAYER_MP)       # 0 at the source
timeout = def.timeout.travelFactor × travel + def.timeout.base
  clear, haul: the one destination is the anchor, one leg
  fetch:       the destinations are the pickups, two legs (out and back)
```
`pathCost` is the warrior's own movement cost at the time, enemies ignored, over hexes the
warrior can walk. A source and anchor with no walking route between them (water or
mountains crossed only by a skill) are not paired by identify. [P]

Built: `questTimeout(gctx, quest, source)` in `quests.js`, and `questCtx.pathCosts(from)`
in index.js (one `bfsHexes` search over the whole map with `playerMoveCost`: a map of hex
key to path cost, 0 at the source, no entry where there is no route, in which case
`questTimeout` throws); the destinations and the legs are the template's `destinations(offer)` and `tripLegs`. The Clear and Haul templates' identify take their settlements from
`settlementsInReach` in `quests.js`, which leaves out one with no route from the source
(the source itself always has one), with one search per identify.
`Quests.accept` calls `questTimeout`.

### Checking the goal [D]

```
advance():    if active: the template records what the warrior has just done (a fetch pickup taken, or a
              stranded party found with enemies still near)
checkQuest(): if active and goalMet(active): complete
both called, in that order, after every player action and on turn advance, before the timeout check
```
Built: `Quests.advance()` returns the template's log lines (`[{ key, vars }]`, none with no quest or for a clear or haul quest), and
`Quests.checkQuest()` returns what `complete()` paid, or null. In index.js
`QuestViews.checkGoal()` calls both, writes the lines of what was taken and the completed log line, and returns whether the quest changed, on which `playerAct` redraws; every player action (move,
attack, skill) goes through `playerAct(action)`, which checks the goal once the action is
done, and `advanceTurn` calls `expireSlots`, `QuestViews.checkGoal`, then `QuestViews.checkTimeout`.
`QuestViews.checkGoal()` reads the renown level before the check, so the reward dialog can tell a rise.

### Complete [D]

```
L = active.rewardLevel
gold   += round(rewardGold(L) × def.goldFactor)
renown += rewardRenown(L)
sp     += rewardSP(L)
if active.magicItem: one magic item to the inventory        # which item is rolled here
active = null
reward dialog: what was gained, the new renown, and the new renown level if it rose
```
Rewards are paid where the goal is met. The settlement reward still fires for restoring
terrain or killing a monster near a settlement, so a Cleanse, Relieve or Cull can pay
twice; that is intended. Quest gold counts toward the score's gold. [P]

Built: `Quests.complete()` pays and returns
`{ quest, gold, renown, sp, item }` (`item` null unless the quest carries a magic item, which
`MagicItems.roll()` makes here). `questRewards(offer)` (`{ gold, renown, sp, magicItem }`) is
what it pays and what an offer card shows. `QuestViews.checkGoal()` in quest_views.js owes the reward dialog
(`QuestViews.rewardNotice(reward, levelBefore)`; §7 Events).

### Abandon and timeout [D]

```
Abandon (journal button, confirmed once), or turn ≥ active.timeoutTurn on turn advance:
  renown = max(RENOWN_FLOOR, renown − rewardRenown(active.level))
  active = null
  timeout only: the lapse dialog, saying the quest lapsed and what it cost
```
Whatever setup put on the map stays. Abandoning costs no MP. [P]

Built: `Quests.abandon()` (throws with no
active quest) and `Quests.checkTimeout()` (null unless the time has come) return
`{ quest, renownLost }`, the points actually lost, which the floor may make fewer than
`questAbandonCost(offer)`, the cost an offer card shows. `QuestViews.abandon()` and
`QuestViews.checkTimeout()` in quest_views.js call them and write the abandoned and lapsed log lines; `QuestViews.checkTimeout()` also owes the lapse dialog
(`QuestViews.lapseNotice(lapse)`; §7 Events), and a confirmed abandon owes none. The journal's
Abandon button opens the confirm (`QuestViews.confirmAbandon`: Keep it / Abandon), whose Abandon calls `QuestViews.abandon()`.

### Curves [T]

Built: `QUEST_CURVES` in `quests.js`. Unlimited reach is `Infinity`; the top wildlife tier
is `NUM_CREATURE_TIERS − 1`.

```
n = level + 1
reach(level)        = LOW_REACH at levels 0 and 1; level × POI_SPAN from 2; unlimited from MAP_REACH_LEVEL
threatBudget(level) = round(THREAT_BASE × THREAT_GROWTH ^ level)
peakTier(level)     = min(top wildlife tier, level + 1)
cleanseHexes(level) = CLEANSE_HEX_BASE + level
rewardGold(L)       = round(GOLD_BASE × n ^ GOLD_POWER)
rewardRenown(L)     = n ^ 2
rewardSP(L)         = round(sqrt(n))
rewardItemChance(L) = ITEM_CHANCE_PER_LEVEL × n
RENOWN_FOR_LEVEL(R) = QUESTS_PER_LEVEL × Σ rewardRenown(k) for k < R
```
The reward curves take a reward level, which may pass QUEST_LEVEL_MAX.

### Changes to the main game [D]

Built (the skill point rules; the main `ONTOLOGY.md` states them too, and `node test/skillpoints.js` checks the first two):

- `Player.gainSP` adds without a ceiling. MAX_SP is the limit on points applied to skills: `freeSP()` = min(sp, MAX_SP) − `appliedSP()`, the SP cost of the active skills.
- The player carries no limit of its own: `sp` is the only skill point field, saved as it is, and MAX_SP is read directly.
- `grantConsolation` always gives +1 SP.
- Skill gem drop chance (`GameEngine.skillGemDropChance`): t = sp / GEM_SP_SPAN, and no drop once sp ≥ GEM_SP_SPAN.
- The Character panel and the Train dialog show points applied out of MAX_SP, and points owned; Train also shows free SP.

Built (the shared routines quest setup calls, described under the Clear template; chaos shattering and the ruin search behave as they did):

- `GameWorld.canShatter(hex)` / `shatterHex(hex)` in world.js, called by `ChaosAI.tryTerrainShatter`.
- `EnemyManager.freeHexesAround(world, q, r, radius, playerPos)` / `spawnToThreat(pickType, hexes, budget)` in enemies.js, called by `GameEngine.spawnRuinCreatures`.

Built (POI ids, which slots, anchors and sources are keyed on; the main `ONTOLOGY.md` states them too, and `node test/quests.js` checks them):

- `GameWorld.nextPoiId` starts at 0 and gives each POI its id as it is created; every POI, at generation or in play (scrolls, garrisons), is made by `GameWorld.addPoi(hex, type, fields)`. Removing a POI frees no id.
- `GameWorld.poiById(id)` finds a POI by its `id` field and throws on an id no POI has. An id is not a position in `world.pois`.
- `nextPoiId` is saved with the world.

Built (the quest state): `quests` joins the game state and the save record, `initGame` deals
the slots, `advanceTurn` expires them, and the main `ONTOLOGY.md` points to this file
(GameState, Save record).

Built (the offer panel): the haven and village dialogs have a Quests button, between their other services and Leave, which opens the offer panel.

Built (the journal and the marker): a fourth side panel, `quest-panel` (HUD button and key J), joins `SIDE_PANELS`
and the panels `refreshOpenPanels` redraws; `drawScene` and `renderWorldMap` draw the quest marker under the tokens.

---

## §5 Agents

None. Quests add no actor: enemies a quest spawns are ordinary enemies under the ordinary
AI, with their spawn hex as home.

---

## §6 Numbers [T]

Star Warrior's first guesses, kept where Warrior's scales match (map size, POI spacing,
sight, MP, tier attacks, the price of the best mundane weapon). Playtest, then halve or
double. Every constant here is defined in `quests.js`; only those the built
rules read are used so far.

| Name | Value | Unit | Notes |
|---|---|---|---|
| QUEST_LEVEL_MAX | 10 | level | Lowest is 0. |
| RENOWN_FLOOR | −1 | points | Reads as renown level −1. |
| SLOTS_BY_POI | haven 3, village 2 | slots | |
| SLOT_RANDOM_CHANCE | 0.17 | | A rolled slot is 'random', else 'none'. About 37% of slot time holds an offer (modeled, unmeasured). |
| OFFER_TURNS / RANDOM_TURNS / NONE_TURNS | 45-75 / 45-75 / 15-25 | turns | Ranges, so slots drift apart. |
| WORDING_RANGE | 1000 | | Wrapped to the brief's 20 variants. |
| WINDFALL_BOOSTS | +0 62%, +1 20%, +2 10%, +3 5%, +4 2%, +5 1% | | A weighted table; the weights are percentages. |
| LOW_REACH | 10 | hexes | Reach at levels 0 and 1. [D] |
| POI_SPAN | 11 | hexes | POI_MIN_DIST + 1; reach per level from level 2. |
| MAP_REACH_LEVEL | 9 | level | From here reach is unlimited. |
| CLEANSE_RADIUS / RELIEVE_RADIUS / CULL_RADIUS | 3 / 3 / 5 | hexes | Cleanse's matches SHATTER_RADIUS and SETTLEMENT_REWARD_RADIUS. |
| CLEANSE_HEX_BASE | 4 | hexes | |
| CLEANSE_CHAOS_SHARE | 0.5 | of the threat budget | |
| THREAT_BASE / THREAT_GROWTH | 6 / 1.4 | Σattack / per level | A ruin's guard is level × RUIN_MIGHT_PER_LEVEL. |
| GOLD_BASE / GOLD_POWER | 10 / 1.5 | gold | |
| ITEM_CHANCE_PER_LEVEL | 0.04 | per n | |
| QUESTS_PER_LEVEL | 3 | quests | Sets RENOWN_FOR_LEVEL. |
| TIMEOUT_TRAVEL_FACTOR / TIMEOUT_BASE | 10 / 50 | × travel / turns | |
| TIGHT_TRAVEL_FACTOR / TIGHT_BASE | 2 / 5 | × travel / turns | Courier. |
| TIGHT_GOLD_FACTOR | 1.5 | × gold | Courier. [P] |
| FETCH_MIN_REACH_SHARE | 0.5 | of the reach | A pickup lies from this share of the reach out to the reach. |
| FETCH_GUARD_SHARES | 0, 0.5, 1 | of the threat budget | One drawn uniformly per offer; never shown. |
| FETCH_GUARD_RADIUS | 2 | hexes | Around a pickup, where its guard is spawned. |
| RESCUE_GUARD_SHARES | 0.5, 1 | of the threat budget | A Rescue's guard: one drawn uniformly per offer, never none, never shown. |
| RESCUE_RADIUS | 2 | hexes | Around a stranded party: it comes only when no enemy stands this near. |
| GATHER_BASE | 2 | pickups | A level 0 Gather's count. |
| GATHER_LEVELS_PER_ITEM | 2 | quest levels | One more pickup per this many levels: 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7 over levels 0 to 10. |
| GEM_SP_SPAN | 100 | SP | SP owned at which skill gems stop dropping. Built; game_engine.js. |

The curves worked out:

| Level | Reach | Threat budget | Peak tier | Cleanse hexes | Renown to reach this level | Gold | Renown | Skill points | Magic item chance |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 10 | 6 | 1 | 4 | 0 | 10 | 1 | 1 | 4% |
| 1 | 10 | 8 | 2 | 5 | 3 | 28 | 4 | 1 | 8% |
| 2 | 22 | 12 | 3 | 6 | 15 | 52 | 9 | 2 | 12% |
| 3 | 33 | 16 | 4 | 7 | 42 | 80 | 16 | 2 | 16% |
| 4 | 44 | 23 | 5 | 8 | 90 | 112 | 25 | 2 | 20% |
| 5 | 55 | 32 | 6 | 9 | 165 | 147 | 36 | 2 | 24% |
| 6 | 66 | 45 | 7 | 10 | 273 | 185 | 49 | 3 | 28% |
| 7 | 77 | 63 | 8 | 11 | 420 | 226 | 64 | 3 | 32% |
| 8 | 88 | 89 | 9 | 12 | 612 | 270 | 81 | 3 | 36% |
| 9 | map | 124 | 10 | 13 | 855 | 316 | 100 | 3 | 40% |
| 10 | map | 174 | 11 | 14 | 1155 | 365 | 121 | 3 | 44% |

---

## §7 Commands and events

### Commands

| Command (trigger) | Legal when | Effect |
|---|---|---|
| openQuests (Quests button in a haven or village dialog) | at that settlement | Works out 'random' slots; shows the offers. Done closes the panel. Built |
| acceptOffer (Accept on an offer card) | at its source, no active quest, level not above the warrior's | See Accept. Otherwise disabled, with the reason on the card. Accepted: the panel closes and a log line says so. Withdrawn: the panel stays, says so and draws its list again. Built |
| questJournal (J, HUD button) | for the key: not in a dialog, the game not over, the world map not shown (as for C, S and I) | Opens the fourth slide-in panel. Built |
| abandonQuest (Abandon in the journal, then confirm) | a quest is active, player turn (`isPlayerTurn()`) | See Abandon. The button is disabled otherwise; the confirm offers Keep it and Abandon, and neither costs MP. Built |

### What an offer card shows

Name and level; the brief, with the anchor settlement named; distance and direction to the
anchor ("At this haven", or the straight hex distance and one of eight compass points), or for a fetch quest to its farthest pickup, a Gather's after the count of its pickups ("3 marked places, the farthest 7 hexes north-east");
the timeout in turns; the rewards at the reward level, ending "and a magic item" when the
offer carries one; the renown an abandon would cost; "tight" beside a Courier's name; on a
locked offer, the renown level it needs. Never the slot's expiration, never the item's
odds, never a windfall mark. The card and `complete()` read the same reward function.

Built: `QuestViews.cardHtml(poi, offer, index)` in quest_views.js. The brief is `sayVariant(def.briefKey, offer.wording, { anchor })`
(text.js: the variant the caller names, the index wrapped to the entry's variant count), so a card reads the same each
time it is drawn; its anchor is "this haven" or "the village to the north-east" (`settlementWhereText`, with
`compassDirection` from the pixel angle between the two hexes). The distance line is `questWhereText(poi, hex, anchorPoi)` for the farthest, by straight distance, of the template's `destinations(offer)`: the settlement's own line when that hex is the anchor, else `hexAwayText` ("7 hexes north-east"). Where the def has a `countKey` (Gather), that line opens with `say(def.countKey, { n })`, n being how many destinations the offer has. A Fetch, a Gather or a Rescue never shows its guard. The timeout is `questTimeout` from the source, worked out when the card is drawn (before setup; accept measures again after setup, and that is the figure the quest keeps and the accepted log line gives), the rewards
`questRewards`, the abandon cost `questAbandonCost`. Accept is disabled when `whyNotAccept` gives a reason, and the card
shows every reason that holds: a locked offer names the level it needs even while a quest is active. [P]

### What the journal shows

With a quest: name, level and source; the goal with a live count (shattered hexes left,
enemies left, pickups left and then "return to" the giver; a Rescue: "clear the way" with the enemies near the party, then "lead them home to" the giver) or "deliver to" and the settlement; distance and direction from the warrior
(a fetch quest: to the nearest pickup not yet taken, then to the giver; standing on a marked hex that is not the settlement, which is a Rescue's party with enemies still near, the line reads "You stand at the marked place", `quest_card_at_mark` from `questWhereText`, not "0 hexes");
turns left; the rewards waiting; Abandon with its cost. Always: renown points, renown
level and the points the next level needs. With no quest it says so.

Built: `QuestViews.updatePanel()` in quest_views.js (`QuestViews.activeQuestHtml(quest)` and `renownHtml()`). The source and the anchor are
named from where the warrior stands ("From the haven to the north", `settlementWhereText`); the goal line is the template's
`goalKey(quest)` filled with the anchor's name and the template's `goalFacts`; the distance line is `questWhereText` to the nearest of the template's `markHexes(quest)`; turns left is `timeoutTurn − turn`; the rewards
and the abandon cost are the offer card's lines (`questRewardsText`, `questAbandonCost`). The next level's line comes
from `Quests.renownNextLevel()` (`{ level, points }`): at −1 it counts to level 0, and at the top level it is null and
the line is left out. [P] The panel is redrawn with the others, so the count, the distance and the turns are live.
The Abandon button is disabled unless `isPlayerTurn()`. The cost beside it and in the confirm is `questAbandonCost`, the
level's full cost; the abandoned log line gives the points actually lost, which the floor may make fewer. [P]

### Events

| Event | Shown |
|---|---|
| Quest marker | A ring on the map and the world map while the quest is active, drawn from quest data: one on each hex of the template's `markHexes(quest)`, which is the anchor for a clear or haul quest and, for a fetch quest, every pickup not yet taken and then the giver. A Cleanse, Relieve or Cull gets, in place of the ring, a circle that takes in every hex within its radius of the anchor (`QuestViews.drawMarks`, from the template's `rangeHexes`; a haul quest's is 0, so it keeps the ring), and so does a Rescue around its party, out to RESCUE_RADIUS, until the party is taken and the ring is on the giver. While the party waits, the map (not the world map) also draws a figure on its hex, two small people in the marker's colour (`drawQuestFigure`, on each hex of the template's `figureHexes(quest)`, under the tokens), only where the hex is visible or revealed. Built: `drawQuestMarker` in index.js (two concentric rings; its colour and sizes are the `QUEST_MARKER_` drawing constants beside it), called by `drawScene` and `renderWorldMap` whenever `quests.active` is set, under the tokens, whether the hex has been seen or not. It is drawn from the active quest alone, so it goes when the quest completes, is abandoned or lapses |
| Reward dialog | On completion: the gains, the renown, a level rise if any. Built: `QuestViews.rewardNotice(reward, levelBefore)` in quest_views.js: the quest's name and level, the gold, renown and SP paid, the magic item by name if one came, the renown points and level now, and a line for the new level when it is above the level before the goal check |
| Lapse dialog | When the timeout passes: a line of prose (20 variants), the quest and the renown lost. Built: `QuestViews.lapseNotice(lapse)` in quest_views.js: `quest_lapse_prose`, then the quest's name and level and the points actually lost |
| Withdrawn offer | A line in the offer panel, and a log line. Built |
| Log lines | Accepted, completed, abandoned, lapsed, withdrawn; a fetch pickup taken (`log_quest_fetch_taken`, `log_quest_gather_taken`, `log_quest_rescue_taken`); a stranded party that will not come yet (`log_quest_rescue_blocked`, at most once a turn). Built (the `log_quest_` entries of `text.js`, written by index.js) |

The reward and lapse dialogs are owed to the player: each opens as soon as it is the
player phase with no dialog up, and comes back if another dialog opens over it. They are
not saved. An abandon the player confirmed owes none. [P]

Built: quest_views.js keeps `QuestViews.notices` (`{ title, body }`, oldest first) and `QuestViews.shownNotice`, the one on
display. `QuestViews.owe(notice)` adds one and tries to show it; `QuestViews.showNotice()` opens the oldest through
`showDialog` with an OK button when `isPlayerTurn()` and no dialog is up (`dialogIsOpen()`). It is tried at once
when a notice is owed (after a player action), in `closeDialog()` (a delivery lands on the settlement's own menu, so
its reward shows when that menu closes) and in `gameLoop` as each player phase starts (one owed from turn advance).
`showDialog` clears `QuestViews.shownNotice`, so a dialog opened over a notice leaves it owed; `closeDialog()` drops
the notice that was on display, then shows the next. `initGame` and `loadGame` empty the list
(`QuestViews.clearNotices()`). No notice is owed when the game is saved, at the end of the player turn: the turn cannot end with a dialog up, and
a notice waits only behind a dialog. One owed from the turn advance comes after that save, so a reloaded game, which
resumes before that advance, completes or lapses the quest again and owes the notice again.

Every player-facing line is a `TEXT` entry: briefs and the lapse prose are flavor with 20
variants, labels and log lines carry one.

---

## §8 Checks

Warrior has no CRITERIA.md; its checks are the Node scripts in `test/`. Tests are optional
for this project. `test/quests.js` covers this list, the POI id rules, the timeout and a settlement's slots resolved into offers:
slot dealing, rolling and expiry; offerLevels and which can be accepted;
renownLevel against the thresholds and the floor; the curve table above; the windfall
distribution; the save round trip; identify, setup and goalMet of each quest against a
generated world, the map unchanged by identify; the accept rules; completion paying the
reward level's row; abandon and timeout costing the real level's renown, never past the
floor; `renownNextLevel` at the floor, mid-scale and the top; the Fetch template: a pickup hex drawn only where it may lie (the band, no POI, no prize, a walk from the giver), the guard shares, `identifyAt` on a pickup hex that is no longer usable, setup's guard around each pickup to its share of the budget and never on a settlement hex, the pickups taken by `advance` (and held back by a def's clear radius), the goal back at the giver, the goal lines, marked hexes and timeout, and a level 0 Fetch from a haven's offer through accept, the save, the walk out and back, to its pay; Gather: `gatherCount` at every level (2 at level 0, 7 at level 10), that many distinct pickups drawn in the band, nothing offered with fewer usable hexes than the count, a level 10 Gather's seven pickups taken out of order with the goal unmet at the giver until the last, and a level 0 Gather from a haven's offer through accept, a half-done save, both orders, to its pay; Rescue: its guard shares (never 0) and one pickup in the band, setup never putting a guard on the party's hex, the party not taken with an enemy at RESCUE_RADIUS and taken with it a hex further, the blocked line once a turn, the count, ring and figure while the party waits and gone once taken, and a level 0 Rescue from a haven's offer through accept, the save, the guard killed, to its pay at the giver. `test/text.js` sweeps `quests.js` with the other game files, so the text keys `QUEST_DEFS` holds must exist and the `quest_` entries must be reachable;
it also checks `sayVariant` (the variant asked for, the index wrapped, the same fail-fast as `say`), that each brief has 20 distinct variants
none of which opens a sentence with the anchor, and the offer card's anchor, "At this haven", reward and locked lines, the journal's source, turns-left, next-level, goal (a Fetch's and a Gather's two goal lines and taken log line among them, a Rescue's goal, taken and blocked lines and the at-the-mark line, and a Gather's card count; no Gather brief names a number) and abandon-confirm lines, and the reward and lapse dialogs' lines (the lapse prose's 20 distinct variants). The screen code of the offer panel, the journal, the marker, the figure and the quest notices (index.js) has no check.

---

## Open questions

None open. Whether questing counts toward the score is an idea in the tracker, to be taken up separately.
