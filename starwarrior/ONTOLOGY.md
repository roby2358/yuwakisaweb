# ONTOLOGY.md — Star Warrior

This is the implementation reference for Star Warrior. It says what exists, what each thing
carries, how things relate, the rules as short pseudocode, the enemy agents, every
tunable number, and the de facto interface between the rules and the screen. The code
is the source of truth: where this doc and the code disagree, the code wins and the doc
gets fixed. Content tables (each skill, each item, each fixed enemy) stay in
`config.js` and `enemies.js`; this doc describes their templates and names the table.
The design story (theme, drivers, strategies) lives in `DYNAMICS.md`; decisions, their
reasoning and history live in `DECISIONS.md`. Open questions (`Q-n`) are the last section here.

**Tags.** **[D]** decided by the designer (shipped behaviour the user designed).
**[P]** proposed or inferred by Claude, pending review. **[T]** tunable number; its value
appears only in the Numbers table. **[D, unbuilt]** decided but not in the code yet.
**Serves:** names the goal (G-n), quality, or DYNAMICS driver an item exists for.

---

## §0 Purpose [D]

Star Warrior is a single-player tactical hex RPG. A lone starship explores a large
procedural sector that chaos is tearing apart from within. The ship fights on the sector
map itself, with guns only, grows stronger from fights, places and loot, and ends the run
by sealing the Maw, the wound where reality is dissolving.

### Qualities (named feelings)

- **Survival escalation** [D] — not a power fantasy. You start weak and claw your way up.
  (DYNAMICS theme.)
- **Defiance against entropy** [D] — every rift sealed and every hex restored pushes
  back against a world getting worse on its own.
- **Windfall** [D] — big, sudden gains: a strong xenotech item, a level-up heal, a derelict haul,
  a simple mission whose reward was boosted.
- **Weight of choice** [D] — few MP, few slots, little Energy; each action costs something.
- **Readability** [D] — what you can reach, hit and fear is shown on the map.
- **Room to break the game** [D] — the system is meant to have exploits. Discoverable
  rule-breaking combos of gear and skills are intended fun, and landing on one that wins
  the game is part of the windfall. Balancing is light, with no automatic floors or caps;
  a careful player loses only by getting careless.
- **Living map** [D] — hermitages and derelicts are never spent. Repeat visits use a low chance,
  not a one-time limit.

### Goals (priority order)

- **G-1 Seal the Maw and fly home.** [D] A run is won by sealing every rift, slaying
  the Unraveler, sealing the Maw, and invoking the RETURN beacon it leaves. Losing all HP
  ends the run.
- **G-2 Build a different ship each run.** [D] Procedural xenotech items, a per-run deal
  of skills (half the optional skills held out), and procedural fauna make each run's
  ship and opposition differ. (DYNAMICS: Accumulation and Windfall, Variable
  Reinforcement.)
- **G-3 Every turn is a triage decision.** [D] Movement points, Energy, skill points and
  skill slots are scarce; engagement halves MP. (DYNAMICS: Scarcity of Agency.)
- **G-4 The sector is worth defending.** [D] Chaos shatters terrain and it spreads; Restore
  and Salvage heal it; clean space fuels skills. (DYNAMICS: Guardianship, Escalating
  Commitment.)
- **G-5 Danger tracks capability.** [D] Spawn strength rises toward the Maw on a smooth
  gradient and packs scale to the player's attack, so the early game is not
  avoidance-only. (User decision on spawn engagement.)
- **G-6 Consequences are readable.** [D] Highlights, counters, badges, logs and floats
  show what happened and what can happen. (DYNAMICS: Readable Consequences.)
- **G-7 Runs from a double-clicked index.html.** [D] Plain script includes, no build, no
  server, no dependencies.

### Priorities when goals conflict [P]

G-1 > G-3 > G-2 > G-5 > G-4 > G-6 > G-7 for rules. G-7 is a hard constraint on code
structure and is never traded away. "Room to break the game" beats balance tidiness.

### Non-goals (for now)

- Multiplayer or a server. [P]
- Save migration or back-compat for old saves. [D] A version mismatch shows "New
  Version" and the save is not loaded.
- Seeded or reproducible runs. [D] `Rando` has no seed; it exists to keep the random
  functions in one place.
- Mobile/touch play. [P]

---

## §1 Entities

### GameState (top-level `let`s in `index.js`, plus two in `enemy_ai.js`)

*Serves:* G-1, G-7 — every piece of run state has one named home.

| Field | Type | Notes |
|---|---|---|
| world | GameWorld | Map, POIs, fog. |
| player | Player | The ship. |
| em | EnemyManager | Enemy list and enemy defs for this run. |
| victory | Victory | Score counters. |
| skillLibrary | SkillLibrary | Per-run skill deal (held out, taken). |
| missions | Missions | Reputation, offer slots, the active mission (`missions/ONTOLOGY.md`). |
| turn | int | Starts at 1; +1 in advanceTurn. |
| phase | 'player' \| 'enemy' \| 'dialog' | Gates input. Canvas clicks act only in 'player'. |
| gameOver, gameWon | bool | Set by endGame. |
| gameGeneration | int | +1 per gameLoop start; an old async loop whose generation is stale stops. |
| endTurnResolve | fn \| null | Resolves the player-phase promise in gameLoop. |
| selected | bool | Player token selected. |
| reachable | Map<hexKey, cost> \| null | From computeReachable. |
| attackable | Set<hexKey> \| null | From computeAttackable. |
| targeting | {skill, validHexes} \| null | skill is a skill id, `'__longrange__'` or `'__pointblank__'`. |
| combatAlerted | bool | Set by any attack or skill; cleared at player-turn start. Cancels star glare and the threat shroud nearby. |
| threatOverlay | Map<hexKey, number> \| null | Threat Scan heat map until dismissed. |
| showingWorldMap, hoveredHex, panX/panY, panning, dragCandidate, pan origin | view state | UI only. |
| missionNotices, shownMissionNotice | {title, body}[], notice \| null | View only. The mission reward and lapse dialogs still owed, oldest first, and the one on display. A notice leaves the list when its dialog is closed while it is the one on display. Emptied at new game and load. Not saved. |
| shifterFaces | WeakMap<Enemy, int> | View only. Which of its `SHIFTER_FORMS` (glyphs.js) a Rift Guardian or the Unraveler shows; picked at random when first drawn and dropped when that enemy next acts, so it changes shape between turns. Not saved. |
| ALL_EQUIPMENT | {id: Item} | Global item registry (config.js); standard items plus every xenotech item rolled this run. Saved. |
| mawDistances, mawMaxDist | Map<hexKey, cost>, number | In `enemy_ai.js`. Movement-cost distance from the Maw; rebuilt by computeMawDistances at new game and load. Derived, not saved. |
| turnTimesAll, turnTimesNonPoi | number[] | Turn-time metrics (capped at TURN_METRICS_CAP), shown on the Character panel. Not saved. |

### GameWorld (`world.js`)

*Serves:* G-1, G-4.

| Field | Type | Notes |
|---|---|---|
| hexes | Map<hexKey, Hex> | MAP_COLS × MAP_ROWS axial hexes. |
| pois | POI[] | Every point of interest, including beacons and platforms. |
| nextPoiId | int | The id the next POI takes; only goes up. Saved. |
| revealed | Set<hexKey> | Ever seen. Persists. |
| visible | Set<hexKey> | In current vision. Rebuilt on refreshVision; not saved. |
| riftsClosed | int | Count of sealed rifts and Maw. |

### Hex

*Serves:* G-4, G-6.

| Field | Type | Notes |
|---|---|---|
| q, r | int | Axial coords; key is `hexKey(q, r)` = "q,r". |
| col, row | int | Offset grid position. Generation only after placement, but kept. |
| elevation | number 0-100 | Density-map value (the field keeps the name `elevation`). Generation only; kept in the save. |
| isEdge | bool | Outer ring; always Sector Edge (`TERRAIN.EDGE`), impassable. |
| terrain | TERRAIN id | See Terrain. |
| poi | POI type \| null | Mirror of the POI on this hex. |
| cargoCache | int | Credits collected on entry; 0 = none. |
| shatteredCount | int | Shattered hexes within SHATTER_RADIUS. |
| datacore | bool | A datacore lies here. |
| xenotechItem | bool | A prize xenotech item lies here. |
| pod | icon \| false (optional) | Added when a supply pod lands here; collecting it also repairs HP. |

### POI (plain object in `world.pois`)

*Serves:* G-1, G-2, "Living map".

| Field | Type | Notes |
|---|---|---|
| q, r, type | | type is a `POI` value: starbase, outpost, derelict, rift, maw, hermitage, beacon, platform_build, platform. |
| id | int | Unique for the life of a game: taken from `world.nextPoiId` by `GameWorld.addPoi(hex, type)`, the one place a POI is created (world generation, beacons, the platform build). Removing a POI (`removePoi`) never frees its id. Not an index into `world.pois`; `GameWorld.poiById(id)` finds the POI, or undefined once it is removed. The mission system keys its slots by it and names a mission's anchor and source base by it. |
| shopItems | Item[] | Starbase (xenotech + standard) and outpost (standard only). |
| derelictState | 'new' \| 'spawned' \| 'explored' | Derelict only. |
| closed | bool | Rift and Maw. |
| guardianId | int \| null | Rift and Maw: id of the enemy whose death marks the POI ready to seal. |
| guardianDefeated | bool | Rift and Maw: set when that enemy dies; cleared on guardian respawn. |
| skill | skill id \| null | Hermitage: its standing assigned skill. Beacon: the skill it grants. |
| rolledTurn | int \| absent | Hermitage: the turn its gift and reroll chances were last rolled. |

### Player (`player.js`)

*Serves:* G-2, G-3.

| Field | Type | Notes |
|---|---|---|
| q, r | int | Position. |
| stats | {assault, tracking, reactor, hull} | Start at STARTING_STATS. |
| hp, energy | int | Bounded by maxHP(), maxEnergy(). |
| xp, level | int | Level 1..LEVEL_CAP. xp resets by the threshold on level-up. |
| credits | int | |
| equipment | {weapon, armor, device} | Item ids or null; the weapon slot may be empty (no gun mounted) [D]. Starts Worn Pulse Gun, Patched Plating, none. |
| inventory | item id[] | Starts with a Scrap Launcher. |
| learnedSkills | Set<skill id> | Everything the player knows. Starts {restore}. |
| activeSkills | Set<skill id> | Trained (usable) subset of learned. Starts {restore}. |
| skills | (skill id \| null)[SKILL_SLOTS] | Hotbar; only active skills go here. Five slots [D]. |
| sp | int | Skill points owned (starts at STARTING_SP; no maximum). At most MAX_SP of them can be applied to skills. |
| skillRanks | {skill id: 1..SKILL_MAX_RANK} | Absent = rank 1. |
| statPoints | int | Unspent stat points. |
| mp | int | Movement points left this turn. |
| warpShieldTurns, reflectTurns | int | Defensive buffs, count down at enemy-phase end. |
| evadeSkillBonus | int | The Evade skill's active bonus in percent, 0 when not raised. Set by the cast, cleared at advance turn. Not saved: a loaded game starts with 0. |
| movedThisTurn, hexesMovedThisTurn | bool, int | Charge, wall_of_steel, momentum read these. Not saved. |
| phaseStepUsedThisTurn, afterburnerUsedThisTurn | bool | Once-per-turn gates. Not saved. |
| seenDialogs | Set<string> | Once-only dialog keys and "sp:<poi id>" first-visit SP grants. |

Derived (methods): `maxHP()`, `maxEnergy()`, `maxMP()`, `vision()`, `defense(terrain)`,
`evade()`, `pointblankDamage(isChaos)`, `longrangeDamage(dist, isChaos)`, `weaponRange(terrain,
poiType)`, `effectiveHull()`, `rankOf(id)`, `skillSPCost(id)`, `appliedSP()`, `freeSP()`, `threatShroud()`. Item passives
are read with `equipped(special)` (first match), `sumEquipped(special, field)`
(stacks across armor and device) and `maxEquipped(special, field)` (the largest of the
two, 0 with none: threat_shroud, which does not stack).

### Enemy instance (in `em.enemies`)

*Serves:* G-3, G-5.

| Field | Type | Notes |
|---|---|---|
| id | int | From em.nextId. |
| type | string | Key into ENEMY_DEFS or em.creatureDefs. |
| q, r | int | Position. |
| hp, maxHp | int | maxHp is the def's hp; Maw proximity adds to the effective max. |
| homeQ, homeR | int | Spawn hex or owning rift/Maw. Guards return here. |
| turnsSinceSpawn | int | +1 each enemy phase. Nothing reads it. |
| targetQ, targetR | int \| null | Hunt target from an alarm or a swarm. |
| stunnedNextTurn | bool | Skips its next turn. |
| stunRolledThisTurn | bool | One stun roll per player turn; cleared in advanceTurn. |
| burnDamage | int | Dealt at the next enemy phase, ignoring defense, then cleared. |
| defReduction | int | Permanent defense shred. |
| noSpawn | bool | Set on the re-formed Unraveler; it is not a chaos spawn source. |

All fields are saved (the enemy list is saved whole).

### EnemyDef (template)

*Serves:* G-2, G-5. Fixed chaos defs live in `ENEMY_DEFS` (config.js): Void Stalker,
Rift Crawler, Flux Lancer, Phase Wraith, Drudge, Brute, Rift Guardian, The Unraveler.
Fauna defs are generated per run into `em.creatureDefs` (see Fauna tiers).

| Field | Type | Notes |
|---|---|---|
| name, label | string | |
| hp, attack, defense | int | |
| longrangeAttack, range | int (optional) | Long-range iff range > 0 (`enemyIsLongrange`). |
| speed | int | Steps per turn (chaos AI). |
| detectRange, aggroRange | int | Aggro uses aggroRange, else detectRange. |
| xp, credits | int | Kill rewards (credits adds to a random base). |
| behavior | string | chase, kite, teleport, guard, boss (chaos); fauna, monster, derelict-warden (fauna). Picks the AI. |
| chaosSpawned | bool | Chaos enemies: grant EN on kill, shatter terrain, get corrupted-terrain buffs, are revealed by reveal_maw. |
| teleportRange, teleportChance | | Phase Wraith. |
| guardRadius | int | Rift Guardian. |
| tier, spawnWeight, color | | Fauna only. |

### Item (template)

*Serves:* G-2, "Windfall", "Room to break the game".

| Field | Type | Notes |
|---|---|---|
| id, name, slot | | slot: weapon, armor, device. |
| type | 'pointblank' \| 'longrange' | Weapons. Display only; long-range-ness is `range > 0` (`weaponIsLongrange`). |
| damage, range | int | Weapons. |
| defense | int | Armor. |
| price | int | Buy price; sell price is derived. |
| tier | 0..4 | Standard only. |
| xenotech | bool | |
| special | string \| null | One effect id from an effect pool (xenotech only). |
| effect fields | various | The effect's magnitudes (pierceAmount, burnDamage, evadeBonus, …). |
| mpCost | 0 \| 1 \| 2 \| 'all' | Xenotech weapon variant. Absent = default by weapon kind. |
| energyCost | int | Heavy xenotech long-range weapons. |

Standard items: `WEAPONS` and `ARMORS` in config.js. Xenotech items: rolled by
`rollXenotechItem(category)` and registered in ALL_EQUIPMENT.

### Skill def (template, `SKILLS` in config.js)

*Serves:* G-2, G-3.

| Field | Type | Notes |
|---|---|---|
| id, name, desc | | |
| cost | int | Energy cost (before energy_discount). |
| mpCost | int \| 'half' \| absent | Absent = 'all' (ends the turn's movement). 'half' = floor(current MP / EVADE_MP_DIVISOR) (Evade). |
| target | SKILL_TARGET | self, pointblank, pointblank_execute, longrange, longrange_aoe, aoe_self, teleport, teleport_revealed. |
| usage | SKILL_USAGE | anytime, non_combat, pristine. |
| weaponClass | 'pointblank' \| 'longrange' \| 'direct' \| absent | Point-blank and long-range skills flow through a matching held weapon. |
| scales, tiers | string[], tuple[] | Per-rank values; `effectiveSkill(def, rank)` overlays tiers[rank-1] onto the named axes. |
| minLevel | int | Signal Trawl level gate. Read only for optional skills; every core skill carries the same value, which nothing reads. |
| core, shopOnly, beaconOnly | bool | Skill group flags. |
| shopPrice, creditsCost | int | Shop-only skills. |
| panelInvoke | bool | May be invoked from the Skills panel without a hotbar slot. |
| freeAttune | bool | Costs no SP; always active once learned; not shown in Train. |
| other constants | | e.g. duration, takePercent, reflectPercent, energyPerHit, hpPerHit, baseDamage, range. |

### SkillLibrary (`skilllibrary.js`)

*Serves:* G-2. The single authority on skill discovery, so no skill is awarded twice.

| Field | Type | Notes |
|---|---|---|
| taken | Set<skill id> | Optional skills bound to story beacons this run. |
| heldOut | Set<skill id> | Optional skills no channel may grant this run. Never shown to the player. |

### Victory (`victory.js`)

*Serves:* G-1, G-6. Counters: enemiesDefeated, guardiansDefeated, platformsCompleted,
platformKills, distanceTraveled, damageDealt, damageTaken, nearDeathMoments,
hexesRestored, settlementsRestored, derelictsExplored, creditsCollected, riftsSealed.
`score()` = Σ counter × `Victory.WEIGHTS[counter]`, rounded. `breakdown()` lists each
with its label (`Victory.LABELS`) and points.

### Missions (`missions/missions.js`)

*Serves:* G-4, "Windfall", "Living map". Jobs the ship takes at starbases and outposts.

| Field | Type | Notes |
|---|---|---|
| reputation | int | Points, sector-wide. Starts at 0; never below REPUTATION_FLOOR. Its level (−1 to MISSION_LEVEL_MAX) is `reputationLevel()`. |
| slots | Map<poi id, Slot[]> | The standing offer slots of every starbase and outpost. A slot is 'none', 'random' or a concrete offer, with an expiry turn the player is never shown. |
| active | Mission \| null | The one accepted mission: its mission id, level, reward level, wording, xenotech flag, anchor, source base and timeout turn. |

The slot, offer and mission shapes, the mission catalogue (Clean, Relieve, Cull, Deliver,
Courier), every rule (offers, accept, the live goal, complete, abandon and timeout), the
level curves and the mission numbers are in `missions/ONTOLOGY.md`, which is the reference
for this entity. It receives `missionCtx` and never reaches into `index.js` state.

### Save record (localStorage key SAVE_KEY)

`{ version: SAVE_VERSION, turn, victory, player, world, enemies, equipment
(ALL_EQUIPMENT), skillLibrary, missions }`. `missions` is `{ reputation, slots, active }`, the slots as a list of `[poi id, Slot[]]` pairs. No art is saved: every glyph is derived from data already in the record. Every persistent class has
`toJSON()` / static `fromJSON()`.

---

## §2 Relations and invariants

- Exactly one Maw POI, one Player, one GameWorld per run. [D]
- `hex.poi` equals the type of the POI at (q, r), or null; at most one POI per hex. [D]
- No two POIs of a game share an id, and a removed POI's id is never given out again
  (`GameWorld.addPoi` is the one place a POI is created; `node test/world.js`). [D]
- POIs placed at generation are at least POI_MIN_DIST apart. Beacons and platforms are
  placed later and are exempt. [D]
- Every rift is reachable from the Maw by movement (placement filters on Maw distance). [D]
- Every beacon's skill is set (never blank) and unknown to the player when placed; picking
  up a blank or known beacon throws. [D]
- A skill is in at most one of: learned, heldOut, taken-and-unlearned. Core skills are
  never held out, taken, dealt to hermitages, or offered by Signal Trawl. [D]
- `activeSkills ⊆ learnedSkills`; every non-null hotbar slot is in activeSkills. [D]
- `appliedSP() = Σ skillSPCost(active)` and `freeSP() = min(sp, MAX_SP) − appliedSP() ≥ 0`
  after any Train action (Train refuses a step it can't pay), so `appliedSP() ≤ MAX_SP`
  however many points are owned. [D]
- `sp` has no maximum. `0 ≤ hp ≤ maxHP()` and `0 ≤ energy ≤ maxEnergy()` after any equip,
  stat or heal change (each clamps). [D]
- `player.level ≤ LEVEL_CAP`. [D]
- Dimensional Rend never leaves the player below 1 HP. [D]
- No two enemies share a hex; no enemy stands on the player's hex. Enemies never move into
  starbases, outposts or platforms, except a swarm whose explicit goal is that hex. A Phase
  Wraith teleport excludes starbases and outposts only. [D]
- Rift and Maw hexes are impassable to everyone after spawn. A sealed rift or Maw hex
  becomes Nebula. [D]
- `shatteredCount` of a hex = number of shattered hexes within SHATTER_RADIUS (kept by
  shatter and restore). A distressed hex with count 0 reverts to its base terrain on the
  next restore pass. [P: maintained incrementally; not re-derived]
- A starbase or outpost hex never becomes shattered or distressed through enemy shattering,
  and its shatteredCount is not raised. [D]
- Game over ⇒ no further enemy actions this phase; the save is deleted when the loop ends. [D]
- A save with a version other than SAVE_VERSION is never loaded. [D]
- Every random draw in the loaded code goes through `Rando`; `Math.random` is called only
  in rando.js. [D]
- Determinism does **not** hold: same commands do not give the same state (no seed). [P]

---

## §3 Domain structure

### Terrain [D]

*Serves:* G-3, G-4, G-6.

Families (ids in `TERRAIN`, names in `TERRAIN_NAMES`):

| Family | Members | Notes |
|---|---|---|
| Base | Sector Edge, Open Space, Nebula, Star, Debris Field | Sector Edge is the outer ring of the map and is impassable. No terrain blocks a line of fire. |
| Special (prize) | Glittering Drift, Jewel Star, Radiant Veil | Lighter versions of space/star/nebula; hold a hidden prize. |
| Shattered | Shattered Space/Nebula/Star/Debris | Made by chaos; higher move cost. |
| Distressed | Distressed Space/Nebula/Star/Debris | Near shattered hexes; same costs as base. |
| POI terrain | Derelict, Rift, Maw | Derelict passable; Rift and Maw impassable. |

- Move cost per terrain: `MOVEMENT_COST`. Player cost: `playerMoveCost(hex)` — a starbase or
  outpost hex costs SETTLEMENT_MOVE_COST; with `strider` any finite cost above 1 becomes 1.
  The mission timeout measures its route with the same cost (`missionCtx.pathCost`).
- Defense bonus: `TERRAIN_DEFENSE_BONUS` (star family) and `POI_DEFENSE_BONUS` (starbase,
  outpost, platform) for the occupant player.
- Long-range range bonus: `TERRAIN_RANGE_BONUS` (nebula family, derelicts) and `POI_RANGE_BONUS`
  (platform).
- `RANGER_TERRAIN` lists the terrains where `ranger_defense` applies.
- `isChaosTerrain(t)`: shattered or distressed. Lookups `SHATTERED_VERSION`,
  `UNSHATTERED_VERSION`, `DISTRESSED_VERSION`, `UNDISTRESSED_VERSION` map between families.
- Star glare: the player on Star or Distressed Star lowers enemy aggro (see Agents).

### Map generation [D]

*Serves:* G-2, G-1.

1. Density map: diamond-square on a HEIGHTMAP_SIZE grid with HEIGHTMAP_ROUGHNESS,
   normalized to 0-100, sampled onto MAP_COLS × MAP_ROWS offset rows (axial q = col −
   floor(row/2)). Each hex stores its value in `elevation`.
2. Edge hexes (the outer ring) are Sector Edge. Interior hexes are sorted by density:
   open space below the SPACE_PCT percentile, nebula above.
3. STAR_SHARE of the interior count, taken from random space, becomes star hexes.
   max(DEBRIS_MIN, DEBRIS_SHARE of the interior) random nebula become debris.
4. Special hexes: PRIZE_SHARE of the interior, split evenly across space, star and
   nebula, become their special version.
5. POIs (below). Steps 1-5 repeat up to MAP_ATTEMPTS times until `_validate()` passes:
   at least one starbase and the Maw exist, every starbase has a path to the Maw, and at least
   half the starbases lie more than half of the farthest starbase's distance from the Maw. After
   the last attempt the map is kept even if invalid. [D]
6. Prizes are rolled on every special hex that holds no POI.
7. At new game (after the start is chosen): core beacons, story beacons, the skill deal,
   enemies.

### Points of interest [D]

*Serves:* G-1, G-2, "Living map".

Placement order and counts: starbases (STARBASE_COUNT range), outposts (OUTPOST_COUNT range),
derelicts (DERELICT_COUNT range), the Maw (one, against a side of the map drawn at random from `MAW_SIDES`: the passable hex deepest toward that side, ties in random order, that
fits), rifts (RIFT_COUNT range, only on hexes reachable from the Maw), hermitages
(HERMITAGE_COUNT). Each picks shuffled candidates from passable, unused hexes and skips any
within POI_MIN_DIST of an earlier POI; a type that runs out of room places fewer.

| Type | On placement | Purpose |
|---|---|---|
| Starbase | shopItems = STARBASE_XENOTECH_STOCK xenotech + STARBASE_STANDARD_STOCK standard | Full rest, Outfitter and Broker, Train, Missions, first-visit SP. |
| Outpost | shopItems = OUTPOST_STOCK standard | Half rest, outfitter, Missions, pods. |
| Derelict | derelictState 'new'; terrain → Derelict | Stir creatures, then loot. Never spent. |
| Rift | closed false; terrain → Rift; gets a Rift Guardian and crawlers | Spawns chaos until sealed. |
| Maw | closed false; terrain → Maw; gets the Unraveler | Spawns chaos until sealed. Final seal. |
| Hermitage | skill dealt by SkillLibrary | Teaches optional skills; small rest, Train, first-visit SP. |
| Beacon | skill set | Grants one skill on pickup; removed. |
| Platform build → Platform | made by the Commission Platform skill | Becomes a platform by chance; slays chaos nearby. |

The starting settlement: the starbase or outpost farthest from the Maw by movement cost,
skipping any on a nebula-family hex.

### Prize hexes [D]

Each special hex without a POI holds one prize, picked by weight from PRIZE_WEIGHTS:
credits (cargoCache in PRIZE_CREDITS range), a datacore, or a xenotech item (random category,
rolled when picked up). All share the same sparkle; each is collected once on entry.
Beacons placed at new game (core and story) prefer open space and turn that hex into
Glittering Drift, so they also sit on a special-looking hex but hold no other prize.

### Skill model [D]

*Serves:* G-2, G-3.

- **Learned → active → equipped.** A learned skill is latent until trained (made active)
  in the Train dialog; only active skills can be used or put on the hotbar. freeAttune
  skills are active the moment they are learned. Beacon pickups arrive active when the
  player has free SP; other channels give latent skills.
- **Ranks.** Active tiered skills have rank 1..SKILL_MAX_RANK. Keeping a skill active at
  rank R costs R(R+1)/2 SP (`rankSPCost`); each step up costs the target rank. freeAttune
  skills cost 0. Untiered skills stay rank 1.
- **SP sources.** STARTING_SP at start; +1 per level-up; +1 on first visit to each starbase and
  hermitage; datacores and empty Signal Trawls give +1; a completed mission gives
  `rewardSP` of its reward level (`missions/ONTOLOGY.md` "Complete"). Points owned have no
  maximum; only MAX_SP of them can be applied to skills.
- **Usage.** anytime: no limit. non_combat: no enemy within SKILL_SAFE_RADIUS. pristine:
  non_combat and the player's hex is not shattered. Phase Step and Afterburner are once per
  turn; Evade cannot be cast while its bonus is active, which makes it once per turn too.
  Dimensional Rend cannot be cast at 1 HP or less. A blocked skill's button is disabled
  and shows the reason; nothing is spent.
- **Costs.** Energy: `effectiveEnergyCost` = max(0, cost − Σ energy_discount). MP:
  `skillMpCost` = mpCost or 'all'; 'half' spends floor(current MP / EVADE_MP_DIVISOR),
  which can be 0; a weapon-class skill with a matching held weapon pays
  max(skill MP, weapon MP) (`effectiveSkillMpCost`). Some skills cost credits (creditsCost) or
  HP (Dimensional Rend) instead of or as well as Energy.
- **Dimensional Rend's HP cost.** The full cost is `rendHpCost` = effectStrength −
  REND_HP_COST_OFFSET. A player whose HP is not above it pays down to 1 HP and strikes at
  the share paid (see Skill use). The skill's preview always shows the full cost and the
  full-strength numbers, whatever the player's HP.
- **Weapon flow.** weaponClass pointblank or longrange with a matching held weapon: the skill
  uses the weapon's damage, affixes, and (long-range) the weapon's effective range. Mismatch
  or 'direct': the no-weapon damage (1), no affixes, the skill's own range.
- **Stun bucket.** Each damaging skill names a bucket: 'primary' (point-blank and Assault/Hull
  coded) or 'other'.
- The individual skills, their tiers and descriptions are the `SKILLS` table; their
  handlers are `SKILL_HANDLERS` in actions.js.
- **Formulas.** Each skill with a damage or heal number has one entry in `SKILL_FORMULAS`
  (actions.js): from the rank-resolved skill, the player's stats and the matched weapon
  damage it returns the pre-roll amount of a single hit on one target. The handler takes
  its base amount from that entry (`SkillAction.baseAmount`) and then applies its own
  rolls, multi-hit, area and riders.

### Skill groups and the per-run deal [D]

*Serves:* G-2, "Living map".

| Group | Members | Channel |
|---|---|---|
| core | `core: true` (Reroute Power, Jump Drive, Reconfigure, Retrain) | Exactly one beacon each near the start; nothing else grants them. |
| fixed | shopOnly (Starchart, Commission Platform), beaconOnly (RETURN), the starting skill (Restore) | Broker purchase; the Maw's dropped beacon; known at start. |
| optional | every other skill | Story beacons, hermitages, Signal Trawl, hermitage rerolls. |

- **Core beacons** (`placeCoreBeacons`): Reroute Power's within CHANNEL_BEACON_RADIUS of
  the start; each other core skill farther than that and within NEAR_CORE_BEACON_RADIUS.
  All reachable from the start.
- **Deal** (`deal`): shuffle the optional skills the player doesn't know; the back
  floor(n × SKILL_HELD_OUT_FRACTION) are held out. The first STORY_BEACON_SKILLS of the rest
  go to story beacons (marked taken). The remaining obtainable skills are shuffled and
  handed to the HERMITAGE_COUNT hermitages in order (distinct while they last; spare hermitages repeat one at
  random). Unfilled story beacons are removed.
- **Story beacons**: STORY_BEACON_SKILLS beacons anywhere reachable from the start.
- **Obtainable** = optional, not taken, not held out, not learned. Signal Trawl draws the
  obtainable skills with minLevel ≤ player level; hermitage rerolls draw any obtainable skill.

### Items [D]

*Serves:* G-2, "Windfall", "Room to break the game".

- **Standard**: `WEAPONS` and `ARMORS`, tiers 0-4, fixed stats, no special. Tier 0 items are
  the starting kit.
- **Xenotech** (`rollXenotechItem(category)`; category random if not given):
  - point-blank: damage in XENOTECH_DAMAGE range, one POINTBLANK_EFFECTS entry, a d6 variant:
    normal / fast (mpCost 0) / heavy (damage × 2, mpCost 'all').
  - long-range: damage in XENOTECH_DAMAGE range, range in XENOTECH_RANGE range, one LONGRANGE_EFFECTS
    entry, a d6 variant: normal (mpCost 2) / fast (mpCost 1) / heavy (damage × 2, mpCost
    'all', energyCost 2).
  - armor: defense in XENOTECH_DEFENSE range, one ARMOR_OR_PASSIVE entry.
  - device: one DEVICE_EFFECTS entry (PASSIVE_EFFECTS plus EVADE_BONUS_EFFECTS).
  - price: a per-category formula of damage/range/defense times the effect's `value`
    (the xenotech item price row in Numbers).
  - name: one of six patterns from MODES, VERBERS, VERBS, ARCHETYPES_GENERAL,
    VERBING_GENERAL, the effect's own words in EFFECT_NAMING, and a noun row chosen by
    damage or defense (POINTBLANK_ITEMS, LONGRANGE_ITEMS, ARMOR_ITEMS) or DEVICE_ITEMS.
- **Effect pools** (one `special` per item; magnitudes in the pool entry):
  - on-hit / strike: armor_pierce, energy_siphon, burn, chain, chaos_bonus, defense_shred,
    double_strike, triple_strike, double_shot, triple_shot, ignore_defense, knockback,
    lifesteal, charge, channel, reverberate, riposte, broadside, stun, splash, piercing, sniper,
    free_action, free_longrange, counter_mastery.
  - defensive armor: burning_aura, counter_deflect, evade_bonus, heal_on_kill,
    high_def_mp_penalty, last_stand, momentum, longrange_defense, longrange_immune, thorns,
    wall_of_steel.
  - threat_shroud (armor or device): the same THREAT_SHROUD_EFFECTS rows in ARMOR_EFFECTS
    and PASSIVE_EFFECTS (so an armor roll meets them twice, in ARMOR_OR_PASSIVE). Each
    carries shroudReduction; worn on both slots, the larger applies.
  - evade_bonus (armor or device): the same EVADE_BONUS_EFFECTS rows in both pools, so
    armor and device evade add up in `evade()`. Weapons never carry it.
  - passives (armor or device): energy_bonus, energy_regen, energy_discount,
    energy_signet, blink_ring, rift_jewel, chaos_attune, chaos_circlet, chaos_defense,
    disengage, displacement_immune, heal, hp_bonus, mp_bonus, opportunist, ranger_defense,
    reveal_maw, revive, soul_harvest, strider, threat_shroud, hull_bonus, vision_bonus,
    wraith_immune.
  - longrange_defense (armor): its longrangeDefenseBonus adds to defense against enemy long-range
    attacks only, summed over equipped items.
  - Inert today [P, observed]: displacement_immune has no effect; high_def_mp_penalty
    applies its MP penalty but not its defBonus (Q-1).
- **Point-blank with a long-range weapon** deals ceil(damage / LONGRANGE_POINTBLANK_DIVISOR) + Assault.
- **No weapon mounted**: damage 1.

### Enemy types [D]

*Serves:* G-4, G-5.

- **Chaos** (`ENEMY_DEFS`, all chaosSpawned): Void Stalker (chase, point-blank and long-range,
  the fast one), Rift Crawler (chase, point-blank), Flux Lancer (kite, long-range), Phase Wraith
  (teleport, point-blank), Drudge (chase, point-blank, weak), Brute (chase, point-blank and
  long-range, strong), Rift Guardian (guard, point-blank and
  long-range), The Unraveler (boss, point-blank and long-range, a chaos spawn source until its first
  death). Their stats are the rows of `ENEMY_DEFS`.
- **Fauna tiers** (`generateCreatureTypes`, per run): NUM_CREATURE_TIERS tiers. Tier i
  has attack = round(CREATURE_ATTACK_BASE × 10^(i / CREATURE_ATTACK_SPAN)) and a pair of
  creatures sharing speed 1, detect range (min(CREATURE_DETECT_MAX, CREATURE_DETECT_BASE +
  floor(attack/4))), a random aggro range from CREATURE_AGGRO_MIN to detect, xp (attack ×
  CREATURE_XP_PER_ATTACK), credits (max(1, floor(attack/3))), tier, behavior, chaosSpawned
  false:
  - **point-blank**: hp ≈ attack × CREATURE_HP_PER_ATTACK ± jitter, defense floor(attack/4),
    spawnWeight POINTBLANK_CREATURE_SPAWN_WEIGHT, a procedural name (prefix + predator + suffix).
  - **long-range**: attack and longrangeAttack = round(attack × LONGRANGE_CREATURE_ATTACK_RATIO), hp
    ≈ attack × LONGRANGE_CREATURE_HP_PER_ATTACK ± jitter (floor LONGRANGE_CREATURE_HP_MIN),
    defense floor(attack/6), range from LONGRANGE_CREATURE_BANDS by tier band (one band per
    four tiers), spawnWeight 1, a name with a band role word.
  - behavior by tier attack (`faunaBehaviorFor`): fauna below MONSTER_ATTACK,
    monster below DERELICT_WARDEN_ATTACK, else derelict-warden.
  - colors from a ColorTheory scheme, saturation shifted per role.
- **Spawn tier weights** (`spawnTierWeights`): weight = exp(−((tier − peak)/SPAWN_TIER_SIGMA)²)
  × spawnWeight.
- **Maw gradient**: `mawDistancePeak(q, r)` falls linearly from the top tier at the Maw to
  tier 0 at the farthest reachable hex (unreachable hexes: 0).
- **Maw proximity buff**: within MAW_PROXIMITY_FRACTION of mawMaxDist, enemies gain attack,
  defense and max HP rising linearly to MAW_PROXIMITY_ATTACK, MAW_PROXIMITY_DEFENSE,
  MAW_PROXIMITY_HP at the Maw.
- **Corrupted terrain buff**: a chaos enemy on shattered or distressed terrain gets
  +CORRUPT_DEFENSE defense, +CORRUPT_ATTACK point-blank and long-range attack, and heals
  CORRUPT_REGEN HP per turn up to its effective max.

### Corruption (terrain state machine) [D]

*Serves:* G-4, "Defiance against entropy".

```
base ──(chaos enemy shatters here)──▶ shattered
base ──(a shatter within SHATTER_RADIUS)──▶ distressed
distressed ──(restore pass, shatteredCount == 0)──▶ base
shattered ──(Restore / Salvage)──▶ base, or distressed if shatteredCount > 0
```
Shatter: a distressed hex under the enemy first reverts, then becomes shattered; every hex
within SHATTER_RADIUS gets shatteredCount +1 and turns distressed if it has a distressed
version. Settlements and their hexes are skipped. Special hexes, derelicts and the Sector Edge have
no shattered version and never shatter.

### Derelict lifecycle [D]

```
new ──search: creatures spawned──▶ spawned ──enter, none within DERELICT_CLEAR_RADIUS──▶ explored (loot)
new ──search: nothing spawned──▶ new (MP → 0)
explored ──search, DERELICT_RESTIR_CHANCE──▶ spawned
explored ──search, otherwise──▶ explored (MP → 0)
```
Any entry while an enemy stands within DERELICT_CLEAR_RADIUS only logs "clear them first".

### Rift and Maw lifecycle [D]

```
rift open (guardian alive) ──guardian dies──▶ ready (guardianDefeated)
ready ──no guardian within GUARDIAN_PRESENCE_RADIUS, GUARDIAN_RESPAWN_CHANCE──▶ open (new guardian)
ready ──Restore in range, RIFT_SEAL_CHANCE──▶ sealed (Nebula, loot)
maw (Unraveler alive) ──Unraveler killed, chaos units exist──▶ Unraveler re-forms elsewhere (noSpawn)
maw ──Unraveler gone, the Maw's current guardian dead, every rift sealed──▶ sealable
sealable ──Restore in range, MAW_SEAL_CHANCE──▶ sealed (Nebula, RETURN beacon dropped)
```
The Maw also respawns Rift Guardians (like a rift) when the Unraveler is absent or
farther than UNRAVELER_LEASH from it.

---

## §4 Rules

Each rule names the code that runs it. Pseudocode uses constant names; values are in §6.

### Turn loop [D]
*Serves:* G-3.
```
loop while !gameOver and generation current:
  phase = 'player'; combatAlerted = false
  if 0 < hp < NEAR_DEATH_FRACTION * maxHP: victory.nearDeathMoments++
  showMissionNotice()                   # a mission dialog owed from advanceTurn (a lapse, a goal met there)
  await endTurn()                       # Space/E/End Turn, or auto at 0 MP
  saveGame(); phase = 'enemy'
  runEnemyAiPhase()                     # see Enemy phase; ends in advanceTurn
on exit: if gameOver, deleteSave()
```
`checkEndTurn` ends the turn whenever mp ≤ 0 in the player phase (after clicks and
dialog buttons). The End Turn command on a POI hex whose type has an entry in `POI_DIALOGS`
(starbase, outpost, hermitage, derelict, beacon) re-opens that dialog instead (`hexAction`).
On any other POI hex, such as a platform, it ends the turn as it does on open space.

### Enemy phase [D]
*Serves:* G-3, G-4, G-5. (`runEnemyAiPhase`)
```
regen: hp += PLAYER_REGEN + Σheal; revive adds hp and en; en += Σenergy_regen;
       chaos_circlet: +1 en on chaos terrain          (all clamped to max)
tickBurns: each enemy with burnDamage takes it (no defense), burnDamage = 0
for enemy in copy(enemies) until gameOver:
  turnsSinceSpawn++; if stunnedNextTurn: clear it, skip
  aiFor(def.behavior).takeTurn(enemy)
warpShieldTurns--, reflectTurns-- (floor 0)
respawnGuardians(); spawnChaos(); spawnFauna(); tickPlatforms(); advanceTurn()
```

### Advance turn and engagement [D]
*Serves:* G-3.
```
turn++; missions.expireSlots()        # missions/ONTOLOGY.md "Rolling and expiring slots"
checkMissionGoal(); checkMissionTimeout()      # missions.checkMission() / checkTimeout(): "Checking the goal", then "Abandon and timeout"; each owes its dialog
mp = maxMP()
if any enemy adjacent and no disengage: mp = max(1, floor(mp / ENGAGED_MP_DIVISOR))
clear movedThisTurn, hexesMovedThisTurn, phaseStep/afterburner flags; evadeSkillBonus = 0
every enemy: stunRolledThisTurn = false
```
`maxMP()` = max(1, PLAYER_MP − high_def_mp_penalty.mpPenalty + Σmp_bonus).

### Vision and fog [D]
*Serves:* G-6. (`refreshVision`, `GameWorld.updateVision`)
```
visible = hexes within player.vision() (BASE_VISION + Σvision_bonus); revealed ∪= visible
if reveal_maw equipped: reveal the Maw hex; reveal+show each chaos enemy and its neighbours
if the Unraveler stands in visible: once-only "Unraveler sighted" dialog
```
Runs after every player move or teleport and on load. Enemies are drawn only on visible
hexes; revealed hexes keep terrain and POIs.

### Line of sight [D]
`hasLOS(a, b)`: true whenever both hexes are on the map. No terrain blocks a line of
fire, so a shot needs only range. Long-range attacks, long-range skills and enemy fire all
call this one function, which is where a fire-blocking terrain would be added.

### Reachability [D]
*Serves:* G-3, G-6. (`computeReachable`)
```
if mp <= 0: reachable = {}, attackable = {}
reachable = Dijkstra from player over playerMoveCost, enemy hexes = ∞, cost ≤ mp
attackable = long-range weapon ? longrangeTargets() : pointblankTargets()
pointblankTargets = enemies adjacent to player or to any reachable hex,
               plus (blink_ring) enemies at distance 2..blinkRange
```

### Move [D]
*Serves:* G-3. (`MoveAction`)
```
legal: reachable has (q, r)
victory.distanceTraveled += distance; player to (q, r); mp -= cost
movedThisTurn = true; hexesMovedThisTurn += cost
refreshVision(); checkHexEntry(); deselect
```

### Hex entry [D]
*Serves:* "Windfall", G-2. (`checkHexEntry`)
```
if cargoCache > 0: credits += it; cargoCache = 0; if pod: repair ceil(maxHP / POD_HEAL_DIVISOR)
if datacore: clear; grantConsolation()            # +1 SP
if xenotechItem: clear; inventory += rollXenotechItem()
if a POI is here: open it (starbase, outpost, hermitage, derelict, beacon)
```

### Point-blank shot and return fire [D]
*Serves:* G-3. (`PointblankAction`)
```
combatAlerted = true
WeaponStrike(base = pointblankDamage(target is chaos), bucket 'primary').apply(target)
if not killed and not target.stunnedNextTurn:
  c = enemyPointblankAttack(target); counter_deflect: c *= (100-pct)/100
  dealDamageToPlayer(c, attacker = target)
spend weaponMpCost(weapon)       # none 1; free_action 0; item mpCost; long-range 2; point-blank 1
```
`pointblankDamage` = weapon damage (long-range weapon: ceil(dmg / LONGRANGE_POINTBLANK_DIVISOR); none: 1)
+ Assault + chaos_bonus (vs chaos) + charge (if moved) + channel bonus + wall_of_steel (if
not moved). The surviving, unstunned target's reply (`c` above) is the return fire; a
long-range attack never draws it. The player keeps their hex whether or not the target dies.

### Move-and-attack [D]
*Serves:* G-3. (`MoveAndAttackAction`)
```
if blink_ring and 1 < dist ≤ blinkRange and a free hex next to target:
  jump there (no MP); point-blank shot with Assault + blinkBonus
else:
  move to the cheapest reachable hex adjacent to target (or stay if adjacent); pay its cost
  point-blank shot
```
The ship never advances onto a destroyed target's hex.

### Long-range attack [D]
*Serves:* G-3. (`LongrangeAction`, `computeLongrangeAttackable` → `visibleLongrangeTargets`)
```
enCost = weapon xenotech and not free_longrange/channel ? (energyCost or 1) : 0
legal: long-range weapon, energy ≥ (enCost > 0 ? 1 : 0), target enemy visible,
       distance ≤ weaponRange(terrain, poi), LOS
LongrangeStrike(base = longrangeDamage(dist, chaos), bucket 'other').apply(target)
energy -= enCost (floor 0); spend weaponMpCost(weapon)
```
`weaponRange` = weapon range + TERRAIN_RANGE_BONUS + POI_RANGE_BONUS. `longrangeDamage` =
weapon damage + Tracking + chaos_bonus + channel bonus (+ sniper at max range, added in the
strike).

### Strike pipeline [D]
*Serves:* "Room to break the game". (`Strike`, `WeaponStrike`, `LongrangeStrike`)
```
matched = held weapon kind == strike kind
dmg = base + rift_jewel (near rift/Maw) + energy_signet (at full EN; costs EN)
      + chaos_attune (on chaos terrain) [+ sniper bonus, long-range at max range]
targets = primary (hitCount from double/triple affix, or option)
  + if matched: chain/reverberate bounces, broadside neighbours, splash, piercing line
  + skill options: skillChain, skillBroadside
for each target once: skillShred; preHit (defense_shred, armor_pierce);
  hitCount × dealDamageToEnemy; onHit (lifesteal, siphon, channel self-hit;
  burn, knockback if alive); skillBurn
```
Skills never draw return fire.

### Damage to an enemy [D]
*Serves:* G-6. (`dealDamageToEnemy`)
```
rolled = Rando.bellCurve(damage)        # mean ≈ damage
def = ignoreDefense ? 0 : enemyDefense(); def = max(0, def − pierceAmount)
dealt = max(1, rolled − def); hp -= dealt; victory.damageDealt += dealt
log, sound, damage float, hit flash
rollPlayerStun(enemy, rolled, bucket, stunBonus); if hp ≤ 0: killEnemy
```
`enemyDefense` = def.defense + Maw proximity − defReduction (floor 0) + corrupted bonus.
`enemyPointblankAttack` / `enemyLongrangeAttack` = attack or longrangeAttack + Maw proximity +
corrupted bonus.

### Stun [D]
*Serves:* G-3. (`rollPlayerStun`)
```
if no bucket, enemy dead, or stunRolledThisTurn: no roll
stunRolledThisTurn = true
pct = rolled / (bucket == 'primary' ? STUN_DIVISOR_PRIMARY : STUN_DIVISOR_OTHER) × 100
    + (primary and stun weapon ? stunBonus : 0) + skill bonus
if random < min(pct, MAX_STUN_CHANCE): stunnedNextTurn = true
```

### Damage to the player [D]
*Serves:* G-3, "Survival escalation". (`dealDamageToPlayer`)
```
if long-range and longrange_immune: avoid
if warpShieldTurns > 0 and chance(warp effectStrength / 10): avoid
if chance(evade()): avoid            # evade = EVADE_PER_TRACKING × Tracking + evade_bonus summed over equipped items + evadeSkillBonus, cap MAX_EVADE
defense = playerDefense()
if long-range: defense += longrange_defense summed over equipped items   # longrangeDefenseBonus
rolled = bellCurve(damage); dealt = max(1, rolled − defense)
if point-blank, reflectTurns > 0 and chance(reflect effectStrength / 10):
  reflected = max(1, dealt × reflectPercent%); dealt = max(1, dealt × takePercent%)
hp -= dealt; then reflect / thorns hit the attacker; burning_aura burns adjacent enemies
if hp ≤ 0: endGame(lost)
```
`playerDefense` = armor defense + floor(effectiveHull / HULL_PER_DEFENSE) + floor(Assault /
ASSAULT_PER_DEFENSE) + terrain + POI + last_stand (≤ half HP) + momentum × hexes moved +
ranger_defense (ranger terrain) + chaos_defense and chaos_attune (chaos terrain).

effectiveHull (Hull + hull_bonus gear) feeds max HP and defense only. Evade reads the
Tracking stat itself; no gear raises Tracking.

**Evade skill.** Casting Evade (0 Energy, 'half' MP) sets evadeSkillBonus to the rank's
effectStrength. The bonus is a term of `evade()`, inside the MAX_EVADE cap, so it covers
the rest of the player's turn and the enemy phase; advance turn clears it. The field is
transient and not saved, although the turn-end save falls inside that window: a load
resumes in the player phase, skipping that turn's enemy phase, with no bonus up, so Evade
can be cast again.

### Kill [D]
*Serves:* "Windfall", G-2. (`killEnemy`)
```
remove enemy
if Unraveler and any chaos unit exists: replace a random chaos unit with a new Unraveler
   (noSpawn, Maw guardianId = it); give xp; dialog; stop
victory counters; credits += rand(KILL_CREDITS) + def.credits
chaos: en += 1; heal_on_kill; gainXP(def.xp + Σsoul_harvest)
opportunist: OPPORTUNIST_CHANCE for extra credits; trySpawnDatacore
monster or derelict-warden: offerSettlementReward(kill hex)
crawler or guardian: CHAOS_DROP_STANDARD standard items + CHAOS_DROP_XENOTECH_CHANCE xenotech item
if a rift/Maw names this enemy as guardian: guardianDefeated = true
```

### Skill datacore drop [D]
```
chance = DATACORE_DROP_PEAK_CHANCE × 4 × t × (1 − t), t = min(1, sp / DATACORE_SP_SPAN)
(peaks at half the span, thins out toward DATACORE_SP_SPAN points and is zero from there)
on success: datacore on a random nearest free passable non-POI hex within DATACORE_DROP_RADIUS,
never the kill hex or the player's hex
```

### XP and level-up [D]
*Serves:* G-2, "Windfall". (`gainXP`)
```
xp += amount
if xp ≥ xpForLevel(level+1) and level < LEVEL_CAP:
  level++; xp -= threshold; hp, energy = max
  statPoints += STAT_POINTS_PER_LEVEL; gainSP(1)
  show the level-up dialog (stat buttons; Done may leave points unspent)
```
`xpForLevel(L)` is the power curve given in Numbers, rounded to the nearest ten. One level
per gainXP call. Unspent stat points stay on the Character panel
[D].
Skills are never granted by levelling.

### Skill use [D]
*Serves:* G-2, G-3. (`activateSkill`, `SkillAction`)
```
legal: phase 'player', not over; skill active (hotbar slot, or panelInvoke from panel);
       energy ≥ effectiveEnergyCost; checkSkillUsage passes
RETURN: confirm dialog → endGame(won)
self / aoe_self: execute now; else targeting = getSkillTargets() (must be non-empty)
         long-range: target enemy visible, in range and LOS, as for weapon shots
execute: point-blank skill out of reach → move to the cheapest adjacent reachable hex, pay it
         energy -= cost; combatAlerted = true; run handler
         unless the handler returned false: spend effectiveSkillMpCost
```
A handler that aborts may refund the Energy (Emergency Jump with no starbase, Field Repairs or Platform on
a bad hex, Starbase Barrage away from a settlement).

Dimensional Rend's handler (`executeDimensionalRend`) pays HP and scales its strike by the
share of the cost paid:
```
cost = rendHpCost(skill); paid = min(cost, hp − 1)
if paid ≤ 0: return false                 # at 1 HP; checkSkillUsage blocks this cast first
hp -= paid; log the HP paid; if paid < cost: log that the strike is weakened
strike base = round(SKILL_FORMULAS.dimensional_rend × paid / cost)   # weapon and Hull parts together
```
The scaled base then goes through the strike pipeline as any point-blank skill's does, so the
flat equipment bonuses (rift_jewel, energy_signet, chaos_attune) are added unscaled and
each hit still deals at least 1.

### Restore and sealing [D]
*Serves:* G-1, G-4. (`executeRestore`)
```
range = RESTORE_BASE_RANGE + floor(level / RESTORE_LEVELS_PER_RANGE)
shattered = shattered hexes in range
rift = an unsealed rift (or the Maw if Unraveler gone and no rift open)
         in range with guardianDefeated
Maw in range but blocked: once-only dialog (Unraveler alive, or open rifts → reveal them)
if no shattered and no rift: abort (no MP spent)
restore hexes; en += min(deficit, n); per hex RESTORE_CREDITS_CHANCE for 1 credits
gainXP(n × RESTORE_XP_PER_HEX); offerSettlementReward(restored hexes)
if rift: chance(Maw ? MAW_SEAL_CHANCE : RIFT_SEAL_CHANCE) → closeRift, else "failed"
```
`closeRift`: closed = true, riftsClosed++, hex → Nebula, victory.riftsSealed++;
a rift gives loot (RIFT_LOOT_CREDITS range + unowned standard items + 1 xenotech, as `rollPoiLoot`); the Maw drops
the RETURN beacon on a free reachable hex within MAW_BEACON_RADIUS.

### Restoring terrain [D]
(`restoreShatteredHexes`, shared by Restore and Salvage)
```
each restored hex → base terrain
each hex within SHATTER_RADIUS of a restored hex: shatteredCount -= 1 (floor 0)
  if count == 0 and distressed → base
restored hex with count > 0 → distressed
```

### Enemy shattering [D]
*Serves:* G-4. (`tryTerrainShatter`, after each chaos enemy's turn; the shattering itself is `GameWorld.shatterHex`, which Clean mission setup also uses)
```
if chaos and chance(SHATTER_CHANCE):
  shatterHex(the hex under the enemy):
    only if its terrain, distress taken off, has a shattered version and it isn't a settlement (canShatter):
    → shattered; each hex within SHATTER_RADIUS (not a settlement):
      shatteredCount++, base → distressed
```

### Guardian respawn [D]
```
for each unsealed rift or Maw:
  Maw: skip while the Unraveler lives within UNRAVELER_LEASH
  skip if a Rift Guardian is within GUARDIAN_PRESENCE_RADIUS or the hex is occupied
  chance(GUARDIAN_RESPAWN_CHANCE): spawn guardian on the POI; guardianId = it;
    guardianDefeated = false
```

### Chaos spawning [D]
*Serves:* "Escalating Commitment". (`spawnChaos`, `chaosSpawnSources`)
```
sources = every open rift
        + the Maw while unsealed (whatever has happened to the Unraveler)
        + the Unraveler unless noSpawn (the original, until its first death)
none → none
once a turn: chance(CHAOS_SPAWN_CHANCE) →
  source = uniform draw from sources
  rift or Maw, and em.chaosThreat() ≥ CHAOS_THREAT_CAP: none
  pool = CHAOS_SPAWN_POOL (drop the wraith when wraiths ≥ WRAITH_CAP)
  one pool enemy (uniform draw over the pool's slots) on nearestFreeHex(source)
  home: the rift for a rift spawn; its own spawn hex for a Maw or Unraveler spawn
  Unraveler spawn: log log_unraveler_spawns (rift and Maw spawns are silent)
```
The one roll covers the whole map, so the spawn rate stays the same as rifts are sealed
and falls on fewer sources, ending at the Maw. Every source has equal weight; while the
original Unraveler lives, it and the Maw are two entries. The Unraveler searches outward
from wherever it stands and ignores the threat cap; a rift or the Maw stays in the draw at
the cap, and a draw that lands on one then spawns nothing that turn. The Unraveler leaves the
draw at its first death, whether or not it re-forms; the Maw carries on as a capped source
until it is sealed, so with every rift sealed and the Unraveler slain once, every
successful roll lands on the Maw. Once the Maw is sealed there are no sources.
`nearestFreeHex(source)`: search outward from the source over passable hexes, a step at a
time, passing through occupied ones; take a random hex among the nearest free ones (passable
and unoccupied), never the source itself. A crowded source spawns further out; if no free hex
can be reached, nothing spawns.
`chaosThreat` / `faunaThreat` (EnemyManager) = Σ def.attack over chaos / fauna enemies.

### Fauna spawning and packs [D]
*Serves:* G-5. (`spawnInitialCreatures`, `spawnFauna`, `pickSpawnPack`, `spawnPack`)
```
initial: until faunaThreat ≥ FAUNA_THREAT_CAP or no candidates: pick a random hex
  (not visible, not POI, not shattered, farther than SPAWN_SAFE_DISTANCE from player); spawn a pack
per turn: if faunaThreat < cap and chance(FAUNA_SPAWN_CHANCE): one pack at a random such hex
pack: type = weighted(spawnTierWeights(creatureDefs, mawDistancePeak(hex)))
      size = max(1, ceil(bellCurve(player.pointblankDamage(false)) / def.attack))
      first at hex, rest on free hexes within PACK_RADIUS, adjacent first
```

### Initial chaos placement [D]
(`spawnInitial`) INITIAL_STALKERS Void Stalkers and INITIAL_LANCERS Flux Lancers on random
passable hexes farther than INITIAL_SAFE_DISTANCE from the player; the Unraveler on the
Maw; a Rift Guardian on each rift plus RIFT_CRAWLERS crawlers within
RIFT_CRAWLER_RADIUS.

### Derelict search [D]
*Serves:* "Living map", "Windfall". (`tryDerelictInteraction`, `spawnDerelictCreatures`; the fill is `spawnToThreat` in enemies.js, which mission setup also uses)
```
on entry: if any enemy within DERELICT_CLEAR_RADIUS: log, stop
new: Search → spawn; if nothing spawned, mp = 0
spawned: loot → explored, derelictsExplored++, rollPoiLoot(DERELICT_LOOT_CREDITS), Continue: mp = 0
explored: Search → chance(DERELICT_RESTIR_CHANCE) spawn, else nothing; if nothing, mp = 0
spawn: peak = min(top tier, mawDistancePeak + DERELICT_TIER_BIAS); fill free hexes within
       DERELICT_CLEAR_RADIUS until Σattack ≥ level × DERELICT_THREAT_PER_LEVEL; any → 'spawned'
```
`rollPoiLoot`: credits in range, standard items the player doesn't own (the poi loot standard
count in Numbers), 1 xenotech item.

### Starbase visit [D]
*Serves:* G-3, "Windfall".
```
first visit to this starbase: gainSP(1)
Rest: hp, energy = max; mp = 0
Outfitter / Broker: shop (Done: mp = 0); Train: Train dialog (Done: mp = 0); Leave: free
Missions: the base's mission offers (missions/ONTOLOGY.md "Opening the offer panel"); free
```

### Outpost visit and Field Repairs [D]
```
outpost entry: chance(OUTPOST_POD_CHANCE) a supply pod (credits in POD_CREDITS) lands on an adjacent hex
Rest: heal floor(maxHP × OUTPOST_REST_FRACTION) hp and en likewise; mp = 0
Outfitter: standard shop; Missions: the base's mission offers, free; Leave: free
Field Repairs skill (non-POI hex, not distressed): pod chance on self, rest with fraction 1 / effectStrength
every rest caps hp and en at their maximums and logs the amounts
```

### Hermitage visit [D]
*Serves:* G-2, "Living map". (`showHermitageDialog`; `showHermitageMenu` is the one place the dialog opens)
```
first visit to this hermitage: gainSP(1)
fresh = hermitage.rolledTurn ≠ turn; hermitage.rolledTurn = turn   # the two chances roll once per hermitage per turn
if fresh and chance(HERMITAGE_GIFT_CHANCE): a xenotech item, hermitage unchanged; stop
if hermitage.skill unknown: offer it
else if fresh and chance(HERMITAGE_REROLL_CHANCE) and an obtainable skill exists: hermitage.skill = it; offer it
else: "nothing to teach"
buttons, stacked top to bottom: Learn (only when a skill is offered), Rest, Train, Leave
Learn: learnSkill (latent unless freeAttune); mp = 0
Rest: heal max(1, floor(maxHP × HERMITAGE_REST_HP_FRACTION)) hp and
      ceil(maxEnergy × HERMITAGE_REST_EN_FRACTION) en, each capped at max; mp = 0.
      Always available and unlimited; no pod chance; an offered skill stays for the next visit
Train: Train dialog.  Leave: free
```

### Beacon pickup [D]
```
throw if the beacon has no skill or the skill is known
remove the beacon; learnSkill(skill, active if free SP > 0); dialog
```

### Shops [D]
*Serves:* G-2. (`showShopDialog`)
```
on open: chance(SHOP_NEW_ITEM_CHANCE) add a fresh xenotech item to this POI's stock
list stock items not owned and matching the shopkeeper (Outfitter: standard; Broker: xenotech; `SMITHS` in index.js)
broker also lists unbought shopOnly skills at shopPrice
buy: credits ≥ price → credits -= price, item to inventory (stock remains)
sell: only items of the shopkeeper's kind, for sellPrice = max(1, floor(price × SELL_PRICE_RATIO))
each sell row also has Equip: equipFromInventory(item), clamp HP/EN, redraw (no new-stock roll); free
outfitter: Sell All standard.  Done: mp = 0
```

### Train [D]
*Serves:* G-2, G-3. (`showTrainDialog`; at starbases, hermitages, or via Retrain)
```
header: freeSP, appliedSP out of MAX_SP, and sp owned
list learned non-freeAttune skills: latent | trained (with rank)
freeSP = min(sp, MAX_SP) − appliedSP, so points owned past MAX_SP cannot be applied
→ on latent: needs freeSP ≥ 1 → active at rank 1
→ on active tiered, rank < SKILL_MAX_RANK: needs freeSP ≥ rank+1 → rank++
← on active: rank > 1 → rank--; rank 1 → latent (cleared from hotbar)
Done: mp = 0
```

### Signal Trawl and consolation [D]
```
Signal Trawl: chance(effectStrength %) → offer up to SIGNAL_TRAWL_OFFERS from poolSkills; pick one
            (latent); empty pool → grantConsolation
grantConsolation: gainSP(1)
```

### Settlement reward [D]
*Serves:* G-4, "Defiance against entropy". (`offerSettlementReward`)
```
first starbase/outpost within SETTLEMENT_REWARD_RADIUS of any origin hex:
  dialog offering rand(SETTLEMENTS[type].reward) credits; Accept: credits += it,
  settlementsRestored++. At most one offer per call.
```
Called for restored hexes (Restore) and for monster / derelict-warden kills. It fires
whether or not a mission is active, so a Clean, Relieve or Cull near a base can pay twice. [D]

### Platforms [D]
*Serves:* G-4. (`executePlatform`, `tickPlatforms`)
```
commission: credits ≥ creditsCost, no POI here, passable, a starbase or outpost visible
  → credits -= creditsCost; POI platform_build here
each turn: each build: chance(PLATFORM_BUILD_CHANCE) → platform, platformsCompleted++
           each platform: kill (killEnemy, byPlatform) a random nearest chaos enemy within
           PLATFORM_KILL_RANGE
```
Platform kills give the player the normal kill rewards.

### New game [D]
*Serves:* G-1, G-2. (`initGame`)
```
stop old loop; reset state and ALL_EQUIPMENT; world.generate()
start = farthest settlement from the Maw not on nebula
new SkillLibrary; placeCoreBeacons(start); STORY_BEACON_SKILLS empty story beacons
player = new Player(start); deal(storyBeacons, hermitages, learned); drop unfilled beacons
refreshVision; computeMawDistances; missions = new Missions, slots dealt (missions/ONTOLOGY.md "New game")
creature tiers; spawnInitial; spawnInitialCreatures
deleteSave(); gameLoop()
```

### Save, continue, version [D]
```
saveGame at each player-turn end (before the enemy phase)
saveIsCurrent = a save exists and its version == SAVE_VERSION
intro: Continue enabled iff saveIsCurrent; label "New Version" when a save exists but isn't
Continue → loadGame: restore registry and classes; computeMawDistances; refreshVision
```
Bump SAVE_VERSION by 1 on any change that breaks old saves; never migrate.

### Victory and defeat [D]
*Serves:* G-1. (`endGame`)
```
won: RETURN confirmed.  lost: hp ≤ 0 (enemy hit, return fire, or channel self-damage)
gameOver = true; endgame overlay: turns, level, victory.breakdown(), score; New Game
```

---

## §5 Agents (enemy AI)

*Serves:* G-5, G-3. Enemy AI (`enemy_ai.js`) acts under the same movement, LOS and
damage rules as the player. It reaches game state only through `enemyAiCtx`. One AI
object per behavior bucket, picked by `aiFor(def.behavior)`: fauna → FaunaAI,
monster → MonsterAI, derelict-warden → DerelictWardenAI, anything else → ChaosAI.

### Information limits [D]

- Enemies know the player's exact position at all times. Aggro is a pure distance check
  (no fog, no LOS). Firing asks `hasLOS`, which is always clear. [D]
- Aggro range = aggroRange or detectRange, less the player's threat shroud
  (`player.threatShroud()`: the largest shroudReduction among equipped threat_shroud
  items, 4, 5 or 6; armor and device do not stack), floor 0. Star glare adds on top: the
  player on a star hex lowers it by a further STAR_STEALTH (floor 0), and Phase Wraiths
  lose aggro entirely. Every AI class applies it through `EnemyAI.starModifiedAggro`;
  `starGlare(def)` is what it takes off (STAR_STEALTH, or everything from a teleporter).
- At aggro range 0 an enemy never notices the ship, even adjacent: it does not move on
  the ship, raise the alarm or fire. An enemy that has not noticed the ship does not
  attack it on its turn (ChaosAI's attack is gated on aggro, as the fauna chase is).
  Return fire to the player's point-blank shot is not an aggro check and still lands.
- Opening fire sees through both: while combatAlerted (any attack or skill this turn), an
  enemy within ALERT_RADIUS uses its full range, with neither shroud nor glare.
- A Phase Wraith (aggroRange 30) still finds a ship under the deepest shroud; only star
  glare hides the ship from it. `node test/stealth.js` holds this whatever the numbers.
- An enemy already hunting a target hex (alarm or swarm) keeps marching to that hex
  whatever its aggro range; it attacks on arrival only if it notices the ship.
- Enemies read each other's positions (occupied set) and their own home.
- Enemies don't read the player's HP, gear, or skills.

### Shared moves [D]

- **Alarm** (`soundAlarm`): an aggroed enemy sets its target to the player's hex and sets
  the same target on every enemy within ALARM_RADIUS.
- **Hunt** (`tryHuntTarget`): with a target, step toward it by A*; within
  HUNT_COLD_RADIUS the target clears.
- **Aggro chase** (`tryAggroChase`, fauna buckets): if in aggro, alarm; a long-range
  creature with a shot (distance > 1, ≤ range, LOS) fires and holds; otherwise step toward
  the player avoiding shattered hexes, and point-blank if adjacent.
- **Enemy point-blank** (`doEnemyPointblank`): every point-blank attack an enemy makes on its own turn,
  from any AI, goes through this one rule:
  ```
  dealDamageToPlayer(enemyPointblankAttack(enemy), attacker = enemy)
  for each reply in POINTBLANK_REPLIES, in order:
    stop if player.hp ≤ 0 or enemy.hp ≤ 0
    if the player has reply.special equipped: run it
  ```
  Every reply is one strike (`runPointblankReply`), differing only in its strength:
  ```
  rolled = bellCurve(weapon damage, or 1 with no weapon, + Assault)
  dealt = max(1, strength(rolled) − enemyDefense); enemy.hp -= dealt; killEnemy at hp ≤ 0
  ```
  The replies, in order: **counter_mastery**, strength = rolled; then **riposte**,
  strength = floor(rolled / RIPOSTE_DIVISOR) + the weapon's riposteDamage. A player with
  both gets both, riposte only if the enemy survived counter_mastery. A reply runs
  whether the hit landed or was avoided (evade, Warp Shield). Enemy long-range attacks run no
  replies, and neither does the enemy's return fire to the player's own point-blank shot.
- **Movement limits**: passable, unoccupied, not the player's hex, not a starbase, outpost or
  platform (a swarm's goal hex excepted). Fauna never wanders or chases onto shattered
  hexes; hunting a target by A* can cross them.

### FaunaAI [D]
```
aggro chase → else hunt target → else chance(FAUNA_WANDER_CHANCE) wander
```

### MonsterAI [D]
```
aggro chase → else hunt target
→ else nearest settlement within MONSTER_LURK_RADIUS: wander (lurk)
→ else within ownRange × SETTLEMENT_HUNT_FACTOR: step toward it → else wander
```

ownRange is the enemy's aggroRange or detectRange as its def gives it (`EnemyAI.ownRange`;
the radius is `EnemyAI.huntRadius`). The threat shroud and star glare lower only the
aggro range that notices the ship, never this radius, here or for the warden below.

### DerelictWardenAI [D]
```
aggro chase
→ else nearest derelict within DERELICT_PATROL_RADIUS: chance(DERELICT_PATROL_CHANCE) patrol around it
→ else within ownRange × SETTLEMENT_HUNT_FACTOR: step toward it
→ else chance(GUARDIAN_WANDER_CHANCE) wander
```

### ChaosAI [D]
```
heal CORRUPT_REGEN on corrupted terrain; compute aggro (stealth rules above)
teleport (Phase Wraith, in aggro, no wraith_immune, chance teleportChance):
  jump to a free passable non-settlement hex within teleportRange of the player
if in aggro: alarm
move: not guard, not aggro → hunt target or swarm; else up to speed steps by behavior
attack (only if the ship is within aggro after the move):
        kite fires with chance KITE_FIRE_CHANCE if it has a shot;
        others point-blank if adjacent, else fire if long-range with a shot
then: terrain shatter
```
Step by behavior: **guard** returns home beyond guardRadius, else steps toward the player
only while staying within guardRadius; **kite** backs off under KITE_MIN_DIST, closes
beyond KITE_MAX_DIST, else holds, and wanders (chance WANDER_CHANCE) out of aggro;
**boss** steps toward the player in aggro; **chase** steps toward the player in aggro,
else wanders (WANDER_CHANCE). A chaos enemy's point-blank is the shared
enemy point-blank rule above.

**Swarm** (`trySwarmTrigger`): with SWARM_ALLIES or more chaos allies within
SWARM_RADIUS, pick one of the nearest settlements by SWARM_WEIGHTS and hunt toward it.
The Unraveler swarms too.

### Commitment [D]
Alarm and swarm targets persist across turns (saved on the enemy) until the enemy comes
within HUNT_COLD_RADIUS of them. Guards never hunt or swarm. Stunned enemies skip their
whole turn.

---

## §6 Numbers [T]

Every tunable number, by code name, except the mission numbers (slot counts and durations,
the windfall odds, the level curves, the timeout factors), which are constants in
`missions/missions.js` and listed in the Numbers table of `missions/ONTOLOGY.md`. A row whose name is an upper-case constant or a function
is defined under that name in the file its Code column gives. A row named in lower case
(the xenotech item price, the enemy animation delays) has no constant: it is a
literal or formula written in place in the function it cites.
Content-table numbers (each skill's tiers and costs, each item's stats, each fixed enemy's
stats, effect magnitudes) stay in `SKILLS`, `WEAPONS`, `ARMORS`, the effect pools and
`ENEMY_DEFS`. Decisions about these numbers, as they are written up, live in DECISIONS.md.

| Name | Value | Unit | Code |
|---|---|---|---|
| HEX_SIZE | 24 | px | config.js |
| MAP_COLS × MAP_ROWS | 100 × 100 | hexes | config.js |
| HEIGHTMAP_SIZE / HEIGHTMAP_ROUGHNESS | 129 / 0.55 | | config.js; used in world._generateRectGrid |
| SPACE_PCT | 0.85 | density percentile (open space below, nebula above) | config.js; used in world._assignTerrain |
| STAR_SHARE | 0.10 | of interior | config.js; used in world._assignTerrain |
| DEBRIS_SHARE / DEBRIS_MIN | 0.02 / 2 | of interior / hexes | config.js; used in world._assignTerrain |
| PRIZE_SHARE | 0.01 | of interior, split 3 ways | config.js; used in world._placeSpecialHexes |
| PRIZE_WEIGHTS | credits 7, datacore 2, xenotech item 1 | weight | config.js; used in world._placePrizes |
| PRIZE_CREDITS | 10-20 | credits | config.js; used in world._placePrizes |
| MAP_ATTEMPTS | 20 | tries | config.js; used in world.generate |
| POI_MIN_DIST | 10 | hexes | config.js; used in world._placePOIs |
| STARBASE_COUNT / OUTPOST_COUNT / DERELICT_COUNT / RIFT_COUNT | 4-6 / 8-12 / 12-20 / 6-8 | | config.js; used in world._placePOIs |
| HERMITAGE_COUNT | 12 | hermitages | world.js |
| STARBASE_XENOTECH_STOCK / STARBASE_STANDARD_STOCK / OUTPOST_STOCK | 2-3 / 2-3 / 2-3 | items | config.js; used in world shop generators |
| BASE_VISION | 6 | hexes | config.js |
| PLAYER_MP | 4 | MP | config.js |
| STARTING_STATS | assault 3, tracking 3, reactor 2, hull 3 | | config.js |
| maxHP(hull) | 50 + 10 × hull | HP | config.js |
| maxEnergy(reactor) | 5 + 2 × reactor | EN | config.js |
| STAT_POINTS_PER_LEVEL | 3 | points | config.js |
| xpForLevel(L) | round(50 × L^1.8 / 10) × 10 | XP to reach level L | config.js |
| LEVEL_CAP | 10 | level | config.js; used in index.gainXP |
| HULL_PER_DEFENSE / ASSAULT_PER_DEFENSE | 3 / 5 | stat per +1 def | config.js; used in player.defense |
| EVADE_PER_TRACKING | 2 | % per Tracking | config.js; used in player.evade |
| MAX_EVADE | 90 | % | config.js |
| Evade skill bonus by rank | 20 / 30 / 40 / 50 / 60 | % evade | config.js (`SKILLS.evade.tiers`) |
| EVADE_MP_DIVISOR | 2 | | config.js; a 'half' MP cost spends floor(current MP / this) |
| REND_HP_COST_OFFSET | 4 | HP | config.js; used in actions.rendHpCost (Dimensional Rend's full HP cost = effectStrength − this) |
| MAX_STUN_CHANCE | 90 | % | config.js |
| STUN_DIVISOR_PRIMARY / STUN_DIVISOR_OTHER | 40 / 60 | damage per 100% | config.js |
| LONGRANGE_POINTBLANK_DIVISOR | 4 | | config.js; used in player.pointblankDamage |
| RIPOSTE_DIVISOR | 2 | | config.js; used in the riposte point-blank reply (enemy_ai.js) |
| STARTING_SP / MAX_SP | 5 / 50 | SP | config.js; SP owned at the start (Player constructor) / the most SP that can be applied to skills (player.freeSP) |
| SKILL_SLOTS | 5 | slots | index.js |
| SKILL_MAX_RANK | 5 | rank | config.js |
| SKILL_SAFE_RADIUS | 2 | hexes | config.js; used in index.checkSkillUsage |
| SKILL_HELD_OUT_FRACTION | 0.5 | | skilllibrary.js |
| STORY_BEACON_SKILLS | 6 | beacons | skilllibrary.js |
| CHANNEL_BEACON_RADIUS / NEAR_CORE_BEACON_RADIUS | 11 / 50 | hexes | skilllibrary.js |
| HERMITAGE_GIFT_CHANCE / HERMITAGE_REROLL_CHANCE | 0.02 / 0.02 | per hermitage per turn | config.js; used in index.js |
| HERMITAGE_REST_HP_FRACTION / HERMITAGE_REST_EN_FRACTION | 0.25 / 0.5 | of max (hp floored, min 1; en rounded up) | config.js; used in index.js |
| SIGNAL_TRAWL_OFFERS | 3 | skills | config.js; used in index.showSkillChoiceDialog |
| DATACORE_DROP_PEAK_CHANCE | 0.25 | | index.js |
| DATACORE_SP_SPAN | 100 | SP | index.js; SP owned at which datacores stop dropping |
| DATACORE_DROP_RADIUS | 5 | hexes | config.js; used in index.trySpawnDatacore |
| SELL_PRICE_RATIO | 0.4 | | config.js |
| SHOP_NEW_ITEM_CHANCE | 0.03 | per shop open | config.js; used in index.showShopDialog |
| XENOTECH_DAMAGE / XENOTECH_RANGE / XENOTECH_DEFENSE | 2-6 / 3-5 / 2-6 | | config.js; used in config.rollXenotechItem |
| xenotech item price | point-blank (dmg+1)×60×value; long-range (dmg+range+1)×30×value; armor (def+1)×60×value; device (two rolls of 0-100, summed)×value | credits | config.rollXenotechItem |
| KILL_CREDITS | 1-5 (+ def.credits) | credits | config.js; used in index.killEnemy |
| OPPORTUNIST_CHANCE / opportunist credits | 0.25 / 3-8 | chance / credits | config.js (the chance); both used in index.killEnemy, the credits range a literal there |
| CHAOS_DROP_STANDARD / CHAOS_DROP_XENOTECH_CHANCE | 0-3 / 0.10 | | config.js; used in index.killEnemy |
| DERELICT_LOOT_CREDITS / RIFT_LOOT_CREDITS | 5-20 / 50-100 | credits | config.js; used in index.js |
| poi loot standard count | 1-3 | items | index.rollPoiLoot |
| DERELICT_CLEAR_RADIUS | 2 | hexes | config.js; used in index.derelictEnemiesNearby |
| DERELICT_TIER_BIAS | 2 | tiers | index.js |
| DERELICT_THREAT_PER_LEVEL | 10 | attack per level | config.js; used in index.spawnDerelictCreatures |
| DERELICT_RESTIR_CHANCE | 0.10 | per search | config.js; used in index.tryDerelictInteraction |
| SETTLEMENT_REWARD_RADIUS | 3 | hexes | config.js; used in index.offerSettlementReward |
| SETTLEMENTS reward | starbase 5-20, outpost 1-10 | credits | index.js |
| OUTPOST_REST_FRACTION | 0.5 | of max | config.js; used in index.showOutpostDialog |
| OUTPOST_POD_CHANCE / POD_CREDITS | 0.25 / 1-3 | | config.js; used in index.trySpawnOutpostPod |
| POD_HEAL_DIVISOR | 10 | maxHP / n | config.js; used in index.eatPod |
| SETTLEMENT_MOVE_COST | 1 | MP | config.js; used in index.playerMoveCost |
| ENGAGED_MP_DIVISOR | 2 | | config.js; used in index.advanceTurn |
| NEAR_DEATH_FRACTION | 0.10 | of max HP | config.js; used in index.startPlayerTurn |
| PLAYER_REGEN | 1 | HP per turn | config.js; used in enemy_ai.regenPlayerAtPhaseStart |
| RESTORE_BASE_RANGE / RESTORE_LEVELS_PER_RANGE | 1 / 3 | | config.js; used in actions.executeRestore |
| RESTORE_CREDITS_CHANCE / RESTORE_XP_PER_HEX | 0.16 / 3 | | config.js; used in actions.executeRestore |
| RIFT_SEAL_CHANCE / MAW_SEAL_CHANCE | 0.40 / 0.20 | per Restore | config.js; used in actions.executeRestore |
| MAW_BEACON_RADIUS | 3 | hexes | config.js; used in index.sealMaw |
| prospect strike chance / strike radius / deposit | 0.2 / 4 / 10 | per cast / hexes / credits | actions.executeProspect |
| salvage credits per hex | 1-10 | credits | actions.executeSalvage |
| threat scan threat radius | 3 | hexes | actions.executeThreatScan |
| PLATFORM_BUILD_CHANCE / PLATFORM_KILL_RANGE | 0.10 / 5 | per turn / hexes | index.js |
| SHATTER_CHANCE / SHATTER_RADIUS | 0.02 / 3 | per chaos turn / hexes | config.js; used in enemy_ai.tryTerrainShatter and world.shatterHex |
| CORRUPT_DEFENSE / CORRUPT_ATTACK / CORRUPT_REGEN | 2 / 3 / 1 | | config.js; used in index.enemyDefense/Attack, ChaosAI |
| MAW_PROXIMITY_FRACTION | 0.5 | of mawMaxDist | config.js; used in enemy_ai.mawProximityBonus |
| MAW_PROXIMITY_ATTACK / MAW_PROXIMITY_DEFENSE / MAW_PROXIMITY_HP | 20 / 10 / 20 | at the Maw | config.js; used in enemy_ai.mawProximityBonus |
| NUM_CREATURE_TIERS | 12 | tiers | enemies.js |
| CREATURE_ATTACK_BASE / CREATURE_ATTACK_SPAN | 3 / 11 | atk = base × 10^(i/span) | config.js; used in enemies.generateCreatureTypes |
| CREATURE_DETECT_BASE / CREATURE_DETECT_MAX / CREATURE_AGGRO_MIN | 4 / 7 / 3 | hexes | config.js; used in enemies.generateCreatureTypes |
| CREATURE_XP_PER_ATTACK / CREATURE_HP_PER_ATTACK | 2 / 4 (±3) | | config.js; used in enemies.generateCreatureTypes |
| LONGRANGE_CREATURE_ATTACK_RATIO / LONGRANGE_CREATURE_HP_PER_ATTACK / LONGRANGE_CREATURE_HP_MIN | 0.75 / 2.5 (±2) / 4 | | config.js; used in enemies.longrangeCreatureDef |
| POINTBLANK_CREATURE_SPAWN_WEIGHT | 0.4 | long-range fauna weigh 1: about three quarters of fauna shoot | enemies.js |
| LONGRANGE_CREATURE_BANDS | ranges 2 / 3 / 4, four tiers each | hexes | enemies.js |
| MONSTER_ATTACK / DERELICT_WARDEN_ATTACK | 20 / 30 | attack | config.js; used in enemies.faunaBehaviorFor |
| SPAWN_TIER_SIGMA | 2 | tiers | config.js; used in enemies.spawnTierWeights |
| FAUNA_THREAT_CAP / FAUNA_SPAWN_CHANCE | 1000 / 0.20 | attack sum / per turn | config.js; used in enemies.js |
| SPAWN_SAFE_DISTANCE / PACK_RADIUS | 6 / 2 | hexes | config.js; used in enemies.js |
| INITIAL_STALKERS / INITIAL_LANCERS / INITIAL_SAFE_DISTANCE | 2d4 / 1d3 / 5 | | config.js; used in enemies.spawnInitial |
| RIFT_CRAWLERS / RIFT_CRAWLER_RADIUS | 1-2 / 2 | | config.js; used in enemies.spawnInitial |
| CHAOS_THREAT_CAP / CHAOS_SPAWN_CHANCE | 500 / 0.5 | attack sum / one roll per turn | config.js; used in enemy_ai.spawnChaos |
| CHAOS_SPAWN_POOL | lancer ×2, stalker ×1, crawler ×1, wraith ×1, drudge ×1, brute ×1 | repeats in a uniform draw | config.js; used in enemy_ai.chaosSpawnPool |
| WRAITH_CAP | 10 | wraiths | config.js; used in enemy_ai.js |
| GUARDIAN_RESPAWN_CHANCE / GUARDIAN_PRESENCE_RADIUS | 0.3 / 3 | per turn / hexes | config.js; used in enemy_ai.respawnGuardians |
| UNRAVELER_LEASH | 11 | hexes | config.js; used in enemy_ai.respawnGuardians |
| STAR_STEALTH / ALERT_RADIUS | 2 / 5 | hexes | config.js; used in enemy_ai.js |
| THREAT_SHROUD_EFFECTS (shroudReduction, value) | 4 / 5 / 6 at values 3 / 4 / 5 | hexes of aggro range | config.js, in ARMOR_EFFECTS and PASSIVE_EFFECTS; read by player.threatShroud |
| ALARM_RADIUS / HUNT_COLD_RADIUS | 2 / 3 | hexes | config.js; used in enemy_ai.js |
| FAUNA_WANDER_CHANCE / WANDER_CHANCE / GUARDIAN_WANDER_CHANCE | 0.3 / 0.5 / 0.5 | | config.js; used in enemy_ai.js |
| MONSTER_LURK_RADIUS / DERELICT_PATROL_RADIUS / DERELICT_PATROL_CHANCE | 2 / 2 / 0.3 | | config.js; used in enemy_ai.js |
| SETTLEMENT_HUNT_FACTOR | 2 | × the enemy's own range (no shroud, no glare) | config.js; used in enemy_ai.js |
| KITE_FIRE_CHANCE | 0.5 | | config.js; used in enemy_ai.js |
| KITE_MIN_DIST / KITE_MAX_DIST | 2 / 3 | hexes | config.js; used in ChaosAI.moveEnemyStep |
| SWARM_ALLIES / SWARM_RADIUS / SWARM_WEIGHTS | 5 / 3 / 20, 10, 5, 5 | | config.js; used in ChaosAI swarm |
| enemy animation delays | 80 move / 100 teleport / 150 attack | ms | enemy_ai.js (`ctx.animDelay` calls) |
| SLIDE_MS / FLOAT_MS | 90 / 420 | ms | fx.js |
| HIT_FLASH_MS | 100 | ms | index.js |
| DRAG_THRESHOLD | 4 | px | index.js |
| LOG_FADE_MS | 4500 | ms | index.js |
| TURN_METRICS_CAP | 1000 | turns | index.js |
| SAVE_VERSION | 11 | | index.js |
| Victory.WEIGHTS | per counter | points | victory.js |

---

## §7 Commands and events (the interface)

There is no formal command API. The de facto commands are the input handlers and dialog
buttons in `index.js`, which build `Action` objects (`actions.js`) with `actionCtx`. Every one is run by
`playerAct(action)`, which checks the active mission's goal once the action is done
(`checkMissionGoal()`: `missions.checkMission()`, and the reward dialog when it completed).
Commands return nothing; an illegal command is a no-op, sometimes with a log line. [P:
formalized from the code]

### Commands

| Command (trigger) | Legal when | Effect | Side effects |
|---|---|---|---|
| selectPlayer (click own token) | phase 'player', not over | selected; computeReachable | highlights |
| deselect (click own token / elsewhere, Esc) | | clears selected, reachable, attackable | Esc also closes panels |
| move(q, r) (click reachable hex) | selected, reachable has hex | MoveAction | vision, hex entry, may open POI; auto end at 0 MP |
| moveAndAttack(q, r) (click attackable, point-blank weapon; or A then click) | in attackable / point-blank targeting set | MoveAndAttackAction | return fire; kill rewards |
| longrangeAttack(q, r) (click attackable, long-range weapon; or R then click) | long-range targeting rules | LongrangeAction | EN tax (xenotech weapons); weapon MP |
| activatePointblank (A) | phase 'player'; some point-blank target | targeting '__pointblank__' | |
| activateLongrange (R, long-range slot) | long-range weapon; EN for tax; a target | targeting '__longrange__' | log when none |
| activateSkill(id) (keys 1-SKILL_SLOTS, slot click, Skills panel "use") | see Skill use | execute now, or targeting | logs reason when blocked |
| executeSkill(id, q, r) (click while targeting) | hex in validHexes | SkillAction | EN, MP, per-skill effects |
| cancelTargeting (right-click, Esc, click outside set) | targeting set | targeting = null | |
| endTurn / hexAction (Space, E, End Turn button) | phase 'player', not over | on a POI hex with a dialog (`POI_DIALOGS`): re-open it; else end turn | save; enemy phase |
| dismissOverlay (click, Space, Esc) | threat overlay or world map shown | hides it | |
| starbase: Rest / Outfitter / Broker / Train / Missions / Leave | on a starbase | see Starbase visit | Rest: mp = 0 |
| outpost: Rest / Outfitter / Missions / Leave | on an outpost | see Outpost visit | Rest: mp = 0 |
| hermitage: Learn / Rest / Train / Leave | on a hermitage; Learn only when a lesson is offered | see Hermitage visit | Learn, Rest: mp = 0; Leave: free |
| derelict: Search / Leave / Continue | on a derelict, none within DERELICT_CLEAR_RADIUS | see Derelict search | may spawn; mp = 0 |
| shop: Buy item / Buy skill / Sell / Sell All / Done | shop open, credits ≥ price | see Shops | Done: mp = 0 |
| train: → / ← / Done | Train open | see Train | Done: mp = 0 |
| missions: Accept / Done | offer panel open (the Missions button of a starbase or outpost); Accept: docked there, no active mission, offer level ≤ max(0, reputation level); otherwise the button renders disabled with the reason | works out the base's 'random' slots and lists its offers; Accept starts the mission and closes the panel (`missions/ONTOLOGY.md` "Accept") | free; a withdrawn offer says so and the list redraws |
| missionPanel (J, the HUD's J button) | phase not 'dialog' for the key | opens the Mission side panel (`updateMissionPanel`): the active mission (name, level, source base, the goal with its live count, distance and direction from the ship, turns left, rewards, Abandon with its cost) or "no mission", and always reputation points, level and the points to the next level | view only; redraws while open (`refreshOpenPanels`) |
| abandonMission (Abandon in the Mission panel, then Abandon / Keep it) | a mission is active; player phase, game not over (`isPlayerTurn()`; the button renders disabled otherwise) | asks once, stating the reputation cost; confirmed: `missions.abandon()` (`missions/ONTOLOGY.md` "Abandon and timeout") | free: no MP; log line |
| level-up: + stat / Done | statPoints > 0 for + | stat +1, statPoints −1; clamp HP/EN | |
| character panel: + stat | statPoints > 0 | same as level-up + | |
| skill choice: pick | Signal Trawl offer open | learnSkill (latent) | |
| settlement reward: Accept / Decline | offer open | credits, settlementsRestored | |
| RETURN: Return / Cancel | RETURN activated | endGame(won) | |
| equip / unequip item (Inventory panel) | player phase only, game not over [D]; emptying the weapon slot allowed [D]. The buttons render disabled outside the player phase | swap slot ↔ inventory; clamp HP/EN | free: no MP |
| equip item (a shop's sell list) | shop dialog open | same swap as the Inventory panel's Equip (`equipFromInventory`); clamp HP/EN; the shop redraws | free: no MP |
| equip / unequip skill slot (Skills panel) | skill active | first empty slot, else the last slot | free |
| newGame (intro New Game; HUD New Game with confirm; endgame New Game) | always | initGame | deletes save |
| continue (intro) | saveIsCurrent | loadGame | |
| panels C / S / I / J (Character, Skills, Inventory, Mission), world map M, pan (drag past DRAG_THRESHOLD) | phase not 'dialog' for keys | view only | |

### Read-only queries

| Query | Returns | Notes |
|---|---|---|
| computeReachable / reachable | Map hexKey → cost | Same function the move command uses. |
| computeAttackable / attackable | Set hexKey | Point-blank or long-range by held weapon. |
| getSkillTargets(id) | Set hexKey | Per SKILL_TARGET kind. Long-range-skill enemy targets must be visible and in LOS, through the same check as weapon shots (`visibleLongrangeTargets`) [D]. Long-range-AoE and Phase Step pick visible hexes; Jump Drive picks revealed hexes; point-blank kinds pick adjacent enemies. |
| checkSkillUsage(skill) | null or reason text | Drives skill-bar dimming and blocks activation. |
| effectiveEnergyCost, effectiveSkillMpCost, skillCostLabel | numbers / label | Same functions as execution. |
| SKILL_POWER / powerLine / skillSummary | expected single-hit score, factors text | The score comes from the skill's `SKILL_FORMULAS` entry in actions.js, the function its handler also calls. SKILL_POWER holds only the factors text (area, hit count, riders); Restore has factors text and no score. |
| threat overlay (Threat Scan) | Map hexKey → threat | Σ enemyPointblankAttack × (4 − d)/3 for enemies within 3. |
| compareToEquippedHtml, itemStatLine, itemSpecialText | item comparison text | Inventory and shops. |
| Character panel derived | attack, defense, evade, vision, MP; SP applied out of MAX_SP and SP owned | Calls the Player methods. |
| context bar (hover) | terrain name; visible enemy name and HP; for a long-range enemy (`enemyIsLongrange`) also its shot strength and range | The shot strength is `enemyLongrangeAttack(enemy, def)`, the value the shot uses; the range is the def's `range`. |
| saveIsCurrent, hasSave | bool | Intro buttons. |

### Events (what the player is shown)

| Event | Fields | Who sees it |
|---|---|---|
| log line (`logCombat(msg, cls)`) | text from `say()`; cls log-dmg, log-heal, log-info, log-credits, log-xp | Always, except platform lines, which log only when the platform or its target is visible. |
| damage float | hex, amount; enemy or player colour | On the hit hex. |
| gain float | +HP / +EN over a token | The player's rises during the player phase are totalled per stat and float once, "+N", when the turn ends; the player's rises outside that phase, and every enemy's, float when HP or EN rises between frames. |
| hit flash | hex | On the hit hex. |
| token and terrain art | glyph per token (`PLAYER_GLYPH`, `enemyGlyph(type, def)`, `SHIFTER_FORMS`), marks per terrain (`drawTerrainMarks`) | Procedural vector shapes from glyphs.js; there are no image files. Nothing is random at draw time: fauna shapes come from the def's tier and reach, terrain marks from a hash of (q, r). |
| token slide | entity, from → to | Any drawn token; jumps beyond SLIDE_MAX_JUMP appear. |
| enemy-phase pacing | animDelay per move / attack | Only for enemies visible and on screen. |
| sound | tick (move), hitEnemy, hitPlayer, killEnemy, victory(scale) | Always. |
| dialog | title, body, buttons | Modal; phase 'dialog'. Once-only dialogs keyed in seenDialogs. |
| mission marker | a double ring on the active mission's anchor hex (`drawMissionMarker`) | On the map (`drawScene`) and the world map while a mission is active, whether or not the hex has been seen. Drawn from the mission's anchor; nothing random at draw time. |
| mission reward dialog | the mission, the credits, reputation and SP gained, a xenotech item if one came, the reputation points and level after, a level rise if there was one | On completion. A mission notice (`missionNotices`): shown through `showDialog` (phase 'dialog') as soon as the player phase has no dialog up, so one that completes under another dialog or on turn advance waits for it; it stays owed until closed while on display, so a dialog that opens over it does not lose it. Never saved. |
| mission lapse dialog | the mission and the reputation lost | When the timeout passes on turn advance: a mission notice like the reward dialog, shown as the next player phase starts. |
| endgame overlay | won/lost, turns, level, breakdown, score | At game over. |

### Client contract [D]

- `actions.js`, `enemy_ai.js` and `missions/missions.js` never reach into `index.js` state;
  everything they need comes through `actionCtx` / `enemyAiCtx` / `missionCtx`. New state or
  callbacks they need are added to the ctx.
- `say()` and `TEXT` are stateless and are called directly. Every player-facing line is a
  `TEXT` entry; a missing key, unfilled placeholder or unused var throws. `say()` picks a
  variant through Rando; `sayVariant(key, index, vars)` takes the caller's pick (wrapped to
  the entry's count), for flavor on a page that redraws: a mission offer card's brief, whose
  index is the offer's own saved `wording`.
- The UI layer in `index.js` reads and writes game state directly; there is no boundary
  between rules and UI there. [P: observed]
- Motion is visual only and never blocks input or the turn.

---

## Open questions

Not yet settled. Recommendations are Claude's. A settled question leaves this list.

### Q-1 Inert or half-wired gear effects
displacement_immune and high_def_mp_penalty's defBonus exist in data or
code but do nothing (or only part of what they say). Filed as a tracker idea for discussion.
- **Options:** wire each one up; remove each one; mix per effect.
- **Recommendation:** decide per effect; wire the ones whose text players see on items, drop
  the rest.

