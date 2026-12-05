# Aspirations

Structural regrets worth pursuing when the codebase gets a breather. Not a
roadmap; a checklist of known sharp edges. Finished items are removed.

## 1. `index.js` is about 2,400 lines

It is still the orchestrator, the renderer, the input router, the dialog
factory, the HUD updater *and* the save/load layer. The
enemy AI has been extracted (`enemy_ai.js`); what remains:

- UI panels (`updateCharPanel`, ...) and the dialogs still in index.js (train) → `dialog.js`, one class each with
  the mechanics in `GameEngine`, as `HavenDialog`, `VillageDialog`, `HutDialog`, `RuinDialog`, `LevelUpDialog`, `ShopDialog`, `ScrollDialog`, `BreachLootDialog`, `SettlementRewardDialog` and `SkillChoiceDialog` are. (The HUD
  bars, skill bar and combat log are out, in `hud.js`.)
- Rendering pipeline (`render`, `drawScene`, `drawCounter`, `renderWorldMap`,
  attack icons) → `render.js`.
- Save/load → `persist.js`.

## 2. `actionCtx` is a ~38-line shim that smells like a circular dependency

Every time `actions.js` needs to reach into `index.js` state, another
arrow-wrapped passthrough gets added, and callbacks lose their identity for
stack traces. Two cleaner shapes:

Combat resolution (`dealDamageToEnemy`, `killEnemy`, `enemyDefense`,
`rollPlayerStun`) now lives in `GameEngine` (game_engine.js), and `GameState`
(game_state.js) holds the run's data. What is left is the passthroughs: hand
`actions.js` and `enemy_ai.js` the engine itself, once it owns the rest of the rules
they reach for (movement, vision, the dialog rules), so the gctx *is* the engine
instead of a curtain over `index.js`.

## 3. `Action` base class is doing two jobs

`applyEquipmentBonusDamage`, `applyOnHitEffects`, `chainBounceRaw`,
`pushEnemyAway` and `nearestUnhit` are weapon-strike concerns, but live on the
base that `MoveAction` and `SkillAction` also inherit. Either move them onto
`Strike`/`WeaponStrike` where they apply, or split out a `WeaponAction` and keep
`Action` lean.

## 4. 50+ skill handlers as bare functions + a registry, while everything else is a class

`SKILL_HANDLERS[id](action)` sidesteps the class system used for actions.
Either skills become `class ImmolateAction extends SkillAction` and
self-register, or data-driven dispatch extends to all actions. Today skill
behavior lives in three places: data in `skills.js`, the handler and formula in
`actions.js`, the dispatch in `SkillAction.execute`.

## 5. `config.js` still mixes terrain, enemy types, POI rules and mundane equipment

What is left (about 200 lines, with the skills and magic items split out) changes
for different reasons. Splitting terrain, equipment and the enemy-type tables into
their own files would keep designer-iteration commits off shared files; worth doing
only if it keeps growing.

## 6. Dead code is still in the tree

`terrain.js` and `renderer.js` (legacy from the Realm project) and
`origitems.js` (retired item archive) are not loaded. Delete them; `git`
remembers. (`CLAUDE.md` mentions them and needs a matching edit.)

## 7. Selection state lives in three correlated `let`s

`selected`, `reachable` and `attackable` must move together, and a stale one
has caused bugs before (RangedAction not refreshing). A `Selection` object with
a single `clear()` / `refresh()` would make it impossible to forget one.

## 8. Test coverage gaps

`test/` covers text, creatures, skill formulas, skill points, quests, fx and
skill dealing, but none of the pure code in `hex.js`, `rando.js`,
`colortheory.js` or the damage math on `Player`/`Strike`. Those are already
pure enough to cover cheaply.
