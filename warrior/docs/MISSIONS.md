# MISSIONS.md

The design discussion for Warrior's quest system: every quest type considered, how the pieces fit, and what is still open. It is Star Warrior's mission system (`../starwarrior/missions/`) brought over with a fantasy theme. `ONTOLOGY.md` in this directory is the implementation reference for the first version; where the two differ, build from that one. Built so far: the skill point change, the shared shatter and spawn-to-threat routines, and the quest system in `quests.js` with its screens: renown, slots, levels, curves and the windfall draw, saved with the game; the Clear and Haul templates with their five quests and the timeout; the quest's life (offers worked out, accept, the goal check, rewards, abandon and lapse, with their log lines); the offer panel, opened by the Quests button of the haven and village dialogs, where a quest is accepted; the quest journal (the fourth side panel, on J, where a quest is abandoned) with the marker on the anchor hex; and the reward and lapse dialogs, owed to the player until read. That file's intro says where each built rule is.

In the game the player reads "quest" and "renown". This file keeps its name because the mechanism is the mission system's.

## How Star Warrior's words map

| Star Warrior | Warrior |
|---|---|
| Mission | Quest |
| Reputation | Renown |
| Ship | The warrior |
| Starbase | Haven |
| Outpost | Village |
| Hermitage | Hut |
| Derelict (and its logs) | Ruin (and what is found in it) |
| Rift | Breach |
| Fauna | Wildlife |
| Credits | Gold |
| Xenotech item | Magic item |
| Datacore | Skill gem |
| Platform | Garrison |
| Cargo cache, supply pod | Prize hex, crop |
| Star Central hail | A vision |
| Docked | At the settlement (on its hex) |

## First version

Decided on 2026-12-04, in an interview with the designer:

- **Names.** Quests and Renown. The side panel is the quest journal, on J.
- **Scope.** The Clear and Haul templates (Cleanse, Relieve, Cull, Deliver, Courier), offers at havens and villages, the offer panel and the journal, renown, and rewards with windfalls. Huts, ruin finds, visions and mandatory quests, Bounty, Scout and the other modifiers come after.
- **Rewards.** Gold, renown and skill points always, a magic item sometimes. Skill points get Star Warrior's change with them: points owned have no ceiling, and MAX_SP becomes the limit on points applied to skills.
- **Star Warrior's rules are kept whole.** One active quest. Rewards are paid on the spot, where the goal is met, and shown in a dialog owed to the player. Luring enemies out of the area completes a Relieve or Cull. Settlements never fall. The level above the warrior's renown is shown but locked. Windfalls are not marked. The settlement reward stays, so a Cleanse, Relieve or Cull near a settlement can pay twice.
- **Quest level and renown level are one scale**, 0 to 10. Renown level can fall to −1 and no further; a warrior there is still offered level 0 quests.
- **The mandatory quest, when it comes, arrives as a vision**: a dream or omen at the start of a turn, with no organisation behind it.
- **Numbers are Star Warrior's first guesses**, fitted where Warrior's scales differ (they barely do: the map, POI spacing, sight, MP, wildlife tier attacks and the price of the best mundane weapon are the same). Playtest, then halve or double.
- **This file is the full discussion**; `ONTOLOGY.md` beside it covers the first version only.

Building it adds the quest record to the save, so it breaks old saves; the designer has no game in progress, so nothing waits on that. `QUEST_BRAINSTORM.md` is an earlier, different quest design, kept to be mined for ideas.

## Moved up after the first version

Decided on 2026-12-05: three fetch quests come next, as work a low-level warrior can take. **Fetch** goes to one marked hex and back; **Gather** to several; **Rescue** finds a stranded party with monsters around it, clears them, steps in and leads the party home. The guard on a Fetch or Gather is rolled as none, half or the full threat budget and is a surprise; a Rescue always has monsters. The party cannot be harmed. Reach at levels 0 and 1 grows from sight range to 10 hexes for every quest, so these are a real trip. The rules are in `ONTOLOGY.md` under "Fetch template". Fetch and Gather are built; Rescue is not. This replaces the earlier Gather and Rescue rows below where they differ (Rescue is no longer tight, and the traveller cannot be lost).

## The shape of the system

| Piece | In one line |
|---|---|
| Quest template | One per quest type: how to identify a target, how to set one up, the live goal, and what scales |
| Quest level | 0 to 10, a number on the quest itself, on the same scale as renown level. It drives reach, difficulty and reward |
| Difficulty | Grows exponentially with quest level |
| Rewards | Gold, renown, skill points and a magic item, each growing polynomially with quest level |
| Renown level | Renown points make a level, −1 to 10. A warrior is offered quests at that level and one either side |
| Delivery channels | How a quest reaches the player: offered at a haven, village or hut, found in a ruin, or sent in a vision |
| Standing list | Slots at havens (3), villages (2) and huts (1), each holding an offer or a placeholder, each with a hidden expiration turn |
| Panels | An offer panel shared by every channel, and the journal for the one active quest |

A quest is a template made concrete: a template, a level, an anchor point and a target, with a turn it times out on.

## Quest types

| Quest | Group | What the player does | Builds on | New machinery |
|---|---|---|---|---|
| Deliver | Go somewhere | Carry a parcel from one settlement to another haven or village | Havens, villages | A destination check. No cargo item: the parcel is implied by the active quest |
| Courier | Go somewhere | Deliver on a short timeout, for more gold | Deliver, turn counter | A tight timeout pair and a factor on the gold |
| Provision | Go somewhere | Carry supplies to a cut-off settlement before its timeout, possibly through enemies on the road | Deliver | Nothing beyond Deliver, unless the road is seeded with enemies |
| Scout | Go somewhere | Reveal a patch of fog, or reach a marked hex and return | Fog, `revealed` | A marked hex or area |
| Survey | Go somewhere | End a turn on each of several marked hexes (forest, hills, quarry) | Terrain, End Turn | Several marked hexes |
| Gather | Interact | Bring in N of something from the map | Prize hexes, crops, drops | A counted item |
| Recover | Interact | Bring a relic out of one specific, guarded ruin | Ruins, ruin search | A target POI |
| Rescue | Interact | Reach a stranded traveller before the wildlife does, then bring them home | Deliver | A deadline, a traveller who can be lost |
| Evacuate | Interact | Reach a threatened village, take its people along and lead them to a safe settlement | Villages, Deliver | Followers picked up at one POI and left at another |
| Seal | Interact | Seal a particular breach | Breaches, `breachesClosed` | A target breach |
| Raise a garrison | Interact | Carry timber and arms to a marked hex, where it becomes a working garrison | Garrisons, Deliver | A marked hex that turns into a garrison |
| Cleanse | Interact | Leave no shattered hexes within range of a settlement, which usually means dealing with the chaos making them | Shattered terrain, Restore, chaos enemies | A check for shattered hexes in an area |
| Slay | Fight | Kill N enemies of a kind | Wildlife tiers, chaos types | A kill counter |
| Bounty | Fight | Kill one named beast, a tougher variant of a wildlife tier | Wildlife tiers | A named, marked enemy |
| Cull | Fight | Leave no wildlife of the quest's peak tier or above around a village | Wildlife tiers, villages | A live check for such wildlife in an area, not a kill counter |
| Defend | Fight | Hold a POI for N turns while packs spawn toward it | Pack spawns, POIs | Spawns aimed at a POI |
| Relieve | Fight | Travel to a besieged haven or village and leave no enemies within range of it | Pack spawns, settlements | A check for enemies in an area |
| Intercept | Fight | Stop something heading for a haven before it arrives | Enemy AI, havens | An enemy with a destination |
| Escort | Fight | Keep a slow friendly token alive from A to B | Token movement | An allied unit, enemy AI that targets it |
| Unseen | Constraint | Get from A to B without striking or without being engaged | Engagement, `combatAlerted` | A broken-condition check |
| Oath | Constraint | Win a fight by melee only, or by bow and spell only | Melee and ranged strikes | A check on which kind of strike landed |

"Salvage" is already a skill in Warrior, so the ruin quest is Recover.

## Scaling by level

Every quest has a level, and the level sets its **reach**: how far from the giver its target may lie, in hexes. The unit is the POI span, POI_MIN_DIST + 1 hexes (two POIs are never closer than POI_MIN_DIST).

| Quest level | Reach (hexes) | In words |
|---|---|---|
| 0, 1 | 10 | A short trip from the giver (LOW_REACH) |
| 2 | 22 | Two POI spans |
| 3 to 8 | level × 11 | Three to eight POI spans |
| 9, 10 | no limit | Anywhere on the map |

Reach is a ceiling on the target's distance, measured from the giver.

| Quest | Reach limits |
|---|---|
| Deliver, Courier, Provision, Raise a garrison | Distance from the giver to the destination |
| Cleanse, Relieve, Evacuate | Distance from the giver to the settlement in trouble |
| Scout, Survey | Distance to the marked hex or hexes |
| Gather, Recover, Rescue | Distance to the thing to be fetched |
| Seal | Distance to the target breach |
| Slay, Bounty, Cull, Intercept | Distance to where the targets are (for Cull, the village they are around) |
| Escort, Unseen | Length of the route |
| Defend, Oath | Nothing: the fight is at or near the giver, so these need another dial |

In the first version every quest is anchored on a haven or village, and reach at levels 0 and 1 (LOW_REACH, 10 hexes) is exactly the closest two POIs may stand. So a level 0 or 1 Cleanse, Relieve or Cull is nearly always about the giver itself, and Deliver and Courier nearly always wait for level 2. Where another settlement happens to stand exactly 10 hexes away, it can be the settlement in trouble or the dropoff of a level 0 or 1 quest; that is accepted.

### Still to decide for scaling

- Should a quest also have a minimum distance, so a level 8 quest is not sometimes next door?
- Breaches lie only on hexes reachable from the Maw, and the warrior starts at the settlement farthest from it. Whether Seal needs its own reach rule because of that.

## The standing quest list

Places the player can visit and come back to keep standing offers.

### Slots

| Source | Slots | Quests on show | First version |
|---|---|---|---|
| Haven | 3 | 0 to 3 | yes |
| Village | 2 | 0 to 2 | yes |
| Hut | 1 | 0 or 1 | later |
| Ruin | none | Built on the fly at a lucky search (5%) | later |
| Vision | none | Built on the fly when the vision comes | later |

Ruins and visions need no slots because the player never sees their offer beforehand.

### What a slot holds

A slot is in one of three states, and every state has an expiration turn the player is never shown:

| State | Meaning | When it expires |
|---|---|---|
| No quest | A placeholder: this slot is empty for now | The slot is rolled again |
| Random quest | A placeholder: there is a quest here, not yet worked out | The slot is rolled again |
| Offer | A concrete quest: quest, level, target, rewards, windfall, whether a magic item comes with it | The offer is withdrawn and the slot is rolled again |

A "random quest" becomes an offer the first time the player opens that source's panel. Until then nothing about it has been decided, so:

- at the start of a game every slot is a placeholder, with no quests worked out for settlements the player may never visit;
- identify runs against the world as it is when the player arrives;
- renown is read at that moment, so a better-known warrior finds better offers waiting.

If identify finds nothing to offer, the slot becomes "no quest". Two offers at one settlement may not share a quest and an anchor.

Once a slot holds an offer it is fixed: quest, level, target, rewards, windfall, the magic item and the wording of its brief were rolled once. Opening the panel again shows the same offers until they expire, so there is nothing to reroll. Accepting an offer empties its slot, which stays empty for a spell (the none state) before it rolls again. This fits "Living map": a settlement is never spent, its offers turn over.

**Offers are read only at the source.** There is no way to read offers from a distance.

## Setup and availability

When an offer is worked out, its quest type goes through up to three steps:

1. **Identify**: look within the quest's reach for a valid target, or, failing that, check that one can be set up. Identifying changes nothing on the map.
2. **Set up**: only when the player accepts, and only if the quest needs it, create the prerequisite.
3. **Skip**: if identify found no target and no way to set one up, the quest is not offered.

Identify runs once more at acceptance, since the world may have moved on. If the target is gone but one can be set up, setup makes it; if neither holds, the offer is withdrawn. A declined or expired offer never touched the map.

**Abandoning** a quest leaves its setup in place. The shattered hexes or the pack become an ordinary problem in the land. Only the quest's markers go.

| Quest | Identify (already on the map) | Set up (on accept) | Skip when |
|---|---|---|---|
| Deliver, Courier | Another haven or village in reach that can be walked to | Nothing | No other settlement in reach with a walking route |
| Provision | Another settlement in reach | Optionally put enemies on the road | No settlement in reach |
| Relieve | A settlement in reach with enemies already around it | Spawn a pack around a settlement in reach | No room to spawn around any settlement in reach |
| Evacuate | A village in reach, and a second settlement to lead its people to | Put a threat near the village | No village in reach |
| Scout | Unrevealed hexes in reach | Nothing | Everything in reach is revealed |
| Survey | Enough hexes of the wanted terrain in reach | Nothing | Too few such hexes |
| Gather | Enough prize hexes or crops in reach | Scatter the items in reach | No free hexes to scatter on |
| Recover | A ruin in reach | Stock it with a relic and a guard | No ruin in reach |
| Rescue | Never | Place the traveller in reach | No free hex |
| Seal | An open breach in reach | Re-open a sealed breach in reach | No breach in reach, open or sealed |
| Raise a garrison | A free hex in reach | Mark the hex | No free hex in reach |
| Cleanse | Shattered hexes around a settlement in reach | Shatter 4 + level hexes around a settlement in reach and spawn chaos to half the threat budget | No hexes around a settlement in reach that can shatter |
| Slay | Enough of the wanted kind in reach | Spawn a pack of that kind in reach | No room to spawn |
| Cull | A village in reach with wildlife of the peak tier or above around it; one is enough | Spawn such wildlife around a village in reach | No room to spawn around any village in reach |
| Bounty | Never: the target is always made for the quest | Spawn the named beast in reach | No room to spawn |
| Defend | Never | Aim spawns at the giver for N turns | Never |
| Intercept | Never | Spawn the raider out at reach, heading for the giver | No room to spawn |
| Escort | A destination POI in reach | Place the friendly token at the giver | No POI in reach |
| Unseen | A destination POI in reach | Nothing | No POI in reach |
| Oath | Enemies in reach | Spawn the fight | No room to spawn |

Every skip is about the map, none about the player. Cleanse needs Restore, and every warrior starts with it.

## Goals and timeouts

**A goal is a live condition on the world**, checked as the game goes on, not a list fixed at acceptance. Cleanse's goal is "no shattered hexes within range of the anchor". If chaos shatters three more hexes while the player is on the way, those count too; hexes restored that were never part of the setup count as well. The quest does not track which hexes it made. This is also why abandoning needs no cleanup: the quest never owned anything on the map.

Relieve's goal is the same shape, "no enemies within range of the anchor", and Cull's again, counting only wildlife of the quest's peak tier or above. A single matching creature is a target.

**Every quest has a timeout**, counted in turns from acceptance. For most it is very long, there to close out a quest the player has forgotten. Courier, Provision, Rescue, Evacuate and Intercept are the ones where it is the challenge.

**Running out the timeout is an abandon.** The markers go, whatever is on the map stays, and a lapse dialog says so.

## Stakes and rewards

### Decided

- **Havens and villages stay safe.** A settlement cannot fall or be damaged, whatever happens to a quest about it. Warrior's shatter rule already skips settlement hexes.
- **Completing a quest gives** renown, gold and skill points always, and a magic item sometimes. Whether it does is rolled when the offer is made, and the offer says so.
- **Skill points keep accumulating past MAX_SP**, which is the limit on points applied to skills. Without this a skill-point reward would be worth nothing to a late-game warrior. Built.
- **Renown is one number for the whole land.** No per-settlement standing.
- **Renown decides which quests are offered**: the warrior's renown level and one either side.
- **Abandoning costs renown.** That is the stake, since the settlements themselves stay safe.
- **High renown sometimes brings a quest that cannot be declined**, in a vision (later).

### What the skill point change touches (built)

| Piece | As built, and why |
|---|---|
| `gainSP` | Adds with no ceiling |
| `freeSP()` | The smaller of the points owned and MAX_SP, less the points applied (`appliedSP()`), or Train would let the surplus be applied |
| `grantConsolation()` | Always +1 SP: there is no "SP is maxed" case left for an XP fallback to cover |
| Skill gem drop chance | A hump over `sp / GEM_SP_SPAN`, since one over MAX_SP would go negative past it. It peaks at half of GEM_SP_SPAN and gems stop at GEM_SP_SPAN. The early chance is about half of what a hump over MAX_SP gives at the same `sp`; accepted, as in Star Warrior |
| The Character panel and Train | Two numbers: points applied out of MAX_SP, and points owned |
| The save | The player record holds `sp` and no limit of its own; the limit is the constant |

### Proposed, not decided

- **What surplus skill points are for.** Once MAX_SP are applied, further points have no use yet. The tracker already holds the idea "give Skill Points something to be spent on".
- **Visions, the details.** How often, and from what renown upward. Which quest types a vision may send. Whether it pays more, since the player had no say. Where reach is measured from (the warrior, or the nearest haven). When it can come: most simply at the start of a player turn, not while engaged. Whether tanking renown becomes the way to be left alone. Vision wording is flavor, so 20 variants each.
- **What else renown does.** Whether anything besides quests reads it (prices, stock, what a hut will teach, the final score).

## Quest templates

Each quest type is one template made concrete by parameters. A template holds no state.

```
QuestTemplate
  identify(level, source)   -> a target in reach, or a setup plan, or nothing (skip)
  identifyAt(base, level)   the same answer for one anchor; accept uses it
  setup(quest)              creates the prerequisite; called on accept only
  goalMet(quest)            true when the live condition holds
  goalFacts(quest)          the live count the journal shows

QuestDef                 one per quest name
  text keys, the POI types that may offer it, its parameters,
  its timeout pair, its gold factor, its card tag
```

Difficulty and rewards are not per template: one set of level curves serves every quest. Later fields: the levels a quest exists at, whether a vision may send it, its modifiers.

Working out an offer for a source is one step: draw a level the warrior's renown allows, then try the quests the source may offer, in random order, and keep the first whose identify is not a skip and which the source is not already offering on the same anchor.

### Quest level and renown level

A quest's level is its own number, not the player's. Renown is kept as points, and the points make a renown level on the same 0 to 10 scale. A warrior at renown level R is offered quests of level R − 1, R and R + 1; the one above is shown but cannot be accepted until the warrior gets there. Renown opens levels and levels open reach, so a warrior earns the way from quests a short trip away to quests across the whole map.

### Difficulty and rewards

```
difficulty(level) = D0 × g ^ level          exponential
reward(level)     = R0 × (level + 1) ^ p    polynomial, one curve per reward
```

Difficulty is what setup scales by: a threat budget (a sum of enemy attack, the measure a ruin's guard already uses), or a count (shattered hexes for Cleanse). An exponential outruns a polynomial, so reward per unit of difficulty falls at the top: high-level quests pay more in total but less for the effort, and the warrior's own growth has to cover the gap.

### Windfall rewards

When an offer is created, one roll decides its boost:

| Chance | Rewards are those of |
|---|---|
| 20% | the quest's level + 1 |
| 10% | level + 2 |
| 5% | level + 3 |
| 2% | level + 4 |
| 1% | level + 5 |
| 62% | the quest's own level |

Only the rewards move. Reach, difficulty, timeout and the abandon cost stay those of the real level, so a level 2 errand can pay like a level 7 job. The reward curves carry on past level 10 with no ceiling, which suits a game where the windfall is meant to be large.

The offer card shows the boosted amounts and does not mark them: spotting that a job pays more than its level usually does is the player's find. The magic item is rolled with the offer too, at the chance of the reward level; the card shows the outcome ("and a magic item") and never the odds. The boost is rolled once and stays with the offer, so it cannot be fished for by re-opening the panel.

### What the level sets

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

- **Threat budget** `6 × 1.4 ^ level`, a sum of enemy attack. For scale, a ruin's guard is the warrior's level × RUIN_MIGHT_PER_LEVEL.
- **Peak tier** `level + 1`, capped at the top wildlife tier. Tier attack is already exponential, so difficulty climbs twice over.
- **Cleanse hexes** `4 + level`; its chaos comes from the ordinary chaos pool, to half the threat budget and at least one.
- **Renown to reach this level** assumes about three completed quests per level.
- **Gold** `10 × n ^ 1.5`, n = level + 1. For scale: the best mundane weapon costs 70 and sealing a breach pays 50 to 100.
- **Renown** `n ^ 2`, gained on completion and lost on abandon or timeout.
- **Skill points** `round(sqrt(n))`.
- **Magic item chance** `4% × n` at the reward level.
- **Timeout** from the real route: with `travel` the turns the path from the giver to the anchor costs at PLAYER_MP a turn, normal is `10 × travel + 50` and tight is `2 × travel + 5`.

## Template catalogue

Four templates, two more that need new unit behaviour, and three modifiers (tight: a short timeout; opposed: enemies put in the way; constrained: a condition that must not be broken).

| Template | Goal | Kind of goal |
|---|---|---|
| Haul | Every pickup collected, then the warrior is at the dropoff | Progress |
| Clear | Nothing matching a filter within a radius of the anchor, once every wave has arrived | Live condition |
| Hunt | Every target is dead, or N kills of a kind are made | Live for targets; progress for a count |
| Explore | A share of an area revealed, or every marked hex visited | Live for fog; progress for marks |
| Escort | The ally is alive at the destination | New unit behaviour |
| Intercept | The raider is dead before it arrives | New unit behaviour |

| Quest | Template | Parameters | Modifier |
|---|---|---|---|
| Deliver | Haul | dropoff: a settlement in reach | none |
| Courier | Haul | as Deliver | tight |
| Provision | Haul | as Deliver, enemies on the road | tight, opposed |
| Raise a garrison | Haul | dropoff: a marked hex; on completion it becomes a garrison | none |
| Recover | Haul | pickup: a ruin's relic, guarded; dropoff: the giver | opposed |
| Rescue | Haul | pickup: the traveller; dropoff: the giver | tight |
| Evacuate | Haul | pickup: a village; dropoff: another settlement | tight, opposed |
| Gather | Haul | pickups: N items in reach; dropoff: the giver | opposed |
| Cleanse | Clear | shattered hexes; radius 3; a settlement in reach, the giver included | none |
| Relieve | Clear | any enemy; radius 3; a settlement in reach, the giver included | none |
| Cull | Clear | wildlife of the peak tier or above; radius 5; a village in reach; offered by villages only | none |
| Seal | Clear | an open breach; radius 0; the breach | none |
| Defend | Clear | any enemy; the giver; several waves a few turns apart | none |
| Bounty | Hunt | one elite and its pack | none |
| Slay | Hunt | a wildlife tier or chaos type; N | none |
| Scout | Explore | a disc around a point in reach; most of it revealed | none |
| Survey | Explore | N hexes of a named terrain | none |
| Unseen | Haul | as Deliver | constrained |
| Oath | Hunt or Clear | as Bounty or Relieve | constrained |
| Escort | Escort | ally, route to a POI in reach | none |
| Intercept | Intercept | raider spawned at reach, heading for the giver | tight |

### What Warrior's own rules turn up

- **Shattering is one shared routine.** `GameWorld.canShatter` / `shatterHex` do it for the chaos AI (`tryTerrainShatter`), and Cleanse's setup calls the same pair so both shatter the same way. Spawning to a threat sum is shared likewise (`EnemyManager.freeHexesAround` / `spawnToThreat`), between the ruin search and quest setup.
- **Sealing a breach is a chance, not a certainty.** The guardian must be dead, and each Restore in range then seals at BREACH_SEAL_CHANCE. A Seal quest inherits that.
- **Re-opening a breach is the heaviest setup there is.** A breach is a chaos spawn source with its own guardian, and the Maw cannot be sealed while one is open. An abandoned Seal that re-opened one has moved the player further from winning.
- **Garrisons already exist**, through the Commission Garrison skill, and a garrison build becomes a garrison only by chance. Raise a garrison would leave the land better defended, a lasting reward on top of the payment.
- **Ruins already spawn a guard and are never spent**, so Recover is mostly a ruin search with a named prize.
- **The game already pays for some of this.** Restoring terrain or killing a monster near a settlement brings the settlement reward. Decided: it stays, and such a quest may pay twice.

### Still to decide for the catalogue

- Whether re-opening a breach is allowed at every level.
- How much each modifier adds to the reward.
- What a Bounty's elite is beyond extra HP: a name, a mark on its token, a guaranteed drop.
- Defend's shape: how many waves, how far apart, and whether the warrior has to stay inside the radius.
- What a hut offers. A hermit suggests Explore or Seal work, and a ruin's find a Bounty or a Recover.

## Panels

### One active quest

A warrior holds one quest at a time: one saved quest or none, and an offer panel opened while a quest is active can be read but not accepted from.

### The offer panel

One panel, the same wherever a quest is offered: a dialog like the shop and Train dialogs, opened from a Quests button in the place's own dialog.

| Channel | Opened from | Offers |
|---|---|---|
| Haven | A Quests button beside Rest, the smiths and Train | A list |
| Village | A Quests button in the village dialog | A list |
| Hut | A button in the hut dialog | One at most |
| Ruin | The loot dialog, on about 5% of searches | One, to take or leave |
| Vision | Opens by itself at the start of a turn | One, with no decline |

Each offer card shows: the quest's name and level; what to do, in a sentence, with the anchor named by its kind and direction ("this haven", "the village to the north-east"); how far and which way; the timeout in turns; the rewards at the boosted amounts, with "and a magic item" when the offer carries one; what abandoning would cost in renown; "tight" beside a Courier's name; and, on a locked offer, the renown level it needs. Never the slot's expiration.

Choosing an offer accepts it: setup runs, the quest becomes the active one and its marker appears. If a quest is already active the offers are still listed, with Accept disabled and the reason on each card. An offer whose target has gone, with no room to set one up, is withdrawn, and the panel says so.

### The quest journal

A fourth slide-in panel beside Character, Skills and Inventory, with its own HUD button and the key J. It shows the quest's name, level and where it came from; the goal with a live count; distance and direction to the anchor, which also carries a marker on the map and the world map; turns left; the rewards waiting; an Abandon button that states the renown cost and asks once; and the warrior's renown: the points, the level and the points the next level needs. With no quest it says so and still shows the renown.

### What one active quest means for the rest

- **Visions.** A vision cannot hand over a quest while another is active, so it waits until the warrior is free. A player could hold a long, easy quest as a shield against the price of fame; whether that is a fair trick or a hole is open.
- **Ruin finds.** Built on the fly and not kept, so one found while another quest is active is gone when the dialog closes.
- **Completion.** A quest ends where its goal is met, and the reward is paid there. The reward dialog is owed: it opens once it is the player's turn and no other dialog is up, so a delivery that lands on a haven's own menu shows its reward when that menu closes.

## Build order

1. **Clear**: Cleanse, Relieve, Cull (first version), then Seal, Defend.
2. **Haul**: Deliver, Courier (first version), then Provision, Raise a garrison, Recover.
3. **Hunt**, named targets only: Bounty.
4. **Explore**, revealing only: Scout.

After that: Slay and Survey, the rest of Haul (Gather, Rescue, Evacuate), the constrained modifier (Unseen, Oath), huts, ruin finds and visions. Escort and Intercept come last, since they need new unit behaviour.
