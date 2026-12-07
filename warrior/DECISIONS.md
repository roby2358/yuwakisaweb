# DECISIONS.md — Warrior

ONTOLOGY.md describes what is. This file records what we decided, why, and how it changed:
each decision with the alternatives considered, the reasoning and evidence, and a dated
history of the code changes behind it, plus records of other changes and what was deliberately left out. Nobody needs this file or its IDs to understand or
implement the game; they are for reconstructing history. Decisions are `D-n`; the open questions
(`Q-n`) live in ONTOLOGY.md until a decision settles them. IDs are stable and never reused. History entries are dated.

---

## Decisions

### Progression

### D-1 Level-up stat points may stay unspent — *Decided*
Done closes the level-up dialog with points unspent; they stay on the Character panel.
- **Alternatives:** force all points to be spent before the dialog closes.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-6; confirmed shipped behaviour.

### D-35 Skill points have no ceiling; MAX_SP limits the points applied — *Decided*
The warrior goes on earning skill points without a maximum. MAX_SP is the most that can be
applied to skills: `freeSP() = min(sp, MAX_SP) − appliedSP()`, so Train cannot apply the
surplus. The skill gem drop chance is measured over GEM_SP_SPAN (100) points owned instead
of over the old ceiling, and is zero from there on. The consolation for a skill gem or an
empty Skill Seek is always +1 SP. The Character panel and the Train dialog show points
applied out of MAX_SP and points owned. Surplus points have no use yet.
- **Alternatives:** keep the ceiling on points owned (a skill point reward would then be
  worth nothing to a late-game warrior); keep the drop chance over MAX_SP and clamp it (no
  gems from 50 points on); keep the consolation's XP branch for a player with MAX_SP
  applied; keep a `maxSP` field on the player with a changed meaning instead of reading
  the constant.
- **Why:** designer's call, made for the quest system (docs/ONTOLOGY.md, "Changes to the
  main game"), whose rewards always include skill points. The lower gem chance early on is
  accepted. The `maxSP` field went because every player had the same value and the limit
  is a rule, not a piece of state.
- **Evidence:** Measured by: `node test/skillpoints.js` → with MAX_SP + 10 points owned,
  free SP is MAX_SP less the points applied, and the save record carries no `maxSP`.
  Modeled by: arithmetic on the hump, at 5 points owned the gem chance is about 0.05 where
  it was 0.09, the peak moves from 25 points owned to 50, and it is 0 from 100 (unverified
  in play).
- **History:**
  - 2026-12-05: decided in the quest system's design and built. player.js: `gainSP` adds
    without a cap and returns nothing, `appliedSP()` is new, `freeSP()` takes the smaller
    of `sp` and MAX_SP, and the `maxSP` field is gone from the constructor and `toJSON`.
    config.js gained GEM_SP_SPAN. index.js: `skillGemDropChance` uses it;
    `grantConsolation` only gives the point, and CONSOLATION_XP and the CONSOLATION_TEXT
    table are removed; a level-up and a first visit always log their point. text.js:
    `char_sp` and `train_sp` show applied, limit and owned; `log_gem_xp` and
    `log_no_arts_xp` are removed. test/skillpoints.js is new. The save shape changed, so
    SAVE_VERSION was bumped to 8.

### Breaches, the Maw and victory

### D-2 Breaches and the Maw are sealed by a Restore cast, with a chance — *Decided*
Once a breach's guardian is dead (and, for the Maw, the Unraveler gone and every breach
sealed), each Restore cast in range seals it with BREACH_SEAL_CHANCE or MAW_SEAL_CHANCE.
- **Alternatives:** seal by killing the guardian while adjacent, or by stepping onto the breach.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-7; confirmed shipped behaviour.

### D-3 The run is won by invoking RETURN after sealing the Maw — *Decided*
Sealing the Maw drops the RETURN scroll; invoking it (with a confirm) wins.
- **Alternatives:** win on killing the Unraveler; challenge the Maw after two sealed breaches
  by stepping onto it.
- **Why:** designer's call; to be filled in. Serves G-1 ("Seal the Maw and walk away").
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-8; confirmed shipped behaviour.

### Skills and gear

### D-4 Five skill slots — *Decided*
SKILL_SLOTS is 5 (keys 1-5).
- **Alternatives:** four slots.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-9; confirmed shipped behaviour.

### D-5 The weapon slot may be emptied — *Decided*
The player may unequip the weapon and fight unarmed (damage 1).
- **Alternatives:** the weapon slot can only be swapped, never emptied.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-11; confirmed shipped behaviour. ONTOLOGY's Inventory equip row
    moved from [P] to [D]. A stale code comment ("Can't unequip weapon to nothing") that
    contradicted it was removed.

### D-6 Dodge uses gear-boosted Vigor — *Superseded by D-26*
Dodge reads effective Vigor (base plus vigor_bonus gear), as defense and max HP already do.
- **Alternatives:** keep dodge on base Vigor.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-13, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    (dodge on base Vigor) and tagged the change [D, unbuilt].
  - 2026-11-26: built — `Player.dodge()` in player.js reads `effectiveVigor()`. ONTOLOGY
    dropped the [D, unbuilt] tag.
  - 2026-11-27: superseded by D-26; dodge left Vigor for Reflex.

### D-7 Hut Leave does not end the turn — *Decided*
Leaving a hut is free, as Leave is at havens and villages; Learn and Rest end the turn's movement.
- **Alternatives:** keep hut Leave ending the turn's movement.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-16, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    and tagged the change [D, unbuilt].
  - 2026-11-26: built — hut Leave no longer sets MP to 0. ONTOLOGY dropped the
    [D, unbuilt] tag.
  - 2026-11-27: the statement formerly read "only Learn ends the turn's movement"; hut Rest
    (D-19) ends it too. Leave is unchanged.

### D-8 Ranged skills need a visible target — *Decided*
Ranged-skill targets need the enemy to be visible as well as in LOS, like weapon shots.
- **Alternatives:** keep LOS-only targeting for skills.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-12, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    and tagged the change [D, unbuilt].
  - 2026-11-26: built — `getSkillTargets`' ranged case uses `visibleRangedTargets`, the
    target set ranged weapon shots use, so a skill can no longer target an enemy hidden in
    fog. The other ranged target kinds already required visible hexes. ONTOLOGY dropped the
    [D, unbuilt] tag.

### D-9 Gear changes only in the player phase — *Decided*
Equipping and unequipping from the Inventory panel is allowed only while phase is 'player'
and the game is not over; outside it the buttons render disabled. Equipping costs no MP.
- **Alternatives:** allow gear changes at any time, including the enemy phase.
- **Why:** designer's call; to be filled in.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: settled Q-18, unbuilt; filed as a task. ONTOLOGY kept the shipped behaviour
    and tagged the change [D, unbuilt].
  - 2026-11-26: built — the Inventory panel's equip/unequip handler returns early outside
    the player turn, and its buttons render disabled. `changePhase` now calls
    `refreshOpenPanels`, since entering the enemy phase or opening a dialog had not redrawn
    open panels. The repeated `phase === 'player' && !gameOver` test became one
    `isPlayerTurn()` predicate, used by the inventory panel and the existing player-action
    guards. ONTOLOGY dropped the [D, unbuilt] tag.

### D-10 Item effects with no carrier are removed — *Decided*
An item effect that no item in config.js carries has no code; the five such effects are
removed.
- **Alternatives:** tie them back to new magic-item effects.
- **Why:** newer effects cover each one: high_def_mp_penalty's MP loss, aether_bonus,
  wall_of_steel, heal plus aether_regen, and sweep/chain. Sweep, hitting enemies around the
  player, is how the designer wants a cleaving hit to work.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: raised as Q-2 by the SPEC.md → ONTOLOGY.md conversion; left open at the
    rulings, covered by an existing tracker idea on tying the dead effects back to items or
    dropping them.
  - 2026-11-26: settled Q-2 and built — mp_penalty, armor_aether_bonus, wall_crown,
    regen_combo and cleave were deleted from player.js (maxAether, maxMP, meleeDamage),
    enemy_ai.js (the player regen step), actions.js (meleeAffixTargets, MELEE_AFFIX_LABEL)
    and text.js (src_cleave). No save shape changed.

### D-11 The player's gain floats show as a turn total — *Decided*
During the player phase the player's HP and AE rises are summed per stat and float once each,
"+N" in the stat's colour, when the player ends the turn. Only rises count. Rises outside the
player phase, and every enemy's, float as they happen.
- **Alternatives:** float every rise as it lands (one "+1" per step of a stepped gain).
- **Why:** one number per stat for the turn reads at a glance (G-6); a string of small floats
  is noise.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: built — `floatGain` in index.js adds the player's player-phase rises to
    `turnGains` (next to GAIN_FLOATS, reset in `startPlayerTurn`) instead of floating them;
    `floatTurnGains`, called in `gameLoop` where the player phase hands off to the enemy
    phase, floats each non-zero total and resets. Formerly every rise between drawn frames
    floated on its own, so a gain arriving in steps showed one "+1" per step. Restore adds
    its AE in one step, so actions.js was unchanged. ONTOLOGY's gain-float event row was
    updated. No save shape changed.

### D-12 Dodge bonuses stack — *Decided*
Every equipped item's dodge_bonus adds to dodge, as vigor_bonus and other bonuses do. The
total stays capped at MAX_DODGE (90%), so there is always at least a 10% chance to be hit.
- **Alternatives:** count only the first equipped dodge_bonus item, which made dodge a
  single-slot choice.
- **Why:** designer's call; stacking lets dodge be a build across several slots, and the cap
  keeps a floor on being hit.
- **Evidence:** not measured.
- **History:**
  - 2026-11-26: built — `Player.dodge()` in player.js adds
    `sumEquipped('dodge_bonus', 'dodgeBonus')` in place of the first equipped dodge_bonus
    item's bonus. No item values or MAX_DODGE changed; the character panel already read
    `player.dodge()`. ONTOLOGY's player-damage rule and DYNAMICS's dodge lines were updated.
    No save shape changed.
  - 2026-11-27: artifacts roll dodge_bonus too. Only armor carried it and there is one
    armor slot, so nothing ever stacked. `DODGE_BONUS_EFFECTS` in config.js holds the three
    rows (10 / 20 / 30 at values 2 / 3 / 4), spread into `ARMOR_EFFECTS` and into the new
    `ARTIFACT_EFFECTS` pool that `MagicItems` draws artifacts from. Weapons do not get
    it. ONTOLOGY's magic-item rule and DYNAMICS's effect lists were updated. Existing items
    are untouched and no save shape changed.

### D-26 Dodge comes from Reflex, not Vigor — *Decided*
Dodge = DODGE_PER_REFLEX × the Reflex stat + every equipped dodge_bonus item's bonus, capped
at MAX_DODGE. Vigor and vigor_bonus gear no longer affect dodge; they still give max HP and
defense. Supersedes D-6; D-12 (dodge bonuses stack) stands.
- **Alternatives:** keep dodge on gear-boosted Vigor (D-6); split dodge between the two
  stats.
- **Why:** designer's call. Vigor was the whole survival stat (max HP, defense and dodge),
  while Reflex had no defensive side at all; moving dodge gives Reflex one and makes
  survival a choice between soaking hits and avoiding them.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: built — `Player.dodge()` in player.js reads `stats.reflex` in place of
    `effectiveVigor()`; there is no Reflex gear, so it reads the stat directly. The
    per-point rate, formerly an inline 2 (the "dodge per vigor" row), became
    `DODGE_PER_REFLEX` in config.js at the same value; MAX_DODGE is unchanged. ONTOLOGY's
    player-damage rule and Numbers table and DYNAMICS's dodge lines were updated. No
    player-facing text named the stat. No save shape changed.

### D-27 The Dodge skill trades half your current MP for dodge — *Decided*
Dodge is an optional skill (minLevel 2, 0 Aether, self, usable any time). Casting it spends
half the player's current MP, rounded down, and adds 20 / 30 / 40 / 50 / 60 percent (by
rank) to dodge, inside MAX_DODGE, until the player's next turn starts. It cannot be cast
again while the bonus is up. It shares its name with the Dodge number on the Character
panel on purpose.
- **Alternatives:** charge half of maximum MP, so an engaged player (whose MP is already
  halved) could not also attack; a flat +50 at every rank; round the cost up; name it Evade.
- **Why:** designer's call. A defensive choice that costs no Aether is always available;
  paying in current MP trades mobility for safety, leaving enough MP to attack but making
  it hard to run. Rounding down keeps it castable on 1 MP.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `SKILLS.dodge` in config.js carries the bonus in its
    tiers and the new MP cost value `'half'` (`DODGE_MP_DIVISOR`), which `Action.spendMP`
    and `mpLabel` in actions.js understand. `executeDodge` sets `player.dodgeSkillBonus`;
    `Player.dodge()` adds it; `advanceTurn` clears it; `checkSkillUsage` blocks a second
    cast. The turn-end save runs before the enemy phase, while the bonus is up, but the
    field is transient: it stays out of `Player.toJSON`, starts at 0 in the constructor,
    and SAVE_VERSION stays 4, so saves from before this change still load. A loaded game
    has no bonus up and Dodge can be cast again; that is harmless because a load resumes
    in the player phase and skips that turn's enemy phase. The optional skills
    went from 36 to 37, so 19 appear in a run and one of the 13 hut/Skill Seek skills has
    no hut of its own. ONTOLOGY (player fields, skill costs and usage, advance turn,
    player-damage rule, Numbers) and DYNAMICS (dodge lines, skill groups, skill table) were
    updated.

### D-13 All randomness goes through Rando — *Decided*
Every random draw in the files index.html loads goes through a `Rando` method: percent rolls
use `Rando.bool(p / 100)`, fixed chances `Rando.bool(c)`, continuous values `Rando.float`,
and the creature palette's RNG function is `() => Rando.float(0, 1)`. Only rando.js calls
`Math.random`. `Rando.bool` takes its probability explicitly.
- **Alternatives:** leave the scattered `Math.random` calls (gameplay rolls, map noise,
  palette, sound noise) as they were.
- **Why:** the random functions live in one place in the code. Seeding is not a goal. Odds
  are unchanged.
- **Evidence:** `grep -n Math.random` over the loaded files finds only rando.js and a
  comment in colortheory.js.
- **History:**
  - 2026-11-26: built — the remaining direct `Math.random()` calls moved to Rando: the stun
    and dodge percent rolls in index.js, the Phase Wraith teleport (keeping its 0.3
    fallback), guardian respawn and breach chaos spawn in enemy_ai.js, the diamond-square
    noise in world.js and the noise buffer in sound.js, and the creature palette RNG in
    enemies.js. `Rando.bool` lost its 0.5 default. Q-14 stayed open. ONTOLOGY gained a
    matching invariant. No save shape changed.
  - 2026-11-27: Q-14 (no seeded randomness) closed. Seeded runs are a non-goal; Rando exists
    only to centralize the functions.

### Map and enemies

### D-14 A map that fails validation on every attempt is kept — *Decided*
Map generation retries up to MAP_ATTEMPTS times; if every attempt fails `_validate()`, the
last map is used anyway.
- **Alternatives:** keep retrying until valid; relax the check on later attempts.
- **Why:** every attempt failing is not going to happen in practice (the designer: a
  civilization-ending comet will hit first), so it is not worth code.
- **Evidence:** none measured; the designer's judgment of the odds.
- **History:**
  - 2026-11-27: settled Q-4; no code change.

### D-15 Enemies sense the player by distance alone — *Decided*
Aggro is a hex-distance check with no fog or line-of-sight test. Firing still needs LOS.
- **Alternatives:** require LOS, or forest stealth rules, before an enemy notices.
- **Why:** the player already has an overwhelming advantage.
- **Evidence:** none measured.
- **History:**
  - 2026-11-27: settled Q-10; no code change.

### D-16 Crawlers and guardians may drop items the player already owns — *Decided*
Chaos drops are random mundane items, owned or not.
- **Alternatives:** prefer unowned items, as breach loot does.
- **Why:** as intended: crawlers and guardians just drop stuff.
- **Evidence:** none needed.
- **History:**
  - 2026-11-27: settled Q-15; no code change.

### D-19 Huts offer a small rest, in one vertical menu — *Decided*
A hut's Rest restores HUT_REST_HP_FRACTION of max HP, rounded down but at least 1, and
HUT_REST_AE_FRACTION of max Aether, rounded up, then ends the turn's movement as village Rest
does. It is always offered and unlimited, rolls no village crop chance, and leaves an offered
lesson in place for the next visit. The hut dialog is one vertical menu: Learn (only when a
lesson is offered), Rest, Train, Leave.
- **Alternatives:** keep the hut as it was: no Rest, and a row of buttons built separately by
  each of the three outcomes (nothing to teach, the gift, a lesson).
- **Why:** designer's call: the hut should read like the village menu, and be a useful stop
  even when the sage has nothing to teach. Unlimited because huts are never spent ("Living
  map").
- **Evidence:** not measured. The fractions (0.25 HP, 0.5 AE) are first values.
- **History:**
  - 2026-11-27: decided and built — `showHutMenu` in index.js is the one place the hut
    dialog opens (via `showVerticalDialog`); `showHutDialog`, `giveHutGift` and
    `offerHutLesson` pass it a body and an optional Learn button, replacing three separate
    `showDialog` calls and the `hutTrainButton`/`hutLeaveButton` helpers. `restHeal` now
    takes the HP and AE amounts already computed, so each caller owns its rounding:
    `restByFraction` (village Rest, Sanctuary; amounts unchanged) and `hutRest`. ONTOLOGY's
    Hut visit rule, POI table, Numbers table and command row were updated. No save shape
    changed.

### D-20 Hut gift and reroll chances roll once per turn, at 2% — *Decided*
A hut rolls HUT_GIFT_CHANCE and HUT_REROLL_CHANCE at most once per turn; re-entering the hut
on the same turn (after Leave) shows the menu without rolling again. Both chances are 0.02.
- **Alternatives:** roll on every opening of the dialog, at 0.05 each (the previous behaviour).
- **Why:** designer's call: it was too easy to camp a hut and get good stuff. Leave is free, so
  every re-entry was another try within one turn; now a try costs a turn (Rest ends it).
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. The hut POI carries `rolledTurn`; `showHutDialog` rolls
    only when it differs from the current turn. Both constants moved from 0.05 to 0.02. Old
    saves load unchanged (a hut without the field simply rolls on its next visit), so
    SAVE_VERSION was not bumped.

### D-21 Sanctuary needs clean ground: not shattered, not distressed — *Decided*
Sanctuary aborts (with refund) on a distressed hex, on top of the Pristine rule that already
keeps it off shattered hexes. The other Pristine skills still work on distressed terrain.
- **Alternatives:** leave distressed hexes allowed; make every Pristine skill refuse them.
- **Why:** designer's call: a rest in the wilds should need unspoiled ground.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built, as a check in `executeSanctuary` beside the no-POI one.

### D-22 A chaos spawn at a crowded source lands on the nearest free hex — *Decided*
Every chaos spawn (from a breach, the Maw or the Unraveler) lands on the nearest free
passable hex to its source, found by searching outward over passable hexes; ties at the same distance are broken
at random, the source hex is never used, and nothing spawns only when no free hex can be
reached. Spawn chances, the might cap, the pool and homes are unchanged.
- **Alternatives:** skip the spawn when the adjacent hexes are all taken (the previous
  behaviour); draw only from sources that still have room.
- **Why:** designer's call: a crowded source keeps growing outward, so an army can pile up
  around it.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `nearestFreeHex` in enemy_ai.js is the one placement
    helper, called by `spawnChaosAtBreaches` and `ChaosAI.tryBossSpawn` in place of their
    own adjacent-hex filters; it widens a `bfsHexes` search one step at a time. ONTOLOGY's
    chaos-spawning and Unraveler-minion rules were updated. No save shape changed.
  - 2026-11-27: D-24 made the Maw a source and moved every spawn into `spawnChaos`, now
    the helper's one caller; the statement was widened from breach and Unraveler spawns.

### D-23 Chaos spawning is one flat roll a turn at a random source — *Decided*
The spawn step makes one CHAOS_SPAWN_CHANCE roll each turn; on a success one source is
drawn uniformly and one enemy from the chaos pool spawns there. Which sources are in the
draw, and which of them obey the might cap, is D-24. With no source nothing spawns.
Guardian respawn, wildlife, the pool and WRAITH_CAP are unchanged.
- **Alternatives:** every open breach rolls its own chance each turn (the previous
  behaviour, BREACH_SPAWN_CHANCE 0.075 per breach), so the total rate falls as breaches
  close.
- **Why:** designer's call: a steady spawn rate that lands on fewer and fewer sources, so
  chaos scatters early and concentrates as breaches close.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `spawnChaosAtBreaches` in enemy_ai.js collects its
    sources (`chaosSpawnSources`, the open breaches), rolls once and draws one;
    CHAOS_SPAWN_CHANCE (0.5) replaced BREACH_SPAWN_CHANCE in config.js. ONTOLOGY's
    chaos-spawning rule and Numbers row, and DYNAMICS, were updated. No save shape changed.
    As decided, the sources were the open breaches only, the might cap stopped the roll
    outright, and the Unraveler kept its own per-turn roll.
  - 2026-11-27: D-24 widened the sources to the Maw and the original Unraveler and moved
    the might-cap check to after the draw; the title and statement were rewritten from
    "Breach spawning is one flat roll a turn at a random open breach".

### D-24 The Maw and the Unraveler join the chaos spawn draw — *Decided*
The one CHAOS_SPAWN_CHANCE roll a turn draws from every open breach, the Maw until it is
sealed (whatever has happened to the Unraveler) and the original Unraveler until its first
death, each with equal weight, so the Maw side holds two entries while both are up. The
Unraveler no longer rolls on its own turn, and the re-formed Unraveler is still not a
source. Every source uses the same pool and nearest-free-hex placement; an Unraveler spawn
searches from where it stands. A breach spawn is homed on its breach and silent; a Maw
spawn has no home and is silent; an Unraveler spawn has no home and logs its line. The
Unraveler ignores CHAOS_MIGHT_CAP; breaches and the Maw obey it but stay in the draw, so a
draw that lands on one at the cap spawns nothing that turn. Guardian respawn, wildlife, the
pool and WRAITH_CAP are unchanged.
- **Alternatives:** the Unraveler rolling its own spawnChance each turn, apart from the
  shared roll (the previous behaviour, 0.16 per turn, with the Maw spawning nothing); the
  Maw as the only Maw-side source; the Unraveler as the only Maw-side source; one cap for
  all sources; the Maw exempt from the cap too; a heavier Maw weight.
- **Why:** designer's call: one steady rate shared by every source ends at the Maw as
  breaches close, so the player arrives to find an army of chaos there, which the designer
  recalls as a fun endgame; killing the Unraveler the first time starts the wind-down.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `chaosSpawnSources` in enemy_ai.js returns each source
    as data (where to search from, its home or none, whether it obeys the cap, its log line
    or none) and `spawnChaos` (renamed from `spawnChaosAtBreaches`) rolls, draws and
    spawns on one code path. `ChaosAI.tryBossSpawn`, the Unraveler def's spawnChance and
    its 0.16 fallback were removed. The `noSpawn` flag on the re-formed Unraveler is kept
    as saved, so SAVE_VERSION was not bumped. ONTOLOGY's chaos-spawning rule (which absorbed
    the Unraveler-minions rule), entity tables and Numbers table, DYNAMICS and CLAUDE.md
    were updated.

### D-32 Two of seven chaos spawns shoot; the Void Stalker is melee only — *Decided*
The Void Stalker has no ranged attack: it is the fast melee unit (speed 2) and nothing
else about it changed. Two slow melee units join the chaos pool, the Drudge (weak) and the
Brute (strong), both plain chasers with no ranged attack and no special drops.
CHAOS_SPAWN_POOL is two slots of Flux Archer and one each of Void Stalker, Breach Crawler,
Phase Wraith, Drudge and Brute, so two spawns in seven shoot and the Stalker is one in
seven. Each spawn roll still makes one enemy; the Drudge does not come in groups. The
opening scatter, the crawlers around breaches and WRAITH_CAP are unchanged. The Drudge and
the Brute get a random sprite row each run like every other enemy, with no standout look.
- **Alternatives:** reweighting the old pool only, which leaves the Stalker shooting and
  has too few melee types to fill the slots; capping the number of archers on the map;
  softening the archer (shorter range or a weaker shot).
- **Why:** five of the seven slots (Stalker ×3, Archer ×2) were enemies that shoot, far
  above the 20 to 30 percent ranged share wildlife gets, and play felt ranged-heavy. The
  Stalker was only ever meant to be fast, not ranged. A fast melee unit cannot be
  disengaged from, so it should be uncommon, with ordinary ground units filling the pool.
- **Evidence:** play felt ranged-heavy (designer's playtest); the new mix is not measured.
- **History:**
  - 2026-12-05: `FIXED_ENEMY_SPRITES` removed; `assignSprites` gives the Drudge and the
    Brute a cell and `enemySprites` saves it. SAVE_VERSION bumped.
  - 2026-11-27: decided and built. In config.js the Void Stalker def lost `range` and
    `rangedAttack`, ENEMY_TYPE and ENEMY_DEFS gained the Drudge and the Brute, and
    CHAOS_SPAWN_POOL was rewritten. index.js gained `FIXED_ENEMY_SPRITES` (the two fixed
    cells), which the token draw reads before `enemySprites` and `assignSprites` leaves
    out, and two token colours in `enemyColor`. `enemySprites` keeps its saved shape and
    nothing else saved changed, so SAVE_VERSION was not bumped; a game in progress draws
    from the new pool, and its Stalkers stop shooting. The Stalker was the only ranged
    chaser, so ChaosAI's prefer-ranged roll and CHASER_RANGED_PREFERENCE (0.5) had no user
    left and were removed; only guards and the boss fire outside kiting. ONTOLOGY's enemy lists,
    chaos-spawning rule, ChaosAI rule and Numbers rows, DYNAMICS's enemy table, spawn mix
    and dual-attack section, and CLAUDE.md's rendering notes were updated.

### D-33 Hovering a ranged enemy shows its shot strength and range — *Decided*
The context bar reads "name (HP hp/max)" for a melee enemy, as before, and
"name (HP hp/max, Ranged atk at range)" for an enemy that `enemyIsRanged`. The strength is
what `enemyRangedAttack(enemy, def)` returns, the same call the shot makes, so it includes
the Maw-proximity and corrupted-ground bonuses where the enemy stands; the range is the
def's `range`. The two forms are two text entries, `hud_enemy` and `hud_enemy_ranged`.
- **Alternatives:** reading `rangedAttack` straight from the def, which understates the
  shot near the Maw or on corrupted ground; changing the bar for every enemy.
- **Why:** a ranged token carries the arrow badge and its melee attack, but nothing showed
  how far it shoots or how hard, and the shot's strength differs from the melee attack.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `updateHUD` in index.js picks the text key by
    `enemyIsRanged(def)`; text.js gained `hud_enemy_ranged`. Display only: nothing saved
    changed and SAVE_VERSION was not bumped. ONTOLOGY's read-only queries row for the
    context bar and DYNAMICS's readability paragraph were updated.

### D-25 Every enemy melee attack draws the player's replies — *Decided*
Every melee attack an enemy makes on its own turn goes through one function, which deals
the hit and then runs the player's reply effects, so counter_mastery answers wildlife,
monsters and ruin guardians as well as chaos. Enemy ranged attacks draw no reply. The
enemy's counter to the player's own melee strike is not an enemy attack and draws none. A
reply runs only while both the enemy and the player are alive, and runs whether the hit
landed or was avoided. counter_mastery's own roll is unchanged.
- **Alternatives:** keep it chaos-only and say so in the item's text.
- **Why:** the item's text promises a counter-attack on enemy melee, with no exception;
  one shared attack function keeps any later reply effect from being chaos-only by
  accident.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: settled Q-3; decided and built. `EnemyAI.doEnemyMelee` in enemy_ai.js
    (moved up from ChaosAI) is the one place enemy-phase melee damage reaches the player; `tryAggroChase`
    now calls it instead of `dealDamageToPlayer`. The replies are the `MELEE_REPLIES`
    table (item special + what it does), so a second reply is a new entry. The player-alive
    check is new. ONTOLOGY's shared moves gained the enemy melee rule and Q-3 left its
    open questions; DYNAMICS and CLAUDE.md were updated.

### D-28 Riposte is a half-strength reply to enemy melee — *Decided*
A riposte weapon answers every melee attack an enemy makes on its own turn, like
counter_mastery but lighter: the same roll of weapon damage plus Might, halved rounding
down, plus the weapon's riposteDamage, less the enemy's defense, and never below 1 damage.
It follows the same reply rules as counter_mastery (both sides alive; fires whether the hit
landed or was avoided; none for ranged attacks or for the enemy's counter to the player's
own strike). A player with both effects gets both replies, counter_mastery first and
riposte only if the enemy is still alive. A riposte weapon no longer halves the enemy's
counter to the player's own melee strike.
- **Alternatives:** keep the halved enemy counter and drop riposteDamage; remove the
  effect.
- **Why:** this is what riposte was designed to be; the halved counter was a misreading of
  the design, and it left riposteDamage, the number printed on the item, unread.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: settled the riposte part of Q-1; decided and built. `MELEE_REPLIES` in
    enemy_ai.js gained a riposte entry; each entry now gives only its strength and its log
    line, and `runMeleeReply` holds the roll, defense, minimum and kill for both.
    `RIPOSTE_DIVISOR` is new in config.js. The halving line left `MeleeAction.execute`.
    text.js gained `log_riposte` and `spec_riposte` now reads "+N counter-attack". No item field changed, so SAVE_VERSION was not bumped. ONTOLOGY's melee
    strike rule, enemy melee rule, Numbers table and Q-1, DYNAMICS, md/MAGIC_ITEMS.md and
    CLAUDE.md were updated.

### D-29 Warding does not reduce damage the player takes — *Decided*
Damage to the player is the roll less the player's defense, whatever its source. Warding
raises Aether and the skills that scale with it; it gives no defense. The unused
skill-damage branch in `dealDamageToPlayer`, which raised defense by Warding percent of
the roll, is removed along with the flag that selected it.
- **Alternatives:** wire it up by giving enemies attacks marked as skill damage; leave the
  dead branch in place.
- **Why:** enemies have no skills, so every caller passed false and the branch never ran;
  nothing the player reads mentions it and no save holds it. A parameter that is always
  false misleads whoever reads the function next.
- **Evidence:** not measured; behaviour is unchanged, since no caller ever set the flag.
- **History:**
  - 2026-11-27: settled the Warding part of Q-1; decided and built. `dealDamageToPlayer`
    in index.js lost its `isSkillDamage` parameter and the line that read it, so it takes
    (damage, source, opts); its three callers (the enemy counter in actions.js, enemy
    ranged and melee in enemy_ai.js) dropped the argument. No saved field changed, so
    SAVE_VERSION was not bumped. ONTOLOGY's damage-to-the-player rule and Q-1 no longer
    mention the reduction.

### D-30 ranged_defense adds to defense against ranged attacks — *Decided*
An enemy ranged attack is reduced by the player's defense plus the rangedDefenseBonus of
every equipped ranged_defense item. The bonus counts for that hit only: melee attacks and
the Character panel's defense figure do not include it, and the item's own text ("+N def
vs ranged") is the only place it shows. The order of checks is unchanged (ranged_immune,
Warp Shield, then dodge, before any damage is rolled) and a hit that lands still does at
least 1 damage. The bonus sizes stay 2 and 4.
- **Alternatives:** a percent reduction of ranged damage, which would need new numbers and
  new item text; removing the effect; counting only the best equipped item.
- **Why:** the item already says "+N def vs ranged", so a flat addition to defense is what
  the player has been promised, with the numbers already on the items. Summing over items
  matches how dodge and the other gear bonuses stack.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: settled the ranged_defense part of Q-1; decided and built.
    `dealDamageToPlayer` in index.js adds
    `player.sumEquipped('ranged_defense', 'rangedDefenseBonus')` to `playerDefense()`
    when `opts.isRanged` is set. Before this nothing read rangedDefenseBonus, so the item
    did nothing. No item field or value changed, so SAVE_VERSION was not bumped. ONTOLOGY's
    damage-to-the-player rule, effect-pool notes and Q-1, and DYNAMICS's armor effect list
    and defensive mechanics, were updated. md/MAGIC_ITEMS.md listed the two ranged_defense
    rows under ranged_immune's name and verbs; they now carry their own.

### D-31 Dimensional Rend never takes the player below 1 HP — *Decided*
Dimensional Rend's HP cost is effectStrength − REND_HP_COST_OFFSET. A player with more HP
than the cost pays it and strikes at full strength, as before. A player whose HP is no
higher than the cost pays all but 1 HP and the
whole strike, weapon part and Vigor part together, is scaled by paid / cost and rounded;
the usual minimum of 1 damage still applies, and a log line says the strike was weakened.
Flat equipment bonus damage (Breach Jewel, Aether Signet, Chaos Attune) is not part of the
formula amount and is added unscaled.
At 1 HP the skill cannot be cast: its button is disabled with a reason, like any other
unusable skill, so no MP or turn is spent. The preview keeps showing the full cost and the
full-strength numbers whatever the player's HP.
- **Alternatives:** fizzle with no cost when HP is too low; scale only the weapon part and
  keep the Vigor part whole; a preview that follows current HP.
- **Why:** the old rule took the full cost from a player who could not afford it and then
  did nothing, so the skill could kill its caster for no effect. Paying what you have for a
  proportional strike keeps the skill usable at low HP without making the last HP free
  damage. Scaling the whole strike keeps one rule (the share paid is the share dealt). A
  fixed preview matches every other skill's preview, which describes the skill and not the
  moment.
- **Evidence:** not measured.
- **History:**
  - 2026-11-27: decided and built. `executeDimensionalRend` in actions.js pays
    min(cost, HP − 1) and scales `baseAmount()` when short; `SKILL_FORMULAS.dimensional_rend`
    stays the full-strength formula. `checkSkillUsage` in index.js blocks the skill at
    1 HP or less; the handler also returns false there, spending nothing, should a caller
    skip that check. text.js gained `why_rend_hp` and `log_rend_weakened` and lost
    `log_rend_fizzle` with the fizzle branch. Nothing saved changed, so SAVE_VERSION was
    not bumped. ONTOLOGY's skill usage and cost rules and DYNAMICS's Dimensional Rend row
    were updated. `node test/rend.js` casts the skill at every rank and HP from 1 to past
    the cost.
  - 2026-11-27: design-doc review. The cost's inline 4, written once in the handler and
    once in the preview, became REND_HP_COST_OFFSET in config.js, read through
    `rendHpCost` in actions.js by the handler, the preview and the test; no value or
    behaviour change. ONTOLOGY gained the constant's Numbers row, the handler's rule under
    Skill use and a never-below-1-HP invariant.

### Code structure

### D-34 No item grants immunity to displacement — *Decided*

Magic items no longer roll displacement_immune ("No displacement"). Nothing in the game
moves the player against their will (no knockback, pull or forced teleport), so the effect
did nothing.
- **Alternatives:** add an enemy that displaces the player, so the effect has something
  to stop; repurpose the effect's names for another passive.
- **Why:** an item whose text promises something that never happens is a wasted roll, and
  the designer did not want displacing enemies added for its sake.
- **Evidence:** no code read the effect.
- **History:**
  - 2026-12-05: decided and built. The effect's pool row and name row left config.js and
    its spec text left text.js. A saved item carrying it would fail its text lookup, so
    SAVE_VERSION was bumped. This settles the displacement_immune part of Q-1.

### D-17 Inline tunables get constant names — *Decided*
A tunable number is a named top-level constant, in config.js when more than one file reads it and otherwise at the top of the file that does, under the name ONTOLOGY's
Numbers table uses for it, and the code reads it by that name. Per-entry fields of the
content tables (skills, enemies, items) stay in their tables.
- **Alternatives:** leave them inline.
- **Why:** one named source per number, so tuning is one edit and the docs and code share
  a name.
- **Evidence:** none needed; no value changes.
- **History:**
  - 2026-11-27: settled Q-5; unbuilt, filed as a task.
  - 2026-11-27: built: the inline literals became constants in a "Tunable numbers" block in
    config.js (ranges as [min, max] pairs), and world.js, player.js, enemies.js,
    enemy_ai.js, actions.js and index.js read them by name; the HUT_* constants moved there
    from index.js. No value, behaviour or save-shape change. ONTOLOGY dropped its marks for
    unnamed literals. A few Numbers rows stay literals or formulas in place and are named
    in lower case there: the magic item price formulas, dodge per vigor, opportunist gold,
    the POI loot mundane count, the Prospect, Salvage and Ground Weeps numbers, the
    teleportChance and spawnChance fallbacks, and the enemy animation delays.
  - 2026-11-27: the teleportChance fallback row left the Numbers table. ChaosAI rolls the
    Phase Wraith def's `teleportChance` directly, with no inline 0.3 behind it, so the def
    is the chance's only source. The chance stays a per-entry field of ENEMY_DEFS. No value,
    behaviour or save-shape change.

### D-18 Skill previews call the same formulas as the skills — *Decided*
Each skill's damage or heal formula is one shared function that both the skill's handler and
its SKILL_POWER preview call.
- **Alternatives:** keep the preview as a hand-kept mirror of the handlers' math.
- **Why:** the preview is then the rule and cannot drift from it.
- **Evidence:** none needed; no value changes.
- **History:**
  - 2026-11-27: settled Q-17; unbuilt, filed as a task.
  - 2026-11-27: built: `SKILL_FORMULAS` in actions.js holds one function per skill with a
    damage or heal number (21 skills; the four weapon-plus-Might skills share one), giving
    the pre-roll amount of a single hit on one target. Each handler takes its base amount
    from it through `SkillAction.baseAmount()`, and `skillSummary` (now `SkillSummaries.summary` in panels.js) takes the
    preview score from the same entry, so SKILL_POWER keeps only the factors text. Restore
    has factors text and no formula. The old previews and handlers agreed on every skill,
    so no number changed; no save-shape change. `node test/skillformulas.js` checks that
    the two tables cover the same skills.

---

## Records

Dated changes that are history but not a single decision, newest first.

### 2026-12-07 — Firestorm was added: an area burn in the Might school

Optional skill (level 7, 4 AE, 2 MP, Ranged AoE range 4): every enemy within 1 → 3 of the picked hex gets burnDamage of 1 → 10 + Might, paid once by `tickBurns` like Immolate's burn. It deals no damage itself and never touches the player or terrain. Might had no area skill beside Warding's Meteor and Starfall. The optional skills went from 37 to 38; the held-out and appearing halves stay 19 and 19. Checked by `node test/firestorm.js`.

### 2026-12-05 — The Rescue quest was built: a stranded party, cleared and led home; save version 12

The fetch quest with a fight at the far end (docs/ONTOLOGY.md "Fetch template", the Rescue
row). quests.js gained `QUEST_DEFS.rescue`, a third def on the fetch template; config.js
gained RESCUE_GUARD_SHARES (0.5, 1: never none) and RESCUE_RADIUS (2). Stepping onto the
party's hex takes them only when no enemy stands within RESCUE_RADIUS; otherwise a log
line says to clear the way first, at most once a turn. The template already held a pickup
back by a def's `clearRadius` and drew the range circle from it; what it gained is read
from the def's params, with no test on the quest id: `guardMinDistance` (1 keeps the
guard off the party's hex at setup, 0 for Fetch and Gather), `goalCount` (the goal line's
number), `figures` (the hexes the map draws a figure on, behind a new template member
`figureHexes`) and `blockedKey`. index.js draws the figure (`drawQuestFigure`: two small
drawn people in the marker's colour, only on a hex that is visible or revealed) and gives
the journal its own line for a warrior standing on a marked hex.

Calls the design did not settle:

- "At most once per turn" is kept by a new field on the active fetch quest, `blockedTurn`
  (the turn the line was last said, null at accept), so it holds through a save and the
  template stays the only thing that knows about it. That is a new saved field, hence
  SAVE_VERSION 12. The alternative, an unsaved note on the Quests instance, would have
  needed the template to mark which of its lines are once-a-turn.
- The goal line counts the enemies within RESCUE_RADIUS of the party ("enemies near: 2"),
  not the pickups left, which for a Rescue is always 1. Like a Relieve's count it includes
  enemies the warrior has not seen.
- The party is not an entity. Nothing can target it and no AI reads it, which is all
  "cannot be harmed and enemies ignore it" needs; it also means an enemy may wander onto
  its hex, and the warrior must then deal with that enemy before stepping there.
- Only setup keeps the party's hex free. Any enemy within the radius holds the party,
  whether it came with the quest or not; one that wanders out stops counting.
- The journal's line on the party's hex is generic ("You stand at the marked place",
  from `questWhereText` for any marked hex that is not the settlement), not a Rescue line:
  the goal line above it already says what is in the way.
- The figure is drawn on the main map only. On the world map a hex is a few pixels, and
  the range circle already marks the place.
- Once the party is taken nothing holds it: the quest pays at the giver whatever stands
  near, as the design's "simply with the warrior" says.

text.js gained the name, a 20-variant brief, the two goal lines, the taken and blocked log
lines and the at-the-mark line. `node test/quests.js` checks the def, the guard shares,
setup leaving the party's hex free, the party held at RESCUE_RADIUS and taken a hex past
it, the blocked line once a turn, and a level 0 Rescue from a haven's offer to its pay.
`node test/text.js` counts eight briefs.

### 2026-12-05 — The Gather quest was built: a fetch with several pickups

The fetch quest that grows with level (docs/ONTOLOGY.md "Fetch template", the Gather row).
quests.js gained `QUEST_DEFS.gather`, a second def on the fetch template, and
`QUEST_CURVES.gatherCount(level)` = GATHER_BASE + floor(level / GATHER_LEVELS_PER_ITEM);
config.js gained the two constants (2 and 2), so a Gather has 2 pickups at levels 0 and 1
and 7 at level 10. The template itself did not change: the count, the guard shares
(FETCH_GUARD_SHARES, the budget split evenly over the pickups) and the pickups taken in
any order were already what it read from a def's params. Identify offers nothing when the
band holds fewer usable hexes than the count. An offer and a quest hold what a Fetch's
do, with longer `pickups` and `taken`, so the save shape did not change and SAVE_VERSION
stays at 11.

Calls the design did not settle:

- "The offer card names the count" is a new QuestDef field, `countKey`: the text key of
  the words that open the card's distance line, filled with how many hexes the template's
  `destinations(offer)` gives, null on every other def. It sits beside `tagKey` and is read
  the same way, so `questCardHtml` has no test on the quest id and the template contract
  did not grow. A Gather's card reads "3 marked places, the farthest 7 hexes north-east ·
  80 turns". The briefs name no number, since one brief serves every level.
- A Gather has its own goal line, return line and taken log line. Fetch's taken line ends
  "Now to carry it back", which is wrong while pickups are left, and `advance` passes a
  taken line no vars, so Gather's says nothing of how many remain; the journal's goal line
  counts them.
- Nothing spaces the pickups apart: they are drawn at random among the usable hexes of the
  band, each on its own hex. Two may fall close together and their guards may overlap.
- The timeout is the fetch template's: twice the path to the farthest pickup, whatever the
  count. A seven-pickup round is longer than that walk; the factor of ten leaves room.

text.js gained the name, a 20-variant brief, the two goal lines, the card's count and the
taken log line. `node test/quests.js` checks the count at every level, that identify
draws that many distinct hexes in the band and nothing with too few, a level 10 Gather's
seven pickups taken out of order, and a level 0 Gather from a haven's offer to its pay,
unpaid at the giver while a pickup is left. `node test/text.js` counts seven briefs.

### 2026-12-05 — The Fetch template and the Fetch quest were built; save version 11

The gentle quest for a low-level warrior: out to one marked hex within reach and back to
the giver. quests.js gained `QUEST_TEMPLATES.fetch` and `QUEST_DEFS.fetch`, built from
docs/ONTOLOGY.md "Fetch template". Gather and Rescue will use the same template, so
everything that differs between the three is in the def's params: `pickupCount(level)`
(1), `guardShares` (FETCH_GUARD_SHARES), `clearRadius` (0), and the text keys of the
"return to" goal line and the taken log line. config.js gained FETCH_MIN_REACH_SHARE,
FETCH_GUARD_SHARES and FETCH_GUARD_RADIUS. An offer now may carry `pickups` and `guard`
and the active quest `taken`, so SAVE_VERSION went from 10 to 11.

The template contract grew, because a quest that goes somewhere other than its anchor and
records progress did not fit the old one. These were calls the design did not settle:

- `identifyAt` takes the standing offer (`identifyAt(ctx, def, offer)`) in place of a
  settlement and a level: a fetch offer is identified again on its own pickups, which only
  the offer holds. What it returns is laid over the offer by accept, and the fetch template
  returns `taken` there, so accept needed no fetch-specific line. Clear's identify now calls
  `clearPlanAt` for each candidate settlement.
- `advance(ctx, quest)` is new: it records what the warrior has just done (a pickup taken)
  and returns log lines as `{ key, vars }`. `Quests.advance()` runs it and
  `checkQuestGoal()` in index.js calls that before the goal check, so a pickup is taken
  wherever the goal is checked, and writes the lines. Taking was kept out of `goalMet`,
  which stays a pure question. `checkQuestGoal()` now returns whether the quest changed,
  so `playerAct` redraws when a pickup is taken and the ring moves to the giver.
- `goalKey(quest)` is new: the journal's goal line can change as the quest goes (pickups
  left, then "return to"), and `say()` refuses a var a line does not use, so one line
  could not serve both.
- `markHexes(quest)`, `destinations(offer)` and `tripLegs` are new: the hexes the map
  marks and the journal measures to, the hexes the card and the timeout measure to, and how
  many times the path is walked (2 for a fetch: "twice the path cost to the farthest
  pickup"). `questTimeout` reads the last two in place of the anchor. Clear and Haul share
  one set of these for a quest about its anchor alone (`ANCHOR_ONLY`).
- The clear radius is checked as "no enemy within clearRadius of the pickup". At 0 that
  can never refuse, since no enemy shares the warrior's hex; a guard standing on the pickup
  hex has to be dealt with before the warrior can enter it.
- At accept only the usability of each pickup hex is looked at again (passable, no POI, no
  prize, a walk from the giver), not its distance, which cannot change.
- The card measures to the farthest pickup by straight distance, the timeout to the
  farthest by path cost. With one pickup they are the same hex.
- A fetch brief takes `{anchor}` like every brief; it is the giver ("bring it back to this
  haven"), and the briefs say nothing of what guards the place.

index.js: the map and the world map mark every hex of `markHexes`; the card and the
journal take their distance line from `questWhereText`. text.js gained the name, a
20-variant brief, the two goal lines and the taken log line. `node test/quests.js` checks
the template against a generated world and walks a level 0 Fetch from a haven's offer
through accept, the save, the pickup and the return to its pay; its checks of
`identifyAt` pass an offer now. `node test/text.js` counts six briefs.

### 2026-12-05 — Quest reach at levels 0 and 1 became LOW_REACH (10 hexes), not sight range

Reach at the two lowest quest levels was BASE_VISION (6 hexes), which made a low-level quest
a single step from its giver; the designer wants it longer for every quest, and the fetch
quests to come need the room. config.js gained `LOW_REACH = 10`, and `QUEST_CURVES.reach`
in quests.js returns it at levels 0 and 1; from level 2 reach is unchanged (level ×
POI_SPAN, unlimited from MAP_REACH_LEVEL). LOW_REACH equals POI_MIN_DIST, so a settlement
exactly that far from the giver is now in reach: it can be the anchor of a level 0 or 1
Cleanse, Relieve or Cull and the dropoff of a level 0 or 1 Deliver or Courier. That is
accepted. The old statements that low-level clear quests are always about the source and
that hauls start at level 2 now hold only where no settlement stands at that distance, and
docs/ONTOLOGY.md and docs/MISSIONS.md say so; their curve tables read 10 at levels 0 and 1.
`node test/quests.js` checks the two reach values against LOW_REACH and, with a village
placed for it, that one exactly LOW_REACH from a haven is drawn as a level 0 and 1 dropoff
and relieve anchor while one a hex further never is. Its checks about a source on its own
now run on a world whose chosen haven and village have no settlement within LOW_REACH
(generated again until so). The save shape did not change and SAVE_VERSION stays as it was.

### 2026-12-05 — The quest reward and lapse dialogs were built: owed quest notices

The seventh piece of the quest system and its last screen (docs/ONTOLOGY.md, Events, with
Complete and Abandon and timeout). Until now a completed or lapsed quest was told by its
log line alone. index.js keeps `questNotices`, the dialogs still owed (`{ title, body }`,
oldest first), and `shownQuestNotice`, the one on display. `checkQuestGoal` owes a reward
dialog (`questRewardNotice`: the quest's name and level, the gold, renown and SP paid, the
magic item by name, the renown points and level now, and a line when the level rose, told
from the level read before the goal check) and `checkQuestTimeout` a lapse dialog
(`questLapseNotice`: a line of prose, then the quest and the points actually lost); a
confirmed abandon owes none. `showQuestNotice` opens the oldest through `showDialog` with
an OK button when `isPlayerTurn()` and no dialog is up (`dialogIsOpen`, new). It is tried
when a notice is owed, in `closeDialog` and in `gameLoop` as each player phase starts, so
a delivery that lands on a settlement's own menu shows its reward when the menu, or the
shop or offer panel opened from it, closes. `showDialog` clears `shownQuestNotice`, so a
dialog opened over a notice leaves it owed, and `closeDialog` drops only the notice that
was on display. `initGame` and `loadGame` empty the list. text.js gained the two titles,
the reward dialog's four labels (`quest_reward_`), `quest_lapse_prose` (20 variants) and
`quest_lapse_body`; index.css the `quest-result` card and its level-rise line. Calls the
design left unsaid, all proposed: the reward dialog also names the quest and the magic
item; the lapse dialog gives the points actually lost after the floor, as the log line
does; a turn that ends at 0 MP waits for the notice to be closed. Star Warrior's version
was the model, re-themed. `node test/text.js` checks the dialogs' lines and the lapse
prose's 20 distinct variants; the screen code has no check. Notices are not saved, the
save shape did not change, and SAVE_VERSION stays at 10.

### 2026-12-05 — The quest journal and the quest marker were built: the fourth side panel, Abandon and the ring on the anchor

The sixth piece of the quest system (docs/ONTOLOGY.md, the questJournal and abandonQuest
commands, "What the journal shows" and the Quest marker event). index.html gained a HUD
button (J) and the `quest-panel` side panel; index.js added it to `SIDE_PANELS`, bound the
key J beside C, S and I, and made `refreshOpenPanels` walk `SIDE_PANELS` instead of naming
each panel, so a panel added there is redrawn with the rest. `updateQuestPanel` draws the
active quest as a card (`activeQuestHtml`: name, level and tag, the source, the goal line
from the def's `goalKey` and the template's `goalFacts`, distance and direction to the
anchor, turns left, the rewards, and Abandon with its cost) or the "no active quest" line,
and always the renown lines (`renownHtml`). `Quests.renownNextLevel()` was added for the
last of them: `{ level, points }`, or null at the top level. Abandon is disabled unless
`isPlayerTurn()` and opens a confirm (`confirmAbandonQuest`: Keep it / Abandon) whose
Abandon calls `abandonQuest`, which until now nothing called. `drawQuestMarker` draws two
concentric rings on the anchor hex in `drawScene` and `renderWorldMap`, under the tokens,
whenever a quest is active. text.js gained the journal's labels (`journal_`), the confirm's
title and line and the two buttons. Calls the design left unsaid, all proposed: the source
and the anchor are named from where the warrior stands, as on an offer card; the cost on
the button and in the confirm is the level's full cost, while the log line gives the points
actually lost after the floor; the marker's colour and sizes are drawing constants in
index.js (`QUEST_MARKER_`) beside the other canvas constants, not quest numbers in
config.js; the key J is also ignored when the game is over or the world map is shown, as
C, S and I are. `node test/quests.js` checks `renownNextLevel` at the floor, mid-scale and
the top, and `node test/text.js` the journal's lines; the screen code has no check. The
active quest can now be seen and abandoned in play; a completed or lapsed quest is still
told by its log line alone, until the reward and lapse dialogs are built. The save shape
did not change, and SAVE_VERSION stays at 10.

### 2026-12-05 — The quest offer panel was built: the Quests button, the offer cards and Accept

The fifth piece of the quest system and its first screen (docs/ONTOLOGY.md, Opening the
offer panel, the openQuests and acceptOffer commands and "What an offer card shows"). The
haven and village dialogs gained a Quests button before Leave, which opens
`showQuestsDialog(poi, notice)` in index.js: a wide dialog listing `quests.offersAt(poi)`,
one card each (`questCardHtml`), or the "nothing on offer" line, with Done. A card shows the
name and level with Courier's "tight" tag, the brief, the distance and compass direction to
the anchor or "At this haven", the timeout, the rewards from `questRewards` (ending "and a
magic item" when the offer carries one), the renown an abandon costs from
`questAbandonCost`, and an Accept button, disabled with the reason beside it when
`whyNotAccept` gives one. Accept calls `acceptQuest`; an accepted quest closes the dialog,
a withdrawn offer draws the panel again with the withdrawn line above the list. Opening,
Done and Accept leave MP alone. index.js also gained `closeDialog()`, which the dialog
buttons and the skill choice now share, and `nameKey` on `SETTLEMENTS`. text.js gained
`sayVariant(key, index, vars)` (say() with the variant the caller names, the index wrapped
to the entry's variants; `say` and it share `textEntry` and `fillText`), the Quests button
and title, the eight compass points, the words "haven" and "village", and the card's lines
(`quest_anchor_`, `quest_card_`, `quest_none_on_offer`). Calls the design left unsaid, all
proposed: the brief is the variant `offer.wording` names, so a card reads the same on every
redraw; the direction is the nearest of eight compass points to the pixel angle between the
two hexes; a locked offer names the level it needs even while another quest is active, so
the card can show two reasons; the card's timeout is worked out when the card is drawn,
before setup, and accept measures again after setup. `node test/text.js` checks
`sayVariant`, that each brief has 20 distinct variants none of which opens a sentence with
the anchor, and the card's anchor, reward and locked lines; the panel itself has no check.
A quest can now start in play; it still cannot be abandoned, and the active quest is shown
nowhere, until the journal is built. The save shape did not change, and SAVE_VERSION stays
at 10.

### 2026-12-05 — The quest lifecycle was built: offers worked out, accept, complete, abandon and lapse

The fourth piece of the quest system (docs/ONTOLOGY.md, Opening the offer panel, Working out
an offer, Accept, Checking the goal, Complete, Abandon and timeout). The `Quests` class
gained `isAt`, `offersAt(poi)` (resolves the settlement's 'random' slots into offers or
'none' and returns its offers; throws away from the settlement), `workOutOffer(poi)`,
`whyNotAccept(poi, offer)`, `accept(poi, slot)`, `checkQuest()`, `complete()`,
`abandon()` and `checkTimeout()` (the last two share `forfeit()`), and quests.js gained
`questRewards(offer)` and `questAbandonCost(offer)`, the one source for what is paid and
what a card will show. The class writes no log line and opens no dialog: each method
returns what happened (`accept`: `{ accepted, quest, turns }` or `{ accepted: false, why,
offer }`; `complete`: `{ quest, gold, renown, sp, item }`; abandon and lapse: `{ quest,
renownLost }`, the points actually lost after the floor), and index.js says it through
`acceptQuest`, `checkQuestGoal`, `checkQuestTimeout` and `abandonQuest`. The four player
actions index.js builds now run through one `playerAct(action)`, which checks the goal once
the action is done, and `advanceTurn` checks the goal and then the timeout right after the
slots expire, so a goal met on the last turn pays instead of lapsing. `questCtx` now also
exposes `victory`, since quest gold counts in the score's gold. text.js gained four refusal
labels (`why_quest_`) and five log lines (`log_quest_`: accepted, completed, abandoned,
lapsed, withdrawn); a magic item paid by a quest is logged with the existing
`found_magic_item` line. `accept` throws on a slot that is not the settlement's or holds no
offer, which the design left unsaid; a refusal that changes nothing (not there, a quest
active, locked) logs nothing. `node test/quests.js` checks the resolving of slots, the
accept rules, the rewards against the curve table and the abandon and lapse costs with the
map untouched. Nothing the player can see changed: no screen calls `offersAt`,
`acceptQuest` or `abandonQuest` yet, so no quest can start in play. The save shape did not
change (`active` and a slot's `offer` were already saved), and SAVE_VERSION stays at 10.

### 2026-12-05 — The Haul template, its two quests and the quest timeout were built (Deliver, Courier)

The third piece of the quest system (docs/ONTOLOGY.md, QuestDef, Quest catalogue, Haul
template and Timeout). quests.js gained `QUEST_TEMPLATES.haul` (`identify`: a random haven
or village within reach of the source that can be walked to, the source excluded;
`identifyAt`: always the dropoff; `setup`: nothing; `goalMet`: the warrior on the anchor
hex; `goalFacts`: nothing), `QUEST_DEFS.deliver` and `courier` (Courier is Deliver with its
own name and brief, the tight timeout pair, TIGHT_GOLD_FACTOR and the tag key
`quest_tag_tight`), and `questTimeout(ctx, quest, source)` = travelFactor × ceil(path cost /
PLAYER_MP) + base, which throws when no route reaches the anchor. The task asked for
`questCtx.pathCost(from, to)`; what was built is `questCtx.pathCosts(from)`, one `bfsHexes`
search over the whole map with `playerMoveCost` that gives the cost to every hex a route
reaches, so an identify that weighs many settlements searches once instead of once per
settlement. Both templates take their candidates from `settlementsInReach`, so the Clear
template's identify, built earlier the same day, now also leaves out a settlement with no
walking route from the source (the design's "not paired by identify"); the source itself
always qualifies. text.js gained the two names, the "tight" tag, the two briefs (20 variants
each, taking `{anchor}`) and one goal line, `quest_goal_deliver`, which both quests use.
`node test/quests.js` checks the dropoff (in reach, walkable, never the source, nothing at
levels 0 and 1), goalMet on the anchor hex alone, the normal and tight timeouts over a line
of plains of known cost, an enemy on the route changing nothing, and the throw with no
route. Nothing the player can see changed: no rule works out an offer or accepts one, so
nothing calls the template or the timeout outside the check. No save shape changed, and
SAVE_VERSION stays at 10.

### 2026-12-05 — The Clear template and its three quests were built (Cleanse, Relieve, Cull)

The second piece of the quest system (docs/ONTOLOGY.md, QuestDef, Quest catalogue and Clear
template). quests.js gained `QUEST_DEFS` (cleanse, relieve, cull: template 'clear', sources,
`params` filter / radius / anchors, the normal timeout pair, goldFactor 1, tagKey null),
`QUEST_TEMPLATES.clear` (`identify`, `identifyAt`, `setup`, `goalMet`, `goalFacts`),
`questTemplate(id)`, which gives a quest's template and throws on an unknown id or template,
and `CLEAR_FILTERS` (`shattered`, `enemies`, `peakWildlife`), each giving `matches`,
`hasRoom` and `setup`; the two enemy filters are one routine, `enemyClearFilter(counts)`.
Setup is the second caller of the shared routines: Cleanse shatters through
`GameWorld.canShatter` / `shatterHex`, and all three spawn through
`EnemyManager.freeHexesAround` / `spawnToThreat`. Cleanse draws its chaos from
CHAOS_SPAWN_POOL without WRAITH_CAP; Cull spawns only tiers at or above the peak tier.
`questCtx` (index.js) now also exposes `em` and `player`. text.js gained the three names,
the three briefs (20 variants each, taking `{anchor}`) and the three goal lines (`{base}`,
`{n}`); `node test/text.js` sweeps quests.js for its keys. `node test/quests.js` checks
identify (an existing target preferred, a setup plan otherwise, nothing where there is no
room, the map unchanged), setup (hex count, threat sum, shatter bookkeeping, the wraith cap
ignored, short room) and goalMet (restored, killed, lured out past the radius, a returning
enemy counting again). Nothing the player can see changed: no rule works out an offer or
accepts one, so nothing calls the template outside its check. No save shape changed, and
SAVE_VERSION stays at 10. Setup never puts an enemy on a haven or
village hex (`questFreeHexes` leaves settlement hexes out), so a settlement stays a refuge;
that rule is Claude's, added in the same change after review found the first build allowed it.

### 2026-12-05 — POI ids come from a counter and are never reused; save version 10

A POI's id was `pois.length` when it was created, and `removePoi` shrinks the list, so a
scroll or garrison made after a scroll was picked up could be given an id an earlier POI
had. The quest system keys its slots, anchors and sources on POI ids, and the first-visit
skill point is remembered by POI id too. `GameWorld` now carries `nextPoiId`, starting at
0 and raised for every POI created, and one routine, `addPoi(hex, type, fields)`, makes
every POI: `_placePOIs` at generation, `_makeScroll`, and `executeGarrison` (actions.js),
which built its POI inline before. `poiById(id)` finds a POI by its `id` field and throws
on an unknown id; nothing calls it yet, since no quest rule that reads an anchor or source
is built. `toJSON` / `fromJSON` carry `nextPoiId`, so SAVE_VERSION went from 9 to 10 and
older saves show "New Version". `node test/quests.js` checks that ids are unique and below
the counter, that a removed POI's id is not given out again, that `poiById` throws on it,
and that the counter survives the save round trip. ONTOLOGY gained the `nextPoiId` field,
the POI id note and the invariant; docs/ONTOLOGY.md lists the change as built.

### 2026-12-05 — The quest system's state and arithmetic were built (quests.js); save version 9

The first piece of the quest system proper (docs/ONTOLOGY.md): a new `quests.js`, loaded
after `enemy_ai.js` and before `index.js`, holds the `Quests` class (`renown`, `slots`,
`active`; `dealSlots`, `slotsAt`, `rollSlot`, `expireSlots`, `addRenown`, `renownLevel`,
`offerLevels`, `canAccept`, `toJSON` / `fromJSON(data, questCtx)`), the slot states
(`SLOT_STATE`), `QUEST_CURVES`, `offerLevels(R)`, `offerAcceptable(level, R)` and
`windfallBoost()`. config.js gained every constant of that file's Numbers table, the ones
only the unbuilt rules read included. index.js builds `questCtx` (the live `world` and
`turn`), `initGame` creates the instance and deals every haven's and village's slots,
`advanceTurn` calls `expireSlots` right after the turn number rises, and the save record
carries `quests`, so SAVE_VERSION went from 8 to 9 and older saves show "New Version".
`node test/quests.js` checks the slots, the levels, the curve table, the windfall
distribution and the save round trip. Nothing the player can see changed: no template
works out an offer, so no slot enters the offer state, nothing calls `windfallBoost` or
`addRenown`, and `active` stays null. WINDFALL_BOOSTS is written as a full weighted table
with its +0 entry, since `Rando.weighted` draws from the listed entries only.

### 2026-12-05 — Shattering and spawn-to-a-threat-sum became shared routines

Quest setup has to shatter hexes as chaos enemies do and spawn enemies to a threat sum as a
ruin search does, and both were inline. The shatter step moved out of
`ChaosAI.tryTerrainShatter` into `GameWorld.canShatter(hex)` and `shatterHex(hex)` (world.js,
with the helpers `isSettlementHex` and `undistressedTerrain`); the fill loop moved out of
`spawnRuinCreatures` (index.js) into `EnemyManager.freeHexesAround(world, q, r, radius,
playerPos)` and `spawnToThreat(pickType, hexes, budget)` (enemies.js), which returns the
enemies it spawned. The old inline shatter reverted a distressed hex to its base before
testing whether it could shatter, so a distressed hex that could not shatter would have
been left at its base; no such hex exists (every distressed terrain's base has a shattered
version, and settlement hexes never turn distressed), so play is unchanged. No rule, number
or save shape changed, and SAVE_VERSION stays at 8. Quest setup, the second caller, is not
built yet.

### 2026-11-27 — Core skills all carry minLevel 2

Channel Aether (3), Spirit Walk (6), Renew (4) and Retrain (4) had their minLevel set to 2,
matching Water Skip and Mountain Skip. The level is read only when Skill Seek filters the
optional skills, and a core skill is taught only by its scroll, at any level, so the assorted
values were misleading data. No rule changed and nothing saved changed.

### 2026-11-27 — RATIONALE.md and ARCHITECTURE_LOG.md merged into DECISIONS.md

The decisions file (RATIONALE.md) and the dated log (ARCHITECTURE_LOG.md) became this one
file. Each log entry about a decision now sits in that decision's History; the rest are here.
ONTOLOGY.md no longer cites D IDs.

### 2026-11-27 — Open questions moved to ONTOLOGY.md

The open questions (Q-n) are unsettled current state, not history, so they moved to the end
of ONTOLOGY.md. A settled question leaves that list and becomes a decision here.

### 2026-11-26 — Conversion questions ruled on

The designer ruled on the open questions from the conversion entry below. The ones that
became decisions (D-1 to D-9) are recorded in each decision's History. Still open after the
rulings:
Q-1 and Q-3 (filed as tracker ideas for discussion; Q-3 later settled as D-25), Q-2 (covered
by an existing tracker idea; later settled as D-10), Q-4, Q-5, Q-10, Q-14, Q-15, Q-17.

### 2026-11-26 — ONTOLOGY.md replaces SPEC.md

ONTOLOGY.md is now the implementation reference. It was written from the code (code
wins), not from SPEC.md. SPEC.md stays in the tree until the back-reference sweep retires
it. No code changed. Below is every place SPEC.md disagreed with the code; ONTOLOGY.md
describes the code side. Constants are named as in ONTOLOGY's Numbers table.

**World and terrain**
1. SPEC lists a "Gold" terrain (lootable once for 10 gold). There is no gold terrain:
   gold is a per-hex `goldDeposit`, set by prize hexes (PRIZE_GOLD), crops, Salvage and
   Prospect.
2. SPEC's terrain table omits the special (prize), shattered and distressed families and
   the Ruins, Breach and Maw terrains. Ruins cost 2 and give +1 ranged range; Breach and
   Maw are impassable.
3. SPEC says the map regenerates until a haven-to-Maw path exists. The code tries up to
   MAP_ATTEMPTS times with a stricter check (every haven reaches the Maw, half the havens
   are far from it) and keeps the last map if all attempts fail.
4. SPEC's error-handling items are unbuilt or moot: shops never switch to consumable
   healing items (there are no consumables); "if all breaches are closed when the player
   reaches the Breach" no longer describes anything.

**Points of interest**
5. Havens offer Rest, Weaponsmith, Magicsmith, Train and Leave (SPEC: Rest, Shop, Leave).
   Haven Rest ends the turn's movement. The first visit to each haven and hut grants +1 SP.
6. Villages also have a VILLAGE_CROP_CHANCE to sprout a crop next to them on each visit.
7. Breaches are not closed by defeating the guardian while adjacent or by stepping onto
   the breach (the hex is impassable). After its guardian dies, a breach is sealed by
   casting Restore within range, with BREACH_SEAL_CHANCE per cast. Guardians respawn
   (GUARDIAN_RESPAWN_CHANCE per turn when none is within GUARDIAN_PRESENCE_RADIUS),
   which un-readies the breach. A sealed breach becomes Hills and gives loot.
8. Breach spawning: SPEC says 15% per open breach per turn, Void Stalker or Phase Wraith
   only, with a 20-enemy map cap. Code: BREACH_SPAWN_CHANCE per open breach, from
   CHAOS_SPAWN_POOL (stalker, archer, crawler, wraith; wraith dropped at WRAITH_CAP),
   paused while chaos attack totals CHAOS_MIGHT_CAP. There is no global enemy cap;
   wildlife has its own WILDLIFE_MIGHT_CAP.
9. SPEC's initial spawn omits the Unraveler on the Maw and the wildlife fill (packs until
   WILDLIFE_MIGHT_CAP).
10. The Maw: SPEC says it can be challenged after 2 closed breaches, by moving onto it, and
    the run is won by defeating the Unraveler. Code: the Maw is impassable; the Unraveler
    sits on it from the start; its first death re-forms it in place of a random chaos
    unit; sealing the Maw needs the Unraveler gone, its current guardian dead and **every**
    breach sealed, then a Restore cast with MAW_SEAL_CHANCE. Sealing drops the RETURN
    scroll; invoking RETURN wins the run.
11. The Unraveler does not spawn a Void Stalker every 3 turns. It rolls its spawnChance
    each turn (not its first) for a CHAOS_SPAWN_POOL enemy; the re-formed Unraveler does
    not spawn. It also joins chaos swarms.
12. Ruins re-entered while enemies are near only log "clear them first" (no dialog).
13. Garrisons (Commission Garrison skill, build chance, chaos-slaying) are absent from SPEC.
14. Hut Leave ends the turn's movement (SPEC is silent).

**Player**
15. Warding's "reduces incoming skill damage by Warding%" is not in effect: the code path
    exists but no caller marks damage as skill damage.
16. Reflex gives no turn-order priority; there is no turn order.
17. Vigor does not raise HP restored at rest. Might also adds +1 defense per
    MIGHT_PER_DEFENSE. Dodge uses base Vigor, not Vigor raised by gear.
18. The player starts with SP (STARTING_SP of MAX_SP) and a Stick Bow in the inventory;
    SPEC omits both.

**Combat**
19. Melee into a kill moves onto the target hex only if the player still has the MP for
    it. Melee costs the weapon's MP (normal, fast 0, heavy all). Move-and-attack first
    walks to the cheapest adjacent reachable hex.
20. Ranged attacks: only magical ranged weapons cost Aether (1, heavy 2; free_ranged,
    channel and aether_siphon cost 0, so a siphon bow only gains its +AE per hit; 2026-12-07); mundane bows are free (SPEC: always 1). A ranged attack costs the
    weapon's MP (2 by default) rather than ending movement. Range adds the hills/ruins and
    garrison bonuses; the target must be visible and in LOS.
21. All damage, player and enemy, is rolled with `Rando.bellCurve` before defense.
22. Enemy stats in SPEC differ from `ENEMY_DEFS` (e.g. Flux Archer range, Phase Wraith
    speed and HP, Void Stalker and Breach Guardian also fire at range). The Phase Wraith
    teleports only when the player is within its aggro and not wearing wraith_immune.
23. Wildlife behaviors monster and ruins-guardian, the alarm/hunt/swarm system, forest
    stealth, threat_shroud, the Maw proximity buff, the corrupted-terrain buff and heal,
    and enemy terrain shattering are absent from SPEC.
24. Enemy AI: SPEC says attacks happen after all enemy movement (and contradicts itself in
    Turn Structure). Code: each enemy moves then attacks, one enemy at a time. Enemies also
    may not enter havens, villages or garrisons.
25. Turn structure: the enemy phase also runs player regen, burn ticks, warp/reflect
    countdown, guardian respawn, wildlife spawning and garrisons; the save happens when the
    player ends the turn. Engagement halves MP at turn start (not in SPEC).

**Skills**
26. Skill slots: SKILL_SLOTS is 5 (keys 1-5), not 4.
27. Not every skill costs Aether: several cost 0 AE, Commission Garrison costs gold,
    Dimensional Rend costs HP.
28. SPEC's skill table (costs, levels, effects, Void Strike at start) is obsolete; the
    `SKILLS` table with per-rank tiers is the content.
29. Skills don't all end movement: each has its own MP cost (absent = all), and weapon-class
    skills pay the larger of their own and the weapon's MP.
30. Skills are not limited to once per turn; only Phase Step and Sprint are.
31. The learned → active (trained) → equipped model, SP budget, ranks and Train dialog are
    absent from SPEC (it mentions Skill Points only at level-up). There are no skill
    cooldowns for the Skills panel to show.
32. Skill usage categories (anytime, non-combat, pristine) are absent from SPEC.

**Progression and equipment**
33. Level-up stat allocation does not block play: Done closes the dialog with points
    unspent; they stay on the Character panel. Levels cap at LEVEL_CAP.
34. SPEC's weapon, armor and artifact tables (Void Cleaver, Starplate, Seer's Lens, …) are
    retired. Gear is mundane tiers 0-4 plus procedural magic items (four categories,
    effect pools, MP variants); there are no static artifacts.
35. Breach Guardians do not always drop an unowned breach-tier item: crawlers and
    guardians drop CHAOS_DROP_MUNDANE random mundane items (owned or not) and a
    CHAOS_DROP_MAGIC_CHANCE magic item.
36. The Maw Compass is not a haven item unlocked by a closed breach; reveal_maw is a magic
    item effect, and it also reveals chaos units and their neighbouring hexes.
37. The weapon slot can be unequipped to empty (unarmed damage 1).

**Economy**
38. Kill gold is KILL_GOLD plus the def's gold (SPEC: 1-5). Gold also comes from crops,
    Salvage, Loot, settlement rewards, Restore and opportunist.
39. Haven stock is HAVEN_MAGIC_STOCK magic + HAVEN_MUNDANE_STOCK mundane (SPEC 3-5);
    villages stock mundane gear; each shop open has SHOP_NEW_ITEM_CHANCE to add a magic
    item. Each smith buys back only its own kind; sell price has a floor of 1.

**HUD, input, end screen, style**
40. Space/E on a POI hex re-opens that POI's dialog instead of ending the turn. A, R and M
    are bound (melee targeting, ranged targeting, world map). N is not bound; New Game is
    the HUD button with a confirm.
41. The end screen shows turns, level, the 13-counter score breakdown and a total score
    (SPEC: turns, enemies, breaches, level).
42. Style: titles and prose use a serif font, numbers monospace (SPEC: monospace). Tokens
    are sprites from sprite sheets, not letter labels.

**Open questions raised by the conversion** (IDs are stable; the open ones now live in
ONTOLOGY.md under Open questions, and the 2026-11-26 rulings entry above records which
became decisions)
- Q-1 Inert or half-wired effects: ranged_defense, displacement_immune,
  high_def_mp_penalty's defBonus, riposte's riposteDamage, Warding skill-damage reduction.
- Q-2 Dead special references from retired items: regen_combo, mp_penalty,
  armor_aether_bonus, wall_crown, cleave.
- Q-3 counter_mastery fires only against chaos melee, not wildlife melee.
- Q-4 Map validation keeps an invalid map after MAP_ATTEMPTS.
- Q-5 Inline literals have no constant names.
- Q-6 Level-up stat points may stay unspent.
- Q-7 Breach and Maw sealing by Restore chance.
- Q-8 Victory by RETURN after sealing the Maw (DYNAMICS still describes 2 breaches and
  stepping on the Maw).
- Q-9 Five skill slots (DYNAMICS still says 4).
- Q-10 Enemies sense the player through fog by distance alone.
- Q-11 The weapon slot can be emptied.
- Q-12 Ranged skills need LOS but not enemy visibility.
- Q-13 Dodge ignores vigor_bonus.
- Q-14 No seeded randomness.
- Q-15 Chaos drops may duplicate owned mundane items.
- Q-16 Hut Leave ends the turn; haven and village Leave do not.
- Q-17 SKILL_POWER previews mirror the handlers' formulas instead of calling them.
- Q-18 The Inventory panel allows equipping during the enemy phase.

---

## Deliberately left out

- **Seeded or reproducible runs** [D]. Rando exists only to keep the random functions in one
  place.
- **Save migration or back-compat for old saves** [D]. A version mismatch shows "New Version"
  and the save is not loaded.
- **Multiplayer or a server; mobile/touch play** [P] (ONTOLOGY non-goals).
