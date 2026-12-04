# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Star Warrior is a single-player tactical hex RPG in space: one ship, guns only, in two reaches (point-blank and long-range; the identifiers are `pointblank` and `longrange`). It is a port of the fantasy game Warrior (`/work/yuwakisaweb/warrior`, a read-only reference; never edit it), with identifiers renamed to the space vocabulary. On top of the port it has a mission system: starbases and outposts keep standing offers, the ship takes one mission at a time, and completing it pays credits, skill points and a sector-wide reputation that opens higher mission levels (`missions/missions.js`; reference `missions/ONTOLOGY.md`). Canvas rendering, plain `<script>` includes (shared globals, not ES modules), no build step or external dependencies. See `ONTOLOGY.md` (the implementation reference) and `DYNAMICS.md` (design philosophy) for game design and mechanics.

## Running / Developing

No build or install step, and no server: double-click `index.html` (it must run from `file://`).

Checks (Node, no browser): `node test/scripts.js` (the script includes load as one shared scope, no duplicate top-level names), `node test/fx.js`, `node test/skilllibrary.js` (skill-group dealing), `node test/text.js` (the text table's shape and fail-fast helper), `node test/creatures.js` (each fauna tier's point-blank/long-range pair and the long-range spawn share), `node test/skillformulas.js` (the shared skill formulas and the previews cover the same skills), `node test/rend.js` (Dimensional Rend's HP cost never leaves the player below 1 HP and scales a short-paid strike), `node test/stealth.js` (the threat shroud against enemy aggro range: tiers 4/5/6 on armor and devices, the larger of two applies, floor 0 with star glare on top, an unnoticed ship is not attacked, opening fire within `ALERT_RADIUS` cancels it, a Phase Wraith still finds the ship, and neither the shroud nor the glare shrinks the hunt radius from which a monster heads for a settlement or a warden back to its derelict), `node test/missions.js` (the mission core: slot dealing, rolling and expiry, offer levels, reputation levels, the level curves, the windfall draw and a save round trip; then the Clear template against a generated world: identify, setup and goalMet for Clean, Relieve and Cull; then the Haul template: identify and goalMet for Deliver and Courier, and `missionTimeout` over a route of known cost; then the lifecycle: a base's slots resolved to offers, each with a wording of its own that the save and the accepted mission keep and that differs between repeated offers, the accept rules, completion paying the table's rewards at the reward level, and an abandon and a timeout costing the real level's reputation, never past the floor, with the map unchanged), `node test/world.js` (POI ids stay unique through removals and a save round trip, and `GameWorld.addPoi` is the only place a POI is created), `node test/glyphs.js` (every enemy and terrain has a canvas glyph that stays in its bounds, is stable between redraws and is distinct per fauna tier) and `node test/smoke.js` (boots every script in `index.html` against the small DOM/canvas/timer stub in `test/domstub.js` and plays a seeded game through the real input handlers — panels, moves, shots, every skill, every xenotech special, every POI dialog, the mission offer panel at a starbase and an outpost, the Mission side panel with and without a mission and an abandon through its button and confirmation, the anchor marker, training with more skill points than the `MAX_SP` that can be applied, the enemy and spawn phases, a Clear mission (a Clean, or a Relieve where the map allows no Clean that needs its setup) accepted through its card's Accept button and finished by Restore casts (or point-blank kills) with the goal line counting down and the reward dialog paying the card's amounts, a Deliver accepted the same way and flown onto its dropoff, a delivery mission completed by a move and its reward dialog, one lapsing on turn advance and its lapse dialog, one abandoned, save/load (with a mission active), sealing the Maw, RETURN and defeat — failing on any thrown error, missing element id, missing text key or NaN/undefined in the player's numbers, the reputation, the active mission's numbers or on the page; `node test/smoke.js 2 3` plays other seeds).

### Plain scripts, not modules

Every file is a classic script listed in `index.html` in dependency order; a top-level `const`/`class`/`function` in one file is a global in the rest. So there is no `import`/`export`, top-level names must be unique across files, and a new file needs a `<script>` tag in the right place.

## Architecture

### Module Dependency Graph
```
index.js (orchestrator: rendering, input, UI, save/load, combat math, dialogs)
  ├─ config.js       (constants, terrain, enemy/equipment/skill/POI defs; uses rando)
  ├─ hex.js          (axial hex math, BFS/Dijkstra, A*, draw helpers; uses HEX_SIZE)
  ├─ rando.js        (Rando: shuffle, choice, int, float, gaussian, bellCurve, weighted, bool; the only caller of `Math.random`)
  ├─ player.js       (Player class: stats, equipment, skills, inventory, toJSON/fromJSON)
  ├─ world.js        (GameWorld class: hex grid, density-map terrain, POIs, fog, the always-clear `hasLOS` hook, the one shatter routine `shatterHex` / `canShatter`, `addPoi(hex, type)`, the one place a POI is created (ids from the `nextPoiId` counter, never reused), and `poiById(id)`; toJSON/fromJSON; checked by `node test/world.js`)
  ├─ skilllibrary.js (SkillLibrary class: per-run skill groups (core / fixed / optional, half of optional held out) and discovery channels so no skill is awarded twice; core skills come only from their one beacon each near the start (`placeCoreBeacons`, Reroute Power's nearest), story beacons (`STORY_BEACON_SKILLS`) land anywhere reachable and each of the `HERMITAGE_COUNT` hermitages gets a distinct optional skill; hermitages and Signal Trawl give only optional skills; checked by `node test/skilllibrary.js`)
  ├─ enemies.js      (EnemyManager class: enemy list, spawn, defs; per-run fauna tiers, each a long-range creature plus a rarer point-blank one (`spawnWeight`); `spawnToThreat`, the one routine that fills a radius with enemies up to a summed attack (derelict searches, mission setup); uses colortheory; checked by `node test/creatures.js`)
  ├─ missions/missions.js (Missions class: reputation, the offer slots of every starbase and outpost, the active mission; `MISSION_CURVES`, `offerLevels`, `windfallBoost`; the `MISSION_DEFS` / `MISSION_TEMPLATES` tables and their dispatch `missionTemplate(id)`, holding the Clear template (`identify` / `identifyAt` / `setup` / `goalMet` / `goalFacts`, one `CLEAR_FILTERS` entry per kind of target) and its missions Clean, Relieve and Cull, and the Haul template and its missions Deliver and Courier; `missionTimeout`; the lifecycle on the Missions class: `offersAt(poi)` (resolves a base's 'random' slots through `workOutOffer`), `accept(poi, slot)`, `checkMission()`, `complete()`, `abandon()`, `checkTimeout()`, each returning what happened for index.js to show (the reward and lapse dialogs) beside its log line; each template's `goalFacts`, the live count the mission panel's goal line shows; receives `missionCtx`; toJSON/fromJSON; checked by `node test/missions.js`)
  ├─ text.js         (TEXT table of every player-facing line + say(key, vars): picks a variant via Rando, styles by kind, fills {placeholders}, throws on a missing key, an unfilled placeholder or an unused var; `sayVariant(key, index, vars)` is say() with the variant picked by the caller, for flavor on a page that redraws (an offer card's brief); `itemSpecialText(item)` fills an item special's stat line from the item's own fields; checked by `node test/text.js`, which also checks every literal `say()` key in index.js, actions.js, enemy_ai.js and missions/missions.js)
  ├─ actions.js      (player Action classes + MP/energy cost helpers; `SKILL_FORMULAS`, one damage/heal formula per skill, called by its `execute*` handler via `SkillAction.baseAmount()` and by the skill previews (`skillSummary` in index.js, whose `SKILL_POWER` holds only factors text); checked by `node test/skillformulas.js`; see below)
  ├─ enemy_ai.js     (enemy AI classes, maw-distance math, runEnemyAiPhase; `EnemyAI.doEnemyPointblank` is the one place an enemy fires point-blank at the player on its turn, then runs the player's `POINTBLANK_REPLIES` (counter_mastery, then riposte), each one strike through `runPointblankReply`; see below)
  ├─ victory.js      (Victory class: score tracking and final breakdown)
  ├─ sound.js        (Sound class: WebAudio-synth combat sfx)
  ├─ fx.js           (Fx class: token-slide and floating-number bookkeeping; DOM-free, checked by `node test/fx.js`)
  └─ glyphs.js       (procedural vector art: `drawGlyph`, the player, chaos, shifter and fauna glyphs, and `drawTerrainMarks`; draws on a 2D context, otherwise DOM-free; checked by `node test/glyphs.js`)
```

- `colortheory.js` is used by `enemies.js` (for procedural creature colours), not by `index.js`
- There are no image files: every token and terrain mark is drawn by `glyphs.js`
- All persistent classes implement `toJSON()` / static `fromJSON(data)` for save/load

### Action / AI Extraction (the `ctx` injection pattern)

`index.js` still owns all module-level game state and combat math, but the **player-action**
and **enemy-AI** logic live in separate files that are loaded before `index.js` and don't reach into its state. They
receive everything they need through a plain dependency-injected context object built in
`index.js`:

- `actionCtx` (index.js ~146) — passed to `new MoveAction(actionCtx, ...).execute()` etc.
  Exposes live state via getters (`get player()`, `get world()`, …) and binds index.js
  callbacks (`dealDamageToEnemy`, `refreshVision`, `showDialog`, `setCombatAlerted`, …).
  `actions.js` defines `Action` → `Strike`/`WeaponStrike`/`LongrangeStrike` and the concrete
  `MoveAction`, `PointblankAction`, `LongrangeAction`, `MoveAndAttackAction`, `SkillAction`.
- `missionCtx` (index.js, next to `actionCtx`) — passed to `new Missions(missionCtx)` and `Missions.fromJSON(data, missionCtx)`. Getters for the live `player`, `world`, `em`, `victory` and `turn`, `logCombat`, and `pathCost(from, to)`, the movement cost of the ship's best route.
- `enemyAiCtx` (index.js ~186) — passed to `runEnemyAiPhase(enemyAiCtx)` (index.js wraps it as `runEnemyPhase()`). `enemy_ai.js` defines
  `EnemyAI` → `FaunaAI`/`MonsterAI`/`DerelictWardenAI`/`ChaosAI`, dispatched by `aiFor(behavior)`.

`say()` and the `TEXT` table are stateless and load before both files, so actions and AI call `say()` directly rather than through `ctx`.

When you add a callback or piece of state that actions/AI need, wire it into the relevant
`ctx` object — don't reach back into `index.js` from those modules.

### Game State (index.js module-level variables)

- `world`: `GameWorld` instance — owns `hexes` (Map<"q,r", hex>), `pois`, `revealed`, `visible`, `riftsClosed`
- `player`: `Player` instance — `{q, r, stats, hp, energy, xp, level, credits, equipment, skills, inventory, statPoints, ...}`
- `em`: `EnemyManager` — owns `enemies` array, `creatureDefs`, `nextId`
- `victory`: `Victory` — score counters
- `missions`: `Missions` — reputation, offer slots per starbase and outpost, the active mission
- `missionNotices`, `shownMissionNotice` — the mission reward and lapse dialogs still owed and the one on display (view state, not saved)
- `sound`: `Sound` — singleton, constructed at load
- `phase`: `'player' | 'enemy' | 'dialog'` — gates input (canvas clicks ignored unless `'player'`)
- `selected`, `reachable` (Map<hexKey, cost>), `attackable` (Set<hexKey>) — recomputed on selection
- `targeting`: `{skill, validHexes: Set}` or null — for skill/long-range target picking
- `turn`, `gameOver`, `gameWon`, `gameGeneration` (incremented on new game to halt old loops)
- `combatAlerted`, `threatOverlay`, `showingWorldMap` — combat/overlay UI flags
- `hoveredHex`, `panX/Y`, `panning`, `dragCandidate`, `panStartX/Y`, `panOrigX/Y` — UI/input state (left-drag past `DRAG_THRESHOLD` pans; clicks act on mouseup via `handleClick`)
- `endTurnResolve` — promise resolver used by the async enemy phase
- `actionCtx`, `missionCtx`, `enemyAiCtx` — the injection objects described above

Maw-proximity BFS (`mawDistances`/`mawMaxDist`) lives in `enemy_ai.js`, not index.js;
recompute it via `computeMawDistances(world)` and read it via `mawProximityBonus`/`mawDistancePeak`.

### Coordinate System

Axial coordinates `(q, r)` with pointy-top hexes. Hex objects keyed by `"q,r"` strings via `hexKey()`. World is `MAP_COLS x MAP_ROWS` (100x100, set in `config.js`). Screen coordinates apply pan via `hexToScreen(q, r)` which wraps `hexToPixel`.

### Hex Object Shape
```javascript
{ q, r, col, row, elevation, isEdge, terrain, poi, cargoCache, shatteredCount, datacore, xenotechItem }
// elevation is the density-map value terrain is assigned from; isEdge marks the Sector Edge rim (TERRAIN.EDGE, impassable)
// cargoCache / datacore / xenotechItem mark a prize hex's hidden reward, cleared on pickup
// `pod` is added when a supply pod lands on the hex
```

### Turn Flow

1. **Player phase**: select → move/attack/skill via `Action` classes → auto-end on 0 MP or manual end. A point-blank shot draws return fire from a surviving target and never moves the ship onto its hex; a long-range shot is never answered. End Turn on a POI hex whose type is in `POI_DIALOGS` re-opens that dialog; on any other hex it ends the turn. Every action runs through `playerAct(action)` in index.js, which checks the active mission's goal after it (`checkMissionGoal()`: `missions.checkMission()`, and the reward dialog when it completed)
2. **Enemy phase** (async, awaited via `endTurnResolve`): `runEnemyAiPhase(enemyAiCtx)` runs each enemy's AI with `animDelay` between actions
3. **Spawn phase**: guardian respawn → one chaos spawn roll at a random source: an open rift, the unsealed Maw or the original Unraveler (`spawnChaos`) → fauna pack spawn (`pickSpawnPack`) → platforms tick → turn increment → expired mission slots re-rolled (`missions.expireSlots()`) → the active mission's goal checked, then its timeout (`checkMissionGoal()`, `checkMissionTimeout()`, which wrap `missions.checkMission()` and `missions.checkTimeout()` and owe the reward or lapse dialog, shown as the next player phase starts) → MP reset (halved if engaged)

Canvas clicks are ignored when `phase !== 'player'`.

### Rendering

- Canvas draws hex map, fog, highlights, and tokens
- Tokens are counters with a vector glyph from `glyphs.js`, drawn by `drawGlyph(ctx, glyph, cx, cy, radius, ink, paper)`:
  - `PLAYER_GLYPH` for the ship; `enemyGlyph(type, def)` returns the fixed silhouette of a chaos type (`CHAOS_GLYPHS`) or a fauna glyph built from the def's tier and reach
  - the Rift Guardian and the Unraveler are shape-shifters: `shifterGlyph(enemy)` in index.js picks one of the type's `SHIFTER_FORMS` and keeps it until that enemy next acts
- Terrain is a base colour plus `drawTerrainMarks(ctx, terrain, x, y, size, q, r)` (starfield, suns, haze, wreckage, fractures, the Sector Edge hatch), placed by a hash of (q, r); the background starfield alone is three parallax layers (`STAR_LAYERS`) that slide against the map as the view pans, each hex drawing the stars over it. A star hex (`TERRAIN.STAR`, drawn by `markSun`) is terrain, not background
- Nothing is random at draw time and no art is saved, so a redraw or a load shows the same picture
- HTML overlay panels (Character/Skills/Inventory/Mission; keys C/S/I/J, `SIDE_PANELS`) slide in from right
- Dialog overlay for starbases/outposts/derelicts/level-up/skill choice/shop/mission offers/the abandon confirmation/mission reward and lapse. The last two are mission notices (`missionNotices`): `oweMissionNotice` queues one and `showMissionNotice` opens it through `showDialog` once it is the player phase with no dialog up (`closeDialog` and the start of the player phase call it), so one that fires under another dialog or on turn advance waits its turn
- While a mission is active its anchor hex carries a double ring (`drawMissionMarker`), drawn in `drawScene` under the tokens and in `renderWorldMap` from the mission's anchor
- `render()` = `drawScene()` (canvas only) + `updateHUD()` + `refreshOpenPanels()` — don't call `render()` and `updateHUD()` both
- Motion is visual only and never blocks input or the turn: tokens are drawn via `tokenScreenPos(entity)`, which glides one from where it was drawn last frame (no call needed at the sites that move things), and `spawnDamageFloat` adds a rising number. `floatGain` floats a token's HP/EN rises, except the player's during the player phase, which are totalled in `turnGains` and floated once by `floatTurnGains` at end of turn. While `fx.busy`, `kickAnim()` redraws `drawScene()` per animation frame
- UI colours and fonts are CSS variables at the top of `index.css` (serif for titles/prose, monospace for numbers); the intro overlay deliberately keeps its own hardcoded look

### Save / Load

- `localStorage` key: `starwarrior_save` (`SAVE_KEY`)
- Every save carries `version: SAVE_VERSION` (an integer next to `SAVE_KEY` in index.js). Bump it by 1 whenever a change breaks old saves (a field added to or renamed in any `toJSON`/`fromJSON`, a changed save shape); leave it alone for non-breaking changes. `saveIsCurrent()` gates Continue: a save with another version, or none, shows a disabled "New Version" button on the intro and is never loaded (no migration; New Game overwrites it)
- Snapshot composes `victory.toJSON()`, `player.toJSON()`, `world.toJSON()`, `em.toJSON()`, `skillLibrary.toJSON()`, `missions.toJSON()`, plus `turn`
- `fromJSON` restores instances; `gameGeneration++` invalidates any in-flight async enemy loop

## Conventions

- Pure client-side JavaScript (plain script includes, no ES modules, no npm; Node is used only to run `test/`)
- No build step, no bundler, no external dependencies
- No gameplay unit tests; `test/` holds the load/motion/skill-dealing/text/creature/skill-formula/mission/glyph checks above and the whole-game smoke run
- Game state lives as `index.js` top-level `let`s (shared script scope, not `window` properties)
- Lookups via config tables: `ALL_EQUIPMENT[id]`, `ENEMY_DEFS[type]`, `SKILLS[id]`, `TERRAIN[...]`
- Player-facing wording lives in `text.js`, not at call sites: `say('key', { name })` (always pass the vars object, `{}` when none). Prose kinds (narration/stage/speech) render to `<p>` blocks; labels and log lines are plain text. Functional entries keep one variant; flavor entries (hermitages, beacons/derelicts, starbase/outpost/shop greetings, level-up/Signal Trawl, mission briefs and the mission lapse line) carry 20, every variant with the same placeholders. Log colour classes stay at the call site. Skill names/descriptions and item names stay in config.js as data.
- All randomness goes through `Rando` — `bellCurve(strength)` for damage rolls
- Color values are 0-1 floats internally, converted to hex strings only for canvas
- Phase management gates input: canvas clicks ignored when `phase !== 'player'`; player actions (skills, hex action, Inventory equip/unequip) check `isPlayerTurn()` (player phase and not game over). Set the phase only through `changePhase(p)`, which also redraws open panels
- `deselectPlayer()` clears selection/reachable/attackable but NOT targeting state
- Persistent classes must keep `toJSON`/`fromJSON` in sync when fields are added

## Design Documents

- `ONTOLOGY.md` — Implementation reference: purpose and goals, entities, invariants, rules as pseudocode, numbers, commands and events, open questions (Q-n); tagged [D]/[P]/[T]. Code wins where they disagree
- `DECISIONS.md` — Decisions with their reasoning, alternatives and dated history; records of other changes. Not needed to implement the game
- `DYNAMICS.md` — Game design philosophy, key drivers, strategy analysis; the design authority for the space theme
- `README.md` — what the game is, how to run it and how to check it
- `missions/` — the mission system (built in `missions/missions.js`, with its offer panel, mission panel, marker and dialogs in index.js): `missions/ONTOLOGY.md` is its implementation reference, `missions/MISSIONS.md` the design discussion
- `pjpd/` — the tracker (`tasks.txt`, `ideas.txt`)

## Repo Layout Gotcha

The git root is `/work/yuwakisaweb`, but the working directory is the `starwarrior/` subdirectory inside it. `git status` and `git diff` print paths from the repo root (e.g. `starwarrior/world.js`), but `git add` from this cwd must use paths relative to cwd (e.g. `world.js`, `pjpd/tasks.txt`). Don't copy the `starwarrior/`-prefixed paths out of diff output into `git add` — that will fail with "did not match any files".
