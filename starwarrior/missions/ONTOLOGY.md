# ONTOLOGY.md — Star Warrior missions

This is the implementation reference for the mission system's first version. It follows the
main `ONTOLOGY.md` one directory up and uses its tags: **[D]** decided by the designer,
**[P]** proposed by Claude pending review, **[T]** tunable number (value only in the Numbers
table).

The first version is built: `missions/missions.js` holds the rules (the Missions class and
its save record, the slots, the levels and curves, the windfall draw, the Clear and Haul
templates with their five missions, the timeout and the lifecycle), and `index.js` the
screen (the offer panel behind the Missions button of a starbase or outpost, the mission
panel with its Abandon button, the anchor marker, the reward and lapse dialogs). Headings
and rules marked "(built)" are in the code, and the code wins where the two disagree. What
is not built is marked so: the list under "Not in the first version" and one check under
"Checks".

`MISSIONS.md` beside this file is the design discussion: every mission type considered,
the reasoning, and what comes after the first version. Where the two differ, this file is
the one to build from.

---

## §0 Purpose [D]

Missions give the ship jobs to take from the places it visits. A mission sends it somewhere
for a reason, pays on completion, and builds a sector-wide reputation that opens harder and
better-paid work.

*Serves:* "Windfall" (a boosted reward on a simple job), "Living map" (bases are never
spent; their offers turn over), "Defiance against entropy" (Clean, Relieve), G-4.

### In the first version [D] (built)

- Two templates, five missions: **Clear** (Clean, Relieve, Cull) and **Haul** (Deliver, Courier).
- Standing offers at starbases and outposts, read only while docked.
- One active mission at a time.
- Reputation, as points and a level, on the same scale as mission level.
- Rewards paid on the spot, shown in a dialog: credits, reputation, skill points, sometimes a xenotech item. Windfall boosts.
- An offer panel and an active mission side panel, a marker on the anchor hex, and a lapse dialog.
- Skill points with no ceiling on what is owned (a change to the main game, listed in §5; built).

### Not in the first version [D] (unbuilt)

Hermitage offers, derelict-log missions, Star Central hails and mandatory missions, the Hunt
and Explore templates, the opposed and constrained modifiers, Seal, Defend, re-opening a
rift, reading offers away from the source. They are described in `MISSIONS.md` and the tracker.

---

## §1 Entities

### Missions (persistent class; `missions/missions.js`) (built)

| Field | Type | Notes |
|---|---|---|
| reputation | int | Points. Starts at 0; never below REPUTATION_FLOOR. |
| slots | Map<poi id, Slot[]> | One entry per starbase and outpost; length from SLOTS_BY_POI. |
| active | Mission \| null | The one accepted mission. |

`toJSON()` / static `fromJSON(data, missionCtx)`; the save record carries `missions` as
`{ reputation, slots, active }`, with `slots` written as a list of `[poi id, Slot[]]` pairs.
Reputation changes only through `addReputation(points)`, which holds it at REPUTATION_FLOOR.
`slotsAt(poi)` returns a base's slots.

### Slot (built)

| Field | Type | Notes |
|---|---|---|
| state | 'none' \| 'random' \| 'offer' | The two placeholders and a concrete offer. |
| expiresTurn | int | Never shown to the player. |
| offer | Offer \| absent | Present only in state 'offer'. |

### Offer (built)

| Field | Type | Notes |
|---|---|---|
| missionId | id in MISSION_DEFS | clean, relieve, cull, deliver, courier. |
| level | 0..MISSION_LEVEL_MAX | Sets reach, difficulty and the abandon cost. |
| rewardLevel | int ≥ level | level + windfall boost; may pass MISSION_LEVEL_MAX. |
| wording | int 0..WORDING_RANGE-1 | Which variant of the brief the offer reads as; drawn once when the offer is worked out. |
| xenotech | bool | Whether a xenotech item comes with the rewards; rolled once when the offer is worked out, at the reward level's chance. |
| anchor | {q, r} | The point the goal is measured from, or the dropoff. |
| anchorPoiId | poi id | The base at the anchor (every first-version mission is anchored on one). |
| needsSetup | bool | False when identify found a target already on the map. |

### Mission (the active mission) (built)

An Offer (its wording and xenotech kept) plus (needsSetup as accept found it):

| Field | Type | Notes |
|---|---|---|
| sourcePoiId | poi id | Where it was accepted. |
| timeoutTurn | int | |

No `progress` is needed yet: all five goals are conditions on the world or on where the ship is.

### MissionDef (template data, `MISSION_DEFS`) (built)

| Field | Notes |
|---|---|
| id | |
| goalKey | Text key of the mission panel's goal line. It takes `{base}`, the anchor base named as in the brief, and whatever the template's `goalFacts` gives (Clear: `{n}`, how many are left; Haul: nothing). Courier shares Deliver's. |
| nameKey, briefKey | Text keys in `text.js`. Both built. The brief takes `{anchor}`, the anchor base named ("this starbase", "the outpost to the north-east"); each has 20 variants, shared by starbase and outpost offers. |
| template | 'clear' \| 'haul'. Dispatches identify, setup and goal. |
| sources | POI types that may offer it. |
| params | Clear: `filter` (an entry of `CLEAR_FILTERS`: `shattered`, `enemies`, `peakFauna`), `radius`, `anchors` (the POI types it may be anchored on). Haul: none. |
| timeout | `{ travelFactor, base }`: the timeout is travelFactor × travel + base. The normal pair (`NORMAL_TIMEOUT`: TIMEOUT_TRAVEL_FACTOR, TIMEOUT_BASE) for all but Courier, which has the tight pair (`TIGHT_TIMEOUT`: TIGHT_TRAVEL_FACTOR, TIGHT_BASE). |
| creditsFactor | Multiplies the reward credits. 1 for all but Courier (TIGHT_CREDITS_FACTOR). |
| tagKey | Text key of the tag beside the name on the card and the mission panel, or null for none. `'mission_card_tight'` for Courier, null for the rest. |

### Derived

- `reputationLevel()` = −1 if reputation < 0, else the largest R in 0..MISSION_LEVEL_MAX with REPUTATION_FOR_LEVEL(R) ≤ reputation. (built)
- `isDocked(poi)` = the ship is on the POI's hex. (built)

---

## §2 Invariants

- At most one active mission. [D] (built)
- `reputation ≥ REPUTATION_FLOOR`. [D] (built)
- Every starbase has SLOTS_BY_POI.starbase slots and every outpost SLOTS_BY_POI.outpost, from new game on. [D] (built)
- An offer's level is within 1 of the reputation level at the moment it was worked out, clamped to 0..MISSION_LEVEL_MAX. [D] (built)
- Working out an offer changes nothing on the map. Setup runs only on accept. [D] (built)
- A mission owns nothing on the map. Abandoning or timing out removes the mission and its markers and nothing else. [D] (built; the marker is drawn from the active mission, so it goes with it)
- A slot in state 'offer' never changes its offer; it only expires, is accepted or is withdrawn on accept. [D] (built)
- Starbase and outpost hexes are never shattered and never damaged by a mission. [D] (built: `GameWorld.canShatter` refuses a base hex, and no mission rule touches a base)

---

## §3 Domain structure

### Levels [D] (built)

Mission level and reputation level are one scale, 0 to MISSION_LEVEL_MAX. Reputation level
can also read −1, for a ship in disgrace. A ship is offered missions at its reputation
level and one either side:

```
offerLevels(R) = {R − 1, R, R + 1} clamped to 0..MISSION_LEVEL_MAX, duplicates dropped
  R = −1 → {0}        R = 0 → {0, 1}        R = 10 → {9, 10}
```

An offer can be accepted when its level ≤ max(0, R), R being the reputation level at the
moment of accepting. So the level above is shown but locked, as a reason to raise
reputation, and a ship at −1 can still take level 0 missions and work its way back. A
locked offer that is still in its slot when reputation rises becomes acceptable. [D]

In code: `offerLevels(R)` (ascending) and `offerAcceptable(level, R)`; `Missions.offerLevels()`
and `Missions.canAccept(level)` apply them at the ship's current reputation level.

### Mission catalogue [D] (built)

| Mission | Template | Offered by | Anchor | Filter and radius |
|---|---|---|---|---|
| Clean | clear | starbase, outpost | a base in reach | shattered hexes within CLEAN_RADIUS |
| Relieve | clear | starbase, outpost | a base in reach | any enemy within RELIEVE_RADIUS |
| Cull | clear | outpost | an outpost in reach | fauna of tier ≥ peak tier within CULL_RADIUS |
| Deliver | haul | starbase, outpost | another base in reach | (dropoff) |
| Courier | haul, tight | starbase, outpost | another base in reach | (dropoff) |

"A base in reach" is a starbase or outpost within `reach(level)` hexes of the source, the
source itself included for the clear missions and excluded for the haul missions. Reach at
levels 0 and 1 is less than POI_MIN_DIST, so low-level clear missions are about the source
base itself and haul missions are not offered until level 2. [P]

### Slot lifecycle [D] (built)

```
none   ──expires──▶ roll
random ──expires──▶ roll
random ──panel opened at its source──▶ offer, or none if nothing can be offered
offer  ──expires──▶ roll
offer  ──accepted──▶ roll
offer  ──withdrawn on accept (no target left, no room for one)──▶ roll
roll: state = chance(SLOT_RANDOM_CHANCE) ? random : none; new expiresTurn
```

### Mission lifecycle [D] (built)

```
offer ──accept (docked, no active mission)──▶ active
active ──goal met──▶ completed (rewards, the reward dialog)
active ──Abandon confirmed──▶ abandoned (reputation loss)
active ──turn ≥ timeoutTurn──▶ abandoned (the same, with the lapse dialog)
```

---

## §4 Rules

### New game [D] (built)

```
reputation = 0; active = null
each starbase and outpost: SLOTS_BY_POI[type] slots, each rolled      # new Missions(missionCtx); dealSlots()
```

### Rolling and expiring slots [D] (built)

```
roll(slot):
  if chance(SLOT_RANDOM_CHANCE): state = random; expiresTurn = turn + rand(RANDOM_TURNS)
  else:                          state = none;   expiresTurn = turn + rand(NONE_TURNS)
  offer removed

on turn advance: each slot with expiresTurn ≤ turn: roll(slot)      # expireSlots(), after turn++
```
`rand` of a range is a whole number of turns, both ends included.

### Opening the offer panel [D] (built)

```
legal: docked at a starbase or outpost
each of its slots in state random:
  offer = workOutOffer(poi)
  if offer: state = offer; slot.offer = offer; expiresTurn = turn + rand(OFFER_TURNS)
  else:     state = none;  expiresTurn = turn + rand(NONE_TURNS)
show every slot in state offer; none → "nothing on offer"
```
In code: `showMissionsDialog(poi, notice)` (index.js) draws the panel from
`Missions.offersAt(poi)`, which resolves the base's 'random' slots and returns its slots
in state 'offer'; it throws when the ship is not docked there. Opening the panel, Done and
Accept cost no MP. [P] A slot becomes an offer or
'none' through `enterSlotState`, which gives it that state's expiry (`SLOT_TURNS`).

### Working out an offer [D] (built)

```
workOutOffer(poi):
  R = reputationLevel()
  level = uniform draw from offerLevels(R)
  for each mission in shuffle(defs whose sources include poi.type):
    found = identify(def, poi, level)      # see templates; changes nothing
    if found and no standing offer here has this mission on found's anchor:
      rewardLevel = level + windfallBoost()
      wording = rand(0 .. WORDING_RANGE - 1)
      xenotech = chance(rewardXenotechChance(rewardLevel))
      return { missionId, level, rewardLevel, wording, xenotech, anchor, anchorPoiId, needsSetup }
  return nothing
```
Two offers at one base may not share a mission and an anchor. [P] A mission whose
identify lands on an anchor a standing offer of the same mission already has is passed
over for the next mission in the shuffle; it is not identified again for another anchor.

### Windfall [D] (built)

```
windfallBoost(): one weighted draw from WINDFALL_BOOSTS
  +1: 20%   +2: 10%   +3: 5%   +4: 2%   +5: 1%   +0: 62%
```
Only the rewards use rewardLevel. Reach, difficulty, timeout and the abandon cost use level.
The player is never told an offer is boosted; the amounts shown are the boosted ones.

### Clear template [D] (built)

```
matches(def, anchor) = the things within def.radius of the anchor that pass def.filter
  clean:   hexes whose terrain is a shattered one
  relieve: enemies
  cull:    fauna whose tier ≥ peakTier(level)

identify(def, poi, level):
  bases = starbases and outposts within reach(level) of poi, poi included, of a type def allows as anchor
  any base with matches present → that base (random among them), needsSetup false
  else any base where setup has room → that base (random), needsSetup true
  else nothing

setup, clean:
  shatter cleanHexes(level) hexes within CLEAN_RADIUS of the anchor, drawn from hexes that can shatter
    (through the game's own shatter routine, so shatteredCount and distressed hexes stay right)
  spawn chaos from CHAOS_SPAWN_POOL on free hexes within CLEAN_RADIUS
    until Σattack ≥ threatBudget(level) × CLEAN_CHAOS_SHARE, at least one
setup, relieve / cull:
  spawn fauna around peakTier(level) (spawnTierWeights) on free hexes within the radius
    until Σattack ≥ threatBudget(level), at least one
  cull spawns only tiers ≥ peakTier(level)

goalMet(mission): matches(def, anchor) is empty
```
"Setup has room" means at least one hex that can shatter (clean) or one free passable hex
(relieve, cull) within the radius. A free hex is passable, has no enemy on it and is not
under the ship; a base's own hex counts when the ship is elsewhere. Where the free hexes run
out before the budget is reached, setup stops there. Spawned enemies have their own hex as
home. Clean draws straight from CHAOS_SPAWN_POOL (WRAITH_CAP is not applied).

In code: `MISSION_TEMPLATES.clear` is `identify(ctx, def, poi, level)` → `{ anchor,
anchorPoiId, needsSetup }` or null, `identifyAt(ctx, def, base, level)` (the same answer for
one anchor base, which identify asks of every base in reach and accept asks again),
`setup(ctx, mission)`, `goalMet(ctx, mission)` and `goalFacts(ctx, mission)` (the live count
for the mission panel's goal line). Each
`CLEAR_FILTERS` entry gives the template `matches`, `hasRoom` and `setup` for one kind of
target. Shattering goes through `GameWorld.shatterHex` / `canShatter` (world.js), the routine
chaos enemies use; spawning goes through `spawnToThreat` / `freeHexesAround` (enemies.js), the
routine the derelict search uses.

The goal is live. It does not remember what setup made: later arrivals count against it,
and anything that empties the area completes it. That includes luring the enemies of a
Relieve or Cull out past the radius: a clever player may finish one without a shot. [D]

### Haul template [D] (built)

```
identify(def, poi, level):
  bases = starbases and outposts within reach(level) of poi, poi excluded
  none → nothing; else a random one, needsSetup false
setup: none (the cargo is implied by the active mission)
goalMet(mission): the ship is on the anchor hex
```
Its `identifyAt` always finds the dropoff: a base is never removed, so a haul offer is never
withdrawn.

### Accept [D] (built)

```
legal: docked at the offer's source; no active mission; the slot is in state offer;
       offer.level ≤ max(0, reputationLevel())
found = identify again for this mission, level and anchor
  target gone and setup has no room → withdraw the offer (slot rolled), say so, stop
  target gone, setup has room → needsSetup = true
if needsSetup: setup
active = offer + { sourcePoiId, timeoutTurn = turn + timeout(mission) }
roll(slot)
```
In code: `Missions.accept(poi, slot)` returns `{ accepted: true, mission }` or
`{ accepted: false, why }`, `why` being a text key (`why_mission_not_docked`,
`why_mission_active`, `why_mission_locked`, `why_mission_withdrawn`);
`whyNotAccept(poi, offer)` gives the first three without accepting, for a disabled card.
Identifying again goes through the template's `identifyAt(ctx, def, base, level)`, which
looks at the one anchor base. A target that has appeared since the offer was worked out
clears needsSetup. A withdrawn offer is also a log line. The legality checks come first, so
a locked offer is never withdrawn by trying it. Setup runs before the timeout is measured.
A slot that is not one of the base's, or not in state 'offer', is the caller's mistake and
throws.

### Timeout [D] (built)

```
travel = ceil(pathCost(source → anchor) / PLAYER_MP)        # movement cost of the best route; 0 at the source
timeout = def.timeout.travelFactor × travel + def.timeout.base   # the normal pair, or Courier's tight pair
```

`missionTimeout(ctx, mission, source)` returns the turns; accept calls it. `pathCost` is the
ship's own movement cost at the time (terrain, the flat cost of a base hex, its equipment),
enemies ignored. It throws when no route joins the two hexes. [P]

### Checking the goal [D] (built)

```
checkMission(): if active and goalMet(active): complete
called after every player action (move, shot, skill) and on turn advance, before the timeout check
```

### Complete [D] (built)

```
L = active.rewardLevel
credits    += rewardCredits(L) × def.creditsFactor                # 1, or Courier's TIGHT_CREDITS_FACTOR
reputation += rewardReputation(L)
sp         += rewardSP(L)
if active.xenotech: one xenotech item to the inventory                # rolled with the offer; which item is rolled here
active = null; markers removed
reward dialog: what was gained, the new reputation, and the new reputation level if it rose
```
Rewards are paid where the goal is met; there is no trip back to the source. The game's
own settlement reward still fires for restoring terrain or killing a monster near a base,
so a Clean, Relieve or Cull near a base can pay twice. That is intended.
In code: `Missions.complete()` returns `{ mission, credits, reputation, sp, item }` for
the reward dialog to show. The scaled credits are rounded to a whole number, and mission credits
count toward the score's credits collected. The item is any xenotech item
(`rollXenotechItem()`), announced by the game's own found-item log line.

### Abandon and timeout [D] (built)

```
abandon (button in the mission panel, confirmed once), or turn ≥ active.timeoutTurn:
  reputation = max(REPUTATION_FLOOR, reputation − rewardReputation(active.level))
  active = null; markers removed
  timeout only: the lapse dialog, saying the mission lapsed and what it cost
```
Whatever setup put on the map stays, as an ordinary problem.
In code: `Missions.abandon()` and `Missions.checkTimeout()` return `{ mission,
reputationLost }`, the points actually lost (less than the cost where the floor holds);
both end in `forfeit`, and the log line gives the points actually lost. `abandon()` throws
with no active mission. The timeout is checked on turn advance only.

### Curves [T] (built)

The functions of `MISSION_CURVES`. The reward curves take a reward level, which may pass
MISSION_LEVEL_MAX; `reach` returns Infinity where it is unlimited.

```
n = level + 1
reach(level)          = BASE_VISION at levels 0 and 1; level × POI_SPAN from 2; unlimited from MAP_REACH_LEVEL
threatBudget(level)   = round(THREAT_BASE × THREAT_GROWTH ^ level)          # exponential
peakTier(level)       = min(NUM_CREATURE_TIERS − 1, level + 1)
cleanHexes(level)     = CLEAN_HEX_BASE + level
rewardCredits(L)      = round(CREDITS_BASE × n ^ CREDITS_POWER)             # polynomial
rewardReputation(L)   = n ^ 2
rewardSP(L)           = round(sqrt(n))
rewardXenotechChance(L) = XENOTECH_CHANCE_PER_LEVEL × n
REPUTATION_FOR_LEVEL(R) = MISSIONS_PER_LEVEL × Σ rewardReputation(k) for k < R
```

---

## §5 Changes to the main game

### Skill points without a ceiling [D] (built)

```
sp has no maximum. MAX_SP is the limit on points applied to skills.
appliedSP() = Σ skillSPCost(active)
freeSP() = min(sp, MAX_SP) − appliedSP()
datacoreDropChance(): t = min(1, sp / DATACORE_SP_SPAN); chance = DATACORE_DROP_PEAK_CHANCE × 4 × t × (1 − t)
grantConsolation(): always +1 SP
```
Datacores grow rarer toward DATACORE_SP_SPAN points and stop dropping there; the lower
chance early on is accepted. The Character panel and the Train dialog show points owned and
points applied out of MAX_SP; the HUD has no skill point readout. The player has no `maxSP`
field. The main `ONTOLOGY.md` carries these rules too (the skill model, the Train rule, the
datacore drop rule and its invariants).

### Wiring [P]

- `missions/missions.js` is a classic script listed in `index.html` after `enemies.js` and before `index.js`. It does not reach into `index.js` state: it receives a `missionCtx` built in `index.js`, like `actionCtx`. (built) `missionCtx` exposes the world, the enemy manager, the player and the turn as getters. The Clear template needs no more: shatter and hex lookups are on the world (`shatterHex`, `canShatter`, `getHex`, `isPassable`), spawn and the enemy list on the enemy manager, and `spawnToThreat` (enemies.js) takes the ctx as it is. For the timeout it also exposes `pathCost(from, to)`: the movement cost of the ship's best route between two hexes, `undefined` when there is none. For the lifecycle it exposes `victory` and `logCombat`.
- Bases are named by POI id: the keys of `slots`, an offer's `anchorPoiId`, a mission's `sourcePoiId`. A POI id is unique for the life of a game and never reused (`GameWorld.addPoi`), and a starbase or outpost is never removed, so `GameWorld.poiById(id)` always finds the base (`missionAnchorPoi`, `missionSourcePoi`). (built)
- `MISSION_DEFS` (mission id → MissionDef) and `MISSION_TEMPLATES` (template name → `{ identify, identifyAt, setup, goalMet, goalFacts }`) hold both templates and the five missions. `missionTemplate(missionId)` returns a mission's template and throws on an unknown mission or template; everything that needs a mission's behaviour goes through it, never through a test on the mission id. (built)
- Starbase and outpost dialogs gain a Missions button. (built: it opens `showMissionsDialog(poi, notice)` in index.js)
- The mission panel is a fourth side panel in `index.html` (`mission-panel`, HUD button `btn-mission`, key J), filled by `updateMissionPanel` in index.js. (built)
- `checkMission()` is called from the end of player actions and from turn advance; slot expiry and the timeout check run on turn advance. (built: every player action in index.js runs through `playerAct(action)`, which checks the goal after it; `advanceTurn` calls `missions.expireSlots()`, `checkMission()` and `checkTimeout()`, in that order, right after the turn number rises; index.js reaches the last two through `checkMissionGoal()` and `checkMissionTimeout()`, which owe the reward and lapse dialogs for what they return)
- Every player-facing line is a `TEXT` entry. Mission briefs are flavor and carry 20 variants each; labels and log lines carry one. (built: the five briefs and the lapse dialog's line of prose, `mission_lapse_prose`, carry 20; the reward dialog has no prose) An offer card's brief is `sayVariant(briefKey, offer.wording, ...)` (index.js): the offer carries its own wording, an integer drawn once through Rando when the offer is worked out and saved with it, so a card reads the same each time the list is drawn and two successive offers of the same mission at the same base usually read differently. The accepted mission keeps the wording; the mission panel does not show the brief.

---

## §6 Numbers [T]

| Name | Value | Unit | Notes |
|---|---|---|---|
| MISSION_LEVEL_MAX | 10 | level | Lowest is 0. |
| REPUTATION_FLOOR | −1 | points | Reads as reputation level −1. |
| SLOTS_BY_POI | starbase 3, outpost 2 | slots | |
| SLOT_RANDOM_CHANCE | 0.5 | | A rolled slot is 'random', else 'none'. |
| OFFER_TURNS / RANDOM_TURNS / NONE_TURNS | 45-75 / 45-75 / 15-25 | turns | Ranges, so slots drift apart. |
| WORDING_RANGE | 1000 | | An offer's wording is drawn from 0 up to it, not included; `sayVariant` wraps it to the brief's 20 variants. [P] |
| WINDFALL_BOOSTS | +1 20%, +2 10%, +3 5%, +4 2%, +5 1% | | Else +0. |
| POI_SPAN | 11 | hexes | POI_MIN_DIST + 1. |
| MAP_REACH_LEVEL | 9 | level | From here reach is unlimited. |
| CLEAN_RADIUS / RELIEVE_RADIUS / CULL_RADIUS | 3 / 3 / 5 | hexes | Clean's matches SHATTER_RADIUS. |
| CLEAN_HEX_BASE | 4 | hexes | So 5 at level 1. |
| CLEAN_CHAOS_SHARE | 0.5 | of the threat budget | |
| THREAT_BASE / THREAT_GROWTH | 6 / 1.4 | Σattack / per level | A derelict's guard is player level × 10. |
| CREDITS_BASE / CREDITS_POWER | 10 / 1.5 | credits | |
| XENOTECH_CHANCE_PER_LEVEL | 0.04 | per n | |
| MISSIONS_PER_LEVEL | 3 | missions | Sets REPUTATION_FOR_LEVEL. |
| TIMEOUT_TRAVEL_FACTOR / TIMEOUT_BASE | 10 / 50 | × travel / turns | |
| TIGHT_TRAVEL_FACTOR / TIGHT_BASE | 2 / 5 | × travel / turns | Courier. |
| TIGHT_CREDITS_FACTOR | 1.5 | × credits | Courier. [P] |
| DATACORE_SP_SPAN | 100 | SP | index.js. SP owned at which datacores stop dropping. Built. |

The curves worked out:

| Level | Reach | Threat budget | Peak tier | Clean hexes | Reputation to reach this level | Credits | Reputation | Skill points | Xenotech chance |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 6 | 6 | 1 | 4 | 0 | 10 | 1 | 1 | 4% |
| 1 | 6 | 8 | 2 | 5 | 3 | 28 | 4 | 1 | 8% |
| 2 | 22 | 12 | 3 | 6 | 15 | 52 | 9 | 2 | 12% |
| 3 | 33 | 16 | 4 | 7 | 42 | 80 | 16 | 2 | 16% |
| 4 | 44 | 23 | 5 | 8 | 90 | 112 | 25 | 2 | 20% |
| 5 | 55 | 32 | 6 | 9 | 165 | 147 | 36 | 2 | 24% |
| 6 | 66 | 45 | 7 | 10 | 273 | 185 | 49 | 3 | 28% |
| 7 | 77 | 63 | 8 | 11 | 420 | 226 | 64 | 3 | 32% |
| 8 | 88 | 89 | 9 | 12 | 612 | 270 | 81 | 3 | 36% |
| 9 | map | 124 | 10 | 13 | 855 | 316 | 100 | 3 | 40% |
| 10 | map | 174 | 11 | 14 | 1155 | 365 | 121 | 3 | 44% |

All of these are first guesses. Playtest, then halve or double.

---

## §7 Commands and events

### Commands

| Command (trigger) | Legal when | Effect |
|---|---|---|
| openMissions (Missions button in a starbase or outpost dialog) (built) | docked there | Works out 'random' slots; shows the offers. Done closes the panel |
| acceptOffer (Accept on an offer card) (built) | docked at its source, no active mission, level not above the ship's | See Accept. Disabled, with the reason shown, while a mission is active or when the offer is a level above the ship's reputation. Accepted: the panel closes and a log line says so. Withdrawn: the panel stays, says so and draws its list again |
| missionPanel (J, HUD button) (built) | phase not 'dialog' for the key | Opens the fourth slide-in panel |
| abandonMission (Abandon in the mission panel, then confirm) (built) | a mission is active, player phase | See Abandon |

### What an offer card shows

Name and level; the brief, with the anchor base named; distance and direction to the
anchor; the timeout in turns; the rewards, at the reward level; the
reputation an abandon would cost; the def's tag beside the name ("tight" on a Courier); on a locked offer, the reputation
level it needs. Never the slot's expiration.

Built. `missionRewards(offer)` gives the card and `complete()` the same rewards, and
`missionAbandonCost(offer)` the card and `forfeit` the same cost. The rewards shown are the
boosted ones. The xenotech item is rolled when the offer is made: the rewards line ends
"and a xenotech item" when the offer carries one and says nothing of xenotech when it does
not, so no odds are shown. Nothing on the card, the mission
panel, the reward dialog or the log says an offer is a windfall: the player works it out
from rewards larger than the level usually pays. Distance and direction are from the base the ship is docked at: "At this
base", or the straight hex distance and one of eight compass points as the map is drawn
(north is up). The brief names the anchor the same way (`missionAnchorText`). The timeout
shown is `missionTimeout` as the map stands; accept measures it again after setup, so a
Clean whose setup shatters the way in can start with more turns than its card showed. The reason on a disabled card is `whyNotAccept`'s key, followed by `why_mission_locked` on a
locked offer when a mission is also active, and the
withdrawn notice `accept`'s, both worded by `missionRefusalText(why, offer)`
(`why_mission_locked` names the level needed).

### What the mission panel shows

With a mission: name, level and source; the goal with a live count (shattered hexes left,
enemies left) or "deliver to" and the base; distance and direction; turns left; the
rewards waiting; Abandon with its cost. Always: reputation points, reputation level and the
points needed for the next level.

Built: `updateMissionPanel` (index.js), one of `SIDE_PANELS`, redrawn by `refreshOpenPanels`
while open. The source is named from where the ship is ("From the outpost to the south"),
and distance and direction are the ship's to the anchor, worded as on an offer card
(`baseWhereText`). The goal line is the def's `goalKey` filled from the template's
`goalFacts`. Turns left is `timeoutTurn − turn`. The rewards line and the abandon cost are
the offer card's (`missionRewards`, `missionAbandonCost`). With no mission the panel says
so. At the top reputation level the next-level line says there is none; at −1 it counts to
level 0. Abandon is disabled outside the player phase; it opens a dialog that states the
cost, with Keep it and Abandon. Abandoning costs no MP. [P]

### Events

| Event | Shown |
|---|---|
| Mission marker | A ring on the anchor hex on the map and on the world map while the mission is active. Drawn from mission data; nothing random at draw time |
| Reward dialog | A dialog on completion: the gains, the reputation, a level rise if any |
| Lapse dialog | A dialog when the timeout passes: a line of prose, the mission and the reputation lost |
| Withdrawn offer | A line in the offer panel when accept finds nothing left to do |
| Log lines | Accepted, completed, abandoned, lapsed |

All built. The marker (`drawMissionMarker`, index.js) is a double ring drawn in `drawScene`
under the tokens and in `renderWorldMap`, on the anchor hex whether or not it has been
seen. [P] The reward and lapse dialogs are mission notices (`missionNotices`, index.js):
`checkMissionGoal()` and `checkMissionTimeout()` wrap the two `Missions` calls and owe a
notice for what they return. A notice is shown through `showDialog` as soon as it is the
player phase with no dialog up: at once after a player action, when the dialog over it
closes (a delivery lands on the base's own menu, so the reward follows Leave), or as the
next player phase starts for one owed from turn advance. It stays owed until it is closed
while on display, so a dialog that opens over it (a level-up) brings it back when it
closes. [P] Notices are not saved: the turn is saved before the enemy phase, and a notice
from a player action is read before the turn can end. The withdrawn offer is a line in the
offer panel and a log line.

---

## §8 Checks

- `test/missions.js` (Node, DOM-free). Built: slot dealing at new game, rolling and expiry; offerLevels at −1, 0, mid and top; which of those can be accepted; reputationLevel against the thresholds and the floor; the curve table above; the windfall distribution over many draws; the template dispatch; each def's timeout, credits factor and tag key (Courier's the tight ones, a set tag key a real text key); toJSON/fromJSON round trip, an offer's and the active mission's wording and xenotech included; for Clean, Relieve and Cull against a generated world, identify (an existing target, a setup plan, nothing where there is no room, the map unchanged), setup (hex count, threat sum, shatter bookkeeping) and goalMet (restored, killed, lured out); for Deliver and Courier, identify (a base within reach and never the source, nothing at levels 0 and 1), goalMet (only on the anchor hex) and the timeout of a normal and a tight mission over a lane of known cost and for an anchor at the source; for the lifecycle, a base's slots resolved (levels, missions by base type, no shared mission and anchor, an integer wording within WORDING_RANGE on every offer, a boolean xenotech on every offer and, over many offers, about as many carrying an item as their reward levels' chances give, offers of one mission, level and anchor not all reading as the same brief, 'none' where nothing is left to offer, the map unchanged), the accept rules (not docked, already active, a level above the ship's, a withdrawn offer, setup and timeout on accept, the offer's wording carried onto the mission), completion paying every row of the table at the reward level (tight credits, a xenotech item exactly when the mission carries one), and an abandon and a timeout costing the real level's reputation, never past the floor, with the map unchanged.
- `test/smoke.js`. Built: the save and load comparison includes `missions`; `missionCtx.pathCost` agrees with the ship's move cost; a delivery completed by a real move, a mission lapsing on turn advance, save and load with a mission active, an abandon. The offer panel opened through the Missions button of a starbase and of an outpost: a card per offer with its fields, Accept disabled on a locked offer with the level it needs, an accept that closes the panel and logs, Accept disabled on every card while a mission is active, and a withdrawn offer said on the panel with the list redrawn. The mission panel opened by its button and by J with no mission (it says so, and shows the standing) and with a Relieve active (every line, the count falling as an enemy goes, Abandon disabled outside the player phase, the confirmation declined and then confirmed); the marker drawn once on the map and once on the world map while a mission is active and not after; the reward dialog of a delivery (gains, standing, the level rise, kept when a level-up dialog opens over it, closed by OK); the lapse dialog on turn advance, closed by OK. Unbuilt: the smoke run does not complete a clear mission in play (`test/missions.js` checks the clear goals against a generated world).
- `test/text.js` covers the new keys through its existing sweep.

---

## Open questions

None open.
