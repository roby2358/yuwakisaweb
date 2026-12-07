# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Warrior is a single-player tactical hex RPG. Canvas rendering, plain `<script>` includes (shared globals, not ES modules), no build step or external dependencies. See `ONTOLOGY.md` (the implementation reference) and `DYNAMICS.md` (design philosophy) for game design and mechanics.

## Running / Developing

No build or install step, and no server: double-click `index.html` (it must run from `file://`).

Checks (Node, DOM-free): `node test/scripts.js` (the script includes load as one shared scope, no duplicate top-level names), `node test/fx.js`, `node test/skilllibrary.js` (skill-group dealing), `node test/text.js` (the text table's shape and fail-fast helpers, `sayVariant`, the 20 variants of each quest brief, the offer card's lines, the journal's and the reward and lapse dialogs', with the lapse prose's 20 variants), `node test/creatures.js` (each wildlife tier's melee/ranged pair and the ranged spawn share), `node test/skillformulas.js` (the shared skill formulas and the previews cover the same skills), `node test/strike.js` (a weapon's ignore_defense affix reaches the damage call for melee and ranged strikes alike, matched to the held weapon; a skill's bypass), `node test/rend.js` (Dimensional Rend's HP cost never leaves the player below 1 HP and scales a short-paid strike), `node test/weaponmp.js` (no rolled weapon costs 0 MP without free_action, which only melee rolls; the melee strong roll's damage), `node test/firestorm.js` (Firestorm burns every enemy within its blast radius for the formula amount, none beyond, deals no damage itself and spends its aether and MP), `node test/quest_views.js` (the owed notices: owed while a dialog is up, shown on close, kept when covered), `node test/dialog.js` (the haven, village, hut, ruin, level-up and shop dialogs, their buttons and which engine method each calls), `node test/game_engine.js` (the rules played headless against a stub ui: defense, damage, kills, XP and levels, death, stun, loot, vision, reach, hex entry, breaches, the turn, garrisons), `node test/game_state.js` (a fresh state and the save round trip through JSON text), `node test/reflect.js` (a melee hit under the Reflect stance is sent back at the attacker and floated, never a ranged one or one without the stance), `node test/persist.js` (nothing saved, a save written and found current, read back whole with its sprite picks, another version never current, deleted), `node test/panels.js` (the Character, Skills and Inventory panels against a fake DOM and a real player: what each draws, what each click calls, the skill summaries), `node test/game_view.js` (the camera, render, damage floats and hit flashes, HP and aether gains and the turn's total, drawScene and the world map against a fake canvas and a real run), `node test/hud.js` (the bars, MP pips, skill bar reasons, the combat log's pin and fade and the panel registry, against a fake DOM), `node test/sprites.js` (the player and enemy cells, the save round trip, shifter faces), `node test/skillpoints.js` (skill points owned pass MAX_SP, free SP stops at MAX_SP applied, the save carries no per-player limit) and `node test/quests.js` (quest slots dealt, rolled and expired, offer levels, renown levels and the next level's points, the curve table, the windfall distribution, the save round trip; POI ids unique, never reused and saved; identify, setup and goalMet of the Clear template's Cleanse, Relieve and Cull against a generated world, a settlement with no walking route from the source left out; identify and goalMet of the Haul template's Deliver and Courier, and the normal and tight timeout over a route of known cost; the Fetch template's pickup hexes, guard, pickups taken and goal, and a level 0 Fetch from offer to pay; Gather's pickup count by level, taken in any order, and a level 0 Gather from offer to pay).

Not a check: `node tools/magic_items_doc.js` rewrites the effect tables of `docs/MAGIC_ITEMS.md` from the pools in `magic_items.js` (one row per pool entry; run it after changing a pool).

Not a check: `node tools/clusters.js [file ...] [--by all|params|data|calls] [--methods] [--threshold 0.2] [--min 2]` clusters a file's functions by the parameters, top-level data and top-level functions they use (`--by` picks which; idf-weighted, average linkage), and prints each cluster with what binds it, the data its members reach without being passed it, what it shares with others and the functions sitting between two. Run it on `index.js` to see which seams are natural before an extraction; `--methods` does the same for a class's methods.

### Plain scripts, not modules

Every file is a classic script listed in `index.html` in dependency order; a top-level `const`/`class`/`function` in one file is a global in the rest. So there is no `import`/`export`, top-level names must be unique across files, and a new file needs a `<script>` tag in the right place. `origitems.js`, `terrain.js` and `renderer.js` are not loaded.

## Architecture

### Module Dependency Graph
```
index.js (orchestrator: the turn flow, selection and targeting, input, loading a run, the shared dialog plumbing)
  ├─ config.js       (shared constants (those more than one file reads), terrain, POI and mundane equipment defs; uses rando. A constant only one file reads lives at the top of that file)
  ├─ skills.js       (`SKILLS` defs, `SKILL_TARGET`, `SKILL_USAGE`, `SKILL_MAX_RANK`, `effectiveSkill`; and the SkillLibrary class: per-run skill groups (core / fixed / optional, half of optional held out) and discovery channels so no skill is awarded twice; core skills come only from their one scroll each near the start (`placeCoreScrolls`, Channel Aether's nearest), story scrolls (`STORY_SCROLL_SKILLS`) land anywhere reachable and each of the `HUT_COUNT` huts gets a distinct optional skill; huts and Skill Seek give only optional skills; checked by `node test/skilllibrary.js`; loaded right after config.js)
  ├─ magic_items.js  (the random magic item generator: name and effect pools, the `MagicItems` class; loaded after config.js)
  ├─ hex.js          (axial hex math, BFS/Dijkstra, A*, draw helpers; uses HEX_SIZE)
  ├─ rando.js        (Rando: shuffle, choice, int, float, gaussian, bellCurve, weighted, bool; the only caller of `Math.random`)
  ├─ player.js       (Player class: stats, equipment, skills, inventory, toJSON/fromJSON)
  ├─ world.js        (GameWorld class: hex grid, POIs, fog, LOS; `canShatter`/`shatterHex`, the one place a hex is shattered; toJSON/fromJSON)
  ├─ world_builder.js (WorldBuilder class: `WorldBuilder.build()` generates a GameWorld — heightmap, terrain, POIs, shop stock, prizes; the map-generation numbers sit at its top; loaded after world.js)
  ├─ enemies.js      (EnemyManager class: enemy list, spawn, defs; per-run wildlife tiers, each a melee creature plus a rarer ranged one (`spawnWeight`); `freeHexesAround`/`spawnToThreat`, the one fill-to-a-threat-sum loop (ruin searches, quest setup); uses colortheory; checked by `node test/creatures.js`)
  ├─ text.js         (TEXT table of every player-facing line + say(key, vars): picks a variant via Rando, styles by kind, fills {placeholders}, throws on a missing key, an unfilled placeholder or an unused var; `sayVariant(key, index, vars)` is say() with the variant the caller names (a quest offer's stored wording); `itemSpecialText(item)` fills an item special's stat line from the item's own fields; checked by `node test/text.js`, which also checks every literal `say()` key in index.js, actions.js and enemy_ai.js and the text keys quests.js holds)
  ├─ actions.js      (player Action classes + MP/aether cost helpers; `SKILL_FORMULAS`, one damage/heal formula per skill, called by its `execute*` handler via `SkillAction.baseAmount()` and by the skill previews (`SkillSummaries.summary` in panels.js, whose `SKILL_POWER` holds only factors text); checked by `node test/skillformulas.js`; see below)
  ├─ enemy_ai.js     (enemy AI classes, maw-distance math, runEnemyAiPhase; `EnemyAI.doEnemyMelee` is the one place an enemy melees the player on its turn, then runs the player's `MELEE_REPLIES` (counter_mastery, then riposte), each one strike through `runMeleeReply`; see below)
  ├─ quests.js       (Quests class: renown, the quest offer slots of every haven and village, the active quest; `QuestGenerator`, which works out an offer (`workOutOffer`, `offerLevels`, `offerAcceptable`, `windfallBoost`); `QUEST_CURVES`; `QUEST_DEFS` and `QUEST_TEMPLATES` (dispatched by `questTemplate(id)`) hold the Clear template (Cleanse, Relieve, Cull: identify / setup / goalMet through `CLEAR_FILTERS`), the Haul template (Deliver, Courier: walk to another settlement) and the Fetch template (Fetch: out to a marked pickup hex and back to the giver; Gather: `QUEST_CURVES.gatherCount(level)` pickups in any order, its card naming the count through the def's `countKey`; a def's params carry the pickup count, guard shares and clear radius, for the Rescue quest to come); `questTimeout`, the turn limit every quest carries; the lifecycle (`offersAt`, `accept`, `advance` (a fetch pickup taken), `checkQuest`/`complete`, `abandon`, `checkTimeout`) returns what happened and `QuestViews` (quest_views.js) writes the log lines and owes the dialogs; `questRewards` / `questAbandonCost` are the one source for what is paid and shown; receives `questCtx`; reference `docs/ONTOLOGY.md`; checked by `node test/quests.js`)
  ├─ quest_views.js  (QuestViews class: what the player sees of the quests; `showOffers` (the offer panel, opened by the Quests button of the haven and village dialogs; `cardHtml` draws a card), `updatePanel` (the quest journal; Abandon asks through `confirmAbandon`), the owed reward and lapse dialogs (`owe`, `showNotice`, `dialogClosed` / `dialogOpened` called by index.js's `closeDialog` / `showDialog`; `rewardNotice`, `lapseNotice`), the lifecycle's log lines (`accept`, `checkGoal` after every `playerAct` and on turn advance, `checkTimeout`, `abandon`) and the quest marks on the map (`drawMarks`, `drawFigure`); receives `questViewCtx`; checked by `node test/quest_views.js`)
  ├─ game_engine.js  (GameEngine class: the headless rules, independent of display; it holds the `GameState` and reaches the display only through an injected `ui` (`log`, `sound`, `damageFloat`, `hitFlash`, `showDialog`, `showOnceDialog`, `levelUp`, `endGame`, `openPoi`, `showBreachLoot` (given the loot), `refreshHud`, `refreshPanels`, `refreshSkills`, `render`, `checkQuests`, `showSettlementReward`, `showSkillChoice`; index.js's `engineUi`). So far: the player's and enemies' defense and attack numbers (`playerDefense`, `enemyDefense`, `enemyMeleeAttack`, `enemyRangedAttack`, `enemyEffectiveMaxHp`), damage (`dealDamageToEnemy`, `dealDamageToPlayer`, `rollPlayerStun`), `killEnemy` and its drops, `gainXP` and levels (`GameEngine.xpForLevel`, `GameEngine.LEVEL_CAP`), the item rules (`sellPrice`, `playerHasItem`, `rollPoiLoot`, `rollNonMagicalDrops`), vision (`refreshVision`), where the player can walk and strike (`reach()` gives `{ reachable, attackable }`, `meleeAttackable(reachable)`, `visibleRangedTargets(range)`, `playerMoveCost`; index.js keeps the selection), what entering a hex gives (`checkHexEntry`), sealing breaches and the Maw (`closeBreach`), the haven and village mechanics (`visitHaven`, `restAtHaven`, `visitVillage`, `restAtVillage`, and the shared `grantVisitSP`, `restHeal`, `restByFraction`, `trySpawnVillageCrop`, `invokeSanctuary`), the hut (`visitHut` returns a gift, a lesson or nothing; `hutGift`, `restAtHut`, `learnHutLesson`) ruins (`visitRuin` returns guarded, new, quiet or the loot; `searchNewRuin`, `searchQuietRuin`, `claimRuinLoot`, `finishRuinLoot`, `spawnRuinCreatures`) stat points (`spendStatPoint`), the settlement bounty (`offerSettlementReward`, `acceptSettlementReward`), scrolls (`pickUpScroll`), Skill Seek (`skillSeekInsight`, `chooseSeekSkill`), training (`trainableSkills`, `advanceInfo`, `advanceSkill`, `reduceSkill`, `finishTraining`), the smiths and gear (`rollShopStock`, `shopItemsFor`, `shopSkillsFor`, `sellableFor`, `buyItem`, `buySkill`, `sellItem`, `sellAllItems`, `equipFromInventory`, `unequip`, `GameEngine.SMITHS`) and learning skills (`learnSkill`, `setSkillActive`, `autoEquipIfActive`), skill gems (`skillGemDropChance`, `trySpawnSkillGem`), the turn's bookkeeping (`startPlayerTurn`, `advanceTurn`) and garrisons (`tickGarrisons`); ending the turn (`waitForEndTurn`, `endTurn`, `resolveEndTurn`); the turn loop itself (`gameLoop`: phases, notices, floating numbers, the save, the enemy phase's pacing) stays in index.js as display; the constants these use sit at its top; loaded after game_state.js; checked by `node test/game_engine.js`, which plays these with a stub `ui`)
  ├─ dialog.js       (the dialogs opened at places on the map, one class each: `Dialog` base, `SettlementDialog`, `HavenDialog`, `VillageDialog`, `HutDialog`, `RuinDialog`, `LevelUpDialog`, `ShopDialog`, `ScrollDialog`, `BreachLootDialog`, `SettlementRewardDialog`, `SkillChoiceDialog`, `TrainDialog`; a class decides the title, intro and buttons and each button calls a `GameEngine` method, so the mechanics live in game_engine.js; receives `dialogCtx` (the `engine`, `showVerticalDialog`, `showShopDialog`, `showTrainDialog`, `showOffers`, `settlementTitle`, `showDialog`, `formatLootHtml`, `skillBlurbHtml`, `poiSymbol`, `dialogBody`, `closeDialog`, `widenDialog`, `skillSummaryHtml`, `rankInsignia`, `hud`); opened as `new HavenDialog(dialogCtx, poi).open()`; the shared dialog plumbing (`showDialog`, `showVerticalDialog`, `showOnceDialog`, `closeDialog`) stays in index.js; checked by `node test/dialog.js`)
  ├─ hud.js          (Hud class: the top bars (`update`: turn, HP, aether, MP pips, level, XP, gold, and the context bar for the hex under the pointer), the skill hotbar (`updateSkillBar`, `aetherShortfall`) the combat log (`log`, `toggleLogPin`; entries fade unless pinned) and the side-panel registry (`addPanel(id, update)`, `Hud.fill(container, html, bindings)` which every panel fills itself through, the item readouts the Inventory panel, Character panel and shops share (`itemRarityClass`, `itemStatLine`, `compareToEquippedHtml`, `itemSummaryHtml`, `shopItemDetailHtml`), `showPanel`, `closeAllPanels`, `toggleCollapse`, `refreshOpenPanels`; index.js registers the four panels: the quest journal's contents are QuestViews', the other three are in panels.js); checked by `node test/hud.js`)
  ├─ panels.js       (the side panels as the view of the run, one class each, reading everything from `state` (the `GameState`) at each update and owning none: `CharPanel` (stats with their + buttons, derived numbers, equipment, turn-time metrics; `CharPanel.turnTimeStats`), `SkillsPanel` (hotbar slots, trained and latent lists; click to equip, the name to use) and `InventoryPanel` (gold, worn gear, carried items); and `SkillSummaries`, the skills' one-line values (`SKILL_POWER`, `EFFECT_STRENGTH_DISPLAY`, `summary`, `html`, `line`, `blurbHtml`, `SkillSummaries.rankInsignia`) shared with the Train dialog; receives `panelCtx`; checked by `node test/panels.js`)
  ├─ game_view.js    (GameView class: the view of the run on the canvas, reading `state` and deciding nothing: `render` (the canvas, then `hud.update()` and `refreshOpenPanels()`), `drawScene` (terrain and fog, the highlights, the threat map, the quest marks, the counters, the bangs, the attack icons, the floats), `renderWorldMap`, the camera (`panX`/`panY`, `panTo`, `centerOn`, `hexToScreen`, `screenToHex`, `onScreen`, `fitCanvas`), the world map toggle (`showingWorldMap`, `toggleWorldMap`, `hideWorldMap`) and the motion (`damageFloat`, `hitFlash`, `startTurnGains` / `floatTurnGains`, the gain floats, `kickAnim`); the display constants (`COUNTER_SIZE`, `TERRAIN_COLORS`, `POI_COLORS`, `PLAYER_COLOR` and the rest) sit at its top, `POI_SYMBOLS` in config.js; receives `viewCtx`; checked by `node test/game_view.js`)
  ├─ victory.js      (Victory class: score tracking and final breakdown)
  ├─ game_state.js   (GameState class: the run's data and nothing else (`world`, `player`, `em`, `victory`, `skillLibrary`, `quests`, `turn`, `gameOver`, `gameWon`, `combatAlerted`); `toJSON` / `static fromJSON(data, questCtx)` are the save record, and `GameState.SAVE_VERSION` is the one version of it; index.js holds one `state` and replaces it on a new game or a load; checked by `node test/game_state.js`)
  ├─ sound.js        (Sound class: WebAudio-synth combat sfx)
  ├─ sprite.js       (SpriteSheet: fixed-grid PNG sheet with tinting; Sprite: one cell of a sheet; Sprites: the run's picks of which cell the player and each enemy type wear, and the shape-shifters' faces, saved as `playerSprite` and `enemySprites`; DOM-free at load, the sheets are built in index.js; checked by `node test/sprites.js`)
  ├─ persist.js      (SaveStore class: the save in browser storage under one key (`SAVE_KEY`), given the storage it writes to: `save(state, sprites)` writes the GameState record plus the sprite picks, `exists`, `isCurrent` (the save carries `GameState.SAVE_VERSION`), `load(questCtx, mainSheet, guardianSheet)` restores `{ gameState, sprites }` and `delete`; index.js's `loadGame` puts the restored run on screen; loaded after sprite.js; checked by `node test/persist.js`)
  └─ fx.js           (Fx class: token-slide and floating-number bookkeeping; DOM-free, checked by `node test/fx.js`)
```

- `colortheory.js` is used by `enemies.js` (for procedural creature tinting), not by `index.js`
- `terrain.js` and `renderer.js` exist but are unused — legacy from the Realm project
- `origitems.js` is an archive of hand-crafted magical items, retired from play and not loaded
- All persistent classes implement `toJSON()` / static `fromJSON(data)` for save/load

### Action / AI Extraction (the `gctx` injection pattern)

`index.js` still owns the turn flow, and the combat rules live in `GameEngine` (called as `engine`), reading the run's data from its one `state` (a `GameState`), but the **player-action**
and **enemy-AI** logic live in separate files that are loaded before `index.js` and don't reach into its state. They
receive everything they need through a plain dependency-injected context object built in
`index.js`:

- `actionCtx` (index.js ~164) — passed to `new MoveAction(actionCtx, ...).execute()` etc.
  Exposes live state via getters (`get player()`, `get world()`, …) and binds index.js
  callbacks (`dealDamageToEnemy`, `refreshVision`, `showDialog`, `setCombatAlerted`, …).
  `actions.js` defines `Action` → `Strike`/`WeaponStrike`/`RangedStrike` and the concrete
  `MoveAction`, `MeleeAction`, `RangedAction`, `MoveAndAttackAction`, `SkillAction`.
- `enemyAiCtx` (index.js ~202) — passed to `runEnemyAiPhase(enemyAiCtx)` (index.js wraps it as `runEnemyPhase()`). `enemy_ai.js` defines
  `EnemyAI` → `WildlifeAI`/`MonsterAI`/`RuinsGuardianAI`/`ChaosAI`, dispatched by `aiFor(behavior)`.

- `hudCtx` (index.js, beside `questViewCtx`) — passed to `new Hud(hudCtx)`; exposes the live `player`, `world`, `em`, `turn`, `hoveredHex` and `targeting`, `levelCap`, and index.js's `isPlayerTurn`, `checkSkillUsage`, `enemyEffectiveMaxHp`, `enemyRangedAttack`, `terrainName` and `xpForLevel`.

- `dialogCtx` (index.js, beside `engineUi`) — passed to `new HavenDialog(dialogCtx, poi)` and the like; exposes the `engine`, `showVerticalDialog`, `showShopDialog`, `showTrainDialog`, `showOffers`, `settlementTitle(type)`, `showDialog`, `formatLootHtml`, `skillBlurbHtml`, `poiSymbol(type)`, `dialogBody()`, `closeDialog()`, `widenDialog()`, `skillSummaryHtml(id)`, `rankInsignia(rank)` and the `hud`.

- `panelCtx` (index.js, after `engine`) — passed to `new CharPanel(panelCtx)` and the other panels and `new SkillSummaries(panelCtx)`; exposes the `state`, the `engine`, the `hud`, and index.js's `isPlayerTurn`, `checkSkillUsage`, `activateSkill`, `render` and the rolling `turnTimes` (`{ all, nonPoi }`).

- `viewCtx` (index.js, before `new GameView(viewCtx, canvas)`) — exposes the `state`, the `engine`, the `hud`, `questViews`, and getters for index.js's `sprites`, `selected`, `reachable`, `attackable`, `targeting`, `threatOverlay` and `phase`.

- `questViewCtx` (index.js, beside `questCtx`) — passed to `new QuestViews(questViewCtx)`; exposes the live `quests`, `world`, `player` and `turn`, `questCtx`, and index.js's `showDialog`, `closeDialog`, `dialogIsOpen`, `isPlayerTurn`, `render`, `checkEndTurn`, `logCombat`, `poiSymbol(type)` and `settlementNameKey(type)`.

- `questCtx` (index.js, beside the other two) — passed to `new Quests(questCtx)` and `Quests.fromJSON(data, questCtx)`; exposes the live `world`, `em`, `player`, `victory` and `turn`, and `pathCosts(from)` (one search: hex key to the warrior's movement cost over the best walking route from `from`, enemies ignored; no entry where there is none).

`say()` and the `TEXT` table are stateless and load before both files, so actions and AI call `say()` directly rather than through `gctx`.

When you add a callback or piece of state that actions/AI need, wire it into the relevant
`gctx` object — don't reach back into `index.js` from those modules.

### Game State (`state`, a `GameState` in game_state.js; index.js reads it as `state.world`, `state.player` and so on)

- `state.world`: `GameWorld` instance — owns `hexes` (Map<"q,r", hex>), `pois`, `nextPoiId` (POI ids come from this counter and are never reused; look one up with `poiById(id)`), `revealed`, `visible`, `breachesClosed`
- `state.player`: `Player` instance — `{q, r, stats, hp, aether, xp, level, gold, equipment, skills, inventory, statPoints, ...}`
- `state.em`: `EnemyManager` — owns `enemies` array, `creatureDefs`, `nextId`
- `state.victory`: `Victory` — score counters
- `state.quests`: `Quests` — renown, quest offer slots per haven/village, the active quest
- `sound`: `Sound` — singleton, constructed at load
- `phase`: `'player' | 'enemy' | 'dialog'` — gates input (canvas clicks ignored unless `'player'`)
- `selected`, `reachable` (Map<hexKey, cost>), `attackable` (Set<hexKey>) — recomputed on selection
- `targeting`: `{skill, validHexes: Set}` or null — for skill/ranged target picking
- `state.turn`, `state.gameOver`, `state.gameWon` (and `state.skillLibrary`, `state.combatAlerted`); `gameGeneration` stays an index.js `let` (incremented on new game to halt old loops)
- `combatAlerted`, `threatOverlay` — combat/overlay UI flags (`view.showingWorldMap` is the view's)
- `hoveredHex`, `panning`, `dragCandidate`, `panStartX/Y`, `panOrigX/Y` — UI/input state (the camera, `view.panX/panY`, is the GameView's; left-drag past `DRAG_THRESHOLD` pans through `view.panTo`; clicks act on mouseup via `handleClick`)
- `engine.endTurnResolve` — resolves the wait the turn loop makes for the player to end the turn (`engine.waitForEndTurn()` / `engine.endTurn()`)
- `actionCtx`, `enemyAiCtx`, `questCtx`, `questViewCtx`, `hudCtx`, `panelCtx`, `dialogCtx` — the injection objects described above

Maw-proximity BFS (`mawDistances`/`mawMaxDist`) lives in `enemy_ai.js`, not index.js;
recompute it via `computeMawDistances(world)` and read it via `mawProximityBonus`/`mawDistancePeak`.

### Coordinate System

Axial coordinates `(q, r)` with pointy-top hexes. Hex objects keyed by `"q,r"` strings via `hexKey()`. World is `MAP_COLS x MAP_ROWS` (100x100, set in `config.js`). Screen coordinates apply pan via `hexToScreen(q, r)` which wraps `hexToPixel`.

### Hex Object Shape
```javascript
{ q, r, col, row, elevation, isEdge, terrain, poi, goldDeposit, shatteredCount, skillGem, magicItem }
// goldDeposit / skillGem / magicItem mark a prize hex's hidden reward, cleared on pickup
// `crop` is added dynamically during spawn logic
```

### Turn Flow

1. **Player phase**: select → move/attack/skill via `Action` classes, each run by `playerAct(action)`, which then checks the active quest's goal → auto-end on 0 MP or manual end
2. **Enemy phase** (async, after `engine.waitForEndTurn()` is released by `engine.endTurn()`): `runEnemyAiPhase(enemyAiCtx)` runs each enemy's AI with `animDelay` between actions
3. **Spawn phase**: guardian respawn → one chaos spawn roll at a random source: an open breach, the unsealed Maw or the original Unraveler (`spawnChaos`) → wildlife pack spawn (`pickSpawnPack`) → garrisons tick → turn increment → quest slots expire, the quest goal check, then the quest timeout check → MP reset (halved if engaged)

Canvas clicks are ignored when `phase !== 'player'`.

### Rendering

- Canvas draws hex map, fog, highlights, and tokens
- Tokens drawn from sprite sheets via `Sprite.draw(ctx, dx, dy, size, tint)` (`sprites.forPlayer()` / `sprites.forEnemy(enemy)`):
  - `mainSheet` (sprites.png, 5x20 grid) — player, common enemies. Each run picks random cells (`sprites.assign` picks them; `sprites.toJSON()` is saved as `playerSprite` and `enemySprites`)
  - `guardianSheet` (sprites_guardians.png, 5x2 grid) — guardians
- HTML overlay panels (Character/Skills/Inventory/Quest journal, keys C/S/I/J) slide in from right; each hex the active quest marks (the template's `markHexes`: its anchor, or a Fetch's pickups not yet taken and then the giver) carries a ring on the map and the world map, or, for a quest that watches an area, a circle taking in every hex of it instead (`QuestViews.drawMarks`, from the template's `rangeHexes`)
- Dialog overlay for havens/villages/ruins/level-up/skill choice/shop, and for the quest reward and lapse dialogs. Those are owed notices (`QuestViews.notices`, not saved): `QuestViews.showNotice()` opens the oldest when it is the player phase with no dialog up, tried when one is owed, in `closeDialog()` and as each player phase starts; a dialog opened over one leaves it owed
- `view.render()` = `view.drawScene()` (canvas only) + `hud.update()` + `refreshOpenPanels()` — don't call `view.render()` and `hud.update()` both
- Motion is visual only and never blocks input or the turn: tokens are drawn via `view.tokenScreenPos(entity)`, which glides one from where it was drawn last frame (no call needed at the sites that move things), and `view.damageFloat` adds a rising number. `floatGain` floats a token's HP/AE rises, except the player's during the player phase, which are totalled in `turnGains` and floated once by `view.floatTurnGains` at end of turn. While `fx.busy`, `kickAnim()` redraws `drawScene()` per animation frame
- UI colours and fonts are CSS variables at the top of `index.css` (serif for titles/prose, monospace for numbers); the intro overlay deliberately keeps its own hardcoded look

### Save / Load

- `localStorage` key: `warrior_save`
- Every save carries `version: SAVE_VERSION` (`GameState.SAVE_VERSION`, an integer in game_state.js). Bump it by 1 whenever a change breaks old saves (a field added to or renamed in any `toJSON`/`fromJSON`, a changed save shape); leave it alone for non-breaking changes. `saveIsCurrent()` gates Continue: a save with another version, or none, shows a disabled "New Version" button on the intro and is never loaded (no migration; New Game overwrites it)
- `GameState.toJSON()` composes `victory.toJSON()`, `player.toJSON()`, `world.toJSON()`, `em.toJSON()`, `skillLibrary.toJSON()`, `quests.toJSON()`, plus `turn` and the equipment registry; `SaveStore.save` adds the sprite picks
- `fromJSON` restores instances; `gameGeneration++` invalidates any in-flight async enemy loop

## Conventions

- Pure client-side JavaScript (plain script includes, no ES modules, no npm; Node is used only to run `test/`)
- No build step, no bundler, no external dependencies
- No gameplay tests; `test/` holds the load/motion/skill-dealing/text/creature/skill-formula checks above
- Game state lives on `state` (a `GameState`); view state (selection, targeting, hover, pan, overlays) stays as `index.js` top-level `let`s (shared script scope, not `window` properties)
- Lookups via config tables: `ALL_EQUIPMENT[id]`, `ENEMY_DEFS[type]`, `SKILLS[id]`, `TERRAIN[...]`
- Player-facing wording lives in `text.js`, not at call sites: `say('key', { name })` (always pass the vars object, `{}` when none). Prose kinds (narration/stage/speech) render to `<p>` blocks; labels and log lines are plain text. Functional entries keep one variant; flavor entries (huts, scrolls/ruins, havens/villages/smith greetings, level-up/Skill Seek) carry 20, every variant with the same placeholders. Log colour classes stay at the call site. Skill names/descriptions and item names stay in config.js as data.
- All randomness goes through `Rando` — `bellCurve(strength)` for damage rolls
- Color values are 0-1 floats internally, converted to hex strings only for canvas
- Phase management gates input: canvas clicks ignored when `phase !== 'player'`; player actions (skills, hex action, Inventory equip/unequip) check `isPlayerTurn()` (player phase and not game over). Set the phase only through `changePhase(p)`, which also redraws open panels
- `deselectPlayer()` clears selection/reachable/attackable but NOT targeting state
- Persistent classes must keep `toJSON`/`fromJSON` in sync when fields are added

## Design Documents

- `ONTOLOGY.md` — Implementation reference: purpose and goals, entities, invariants, rules as pseudocode, numbers, commands and events, open questions (Q-n); tagged [D]/[P]/[T]. Code wins where they disagree
- `DECISIONS.md` — Decisions with their reasoning, alternatives and dated history; records of other changes. Not needed to implement the game
- `DYNAMICS.md` — Game design philosophy, key drivers, strategy analysis
- `docs/` — `ASPIRATIONS.md`, `RUST_WASM.md` (forward-looking notes); `MISSIONS.md` (the quest system's design discussion) and `ONTOLOGY.md` (its first version's implementation reference; its intro says what is built); design brainstorms: `MAGIC_ITEMS.md`, `PRIME_GOALS.md`, `QUEST_BRAINSTORM.md`

## Repo Layout Gotcha

The git root is `/work/yuwakisaweb`, but the working directory is the `warrior/` subdirectory inside it. `git status` and `git diff` print paths from the repo root (e.g. `warrior/world.js`), but `git add` from this cwd must use paths relative to cwd (e.g. `world.js`, `pjpd/tasks.txt`). Don't copy the `warrior/`-prefixed paths out of diff output into `git add` — that will fail with "did not match any files".
