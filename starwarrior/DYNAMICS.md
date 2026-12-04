# Game Dynamics

## Theme

The desperate ascent of a lone starship through a sector tearing itself apart from within. Not power fantasy — *survival escalation*. Space itself is sick — chaos bleeds from rifts in the dark, twisting what lives out here and corrupting the lanes between the stars. Chaos-spawned things literally shatter the space they cross, turning clear lanes into broken, grinding wastes. You start in a patched-up hull with a worn gun and claw your way to relevance one fight at a time. The feeling: every level earned, every rift sealed, every hex restored feels like defiance against entropy.

This is a space game, so nobody fights hand to hand: **every attack is gunfire**. Weapons come in two reaches. *Point-blank* guns hit a ship in the next hex, hit hard and cheaply, and draw return fire. *Long-range* guns reach two hexes or more and are never answered. The docs write point-blank and long-range; the code identifiers are `pointblank` and `longrange`.

Names in CAPS are tunable constants. Where the code has a named constant, that is its name; where the code still has an inline number, the name is the one ONTOLOGY.md §6 gives it. Values live in ONTOLOGY.md §6 and the code, not here.

## Key Drivers

### 1. Accumulation and Windfall
The core RPG loop, flown from a cockpit. XP, loot, stats, skills — every encounter makes you measurably stronger. The polynomial XP curve (`xpForLevel`: 50 × level^1.8, rounded to the nearest 10, up to LEVEL_CAP) makes early levels feel fast (quick wins, dopamine) and later levels require deliberate engagement with dangerous content (rifts, derelicts, the strong fauna near the Maw). Windfalls come from: rift guardian and crawler drops (a few standard items and a small chance of a xenotech one), sealing a rift (a big purse of credits, standard gear and a xenotech item), level-up full heals (instant relief), derelict loot (standard items, a xenotech item and credits), the hidden prize on a sparkling special hex (credits, a datacore or a xenotech item), the Hermit's occasional gift of a xenotech item, and finding a powerful weapon when you've been plinking with a Worn Pulse Gun for 20 turns. Killing chaos-spawned enemies returns +1 Energy, creating a sustain loop that rewards aggression. With procedurally generated xenotech equipment, a per-run deal of skills (half the optional skills held out) and a fresh set of fauna each run, each run produces a meaningfully different character build.

### 2. Scarcity of Agency
`PLAYER_MP` movement points per turn. `SKILL_SLOTS` hotbar slots, and a small budget of Skill Points (SP) that decides how many learned skills are trained and at what rank. Limited Energy (EN), the reactor charge that skills and xenotech guns draw on. You can't fight everything, explore everything, or be everywhere. Every turn is a triage decision: push toward the next rift or retreat to heal? Spend Energy on Void Strike or save it for Repair Drones? Spend your SP widening your kit or deepening one skill's rank? Restore shattered terrain now, or keep moving? Move deeper into fog or consolidate revealed territory? The constraint makes each action feel weighty. Most attacks and skills spend all your remaining MP, so the order of move, strike and cast within a turn matters. Engagement halves your MP, compounding the scarcity when you're in the thick of it. Skill usage restrictions add another layer: non-combat and pristine skills require safety, forcing you to choose *when* to use them.

### 3. Guardianship
One ship. One life. No wingmen, no reserves. Every HP point matters because death is game over. Equipment becomes precious — not because of stats alone, but because *you* found it, *you* chose it, *you* survived with it. The player should mourn losing a favored piece of gear to a shop upgrade. Terrain health matters too — the space you've restored is territory you've defended, and the settlements near it reward you for it.

## Secondary Drivers

### Escalating Commitment
Rifts bleed chaos into the world continuously: each turn there is one CHAOS_SPAWN_CHANCE roll, and a success spawns a twisted creature at one source drawn at random (every open rift, the unsealed Maw, and the Unraveler until its first death, each with equal weight), on the nearest free hex, beside it at first and further out as the ground around it fills; the rate holds steady as rifts are sealed, so chaos scatters early, concentrates on the last few rifts late and ends up pouring from the Maw, where an army gathers (drawn from CHAOS_SPAWN_POOL: the Flux Lancer is the likeliest single type, and the Void Stalker, Rift Crawler, Phase Wraith, Drudge and Brute are equally likely; the Lancer, Stalker and Brute shoot, four slots in seven, while the Crawler, Wraith and Drudge only strike point-blank; wraiths stop spawning at WRAITH_CAP). Rifts and the Maw spawn nothing while the chaos on the map adds up to CHAOS_THREAT_CAP total attack; the Unraveler ignores the cap. The longer you wait, the worse it gets. Meanwhile, chaos-spawned enemies shatter terrain as they move (SHATTER_CHANCE per enemy per turn), increasing movement costs and degrading the map, and chaos standing on corrupted ground hits harder, defends better and heals. Sealing a rift does not slow the flow; it narrows where the flow lands, and only sealing the Maw stops it. Slaying the Unraveler the first time removes its share and starts the wind-down. Each rift is guarded by a Rift Guardian, and a guardian re-forms at an unguarded, unsealed rift (GUARDIAN_RESPAWN_CHANCE per turn) if you leave it ready but unsealed. Standing still makes things worse — the game demands forward momentum.

### Readable Consequences
Yellow hexes show where you can go. Red hexes show what you can attack, marked with twin chevrons (point-blank), a crosshair (long-range) or a starburst (area skill). Blue hexes show where a movement skill can land. Counter stats (attack-defense bottom-left, movement bottom-right) tell you exactly what you're facing. HP bars and type labels are visible, and long-range enemies carry an amber arrow badge in the token's top-right corner so long-range threats read without hovering, and hovering one adds its shot strength and range to the context bar's name and HP; a stunned enemy shows a grey disc. Damage and healing float up from the hex where they happen. The player counter's label turns dark during player phase and credits-tinted during enemy phase — a glanceable indicator of whose turn it is. The long-range slot (R) on the skill bar makes long-range attacks discoverable. Skill usage categories (pristine/non-combat/anytime) are reflected in the skill bar — grayed out when conditions aren't met. Threat Scan provides a full-map threat heatmap for strategic planning.

### Variable Reinforcement
Map generation (diamond-square density map), enemy placement, fauna, loot tables, skill discovery — every game is different. Half the optional skills are held out each run (see Skill Groups) and a successful Signal Trawl offers up to 3 (pick 1), so the player builds a different character each run. Hermitages (`HERMITAGE_COUNT` per map) add another source of skill discovery: each hermitage starts with its own distinct optional skill and keeps teaching (`HERMITAGE_REROLL_CHANCE`, rolled once per turn you visit, that a hermitage whose skill you know digs up a new one, and an independent `HERMITAGE_GIFT_CHANCE` that the hermit hands over a xenotech item instead of a lesson). Skill datacores drop most often when you own about half of `DATACORE_SP_SPAN` skill points (`DATACORE_DROP_PEAK_CHANCE`), grow rarer toward that many and stop dropping there. The procedurally generated equipment means upgrade paths vary dramatically. Prospect's chance to strike credits and Signal Trawl's rank-scaled gamble add controlled variance to non-combat play.

### Near-Miss Architecture
The polynomial XP curve and rift escalation create a natural tension point around levels 5-7. You're strong enough to challenge rifts but not strong enough to be comfortable. The Maw can't be sealed until every rift is sealed (a guardian fight for each), the Unraveler has fallen, and a Restore beside the Maw wins its MAW_SEAL_CHANCE roll — and enemies near the Maw grow stronger the closer they stand to it. If you're under-leveled when you attempt the Maw, you'll *almost* win — close enough to see how, which drives the "one more game" loop.

## Map

- Rectangular hex grid (`MAP_COLS` × `MAP_ROWS`), pointy-top hexes, axial coordinates (q, r)
- Generated via diamond-square density map (HEIGHTMAP_SIZE, HEIGHTMAP_ROUGHNESS), then terrain assigned by density percentile: open space below SPACE_PCT, nebula above
- STAR_SHARE of the map is scattered through open space as single star hexes, DEBRIS_SHARE from nebula into debris fields, and PRIZE_SHARE becomes sparkling special hexes (split across space, star and nebula hexes) that each hide a prize
- Nothing inside the map is impassable except the rifts and the Maw, and nothing blocks a line of fire. The outermost ring of hexes is the Sector Edge, which no one can enter
- Points of interest placed with a minimum distance constraint (POI_MIN_DIST); beacons and platforms come later and are exempt
- Map validated on generation (up to MAP_ATTEMPTS tries): every starbase must reach the Maw, and at least half the starbases must lie far from it
- The player starts at the starbase or outpost farthest from the Maw by movement cost (never one inside a nebula), so the journey runs across the map from whichever side the Maw is not on

## Terrain

| Terrain  | Move Cost  | Combat Effect | Notes |
|----------|------------|---------------|-------|
| Open Space | 1        | None | Bulk of the map |
| Star | 2    | +1 defense | A sun, scattered singly through open space; you fly its close orbit. Its glare makes you hard to hit and hides you: enemies' aggro range shrinks (STAR_STEALTH) |
| Nebula   | 2          | +1 long-range range | The dense band of the density map. Charged gas carries a beam farther |
| Debris Field | 2      | None | Carved from nebula during generation |
| Glittering Drift / Jewel Star / Radiant Veil | as space / star / nebula | as space / star / nebula | Special (prize) hexes, marked with a sparkle until their prize is taken |
| Derelict | 2          | +1 long-range range | Derelict POI terrain |
| Rift / Maw | Impassable | — | Chaos rifts. A sealed one becomes Nebula |
| Shattered Space | 2 | None | Created by chaos corruption |
| Shattered Star | 3 | +1 defense | Shattered but its glare still covers you |
| Shattered Nebula | 3 | +1 long-range range | Shattered but still charged |
| Shattered Debris | 3 | None | Created by chaos corruption |
| Distressed Space | 1 | None | Near shattered terrain, same costs as normal |
| Distressed Star | 2 | +1 defense | Near shattered terrain, same costs as normal |
| Distressed Nebula | 2 | +1 long-range range | Near shattered terrain, same costs as normal |
| Distressed Debris | 2 | None | Near shattered terrain, same costs as normal |

Starbases and outposts cost SETTLEMENT_MOVE_COST to enter whatever lies beneath. The `strider` passive makes every passable hex cost 1. Shattered and distressed hexes count as chaos terrain: chaos enemies standing on them gain CORRUPT_ATTACK and CORRUPT_DEFENSE and regenerate CORRUPT_REGEN HP a turn, and some of the player's passives (chaos_attune, chaos_defense, chaos_circlet) switch on there.

### Cargo Caches
Each hex has a `cargoCache` integer (default 0): drifting cargo worth that many credits. When the player enters a hex with `cargoCache > 0`, they collect it and it drops to 0. There is no cargo terrain; caches come from:
- **Prize hexes**: most special hexes hide a cache (PRIZE_CREDITS); the rest hide a datacore or a xenotech item. All look alike until claimed.
- **Prospect**: reveals caches nearby, with a chance to turn up a new one close by.
- **Salvage**: restores adjacent shattered hexes and leaves a small cache on each.
- **Supply pods**: Supply Drop calls them in on healthy hexes, and docking at an outpost can launch one next to it (OUTPOST_POD_CHANCE). A pod is a small cache that also repairs a little (a tenth of max HP) when picked up.

Revealed caches show a coin icon (pods show a crate). Other credits come from kills, Loot, derelicts, sealed rifts, Restore (a small chance per hex), and settlement rewards for restoring the space near a starbase or outpost or killing the monsters that prowl it.

### Terrain Corruption Spread
Chaos-spawned enemies have a SHATTER_CHANCE per turn to shatter the terrain they occupy, converting it to the shattered variant (+1 movement cost). When terrain shatters, all hexes within SHATTER_RADIUS become **distressed** — visually marked (a faint red cast and a single red slash, in the colour of the shattered fractures) but mechanically identical to normal terrain for movement. Each hex tracks a `shatteredCount` — how many shattered hexes are within that radius. Starbases and outposts never shatter or distress. Special hexes, derelicts and the Sector Edge have no shattered form.

Shattered terrain is visually distinct (dark red tones under jagged red fractures) and distressed terrain shows the corruption's reach. Restore and Salvage reverse shattering: they restore shattered hexes, decrement nearby shatteredCounts, and any distressed hex that drops to 0 reverts to normal. Restored hexes that are still near other shattered hexes become distressed instead of fully normal.

## Player

- Starts at the settlement farthest from the Maw (see Map)
- `PLAYER_MP` Movement Points per turn (halved, minimum 1, when engaged — adjacent to an enemy at turn start), changed by mp_bonus passives and high_def_mp_penalty armor
- 4 stats (start at `STARTING_STATS`): **Assault** (point-blank damage, a little defense), **Tracking** (long-range damage, evasion), **Reactor** (Energy, and the power behind most skills), **Hull** (HP, which here reads as hull points, and defense)
- HP = `maxHP`: 50 + Hull × 10, using Hull with hull_bonus (plus hp_bonus passives)
- Energy = `maxEnergy`: 5 + Reactor × 2 (plus energy_bonus passives)
- Vision = `BASE_VISION` hexes (expandable with vision_bonus)
- `STAT_POINTS_PER_LEVEL` stat points per level-up (allocated freely, or left for later on the Character panel)
- Skill Points: start with `STARTING_SP`; +1 per level-up, +1 on the first visit to each starbase and each hermitage, +1 from each datacore and each Signal Trawl that finds nothing left to learn, and one to three from each completed mission (more on a windfall). Points owned have no maximum; at most `MAX_SP` of them can be applied to skills, and the rest are surplus. Levelling never grants a skill: skills come only from hermitages, Signal Trawl, beacons and the Broker, so levelling doesn't drain the run's small learnable pool
- `SKILL_SLOTS` hotbar slots, 3 equipment slots (weapon, armor, device)
- Starts with a Worn Pulse Gun (1 point-blank damage) and Patched Plating (1 defense) equipped, a Scrap Launcher (1 long-range damage, range 2) in inventory, Restore learned
- Regenerates PLAYER_REGEN HP per turn naturally (at start of enemy phase)
- Defense = armor + Hull (with hull_bonus) / HULL_PER_DEFENSE + Assault / ASSAULT_PER_DEFENSE (both rounded down) + terrain + POI + situational armor and passive bonuses
- Evade chance = `EVADE_PER_TRACKING`% × Tracking + every equipped evade_bonus item's bonus, summed, + the Evade skill's bonus while it is raised, capped at `MAX_EVADE`
- Point-blank damage = weapon damage + Assault (+ special bonuses: chaos_bonus, charge, channel, wall_of_steel). A long-range weapon fired point-blank deals a quarter of its damage (rounded up) + Assault; with no weapon mounted the hull's own turret deals 1 + Assault
- Long-range damage = weapon damage + Tracking (+ chaos_bonus, channel, sniper bonus at max range)
- Bell curve damage rolls: 3 rolls of 1..strength×2, averaged. Mean ≈ strength, with natural variance.

## Combat

Every attack is a shot. A weapon is either a point-blank gun (range 0 in its data: it reaches the next hex only) or a long-range gun (any weapon with a range). You mount one at a time and can swap from the inventory.

### Point-blank
Click an enemy (or press A and pick a target). If you are not beside it you fly to the cheapest reachable hex next to it, then fire. Damage roll vs enemy defense, minimum 1 damage. You hold your hex whether or not the target dies. If it survives (and is not stunned), it returns fire with its point-blank attack (reduced by counter_deflect armor). A point-blank attack costs the weapon's MP: 1 for most, 0 for fast or free_action weapons, all remaining MP for heavy ones. Weapon specials trigger on hit: lifesteal repairs you, armor_pierce lowers defense for the hit, ignore_defense skips it, defense_shred reduces enemy defense permanently, energy_siphon gains EN, burn and knockback, chain/reverberate jump to nearby enemies, broadside hits more adjacent enemies, double/triple_strike fire again, channel adds damage but costs you HP. A blink_ring device lets you jump in and fire on enemies a few hexes away.

### Long-range
Press R or click the long-range slot on the skill bar to enter targeting mode. Requires a long-range weapon and a visible target in range. Long-range fire is never returned. Xenotech long-range weapons cost 1 Energy per shot (2 for heavy ones; free with free_longrange or channel weapons); standard long guns are free. A shot costs the weapon's MP: 2 for standard long guns and normal xenotech ones, 1 for fast, all remaining MP for heavy. Nebula and derelicts grant +1 range, a platform +2. Weapon specials: chain hits nearby enemies, knockback pushes the target, splash damages adjacent enemies, piercing continues through to the next enemy, double_shot/triple_shot fire multiple times, burn applies damage next turn (ignores defense), sniper adds damage at max range. A long gun can't track a ship in the next hex: fired point-blank it does a quarter of its damage (see Player) and draws return fire like any point-blank shot.

### Skills
Press 1-5 to activate a hotbar skill; some skills (Restore, Emergency Jump, the utility skills) can also be cast straight from the Skills panel without a slot. Most skills cost Energy; some cost nothing, HP (Dimensional Rend, Reroute Power) or credits (Commission Platform). Each skill also has an MP cost: most spend all remaining MP (ending your movement for the turn), a few cost 0-2 MP, and Evade costs half of what you have left. A weapon-flow skill cast through a matching weapon pays the higher of its own MP and the weapon's. Some require targeting (point-blank, long-range, teleport targets), others execute immediately (self, AoE centered on self). Phase Step, Afterburner and Evade are once per turn. Skills never provoke a return fire. Skills have usage categories that restrict when they can be activated.

### Damage Formula
`Rando.bellCurve(strength)`: rolls 3 times from 1..strength×2, divides by 3, rounds. Produces a bell curve centered on strength. Applied to both player and enemy damage. Defense subtracts from rolled damage (minimum 1). Enemy defense can be permanently reduced by defense_shred weapons and Shredding Volley.

### Defensive Mechanics
- **Warp Shield**: For the coming enemy turn, each hit has a chance (50% at rank 1, rising to certain at rank 5) to be blocked entirely.
- **Reflect**: For the coming enemy turn, each point-blank hit has a chance to be cut to 10% with 90% sent back at the attacker.
- **Evade**: `EVADE_PER_TRACKING`% × Tracking + evade_bonus summed across equipped items (cap `MAX_EVADE`). Checked before damage. The Evade skill adds +20% → +60% (inside the same cap) until your next turn starts, for half your current MP and no Energy: enough MP is left to attack, not much to run. The bonus is not saved: a loaded game resumes on your turn with no bonus up, and Evade can be cast again.
- **Stun**: One stun roll per enemy per player turn. Chance = rolled damage / `STUN_DIVISOR_PRIMARY` for point-blank attacks and Assault/Hull-based skills; / `STUN_DIVISOR_OTHER` for everything else. Point-blank `stun` weapon affix adds +20/30/40%, and the Stun skill adds its own bonus. Cap `MAX_STUN_CHANCE`. On success: suppresses that attack's counter, target loses next turn.
- **Long-range Immune**: longrange_immune armor negates all incoming long-range damage.
- **Long-range Defense**: longrange_defense armor adds +2/+4 defense against enemy long-range attacks only, summed across equipped items. It is not part of the defense figure on the Character panel.
- **Thorns**: thorns armor reflects 50-100% of damage to point-blank attackers.
- **Counter Mastery**: a counter_mastery weapon fires back when any enemy hits you point-blank on its turn.
- **Riposte**: a riposte weapon is Counter Mastery's lighter sibling: when any enemy hits you point-blank on its turn it replies with a half-strength shot plus the weapon's +1/+2/+3, always at least 1 damage.
- **Burning Aura**: burning_aura armor burns adjacent enemies when you're hit.
- **Last Stand**: last_stand armor grants +4/+6 defense at or below half HP.
- **Momentum**: momentum armor adds defense per hex moved this turn.
- **Stat Defense**: Hull and Assault each add defense (see Player).
- **POI Defense**: +3 defense on starbases and platforms, +2 on outposts.
- **Terrain Defense**: +1 defense on a star hex (including special, shattered and distressed variants); ranger_defense adds more on stars, nebula, debris and derelicts.

## Enemies

| Type | HP | Atk | Long-range | Def | Speed | Detect | Behavior | Notes |
|------|----|-----|--------|-----|-------|--------|----------|-------|
| Void Stalker | 15 | 5 | 4 (range 3) | 1 | 2 | 5 | Chase | Fast, fragile. Fires as it closes, then strikes point-blank. Hard to disengage from, so uncommon. |
| Rift Crawler | 30 | 8 | — | 4 | 1 | 3 | Chase | Tanky, point-blank only. Drops loot. |
| Flux Lancer | 12 | 6 | 6 (range 4) | 1 | 1 | 5 | Kite | Pure long-range: maintains 2-3 hex distance. |
| Phase Wraith | 10 | 5 | — | 1 | 2 | 4 (aggro 30) | Teleport | Senses you from far away; 30% chance to teleport within 3 hexes of you. |
| Drudge | 6 | 2 | — | 0 | 1 | 4 | Chase | Weak, slow, point-blank only. Spawns singly. |
| Brute | 20 | 7 | 6 (range 3) | 1 | 1 | 4 | Chase | Strong, slow. Fires as it closes, then strikes point-blank. |
| Rift Guardian | 50 | 10 | 8 (range 5) | 5 | 1 | 6 | Guard | Stays within 2 hexes of home rift. Dual point-blank+long-range. Drops loot. Re-forms at an unguarded rift. |
| The Unraveler | 100 | 12 | 6 (range 6) | 6 | 1 | 6 | Boss | Guards the Maw. A chaos spawn source until its first death. Dual point-blank+long-range. Re-forms when slain (see Victory). |

Every enemy grows stronger near the Maw: within MAW_PROXIMITY_FRACTION of the farthest travel distance from it, attack, defense and max HP rise steadily up to MAW_PROXIMITY_ATTACK, MAW_PROXIMITY_DEFENSE and MAW_PROXIMITY_HP at the Maw itself. Chaos enemies on shattered or distressed terrain get the corrupted-terrain bonus on top (see Terrain).

### Dual Attack System
Any enemy with a `range` is long-range (`enemyIsLongrange`); every long-range def carries `longrangeAttack`, the strength of its shot (equal to `attack` for the Flux Lancer and long-range fauna, lower than it for the dual attackers). Long-range tokens carry an amber arrow badge in the top-right corner. Firing needs line of sight. Dual attackers (Void Stalker, Brute, Rift Guardian, Unraveler) point-blank when adjacent and otherwise fire when they have a shot; the two chasers keep closing while they shoot. The kiting Flux Lancer fires only when not in point-blank range, and only half the time (KITE_FIRE_CHANCE). The Rift Crawler, Phase Wraith and Drudge only point-blank.

### Enemy Behaviors
Enemies always know where you are; aggro is a plain distance check against their aggro range (detect range unless the def sets its own). A star's glare hides you: enemies' aggro range drops by STAR_STEALTH and Phase Wraiths lose you entirely, unless you've attacked or cast this turn and they're within ALERT_RADIUS. Stealth gear goes much further: a threat_shroud on armor or a device cuts every enemy's aggro range by 4, 5 or 6 (the larger of the two if both are worn; they do not stack), down to 0, and glare adds on top. At 0 an enemy never notices the ship, even adjacent, so a stealth-built ship slips past almost anything. Phase Wraiths are the exception: their range of 30 outlasts any shroud, and only a star hides the ship from them. Opening fire gives the ship away the same way it cancels glare: for that turn, enemies within ALERT_RADIUS use their full range. Return fire to a point-blank shot does not depend on aggro, so it still lands. The shroud and the glare hide only the ship: monsters still stalk toward settlements, and wardens return to their derelicts, from the full reach of their own range.
- **Alarm and hunt**: an aggroed enemy marks your hex as a target for itself and every enemy within ALARM_RADIUS; they hunt toward that spot across turns until they reach it.
- **Swarm**: a chaos enemy with SWARM_ALLIES or more chaos allies nearby picks a nearby settlement and marches on it.
- **Chase**: A* pathfinding toward the player when in aggro range, else WANDER_CHANCE to wander randomly.
- **Kite**: Maintains 2-3 hex distance. Retreats if player gets within 2, approaches if beyond 3. Ideal range for long-range fire.
- **Guard**: Stays within guardRadius (2) of home POI. Steps toward the player in aggro range but won't leave the guard zone. Guards never hunt or swarm.
- **Teleport**: 30% chance per turn (in aggro) to teleport to a free passable hex within teleportRange (3) of the player. Blocked by a wraith_immune passive.
- **Boss**: Chases when in aggro range (6). Until its first death it is one of the chaos spawn sources: when the turn's spawn roll lands on it, a chaos minion appears on the nearest free hex, further out when the hexes beside it are taken.
- **Fauna**: Procedurally generated neutral creatures. Chase the player when within aggro range (varies per creature), otherwise hunt an alarm target or wander (FAUNA_WANDER_CHANCE). Never wander or chase onto shattered terrain. Long-range fauna that is aggroed and has a clear shot from 2+ hexes holds its ground and fires instead of closing.
- **Monster** (stronger fauna tiers): as fauna, but lurks around the nearest starbase or outpost and stalks toward settlements in reach.
- **Derelict-warden** (the strongest tiers): as fauna, but patrols around the nearest derelict.

Enemies never fly into starbases, outposts or platforms (except a swarm whose goal is that settlement), so settlements stay a refuge.

### Enemy State
Enemies can accumulate state from player attacks:
- `defReduction`: permanent defense reduction from defense_shred weapon hits and Shredding Volley (min 0 effective defense)
- `burnDamage`: damage dealt at start of next enemy phase (from burn weapon effects, Scorch skill, burning_aura armor), ignores defense
- `stunnedNextTurn`: the enemy skips its next turn

### Fauna
`NUM_CREATURE_TIERS` procedurally generated creature tiers per game, with random names (e.g., "Ashmantaon", "Velkrakenine"), unique colors from a random color scheme, and attack rising smoothly from 3 to 30 across the tiers. Each tier is a pair: a point-blank creature and a long-range one (e.g. "Velith Spitter"). The long-range one has three-quarters of the tier's attack for both its point-blank strike and its shot, less HP and defense, and a range set by tier band (`LONGRANGE_CREATURE_BANDS`), so the top tier's long-range creature is a long-range derelict-warden. Point-blank creatures spawn at `POINTBLANK_CREATURE_SPAWN_WEIGHT` the weight of their long-range kin, so about three quarters of fauna shoot. When aggroed with a clear shot from 2+ hexes they hold and fire; otherwise they close and point-blank like other fauna. Tiers from MONSTER_ATTACK up behave as monsters and from DERELICT_WARDEN_ATTACK up as derelict-wardens. Fauna is distinct from chaos-spawned enemies: they don't shatter terrain, don't grant Energy on kill, and avoid shattered hexes. Killing a monster or derelict-warden near a settlement earns that settlement's reward.

Fauna comes in packs. Where a pack spawns, its tier is drawn around a peak that falls from the top tier at the Maw to tier 0 at the far edge of the map (a Gaussian spread of SPAWN_TIER_SIGMA tiers), so danger rises steadily as you travel toward the Maw. Pack size scales with your point-blank damage, so a stronger ship meets more of the weaker creatures rather than empty space. At game start packs fill the map (outside your vision, off shattered terrain, beyond SPAWN_SAFE_DISTANCE) until total fauna attack reaches FAUNA_THREAT_CAP; each turn after, while below the cap, FAUNA_SPAWN_CHANCE adds another pack.

### Initial Spawning
- Void Stalkers: 2d4
- Flux Lancers: 1d3
- Each rift gets 1 Rift Guardian + 1-2 Rift Crawlers
- The Maw gets 1 Unraveler
- Fauna: packs up to FAUNA_THREAT_CAP (outside initial vision)
- Chaos and fauna populations are capped separately by total attack (CHAOS_THREAT_CAP, FAUNA_THREAT_CAP), not by head count

## Points of Interest

| POI | Count | Symbol | Defense | Effect |
|-----|-------|--------|---------|--------|
| Starbase | 4-6 | 🛰 | +3 | Full rest (HP + Energy). Outfitter (standard gear), Broker (xenotech gear and the shop-only skills), Train, Missions (the jobs on offer here). +1 SP on first visit. |
| Outpost | 8-12 | 🪐 | +2 | Partial rest: half HP + half Energy. Outfitter with a small standard stock. Missions (the jobs on offer here). Docking may launch a supply pod next door. |
| Derelict | 12-20 | ⚙ | — | Never used up. Searching a fresh derelict stirs fauna within 2 hexes (Maw-distance tier peak + `DERELICT_TIER_BIAS`, total attack up to player level × DERELICT_THREAT_PER_LEVEL); once none stand within 2 hexes, re-entering yields 1-3 standard items + 1 xenotech item + credits (DERELICT_LOOT_CREDITS). A looted derelict re-stirs on DERELICT_RESTIR_CHANCE of searches, guarding a fresh haul. A search that stirs nothing, or taking the loot, ends movement. |
| Rift | 6-8 | ֍ | — | Impassable rift. Open rifts spawn chaos. Once its guardian is slain, Restore cast within range has RIFT_SEAL_CHANCE to seal it; a sealed rift becomes Nebula and pays out credits (RIFT_LOOT_CREDITS), standard gear and a xenotech item. |
| Maw | 1 | ✸ | — | Final objective, impassable, hard against one of the four sides of the map (drawn at random each run), anywhere along it. Spawns chaos until sealed. Sealable only after every rift is sealed and the Unraveler and the Maw's current guardian are dead; then Restore within range has MAW_SEAL_CHANCE to seal it, and it drops the RETURN beacon. |
| Hermitage | `HERMITAGE_COUNT` | 📡 | — | A hermit's hollowed-out rock. Teaches its assigned learnable optional skill (no two hermitages share one); once that is known, `HERMITAGE_REROLL_CHANCE` it digs up a new unlearned optional one (never core or held out). No limit on how many skills a hermitage teaches. Separately, `HERMITAGE_GIFT_CHANCE` the hermit gives a random xenotech item instead of that visit's lesson; the lesson waits for the next visit. Both chances are rolled once per hermitage per turn, so leaving and flying back in on the same turn is not another try. +1 SP on first visit; Train is available here. Rest is always offered, lesson or not: a small heal (`HERMITAGE_REST_HP_FRACTION` of max HP, at least 1, and `HERMITAGE_REST_EN_FRACTION` of max Energy, rounded up), as often as you like, with no pod chance. Learning or resting ends your movement; leaving is free. |
| Beacon | 4 core + `STORY_BEACON_SKILLS` | 💠 | — | Flying onto it teaches its one skill (active at once if you have a free SP) and the beacon is gone. The Maw's RETURN beacon is one more. |
| Platform | made by you | 🚧 → ♜ | +3 | Commissioned with credits beside a visible settlement; finishes building by chance (`PLATFORM_BUILD_CHANCE` per turn), then slays one chaos enemy within `PLATFORM_KILL_RANGE` each turn, with the kill rewards going to you. +2 long-range range when you stand in it. |

### Starbase Shop
- A starbase's stock is 2-3 xenotech + 2-3 standard items; an outpost's is 2-3 standard items
- The Outfitter shows the standard items and the Broker the xenotech ones; each buys back only its own kind. The Broker also sells the shop-only skills (Star Charts, Commission Platform)
- Buying doesn't empty the shelf: an item you own is hidden, and comes back if you sell it
- Each time a shop opens there is a SHOP_NEW_ITEM_CHANCE that a fresh xenotech item joins the stock
- Sell items at `SELL_PRICE_RATIO` of buy price
- Closing a shop (or the Train dialog) ends your movement; leaving the starbase or outpost without buying doesn't, and neither does reading the mission offers or accepting one

### Field Repairs
The Field Repairs skill rests you on the spot: a fraction of max HP and Energy (a quarter at rank 1, rising to half at rank 5), the usual outpost pod chance, and your turn's movement ends. No POI is left behind. It can't be cast on a POI hex, nor on distressed ground (and, as a Pristine skill, not on shattered ground either).

## Missions

Starbases and outposts hand out jobs. Each base keeps a few standing offers (up to `SLOTS_BY_POI`, more at a starbase than at an outpost) that turn over on their own clock, and the ship can read them only while docked there, through the base's Missions button. The ship carries one mission at a time. There are five in this first version: **Clean** (leave no shattered space around a base), **Relieve** (leave no enemy around a base), **Cull** (clear the strong fauna from around an outpost), **Deliver** (carry cargo to another base) and **Courier** (the same on a short clock, for more credits). A mission pays the moment its goal is met, wherever the ship is: credits, reputation and Skill Points every time, and a xenotech item when the offer said it carried one (rolled when the offer is made, more likely at higher levels; the card shows the item, never the odds). The rules and numbers are in `missions/ONTOLOGY.md`.

What missions add to the design:

- **A reason to cross the map.** A mission has a level from 0 to `MISSION_LEVEL_MAX`, and the level sets its reach: how far from the base that offers it the work may lie. The first jobs are about the base the ship is standing in. From level 2 they point at other bases, two POI spans away and further with each level, and at the top the whole sector is in reach. A delivery or a relief gives the ship somewhere to be, through fog it might not have opened yet, and the mission's marker shows on the map and the world map the whole way.
- **Reputation, a second progression.** Completing a mission earns reputation, one sector-wide number that makes a reputation level on the same scale as mission level. A base offers work at the ship's reputation level and one either side; the level above is shown but locked, so the next tier of pay is always in view. Reputation grows beside XP and gear and by a different road: it comes from finished jobs, not from kills. Abandoning a mission or letting its clock run out costs reputation, and that is the whole stake, since a base never falls and whatever the mission stirred up stays on the map as an ordinary problem. Reputation can drop one step below zero and no further, and a ship there is still offered level 0 work.
- **Windfalls.** Now and then an offer pays as though it were several levels higher than it is, while its distance and danger stay those of its real level. The card shows the larger amounts and says nothing more, so part of reading a base's offers is learning what a level usually pays and spotting the simple job with the fat reward. Goals are also live conditions on the world, not a list of things to destroy, so a mission can be finished by any means that makes the condition true: enemies lured out of the area count as gone, and a job near a base can pay again through the settlement's own gratitude for the same work.

A mission's danger (the threat its setup puts on the map, and the fauna tier it draws from) grows exponentially with its level and its pay polynomially. Every mission number is a first guess, still to be playtested.

## Equipment

Items are either **xenotech** (unique, procedurally generated, special properties, purple in UI) or **standard** (off the shelf, fixed stats, no special abilities). All equipment is stored in a single runtime registry (`ALL_EQUIPMENT`), which includes both static standard items and dynamically generated xenotech items. The registry is saved/loaded with the game state. A weapon is long-range when it has a range; any weapon with a range fires, and flows through skills, as a long-range gun.

### Standard Point-blank Guns (6)
| Name | Dmg | Price | Tier |
|------|-----|-------|------|
| Pulse Cannon | 2 | 12 | 1 |
| Autocannon | 2 | 12 | 1 |
| Plasma Cannon | 3 | 25 | 2 |
| Mass Driver | 4 | 45 | 3 |
| Fusion Cannon | 4 | 45 | 3 |
| Plasma Battery | 5 | 70 | 4 |

### Standard Long Guns (6)
| Name | Dmg | Range | Price | Tier |
|------|-----|-------|-------|------|
| Scrap Launcher | 1 | 2 | Free | 0 |
| Light Railgun | 1 | 2 | 5 | 1 |
| Missile Rack | 2 | 2 | 12 | 1 |
| Railgun | 3 | 3 | 25 | 2 |
| Torpedo Tube | 4 | 3 | 45 | 3 |
| Siege Pulsor | 5 | 4 | 70 | 4 |

### Standard Armor (4)
| Name | Def | Price | Tier |
|------|-----|-------|------|
| Alloy Plating | 2 | 15 | 1 |
| Composite Plating | 3 | 30 | 2 |
| Reactive Armor | 4 | 50 | 3 |
| Neutronium Plate | 5 | 75 | 4 |

### Starting Equipment
- Worn Pulse Gun: point-blank, 1 damage (standard, equipped)
- Patched Plating: armor, 1 defense (standard, equipped)
- Scrap Launcher: long-range, 1 damage, range 2 (in inventory)

### Procedurally Generated Xenotech Items

Xenotech items are generated at runtime via `rollXenotechItem()`. Each item gets a unique ID (`xenotech_<N>`), a procedurally generated name, random stats, and one special effect. Names are built from thematic word pools (modes like "Void", "Storm", "Phase" combined with item words and effect-specific verbs/archetypes), with the item word chosen by the item's damage or defense.

**Point-blank weapons**: damage in XENOTECH_DAMAGE. A d6 picks the variant: normal (1 MP per attack), fast (0 MP) or heavy (double damage, spends all MP).
**Long-range weapons**: damage in XENOTECH_DAMAGE, range in XENOTECH_RANGE. A d6 picks the variant: normal (2 MP per shot), fast (1 MP) or heavy (double damage, all MP, 2 Energy per shot).
**Armor**: defense in XENOTECH_DEFENSE, plus one armor or passive effect.
**Devices**: no base stat, one passive effect or an evade_bonus.
**Price**: the item's damage, range or defense times the effect's `value` (how strong the effect is); devices get a random base times `value`. Xenotech gear is expensive next to standard gear, so most of it is found rather than bought.

#### Point-blank Weapon Effects (41 variants)
armor_pierce (2/4), energy_siphon (1/2), burn (2/3/5), chain (2/3/5), chaos_bonus (2/4/6), channel (+3/+5/+8 damage, 1/3/5 self-damage), charge (+4/+6/+8 bonus, x2 multiplier), counter_mastery, defense_shred (1/2), double_strike, triple_strike, free_action, ignore_defense, knockback, lifesteal (1/2/3), reverberate, riposte (1/2/3), broadside (2/3/5 adjacent), stun (+20/30/40%)

#### Long-range Weapon Effects (32 variants)
armor_pierce (2/4), energy_siphon (1/2), burn (2/3/5), chain (2/3/5), chaos_bonus (2/4/6), channel (+5/+8/+13 damage, 1/3/5 self-damage), defense_shred (1/2), double_shot, triple_shot, free_action, free_longrange, ignore_defense, knockback, lifesteal (1/2/3), piercing, sniper (2/4/8), splash (2)

#### Armor Effects (27 variants)
burning_aura (2/5), counter_deflect (50/70/90%), evade_bonus (10/20/30%), heal_on_kill (5/8), high_def_mp_penalty (-1 MP; its +5 defense is not applied yet), last_stand (4/6), momentum (1/2/3), longrange_defense (+2/+4 defense vs long-range), longrange_immune, threat_shroud (-4/5/6 enemy aggro range), thorns (50/100%), wall_of_steel (2/4/6)

#### Passive Effects (46 variants, devices and armor)
energy_bonus (10/20), energy_discount (1/2/3 off every skill's Energy cost), energy_regen (1/2/3), energy_signet (3/5), blink_ring (range 4, +2 bonus), rift_jewel (4/6), chaos_attune (2/4 assault, 2/3 def), chaos_circlet, chaos_defense (2/4), disengage, displacement_immune (no effect yet), heal (1/2/3 per turn), hp_bonus (10/20), mp_bonus (2/4), opportunist, ranger_defense (1/2/4), reveal_maw, revive (1/2 hp+en), soul_harvest (2/4 XP), strider, threat_shroud (-4/5/6 enemy aggro range), hull_bonus (3/6/12), vision_bonus (2/4), wraith_immune

Armor can also roll any passive effect (from the combined armor + passive pool), giving armors access to passive effects like energy_regen or hp_bonus in addition to defensive specials. Passives on armor and device stack where they add up (vision_bonus, heal, hp_bonus, and the like). threat_shroud does not: the larger of the two applies. It is also listed among the armor effects, so stealth armor turns up about twice as often as any one other passive on armor.

#### Device Effects (49 variants)
Every passive effect above, plus evade_bonus (10/20/30%) at the same sizes and values as armor. Evade on armor and on a device add up, inside the `MAX_EVADE` cap.

### Loot Sources
- **Derelicts**: 1-3 standard items + 1 xenotech item + credits
- **Sealed rifts**: a large purse of credits + 1-3 standard items + 1 xenotech item
- **Rift Crawlers / Guardians**: 0-3 standard items + CHAOS_DROP_XENOTECH_CHANCE of 1 xenotech item
- **Any kill**: a little credits (more with an opportunist passive), XP, +1 Energy for chaos; a datacore may drop nearby
- **Prize hexes**: credits, a datacore or a xenotech item
- **Hermit's gift**: an occasional xenotech item at a hermitage
- **Starbase shops**: 2-3 xenotech + 2-3 standard items; outpost shops: 2-3 standard
- **Sell price**: `SELL_PRICE_RATIO` of buy price

## Skills (45)

A skill is **learned** (you know it), then **trained** (made active) in the Train dialog at a starbase or hermitage, or anywhere with Retrain; only trained skills can be cast or put on the hotbar. Training costs Skill Points: keeping a skill trained at rank R ties up R(R+1)/2 SP, so rank 1 costs 1, rank 2 costs 3, and each step up costs the new rank. Most skills have ranks 1-`SKILL_MAX_RANK`, each raising damage, range, chance or count; untiered skills stay at rank 1. Training down refunds the SP, so the build can be reshaped at any starbase or hermitage. Reroute Power and RETURN are free: active the moment they're learned, costing no SP. Restore is known and trained at start. A beacon's skill arrives trained when you have a free SP; skills from hermitages and Signal Trawl arrive untrained. Levelling up grants a Skill Point, never a skill. Trained skills can be freely equipped/unequipped into `SKILL_SLOTS` hotbar slots via the Skills panel.

### Skill Groups
Each run deals the skills differently, so every game has its own flavor (SkillLibrary in `skilllibrary.js`):
- **Core** (`core: true`): Reroute Power, Jump Drive (reach and fuel) and Reconfigure, Retrain (the meta skills). Never held out or dealt; each rides exactly one beacon near the start settlement, and that beacon is the only way to learn it, so the player flies out for the core kit. Reroute Power's beacon is always the nearest (within `CHANNEL_BEACON_RADIUS`); the other three lie past it, within `NEAR_CORE_BEACON_RADIUS` (half the map).
- **Fixed**: RETURN comes only from the beacon the Maw leaves, Star Charts and Commission Platform only from the Broker, and Restore is the starting skill.
- **Optional**: every other skill (37). `SKILL_HELD_OUT_FRACTION` of them (half, rounded down) are held out and can't be obtained by any channel this run; the player is not told which. Of the rest (19 of 37), `STORY_BEACON_SKILLS` are bound to story beacons (one each, scattered anywhere on the map the ship can reach; every beacon carries a skill, none is blank) and the other 13 are learnable via Signal Trawl and hermitages, one per hermitage; with `HERMITAGE_COUNT` hermitages, one of the 13 has no hermitage of its own this run and comes only from Signal Trawl or a hermitage's reroll. Hermitages and Signal Trawl only ever give optional skills. Phase Step, Repair Drones and Signal Trawl are optional on purpose: survival skills are earned, and a run without Signal Trawl means finding skills or camping hermitages.

### Skill Usage Categories
Each skill has a usage restriction that determines when it can be activated:
- **Pristine**: No enemies within 2 hexes AND player not on shattered terrain. Rewards maintaining safe, clean territory. (Ram Scoop, Supply Drop, Prospect, Star Charts, Salvage, Signal Trawl, Field Repairs, Reconfigure, Retrain, Commission Platform, RETURN)
- **Non-combat**: No enemies within 2 hexes. Distressed or shattered terrain is OK. (Restore, Deepscan, Jump Drive, Threat Scan)
- **Anytime**: No restrictions. All combat skills plus Emergency Jump, Phase Step, Afterburner, Evade, Reroute Power, and Shakedown.

The skill bar visually grays out skills whose usage conditions aren't met, providing immediate feedback on what's available.

In the tables, **EN** is the Energy cost (energy_discount passives lower it), **MP** is the movement cost ("all" spends every remaining MP, ending your movement for the turn; "half" spends half your current MP, rounded down), **Lv** is the minimum level for Signal Trawl to offer an optional skill (hermitages and beacons ignore it; "—" marks core and fixed skills, which Signal Trawl never offers), and effect numbers read rank 1 → rank 5. "Weapon" means the held weapon's damage when it matches the skill (point-blank weapon for point-blank skills, long-range for long-range); a mismatched or missing weapon counts as 1, and a matching weapon also brings its affixes and, for long-range skills, its range.

### Combat Skills (28)

| Skill | EN | MP | Target | Scales | Usage | Lv | Effect |
|-------|----|----|--------|--------|-------|----|--------|
| Restore | 0 | all | AoE Self (1 + level/3) | — | Non-combat | — | Restore shattered terrain: +1 EN per hex (up to max), 3 XP per hex, a small chance of 1 credit per hex. Seals a rift (or the Maw) in range whose guardian is dead, by chance. |
| Void Strike | 1 | all | Point-blank | Assault+Reactor | Anytime | 1 | (weapon + Assault + Reactor) × 1 → × 2. No return fire. |
| Broadside | 3 | all | Point-blank | Assault | Anytime | 2 | weapon + Assault to the target, then to up to 3 → 5 more enemies adjacent to you. |
| Stun | 3 | all | Point-blank | Assault | Anytime | 2 | weapon + Assault, +50% → +100% stun chance. |
| Siphon Strike | 2 | all | Point-blank | Assault | Anytime | 2 | (weapon + Assault) × 0.5 → × 1. Heal HP equal to damage dealt. |
| Shakedown | 0 | all | Point-blank | — | Anytime | 2 | Take up to 0.8× → 3× the enemy's attack in credits instead of dealing damage; chain/broadside weapons rob nearby enemies too. |
| Cosmic Bolt | 3 | all | Long-range (4 → 6) | Reactor | Anytime | 2 | 8 → 16 + Reactor. |
| Penetrating Shot | 2 | all | Long-range (4) | Tracking | Anytime | 2 | 6 → 14 + Tracking. Ignores defense. |
| Shockwave | 2 | all | AoE Self (2 → 3) | Assault | Anytime | 2 | 4 → 12 + Assault to enemies in range. Pushes each survivor 1 hex away. |
| Warp Shield | 5 | 1 | Self | — | Anytime | 4 | For the coming enemy turn, a 50% → 100% chance to block each hit. |
| Evade | 0 | half | Self | — | Anytime | 2 | +20% → +60% evade until your next turn starts (inside the `MAX_EVADE` cap). Costs half your current MP, rounded down. Once per turn. |
| Reflect | 3 | all | Self | — | Anytime | 4 | For the coming enemy turn, a 40% → 90% chance per point-blank hit to take 10% and reflect 90%. |
| Rift Pulse | 3 | all | AoE Self (2 → 3) | Reactor | Anytime | 4 | 5 → 13 + Reactor to all enemies in range. |
| Arc Cascade | 3 | all | Long-range (3) | Reactor | Anytime | 4 | 6 → 14 + Reactor to target, chaining at full damage to 2 → 4 more enemies nearby. |
| Scorch | 1 | all | Point-blank | Assault | Anytime | 4 | weapon + Assault. Target burns for 6 → 14 next turn. |
| Ion Burst | 2 | all | AoE Self (2 → 3) | Reactor | Anytime | 4 | 3 → 7 + half Reactor to enemies in range; +3 EN per enemy hit. |
| Leech Burst | 2 | 2 | AoE Self (2 → 3) | Hull | Anytime | 4 | 3 → 7 + Hull to enemies in range; +2 HP per enemy hit. |
| Starbase Barrage | 3 | all | AoE Self (3 → 4) | Reactor | Anytime | 6 | 20 → 36 + Reactor to all enemies in range. Only usable at a starbase or outpost. |
| Gravity Well | 3 | 1 | AoE Self (5 → 7) | — | Anytime | 6 | Pull enemies in range one hex closer. |
| Shredding Volley | 2 | all | Point-blank | Assault | Anytime | 6 | weapon + Assault. Permanently shred 3 → 7 enemy defense. |
| Meteor | 4 | all | Long-range AoE (4 → 6) | Reactor | Anytime | 6 | Target hex: 8 → 16 + Reactor to all enemies within 1 → 2 of it. |
| Dimensional Rend | 0 (1 → 11 HP) | all | Point-blank | Hull | Anytime | 8 | (weapon × 1 → × 3) + Hull, paid in HP. It never takes you below 1 HP: unless your HP is above the full cost you pay down to 1 HP and the whole strike is scaled by the share you paid; at 1 HP it cannot be cast. |
| Kill Shot | 3 | all | Point-blank | Assault | Anytime | 8 | (weapon + Assault) × 2 → × 5. Only targets enemies below 50% HP. |
| Ricochet | 3 | all | Long-range (4) | Tracking | Anytime | 8 | 5 + Tracking, bouncing to 2 → 5 more enemies within 3 → 5 hexes. |
| Starfall | 5 | all | AoE Self (3 → 4) | Reactor | Anytime | 10 | 15 → 28 + Reactor × 2 to all enemies in range. |
| Void Salvo | 4 | all | Long-range (3) | Tracking | Anytime | 10 | 3 → 5 shots at one target, each 5 → 10 + Tracking. |
| Repair Drones | 2 | 1 | Self | Hull | Anytime | 2 | Heal 10 → 26 + Hull × 3 HP. |
| Emergency Jump | 5 | all | Self | — | Anytime | 10 | Teleport to the nearest starbase; from a starbase, to the next starbase around the map. Emergency escape. |

### Movement and Meta Skills (6)

| Skill | EN | MP | Target | Usage | Lv | Effect |
|-------|----|----|--------|-------|----|--------|
| Phase Step | 1 | 0 | Teleport (2 → 6) | Anytime | 2 | Teleport to a visible hex in range. Once per turn. |
| Afterburner | 2 | 0 | Self | Anytime | 2 | +1 → +8 MP this turn. Once per turn. |
| Reroute Power | 0 | 0 | Self | Anytime | — | Core, free. Burn 4 HP per EN, up to filling EN or half your current HP (at least 1 EN). |
| Reconfigure | 3 | all | Self | Pristine | — | Core. Refund all spent stat points and reallocate them. |
| Retrain | 3 | — | Self | Pristine | — | Core. Open the Train dialog anywhere; closing it ends your movement. |
| RETURN | 4 | 0 | Self | Pristine | — | From the Maw's beacon only, free. End the journey and win. |

### Non-Combat Skills (11)

| Skill | EN | MP | Target | Usage | Lv | Effect |
|-------|----|----|--------|-------|----|--------|
| Ram Scoop | 0 | all | AoE Self (1 → 5) | Pristine | 2 | Draw EN from clean space in range: +1 EN per 2 → 5 clean hexes, rounded up. |
| Deepscan | 2 | 0 | Self (12 → 20) | Non-combat | 2 | Reveal all hexes in range. |
| Supply Drop | 4 | all | Self (2 → 4) | Pristine | 4 | Call in supply pods (1-3 credits each, and a little repair) on healthy hexes in range. |
| Prospect | 1 | all | Self (8 → 12) | Pristine | 4 | Reveal cargo caches in range. 20% chance to create a cargo cache on a hex within 4. |
| Star Charts | 2 | all | Self (38 → 150) | Pristine | — | Broker only. Reveal all POI locations in range. |
| Salvage | 0 | all | AoE Self (1 → 3) | Pristine | 4 | Restore shattered hexes in range and leave 1-10 credits on each. |
| Signal Trawl | 3 | all | Self | Pristine | 6 | A 5% → 20% chance to be offered up to 3 obtainable skills (pick 1). |
| Jump Drive | 3 | all | Teleport Revealed (6 → 14) | Non-combat | — | Core. Teleport to any revealed passable hex in range. |
| Threat Scan | 4 | 0 | Self | Non-combat | 8 | Full-map enemy threat heatmap overlay. Blue=safe, red=deadly. Dismiss with Space/click. |
| Field Repairs | 0 | all | Self | Pristine | 8 | Rest in place: heal a quarter → half of max HP and EN. Must be non-POI terrain, not distressed. |
| Commission Platform | 0 (1000 credits) | all | Self | Pristine | — | Broker only. Build a platform on this hex; a starbase or outpost must be in sight. |

## Turn Structure

1. **Player phase** — player clicks to select, then spends MP to move, can attack (point-blank by clicking an enemy or pressing A, long-range by pressing R) and use skills (1-5 keys or the Skills panel). Turn ends automatically at 0 MP, or manually via Space/E/End Turn button (on a starbase, outpost, hermitage, derelict or beacon hex, End Turn reopens that POI's dialog instead; on a platform or any other hex it ends the turn). Resting, finishing in a shop or Train, and taking a lesson at a hermitage all spend your remaining MP. The game saves at the end of each player phase.
2. **Enemy phase** — natural HP regen (+PLAYER_REGEN HP), heal and revive passives, energy_regen and chaos_circlet Energy first, then burn damage ticks. Enemies act one by one (animated only when on screen). Each enemy: skip if stunned → heal on corrupted terrain (chaos) → teleport check (Phase Wraith) → movement by behavior, or hunt/swarm toward a target → attack (point-blank if adjacent, which can trigger thorns, reflect, counter_mastery, riposte and burning_aura; long-range if it has a shot, negated by longrange_immune) → terrain shatter check (chaos). Then Warp Shield and Reflect count down.
3. **Spawn phase** — guardians may re-form at ready, unguarded rifts and the Maw; one CHAOS_SPAWN_CHANCE roll for a new chaos enemy at a random source (an open rift, the unsealed Maw or the original Unraveler); FAUNA_SPAWN_CHANCE for a fauna pack (outside player vision, non-shattered hex); platforms build and strike. Turn counter increments; mission offers that have run their time turn over, and the active mission's goal and then its timeout are checked. MP reset to full (or half if engaged). Per-turn flags (moved this turn, Phase Step, Afterburner, stun rolls) cleared.

## Engagement Mechanic

If the player starts a turn adjacent to any enemy, their MP is halved (minimum 1), unless they wear a disengage passive. This creates a meaningful decision: do you end your turn near an enemy to get point-blank access, knowing you'll have reduced mobility next turn? It punishes careless positioning and rewards tactical use of long-range attacks and skills to avoid being pinned down.

## Line of Sight

Nothing in this sector blocks a line of fire: there are no mountains to hide behind, so every shot, long-range skill and enemy shot needs only range. `hasLOS` stays as the one hook all of them call, and always answers yes inside the map, so a terrain that blocks fire can be added later in one place.

## Fog of War

- Vision radius: `BASE_VISION` hexes, expandable by equipment with vision_bonus (stackable across armor + device slots)
- Revealed hexes show terrain and POIs permanently (dimmed when not currently visible)
- Enemies only visible in current vision range
- reveal_maw passive reveals the Maw permanently and shows every chaos enemy (and the hexes around it) wherever it is
- Deepscan skill reveals hexes within its range (free action)
- Star Charts skill reveals POI locations within its (large) range
- Prospect skill reveals cargo cache hexes within its range
- Casting Restore beside the Maw while rifts stay open reveals those rifts on the map

## Victory and Defeat

- **Victory**: Seal every rift (slay its Rift Guardian, then win a RIFT_SEAL_CHANCE roll with Restore in range). Slay The Unraveler: each time it falls while any other chaos enemy is on the map, it re-forms in that enemy's place (the re-formed Unraveler is not a chaos spawn source), so it is truly gone only once it falls with no chaos left to take over. With every rift sealed and the Unraveler and the Maw's current guardian dead, seal the Maw with Restore in range (a MAW_SEAL_CHANCE roll). The sealed Maw drops the RETURN beacon nearby; pick it up and invoke RETURN on a peaceful, unshattered hex to end the journey.
- **Defeat**: Player HP reaches 0.
- Endgame screen shows: turns played, level reached, and a score breakdown (enemies and guardians defeated, rifts sealed, hexes and settlements restored, derelicts explored, credits collected, distance, damage dealt and taken, near-death moments, platform work).

## Strategies

### Early Game (Levels 1-3)
Explore cautiously from the starting settlement. The Worn Pulse Gun (1 damage) and Scrap Launcher (1 damage, range 2) mean early fights are slow — hunt the weak fauna far from the Maw for XP and credits while avoiding chaos-spawned enemies until you upgrade. Fly through sparkling special hexes for their hidden credits, datacores and the odd xenotech item. Buy a weapon from the Outfitter ASAP; even a standard upgrade transforms your combat ability, and a xenotech one is a windfall worth saving toward. Avoid derelicts until level 2+ since searching one stirs up tougher-than-local creatures. Collect the core beacons near the start for the crossing and meta kit (Reroute Power is always the nearest), and visit starbases and hermitages whenever safe — each gives a Skill Point on the first visit, and a free optional skill is a windfall. Levelling grants a Skill Point, not a skill, so your early optional skills come from hermitages and beacons, and your SP decides how many of them you can keep trained; what a hermitage or beacon offers shapes the build: Phase Step for mobility, Cosmic Bolt/Penetrating Shot for long-range damage, Siphon Strike for sustain, Shockwave for defensive AoE, Shakedown for economy, Ram Scoop for resource management, or Deepscan for scouting.

### Mid Game (Levels 4-6)
Assault the first rift. Use terrain tactically: a star's glare for +1 defense and to slip past enemies' notice, nebula and derelicts for +1 long-range range. Clear derelicts for equipment upgrades and credits. Seal the first rift to clear chaos out of that part of the map (the spawns it would have had land at the sources still open: the other rifts, the Maw and the Unraveler) — and don't dawdle once its guardian falls, since a new one can re-form at an unguarded rift. Restore may take a few casts to seal it. Weapon specials start mattering: armor_pierce and ignore_defense weapons cut through Guardian defense, charge weapons reward aggressive movement-into-attack, defense_shred weapons weaken enemies over sustained fights. Spend SP on ranks for the skills you lean on. Non-combat skills like Prospect, Salvage, and Supply Drop fund equipment purchases, and Restore near settlements earns their gratitude in credits. If you can afford Star Charts from the Broker, use it to reveal the POIs around you and plan your route to the next rift.

### Late Game (Levels 7-10)
Seal the rest of the rifts. Gear up for the Maw. Starfall trivializes mob fights with 15 + 2×Reactor AoE, but only if a hermitage or beacon this run carries it — or you reach level 10 for Signal Trawl to offer it. Void Salvo gives long-range builds a devastating finisher. The Unraveler fight demands both damage output and sustain — pure Assault builds lack healing, pure Reactor builds lack kill speed. The Unraveler's dual attack (12 point-blank + 6 long-range at range 6), 6 defense, the Maw-proximity buff on everything near the Maw, and the chaos that keeps arriving beside it and the Maw (both are spawn sources, and the Unraveler's share ignores the threat cap) mean you need to close quickly or get overwhelmed. Killing it isn't the end: it re-forms in place of another chaos enemy until none are left, so thinning the chaos around the map pays off here. Emergency Jump provides an emergency escape if things go wrong. Threat Scan helps plan your approach by revealing enemy concentration. Starbase Barrage can devastate enemies that follow you back to a starbase or outpost.

### Build Archetypes
- **Sustain Point-blank**: lifesteal/energy_siphon weapon + heal_on_kill armor + Siphon Strike — heal through everything, never retreat
- **Skill Caster**: energy_siphon weapon + energy_regen armor + energy_discount or energy_bonus device — near-endless Energy, skill every turn
- **Glass Cannon**: channel weapon + evade_bonus armor and device — huge burst paid for in HP, pray for dodges
- **Tank Breacher**: armor_pierce weapon + last_stand armor + Shredding Volley — grind through Guardian fights
- **Sniper**: sniper long-range weapon + vision_bonus device + Penetrating Shot — shoot from max range, never get touched
- **Kite Control**: knockback long-range weapon + thorns armor + Shockwave — push enemies away, punish the ones that reach you
- **Boss Killer**: defense_shred weapon + longrange_immune armor + Kill Shot — shred the Unraveler's defense, negate its long-range, finish with Kill Shot
- **Explorer**: Deepscan + Jump Drive + Prospect — maximum map knowledge and reach
- **Harvester**: Shakedown + Supply Drop + Salvage + Prospect — maximize credits income for shop upgrades

### Key Decisions
- **Point-blank vs Long-range build**: Point-blank (Assault + point-blank weapon) does more single-target damage and benefits from Void Strike/Kill Shot/Shredding Volley. Long-range (Tracking + long-range weapon) avoids return fire and can kite the point-blank minority, though most enemies shoot back on their own turn, and it has lower burst, and xenotech long guns tax Energy per shot. Hull raises HP and defense; Tracking is the other half of survival, raising evade alongside long-range damage, so a long-range build dodges more as it hits harder and a point-blank build has to buy its evade separately. Penetrating Shot, Ricochet and Void Salvo give Tracking builds skill scaling. Weapons with ignore_defense are excellent against high-defense targets (Rift Guardian at 5 def, Unraveler at 6 def, both higher near the Maw).
- **When to engage rifts**: Each sealed rift frees its region of new chaos and pushes the same spawn rate onto the sources still open (the other rifts, the Maw and the Unraveler until its first death), so the last rifts and the Maw are the most crowded; and the guardian fight (50 HP, 10 atk, 8 long-range atk at range 5, 5 def) is dangerous. Their long long-range reach and aggro range of 6 means you can't safely plunk away from a distance. Shredding Volley makes guardians far more approachable. After the kill you still need to stand within Restore's range, out of enemies' reach, and may need several casts.
- **Skill Points and slots**: dozens of skills, `SKILL_SLOTS` slots, and only enough SP to keep a handful trained. Rank 3 in one skill costs as much as six skills at rank 1. The Skills panel lets you swap freely among trained skills, but mid-combat you're locked to what's trained and slotted. Restore, Emergency Jump and most utility skills can be cast from the Skills panel without a slot, so slots go to the fight. Pristine skills incentivize returning to safe territory between fights, and retraining needs a starbase, a hermitage or Retrain.
- **High defense trade-off**: Armor with high_def_mp_penalty costs 1 MP per turn (its +5 defense bonus isn't applied yet), severely limiting mobility. Best paired with Phase Step or Afterburner for repositioning.
- **Terrain stewardship**: Clean terrain fuels Ram Scoop and enables Pristine skills, and restoring space near a settlement pays a reward. Letting corruption spread degrades your resource base and buffs the chaos standing on it. Salvage restores and pays out credits at once; Restore restores, refills Energy and grants XP.

### Anti-Strategies
- **Turtling near starbase**: Rift spawns fill the map and shatter terrain, and chaos swarms march on settlements. The chaos threat cap holds back the rifts and the Maw (only the Unraveler's share ignores it), but the shattered wasteland left behind makes movement increasingly costly and Pristine skills unusable.
- **Ignoring rifts**: Even with the chaos threat cap, the continuous spawning creates a target-rich environment that drains HP and Energy without strategic progress, and the Maw can't be sealed until every rift is. Meanwhile shattered terrain accumulates, degrading map mobility and Ram Scoop yields.
- **Pure glass cannon**: High Assault, no Hull, no Tracking. Works until a Phase Wraith teleports adjacent and you eat hits with only 50 HP, no Hull defense and no Tracking evade. Near the Maw, the Unraveler's attacks carry the Maw-proximity bonus on top of 12 point-blank + 6 long-range and will two-shot you.
- **Grinding Void Stalkers forever**: Polynomial XP curve makes this increasingly futile past level 5. Rifts and derelicts give better returns for the risk.
- **Ignoring engagement**: Ending turns adjacent to enemies halves your MP next turn. Getting pinned between two enemies can cascade into a death spiral of reduced mobility.
- **Signal Trawl spam at starbases**: Costs 3 EN per attempt for a low chance (5% at rank 1), with nothing on a plain failure. At a starbase you'd need to rest between attempts, eating turns. The polynomial XP curve and rift escalation make this a poor use of time; hermitages teach for free.
