# MISSIONS.md

The design discussion for Star Warrior's mission system: every mission type considered, how the pieces fit, and what is still open. `ONTOLOGY.md` in this directory is the implementation reference for the first version; where the two differ, build from that one. The first version (the "First version" section below) is built, and where a later section speaks of it, that section says what was built. Everything else here is discussion of missions that do not exist in the game yet, and the "Still to decide" lists are kept as they stood during the design.

## First version

Decided on 2026-12-04:

- **Scope.** The Clear and Haul templates (Clean, Relieve, Cull, Deliver, Courier), offers at starbases and outposts, the offer panel and the active mission panel, reputation, and rewards with windfalls. Hermitages, derelict logs, hails and mandatory missions, Bounty, Scout and the other modifiers come after.
- **Rewards are paid on the spot**, when the goal is met, and shown in a dialog. The dialog is owed to the player: it opens as soon as it is the player's turn with no other dialog up, so a mission that ends under another dialog or as the turn advances shows its reward a moment later. A lapse is told the same way.
- **Mission level and reputation level are one scale**, 0 to 10. A ship is offered missions at its reputation level and one either side, so it sees most of what is around its standing and has a reason to raise it.
- **The level above is shown but locked.** An offer one level over the ship's reputation cannot be accepted until the ship gets there.
- **Luring is fair.** Drawing a Relieve's or Cull's enemies out of the area completes it.
- **Reputation level can fall to −1 and no further.** A ship at −1 is still offered level 0 missions, so it can always work its way back.
- **Skill points have no ceiling.** 50 is the limit on points applied to skills. The datacore drop chance is measured over 100 points: it thins out toward 100 and then stops, and the lower chance early on is accepted.
- **The settlement reward stays.** A Clean, Relieve or Cull near a base can pay twice.
- **Numbers are Claude's first guesses**, listed in `ONTOLOGY.md`. Playtest, then halve or double.
- **The rules live here, in `missions/`**, with their own `ONTOLOGY.md`; the main one gets a pointer and the skill point change.

## The shape of the system

The pieces, each with its own section below:

| Piece | In one line |
|---|---|
| Mission template | One per mission type: how to identify a target, how to set one up, the live goal, and what scales |
| Mission level | 0 to 10, a number on the mission itself, on the same scale as reputation level. It drives reach, difficulty and reward |
| Difficulty | Grows exponentially with mission level |
| Rewards | Credits, reputation, skill points and equipment, each growing polynomially with mission level |
| Reputation level | Reputation points make a level, −1 to 10. A ship is offered missions at that level and one either side |
| Delivery channels | How a mission reaches the player: offered at a starbase, outpost or hermitage, found in a derelict's logs, or hailed from Star Central |
| Standing list | Slots at starbases (3), outposts (2) and hermitages (1), each holding an offer or a placeholder, each with a hidden expiration turn |
| Panels | An offer panel shared by every channel, and a side panel for the one active mission |

A mission is a template made concrete: a template, a level, an anchor point and a target, with a turn it times out on.

## Mission types

| Mission | Group | What the player does | Builds on | New machinery |
|---|---|---|---|---|
| Deliver | Go somewhere | Carry cargo from one base to another starbase or outpost | Starbases, outposts | A destination check. As built there is no cargo item: the cargo is implied by the active mission |
| Courier | Go somewhere | Deliver on a short timeout, for more credits | Deliver, turn counter | Nothing beyond Deliver: a tight value for the timeout every mission has, and a factor on the credits |
| Resupply | Go somewhere | Carry supplies to a cut-off starbase or outpost before its timeout, possibly through enemies on the route | Deliver, starbases, outposts | Nothing beyond Deliver, unless the route is seeded with enemies |
| Scout | Go somewhere | Reveal a patch of fog, or reach a marked hex and return | Fog, `revealed` | A marked hex or area |
| Survey | Go somewhere | End a turn on each of several marked hexes (stars, wreckage, fractures) | Terrain, End Turn | Several marked hexes |
| Collect | Interact | Gather N of something from the map | Cargo caches, pods, drops | A counted item |
| Salvage | Interact | Pull a datacore or cargo cache from one specific, guarded derelict | Derelicts, prize hexes | A target POI |
| Rescue | Interact | Reach a stranded pod before the fauna does, then carry it home | Supply pods, Deliver | A deadline, a pod that can be lost |
| Evacuate | Interact | Reach a threatened outpost, take its people aboard and carry them to a safe base | Outposts, Deliver | Passengers as cargo picked up at one POI and dropped at another |
| Seal | Interact | Close a particular rift | Rifts, `riftsClosed` | A target rift |
| Repair | Interact | Carry a part to a marked hex, where it becomes a working platform | Platforms, Deliver | A marked hex that turns into a platform |
| Clean | Interact | Leave no shattered hexes within range of a base, which usually means dealing with the chaos units making them | Shattered terrain, Restore, chaos enemies | A check for shattered hexes in an area |
| Defeat | Fight | Destroy N enemies of a kind | Fauna tiers, chaos types | A kill counter |
| Bounty | Fight | Destroy one named creature, a tougher variant of a fauna tier | Fauna tiers | A named, marked enemy |
| Cull | Fight | Leave no fauna of the mission's peak tier or above around an outpost | Fauna tiers, outposts | A check for such fauna in an area. As built it is a live check like Relieve's, not a kill counter |
| Defend | Fight | Hold a POI for N turns while packs spawn toward it | Pack spawns, POIs | Spawns aimed at a POI, a POI that can fall |
| Relieve | Fight | Travel to a besieged starbase or outpost and leave no enemies within range of it | Pack spawns, starbases, outposts | A check for enemies in an area |
| Intercept | Fight | Stop something heading for a starbase before it arrives | Enemy AI, starbases | An enemy with a destination |
| Escort | Fight | Keep a slow friendly token alive from A to B | Token movement | An allied unit, enemy AI that targets it |
| Run silent | Constraint | Get from A to B without firing or without being engaged | Engagement, `combatAlerted` | A broken-condition check |
| Restricted loadout | Constraint | Win a fight point-blank only, or long-range only | The two reaches | A check on which reach fired |

## Scaling by level

Every mission has a level, and the level sets its **reach**: how far from the giver its target may lie, in hexes. The unit is the POI span, 11 hexes (`POI_MIN_DIST` is 10, so two POIs are never closer than that; real neighbours are often further apart).

| Mission level | Reach (hexes) | In words |
|---|---|---|
| 0 | 6 | Within sight of the giver, like level 1 |
| 1 | 6 | Within sight of the giver (`BASE_VISION`) |
| 2 | 22 | Two POI spans |
| 3 | 33 | Three POI spans |
| 4 | 44 | Four POI spans |
| 5 | 55 | Five POI spans |
| 6 | 66 | Six POI spans |
| 7 | 77 | Seven POI spans |
| 8 | 88 | Eight POI spans |
| 9, 10 | no limit | Anywhere on the map |

So the rule is: level 1 is sight range, levels 2 to 8 are level x 11, and from level 9 the whole 100 x 100 map is open (9 x 11 is already 99).

Reach is a ceiling on the target's distance, measured from the giver. A mission that returns to the giver costs about twice that in travel.

### What reach means for each mission

| Mission | Reach limits |
|---|---|
| Deliver, Courier, Resupply, Repair | Distance from the giver to the destination |
| Clean, Relieve, Evacuate | Distance from the giver to the POI in trouble |
| Scout, Survey | Distance to the marked hex or hexes |
| Collect, Salvage, Rescue | Distance to the thing to be picked up |
| Seal | Distance to the target rift |
| Defeat, Bounty, Cull, Intercept | Distance to where the targets are (for Cull, the outpost they are around) |
| Escort | Length of the escorted route |
| Run silent | Distance from start to finish |
| Defend, Restricted loadout | Nothing: the fight is at or near the giver, so these need another dial |

In the first version every mission is anchored on a starbase or outpost, and reach at levels 0 and 1 is shorter than the distance between two POIs. So a level 0 or 1 Clean, Relieve or Cull is about the giver itself, and Deliver and Courier are not offered until level 2.

### Still to decide for scaling

- Should a mission also have a minimum distance, so a level 8 mission is not sometimes next door?
- What else scales with level besides reach is covered under Mission templates: difficulty and rewards.

## The standing mission list

Places that the player can visit and come back to keep standing offers. This replaces the earlier plan of building every offer afresh each time a panel opens.

### Slots

Each source has a fixed number of slots, so the number of missions it shows varies between none and that many. The first version builds the starbase and outpost rows; the rest are plans:

| Source | Slots | Missions on show |
|---|---|---|
| Starbase | 3 | 0 to 3 |
| Outpost | 2 | 0 to 2 |
| Hermitage | 1 | 0 or 1 |
| Derelict | none | Built on the fly at a lucky looting (5%) |
| Star Central hail | none | Built on the fly when the hail comes |

Derelicts and hails need no slots because the player never sees their offer beforehand: there is nothing to keep consistent between one look and the next.

### What a slot holds

A slot is in one of three states, and every state has an expiration turn that the player is never shown:

| State | Meaning | When it expires |
|---|---|---|
| No mission | A placeholder: this slot is empty for now | The slot is rolled again |
| Random mission | A placeholder: there is a mission here, not yet worked out | The slot is rolled again |
| Offer | A concrete mission: mission, level, target, rewards, windfall, whether a xenotech item comes with it | The offer is withdrawn and the slot is rolled again |

Rolling a slot sets it to "no mission" or "random mission" and gives it a new expiration turn.

A "random mission" becomes an offer the first time the player opens that source's panel. Until then nothing about it has been decided, so:

- at the start of a game every slot can be filled with a placeholder, with no missions worked out for bases the player may never visit;
- identify runs against the world as it is when the player arrives, not as it was when the slot was rolled;
- the ship's reputation is read at that moment, so a better-known ship finds better offers waiting.

If identify finds nothing to offer, the slot becomes "no mission". Two offers at one base may not share a mission and an anchor (a rule the build added), so a base never shows the same job twice; a slot that could only repeat one becomes "no mission" too.

Once a slot holds an offer it is fixed. Mission, level, target, rewards, any windfall, the xenotech item and the wording of its brief were rolled once; opening the panel again shows the same offers until they expire, so there is nothing to reroll. Accepting an offer empties its slot, which is rolled again.

```
Slot                    kept per starbase or outpost, by POI id
  state                 none | random | offer
  expiresTurn           hidden from the player
  offer                 present only in the offer state

Offer
  missionId, level, rewardLevel
  wording               which variant of its brief it reads as
  xenotech              whether a xenotech item comes with the rewards
  anchor, anchorPoiId   the point the goal is measured from, and the base there
  needsSetup            false when identify found a target already on the map
```

The slots are saved, along with the active mission.

**Offers are read only while docked.** A source's panel shows its slots when the ship is at that source; there is no way to read offers from a distance. A mission comms panel that lists some offers remotely, and optional missions from Star Central, are a later idea kept in the tracker, not part of the first version.

### Still to decide for the standing list

- The chance a rolled slot is "random mission" and not "no mission". Even odds would give a starbase one or two missions on a typical visit.
- How long each state lasts. An offer should outlast the time it takes to finish a current mission and return; a "no mission" should be short enough that a base does not stay empty for long.

## Setup and availability

When an offer is worked out (a "random mission" slot being opened, a derelict's lucky looting, or a hail), its mission type goes through up to three steps:

1. **Identify**: look within the mission's reach for a valid target, or, failing that, check that one can be set up (there is room for it, and where). Identifying changes nothing on the map.
2. **Set up**: only when the player accepts, and only if the mission needs it, create the prerequisite.
3. **Skip**: if identify found no target and no way to set one up, the mission is not offered.

An offer can sit in its slot for a while, so what identify found may have changed by the time the player says yes: the pod was picked up, the rift was sealed. Identify therefore runs once more at acceptance. If the target is gone but one can be set up, setup makes it; if neither holds, the offer is withdrawn. A declined or expired offer never touched the map.

**Abandoning** a mission leaves its setup in place. The shattered hexes, the chaos unit or the re-opened rift lose their connection to the mission and become an ordinary problem in the sector. Only the mission's markers are removed.

Example, Clean at an outpost: if shattered hexes already lie around a base in reach (within 3 hexes of it), the mission is to restore those. If none do, accepting it shatters hexes around the outpost and leaves chaos among them, both scaled by the mission's level: 4 hexes plus one per level, and chaos units from the ordinary pool up to half the level's threat budget, at least one. (Starbase and outpost hexes themselves never shatter, so the damage is always around the POI, not on it.)

| Mission | Identify (already on the map) | Set up (on accept) | Skip when |
|---|---|---|---|
| Deliver, Courier | Another starbase or outpost in reach | Nothing: the cargo is implied by the mission, and nothing goes on the map | No other starbase or outpost in reach |
| Resupply | Another starbase or outpost in reach | Hand over the cargo; optionally put enemies on the route | No starbase or outpost in reach |
| Relieve | A starbase or outpost in reach with enemies already around it | Spawn a pack around a starbase or outpost in reach | No room to spawn around any base in reach |
| Evacuate | An outpost in reach, and a second base to carry its people to | Put a threat near the outpost | No outpost in reach |
| Scout | Unrevealed hexes in reach | Nothing to create | Everything in reach is revealed |
| Survey | Enough hexes of the wanted terrain in reach | Nothing to create | Too few such hexes |
| Collect | Enough cargo caches or pods in reach | Scatter the items in reach | No free hexes to scatter on |
| Salvage | A derelict in reach still holding its prize | Stock a derelict in reach with a prize, and a guard | No derelict in reach |
| Rescue | A supply pod already down in reach | Land a pod in reach | No free hex for the pod |
| Seal | An open rift in reach | Re-open a closed rift in reach | No rift in reach, open or closed |
| Repair | A free hex in reach for the platform | Hand over the part and mark the hex | No free hex in reach |
| Clean | Shattered hexes around a starbase or outpost in reach | Shatter 4 + level hexes around a base in reach and spawn chaos to half the threat budget | No hexes around a base in reach that can shatter |
| Defeat | Enough of the wanted kind in reach | Spawn a pack of that kind in reach | No room to spawn |
| Cull | An outpost in reach with fauna of the peak tier or above around it; one such creature is enough | Spawn fauna of that kind around an outpost in reach | No room to spawn around any outpost in reach |
| Bounty | Never: the target is always made for the mission | Spawn the named creature in reach | No room to spawn |
| Defend | Never | Aim spawns at the giver for N turns | Never |
| Intercept | Never | Spawn the raider out at reach, heading for the giver | No room to spawn |
| Escort | A destination POI in reach | Place the friendly token at the giver | No POI in reach |
| Run silent | A destination POI in reach | Nothing to create | No POI in reach |
| Restricted loadout | Enemies in reach | Spawn the fight | No room to spawn |

Every skip in that table is about the map: nothing in reach, or no room to set up. None is about the player. Clean needs the Restore skill, but every ship starts with it.

## Goals and timeouts

**A goal is a live condition on the world**, checked as the game goes on, not a list fixed at acceptance. Clean's goal is "no shattered hexes within range of (q, r)", where (q, r) is the mission's anchor. If the chaos unit shatters three more hexes while the player is on the way, those count too; if the player restores hexes that were never part of the setup, that counts as well. The mission does not track which hexes it made.

This is also why abandoning needs no cleanup: the mission never owned anything on the map, it only watched a condition.

**Every mission has a timeout**, counted in turns from acceptance. For most missions it is very long, there to close out a mission the player has forgotten, not to pressure them. Courier, Resupply, Rescue, Evacuate and Intercept are the ones where it is short enough to be the challenge.

Relieve's goal is the same shape as Clean's: "no enemies within range of (q, r)", with the besieged POI as the anchor. Cull's is the same again, counting only fauna of the mission's peak tier or above around an outpost. There is no minimum number: a single matching creature is a target, and a Cull with one left is not done.

**Running out the timeout is an abandon.** There is one way for a mission to end unfinished, whether the player drops it or the clock does: the markers go, and whatever is on the map stays as an ordinary problem. The clock running out is told in a lapse dialog, owed to the player like the reward dialog.

### Still to decide for goals

- The radius of Clean's "within range of (q, r)", and whether it grows with mission level.
- How long "very long" is, and whether the timeout scales with reach (a whole-map mission needs more turns than one within sight).

## Stakes and rewards

### Decided

- **Starbases and outposts stay safe.** A base cannot fall or be damaged, whatever happens to a mission about it. The stakes of a mission are in what the player gains or misses, not in what the map loses.
- **Completing a mission gives:**
  - reputation, always
  - credits, always
  - skill points, always
  - a xenotech item (the game's rare item), sometimes. Whether it does is rolled when the offer is made, and the offer says so
- **Skill points keep accumulating past 50.** Today `sp` stops at `MAX_SP` (50). That changes: the player goes on earning skill points without a ceiling, and 50 becomes the limit on how many can be applied to skills. Without this, a skill-point reward would be worth nothing to a late-game ship.
- **Reputation is one sector-wide number.** Every giver reads and raises the same reputation; there is no per-base or per-faction standing.
- **Reputation affects which missions are available.** A ship is offered missions at its reputation level and one either side (see Mission templates), so a ship with a higher reputation sees missions a lesser-known ship does not.
- **High reputation sometimes brings a mandatory mission.** Now and then a well-known ship is handed a mission it cannot decline: the price of fame. It is accepted the moment it is presented, so its setup happens then, and from there it is an ordinary mission with a timeout. Abandoning it or running out its clock costs reputation like any other, which is the only way out of it.
- **Star Central hails the ship.** There is a hailing channel from Star Central, and it is how a mandatory mission arrives: wherever the ship is, not only at a base.
- **Abandoning costs reputation.** Dropping a mission or letting its timeout run out lowers reputation. That is the stake, since the bases themselves stay safe.

### What the skill point change touches

Read from `config.js`, `index.js` and `ONTOLOGY.md`; each needs a decision when the change is made.

| Today | Why it is affected |
|---|---|
| `sp <= maxSP` is an invariant | It goes. The limit moves to the points applied: the sum of active skills' costs may not pass 50 |
| `freeSP() = sp - spent` | Needs to become the smaller of that and `50 - spent`, or Train would let the surplus be applied |
| `grantConsolation()` gives +1 SP, or 10 XP when SP is maxed | SP is never maxed, so the XP branch is never taken |
| Datacore drop chance is `4 x t x (1 - t)` with `t = sp / maxSP` | Would go negative once `sp` passes 50. Proposed: measure it over 100 instead (`t = sp / 100`), so the hump peaks at 50 points and datacores stop dropping at 100. Side effect: the early chance is about half of today's at the same `sp` (at 5 points, roughly 5% where it is 9% now) |
| The Character panel and Train show SP against its ceiling (the HUD has no skill point readout) | Two numbers now: points owned, and points applied out of 50 |
| `Player.toJSON` | No new field if `maxSP` simply changes meaning; a `SAVE_VERSION` bump only if the shape changes |

As built: `freeSP()` is the smaller of the points owned and 50, less the points applied; the consolation is always +1 SP; the datacore chance is measured over 100 points; the Character panel and Train show the points applied out of 50 and the points owned; and the player's `maxSP` field is gone, the limit being the constant `MAX_SP`, with no save version bump.

### Proposed, not decided

- **What surplus skill points are for.** Once 50 are applied, further points have no use yet, so until this is answered the skill point reward matters only to a ship still under 50. Warrior's tracker already holds the idea "give Skill Points something to be spent on", with its questions laid out: whether the sink is a true spend or an assignment that can be taken back; what it buys (a one-off heal or refill, a permanent perk, a stat point, a reroll of an offer, unlocking a held-out skill, credits); where it happens; and whether it competes with skill ranks or only soaks up leftovers. Star Warrior's tracker now carries the same idea, still unspecified.
- **Mandatory missions, the details.**
  - How often, and from what reputation upward.
  - Which types can be mandatory.
  - Whether it pays more than a chosen mission of the same level, since the player had no say.
  - There is a loop to watch: a mandatory mission the player cannot or will not do costs reputation, which makes the next one less likely. That may be the right release valve, or it may make tanking reputation the way to be left alone.
- **The hailing channel, the details.**
  - Reach needs an anchor, and a hail has no giver POI. It could be measured from the ship's position when hailed, or from the nearest starbase.
  - When a hail can come in: most simply at the start of a player turn, as a dialog, and not while the ship is engaged.
  - What else comes over the channel. It is a natural voice for things missions already need to say: a mission completed far from its giver, a timeout running short, a reputation change. Star Central could also be whose opinion the sector-wide reputation is.
  - Hail wording is flavor text, so by the text table's convention each kind of hail carries 20 variants.
- **What else reputation does.** Whether it can go below its starting value, and whether anything besides missions reads it (prices, stock, what a hermitage will teach).

## Mission templates

Each mission type in the table above is one template. A template holds no state; it is a description that the offer list turns into concrete missions.

```
MissionTemplate
  id, name, group
  channels            which delivery channels may offer it (starbase, outpost, hermitage, derelict, hail)
  levels              the mission levels it exists at (Scout might stop at 5; Bounty runs 0 to 10)
  canBeMandatory      whether Star Central may hail it
  modifiers           tight, opposed, constrained (see Template catalogue)
  params              the template's own parameters, filled in per mission name
  identify(level, anchor)   -> a target in reach, or a setup plan, or nothing (skip)
  setup(plan)               creates the prerequisite; called on accept only
  goal(mission)             -> true when the live condition holds
  difficulty(level)         what setup scales by
  timeout(level)            turns from acceptance
  rewards(level)            credits, reputation, skill points, equipment

Mission                 the active mission, made from an accepted Offer
  missionId, level      which mission it is; the template comes from the mission's def
  anchor (q, r)         what reach and "within range of" are measured from
  target                what identify found or setup made (a POI id, an enemy id, an area)
  timeoutTurn
  progress              pickups collected, hexes visited, kills counted
  mandatory
  rewardLevel           the level its rewards are paid at: its own, or higher on a windfall
```

The first version builds this in two tables. `MISSION_DEFS` holds one entry per mission name (its text keys, the POI types that may offer it, its parameters, its timeout pair, its credits factor and its card tag), and `MISSION_TEMPLATES` holds the behaviour each def's template shares: `identify`, `identifyAt` (the same for one given base, which accept uses), `setup`, `goalMet` and `goalFacts` (the live count the mission panel shows). Difficulty and rewards are not per template: one set of level curves serves every mission. There are no `levels`, `canBeMandatory` or `modifiers` fields yet, and every mission exists at every level.

The saved mission is the offer it was made from plus where and until when:

```
Mission                 as built
  missionId, level, rewardLevel
  wording, xenotech     carried over from the offer
  anchor (q, r)         what reach and "within range of" are measured from
  anchorPoiId           the base at the anchor: every first-version mission is anchored on one
  needsSetup            whether accept had to set the target up
  sourcePoiId           the base it was accepted at
  timeoutTurn
```

It has no `progress` and no `mandatory`: all five goals are conditions on the world or on where the ship is.

Working out an offer for a source is then one step: draw a level the ship's reputation allows, then try the missions the source may offer, in random order, and keep the first whose identify is not a skip and which the source is not already offering on the same anchor.

### Mission level

A mission's level is its own number, not the player's. A giver can show a level 2 and a level 5 side by side, and the player picks how far to stretch. This settles the earlier question of whose level it is.

### Reputation level

Reputation is kept as points, and the points make a reputation level on the same 0 to 10 scale as missions. A ship at reputation level R is offered missions of level R − 1, R and R + 1. The one above is shown but cannot be accepted until the ship reaches that level. Reputation opens levels and levels open reach, so a ship earns its way from missions within sight to missions across the whole map.

Abandoning costs points, and enough of that drops the level. The floor is −1: a ship there is offered level 0 missions only, which is how it climbs back.

### Difficulty: exponential in level

```
difficulty(level) = D0 x g ^ level
```

Difficulty is what setup scales by. For most templates that is a threat budget for what it spawns (the game already counts threat for fauna, chaos and derelict guards); for others it is a count (shattered hexes for Clean, items for Collect) or how tight the timeout is. Reach is separate and stays linear, level x 11.

### Rewards: polynomial in level

```
reward(level) = R0 x (level + 1) ^ p
```

One curve of this shape for each of the four rewards, each with its own R0 and p:

| Reward | What grows |
|---|---|
| Credits | The amount |
| Reputation | The amount gained; the amount lost on abandon or timeout is the same curve at the mission's real level |
| Skill points | The count, probably with a low p so it stays in single figures |
| Equipment | The chance of a xenotech item. Its quality was meant to grow too; in the first version it is any xenotech item |

### Windfall rewards

Now and then a mission pays as though it were a higher level than it is. When an offer is created, one roll decides its boost:

| Chance | Rewards are those of |
|---|---|
| 20% | the mission's level + 1 |
| 10% | level + 2 |
| 5% | level + 3 |
| 2% | level + 4 |
| 1% | level + 5 |
| 62% | the mission's own level |

Only the rewards move. Reach, difficulty, timeout and the abandon cost stay those of the real level, so a level 2 errand can pay like a level 7 job. The reward curves are polynomial and simply carry on past level 10, so a boosted level 9 mission pays at level 14 with no ceiling.

The offer card shows the boosted amounts, since the point is for the player to spot the juicy one and weigh it against the others. It does not mark them: a "Windfall" mark was built first and taken off, so working out that a job pays more than its level usually does is the player's find. The mission panel, the reward dialog and the log do not name a windfall either.

The xenotech item is rolled with the offer too, at the chance of the reward level, so a windfall makes one more likely. The card shows the outcome and never the odds: its rewards line ends "and a xenotech item" when the offer carries one and says nothing of xenotech when it does not. Which item it is, is rolled on completion.

The boost is rolled once and stays with the offer, so it cannot be fished for by re-opening a panel. It carries over to the accepted mission.

### What the two curves do together

An exponential eventually outruns any polynomial, so reward per unit of difficulty falls at the top: high-level missions pay more in total but less for the effort, and the ship's own growth has to cover the gap. Over only ten levels, though, the constants decide where that turn comes. An illustration with g = 1.5 and p = 2, in units of the level 1 value (not proposed numbers):

| Level | Difficulty | Reward | Reward per difficulty |
|---|---|---|---|
| 1 | 1.0 | 1 | 1.0 |
| 2 | 1.5 | 4 | 2.7 |
| 3 | 2.3 | 9 | 4.0 |
| 4 | 3.4 | 16 | 4.7 |
| 5 | 5.1 | 25 | 4.9 |
| 6 | 7.6 | 36 | 4.7 |
| 7 | 11.4 | 49 | 4.3 |
| 8 | 17.1 | 64 | 3.7 |
| 9 | 25.6 | 81 | 3.2 |
| 10 | 38.4 | 100 | 2.6 |

With these constants the best value sits around level 5 and the top levels are for ships strong enough not to mind. A larger g or smaller p pulls that peak down toward the early levels; the reverse pushes it past level 10 so it never turns at all.

### Delivery channels

Five channels: starbases, outposts, hermitages, a derelict's logs, and the Star Central hail. The first four are offers the player may take or leave; the hail is mandatory. The Panels section has the table.

All of them build from the same templates. A template's `channels` says which may carry it (in the first version, a def's `sources`: starbase, outpost or both).

### Still to decide for templates

- The curve constants are first guesses (see What the level sets). Playtest, then halve or double.
- Which templates exist at which levels.
- Whether a base offers every level the ship qualifies for or only the top few, so a famous ship is not shown a screen of level 1 errands.
- Whether a hail can also carry an optional offer, not only a mandatory one.

## Template catalogue

The 21 mission names come down to **four templates**, two more that need new unit behaviour, and **three modifiers**. A name is a template with its parameters filled in, so adding a mission is mostly adding a row.

### The templates

| Template | Goal | Kind of goal | Parameters |
|---|---|---|---|
| Haul | Every pickup collected, then the ship is at the dropoff | Progress: remembers which pickups are done | `pickups` (what and where), `dropoff`, `onComplete` |
| Clear | Nothing matching `filter` within `radius` of the anchor, once every wave has arrived | Live condition | `filter`, `radius`, `waves` |
| Hunt | Every target is dead, or `count` kills of a kind are made | Live condition for targets; progress for a count | `targets` or `kind` + `count`, `elite` |
| Explore | A share of the hexes around a point is revealed, or a turn is ended on each marked hex | Live condition for revealing; progress for marked hexes | `area` + `share`, or `marks` |
| Escort (later) | The escorted token is alive at the destination | Needs an allied unit and AI that targets it | `route`, `ally` |
| Intercept (later) | The raider is dead before it reaches its destination | Needs an enemy that travels to a POI | `raider`, `destination` |

This sharpens the earlier rule that every goal is a live condition. Clear, a Hunt with named targets and a revealing Explore are pure conditions on the world. Haul, a counted Hunt and a marked-hex Explore have to remember what has been done, so a mission also carries a small `progress` record, fed by three events the game already has: entering a hex, ending a turn, and a kill. The first version needs none of that: Deliver and Courier have no pickup, so their goal is only "the ship is on the dropoff hex", checked after every player action and on turn advance like any other goal.

### The modifiers

A modifier can sit on any template and raises the reward.

| Modifier | Effect | Makes |
|---|---|---|
| Tight | The timeout is short: about twice the travel time, not ten times | Courier, Resupply, Rescue, Evacuate |
| Opposed | Setup spends the threat budget on enemies at the site or on the route | Resupply, Salvage, Rescue, Evacuate, Collect |
| Constrained | A condition that must not be broken on the way: no shot fired, never engaged, point-blank only, or long-range only | Run silent, Restricted loadout |

As built, tight is not a flag on a mission. Courier's def carries its own timeout pair (twice the travel time plus 5 turns), a credits factor of 1.5 and the tag "tight" that its card shows; every other first-version def carries the normal pair, a factor of 1 and no tag.

So Run silent and Restricted loadout are not templates of their own: Run silent is a constrained Deliver, and Restricted loadout is a constrained Bounty or Clear.

### Each mission as a parameterized template

| Mission | Template | Parameters | Scales with level | Modifiers |
|---|---|---|---|---|
| Deliver | Haul | no pickup: the cargo is implied; dropoff: another starbase or outpost in reach | reach | none |
| Courier | Haul | as Deliver; credits x 1.5 | reach | tight |
| Resupply | Haul | as Deliver; dropoff is a starbase or outpost | reach, threat budget on the route | tight, opposed |
| Repair | Haul | pickup: a part handed over on accept; dropoff: a marked hex in reach; onComplete: a working platform there | reach | none |
| Salvage | Haul | pickup: looting one derelict in reach (set back to unsearched if it was explored); dropoff: the giver | reach, threat budget of the derelict's guard | opposed |
| Rescue | Haul | pickup: a pod landed in reach; dropoff: the giver | reach, threat budget near the pod | tight, opposed |
| Evacuate | Haul | pickup: an outpost in reach; dropoff: another base | reach, threat budget at the outpost | tight, opposed |
| Collect | Haul | pickups: N items scattered in reach; dropoff: the giver | reach, N, threat budget spread over the items | opposed |
| Clean | Clear | filter: shattered hexes; radius 3; anchor: a starbase or outpost in reach, the giver included | reach, hexes shattered, chaos budget | none |
| Relieve | Clear | filter: any enemy; radius 3; anchor: a starbase or outpost in reach, the giver included | reach, threat budget, peak tier | none |
| Cull | Clear | filter: fauna of the mission's peak tier or above, one being enough; radius 5; anchor: an outpost in reach, the giver included; offered by outposts only | reach, threat budget, peak tier | none |
| Seal | Clear | filter: an open rift; radius 0; anchor: the rift | reach | none |
| Defend | Clear | filter: any enemy; anchor: the giver; waves: several, a few turns apart | waves, threat budget per wave, peak tier | none |
| Bounty | Hunt | targets: one elite (a fauna of the peak tier with extra hull) and its escorts | reach, threat budget, peak tier | none |
| Defeat | Hunt | kind: a fauna tier or a chaos type; count: N | N, peak tier | none |
| Scout | Explore | area: a disc around a point in reach; share: 80% revealed | reach, disc radius | none |
| Survey | Explore | marks: N hexes of a named terrain in reach | reach, N | none |
| Run silent | Haul | as Deliver | reach | constrained |
| Restricted loadout | Hunt or Clear | as Bounty or Relieve | as the base mission | constrained |
| Escort | Escort | ally, route to a POI in reach | reach, threat budget on the route | none |
| Intercept | Intercept | raider spawned at reach, heading for the giver | reach, raider strength | tight |

### What the level sets

One table of first guesses, so there is something to play. Playtest, then halve or double.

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

Where each column comes from:

Levels now run from 0, so the reward curves use `n = level + 1`.

- **Threat budget** is a sum of enemy attack, the measure the game already uses for its fauna and chaos caps and for a derelict's guard. `6 x 1.4 ^ level`. Setup fills free hexes at the site until the sum is reached, the way a derelict search does. For scale, a derelict's guard today is the player's level x 10.
- **Peak tier** is the fauna tier setup draws around, `level + 1` of the 12 tiers (0 to 11), capped at the top one. Tier attack is already exponential in the game (3 at tier 0, 30 at tier 11), so difficulty climbs twice over: stronger creatures and more of them.
- **Clean hexes** is `4 + level`, so 5 at level 1. Clean's chaos comes from the ordinary chaos pool, to half the threat budget and at least one unit.
- **Reputation to reach this level** assumes about three completed missions per level: `3 x` the summed reputation rewards of the levels below. The 3 is the knob.
- **Credits** `10 x n ^ 1.5`. For scale: the best standard weapon costs 70, sealing a rift pays 50 to 100, a platform costs 1000.
- **Reputation** `n ^ 2`, gained on completion and lost on abandon or timeout.
- **Skill points** `round(sqrt(n))`.
- **Xenotech chance** `4% x n`, with n from the reward level. It is rolled once, when the offer is made, and the offer then either carries an item or does not. For scale: a chaos kill drops one 10% of the time, and a sealed rift always gives one.
- **Timeout** is set from the real route, not from level: with `travel` the turns the path from the giver to the anchor costs at `PLAYER_MP` a turn, a normal timeout is `10 x travel + 50` and a tight one `2 x travel + 5`.

### What reading the rules turned up

- **Restore is a starting skill.** Every ship can clear shattered terrain, so Clean is never skipped on the player's account, and it can be mandatory. The earlier notes saying otherwise are corrected.
- **There are no dormant beacons or platforms.** A beacon is removed when picked up, and a platform is either under construction or working. Repair is therefore redefined: carry a part to a marked hex, where it becomes a working platform (which goes on to destroy chaos within 5 hexes). It leaves the sector better defended, a lasting reward on top of the payment.
- **Sealing a rift is a chance, not a certainty.** The guardian must be dead, and each Restore in range then seals 40% of the time. A Seal mission inherits that.
- **Re-opening a rift is the heaviest setup there is.** A rift is a chaos spawn source with its own guardian, and the Maw cannot be sealed while any rift is open. An abandoned Seal mission that re-opened one has moved the player further from winning. That may be exactly the right weight for it, or a reason to let only high-level missions do it.
- **The game already pays for some of this.** Restoring terrain or killing a monster within 3 hexes of a starbase or outpost brings an offer of credits (the settlement reward). Clean, Cull and Relieve near a base would pay twice unless one of the two gives way. (Decided since: neither gives way, and such a mission may pay twice.)

### Still to decide for the catalogue

- Whether the settlement reward stays alongside missions, is folded into them, or is switched off while a mission covers that base.
- Whether re-opening a rift is allowed at every level.
- How much each modifier adds to the reward.
- What a Bounty's elite is, beyond extra hull: a name, a mark on its token, a guaranteed drop.
- Defend's shape: how many waves and how far apart, and whether the ship has to stay within the radius while they come.

## Panels

### One active mission

For now a ship holds one mission at a time. Everything below follows from that: there is one saved `Mission` or none, the active-mission panel shows a single mission, and an offer panel opened while a mission is active can be read but not accepted from.

### The offer panel

One panel, the same wherever a mission is offered. It is a dialog like the shop and Train dialogs, opened from a new button in the place's own dialog, and it shows the offers in that source's slots.

| Channel | Opened from | Offers | Reach anchored on |
|---|---|---|---|
| Starbase | A Missions button beside Rest, Outfitter, Broker and Train | A list; the player picks one or leaves | The starbase |
| Outpost | A Missions button in the outpost dialog | A list, as a starbase | The outpost |
| Hermitage | A button in the hermitage dialog | A list, probably short | The hermitage |
| Derelict | The loot dialog, after the derelict is searched: rarely, a mission found in its logs | One, to take or leave, on about 5% of lootings | The derelict |
| Star Central hail | Opens by itself over the hailing channel | One, mandatory: there is no decline | To be decided (the ship, or the nearest starbase) |

Each offer shows what the player needs to decide:

- the mission's name and level
- what to do, in a sentence, with the target named (which outpost, what creature); in the first version, the base it is about, by its kind and its direction from the giver
- how far the target is and in which direction
- the timeout, in turns
- the rewards: credits, reputation and skill points, at the boosted amounts when a windfall has raised them, with no mark to say so, and "and a xenotech item" when the offer carries one (never a chance)
- what abandoning it would cost in reputation
- its modifiers (tight, opposed, constrained); in the first version, the tag "tight" beside a Courier's name
- on an offer above the ship's reputation level, the level it needs

Choosing an offer accepts it: setup runs, the mission becomes the active one, and its markers appear on the map. A hail shows the same card with a single button.

If a mission is already active, the offers are still listed, so the player can see what a place has, but Accept is disabled and each card says why. An offer whose target has gone by the time it is accepted, with no room to set one up, is withdrawn, and the panel says so.

### The active mission panel

A fourth slide-in panel on the right, beside Character, Skills and Inventory, with its own HUD button and key: J, for journal (M is the world map). It shows:

- the mission's name, level and where it came from
- the goal, with live progress: shattered hexes left in the area, enemies left, and later pickups collected and hexes surveyed. A delivery has nothing to count and names its dropoff
- where to go next, as a distance and direction, and a marker on the map and the world map
- turns left before the timeout
- the rewards waiting
- an Abandon button, which states the reputation cost and asks once to confirm
- the ship's reputation, which otherwise has nowhere to be read: the points, the level they make and the points the next level needs

With no mission active it says so and still shows the reputation.

### What one active mission means for the rest

- **Hails.** Star Central cannot hand over a mandatory mission while another is active, so a hail waits until the ship is free, and its mission is built at that moment. A player could then hold a long, easy mission as a shield against the price of fame. Whether that is a fair trick or a hole is open; a hail that replaces the current mission, at no reputation cost, would close it.
- **Derelict logs.** A derelict mission is rare: about a 5% chance each time a derelict is looted, rolled then. It is a windfall on top of the loot, not something to go looking for. It is built on the fly and not kept, so one found while another mission is active cannot be taken and is gone when the dialog closes.
- **Completion.** A mission ends where its goal is met, which is often far from where it was offered. The rule built is the simplest one: the reward is paid at that moment, so the ship is free for its next mission without a trip back. It is shown in a reward dialog, not announced over the hailing channel, which does not exist yet. The dialog is owed to the player: it opens once it is the player's turn and no other dialog is up, so a delivery that lands on a base's own menu shows its reward when that menu closes, and a goal met as the turn advances shows it as the next turn starts. A lapse has a dialog of the same kind. Haul missions end at their dropoff anyway.

### Still to decide for panels

- Which templates each channel offers. A hermitage and a derelict's logs suggest different work from a starbase: a hermit might send the ship to Explore or Seal, logs might name a Bounty or a Salvage.
- Whether a hail can interrupt an active mission (see above).
- Whether rewards are paid on the spot or on return to the giver.
- The key and the HUD label for the active mission panel.

## Build order

By template, since each one built makes a batch of missions available:

1. **Clear**: Clean, Relieve, Cull, Seal, Defend. It needs an area check and the budgeted spawn the derelict search already does.
2. **Haul**: Deliver, Courier, Resupply, Repair, Salvage. It needs the progress record and the hex-entry hook (Deliver and Courier turned out to need neither).
3. **Hunt**, named targets only: Bounty.
4. **Explore**, revealing only: Scout.

Built so far: Clean, Relieve and Cull from Clear, and Deliver and Courier from Haul.

That is twelve missions from four templates and two modifiers (tight, opposed). After that: the counted and marked variants (Defeat, Survey), the rest of Haul (Collect, Rescue, Evacuate), and the constrained modifier (Run silent, Restricted loadout). Escort and Intercept come last, since they need new unit behaviour.

## Open questions

Each section above ends with its own "Still to decide" list; there are none left over.
