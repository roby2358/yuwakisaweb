'use strict';
// MIT License
//
// Copyright (c) 2026 Rob Young
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

// index.js — Warrior: Tactical Hex RPG



const TERRAIN_NAMES = {
    [TERRAIN.WATER]: 'Water',
    [TERRAIN.PLAINS]: 'Plains',
    [TERRAIN.HILLS]: 'Hills',
    [TERRAIN.MOUNTAIN]: 'Mountain',
    [TERRAIN.FOREST]: 'Forest',
    [TERRAIN.QUARRY]: 'Quarry',
    [TERRAIN.SPECIAL_PLAINS]: 'Verdant Glade',
    [TERRAIN.SPECIAL_FOREST]: 'Hallowed Grove',
    [TERRAIN.SPECIAL_HILLS]: 'Gilded Rise',
    [TERRAIN.SHATTERED_PLAINS]: 'Shattered Plains',
    [TERRAIN.SHATTERED_HILLS]: 'Shattered Hills',
    [TERRAIN.SHATTERED_FOREST]: 'Shattered Forest',
    [TERRAIN.SHATTERED_QUARRY]: 'Shattered Quarry',
    [TERRAIN.DISTRESSED_PLAINS]: 'Distressed Plains',
    [TERRAIN.DISTRESSED_HILLS]: 'Distressed Hills',
    [TERRAIN.DISTRESSED_FOREST]: 'Distressed Forest',
    [TERRAIN.DISTRESSED_QUARRY]: 'Distressed Quarry',
    [TERRAIN.RUINS]: 'Ruins',
    [TERRAIN.BREACH]: 'Breach',
    [TERRAIN.MAW]: 'Maw'
};


// Player
const SKILL_SAFE_RADIUS = 2;         // non-combat skills need no enemy this close

// Huts, villages, shops, loot

const mainSheet = new SpriteSheet('sprites.png', 48, 51);
const guardianSheet = new SpriteSheet('sprites_guardians.png', 1024 / 5, 412 / 2);
let sprites = new Sprites(mainSheet, guardianSheet);

// ---- Game state ----
const state = new GameState();   // the run: world, player, enemies, quests, turn (game_state.js); a new game or a load replaces its contents
let selected = false;
let reachable = null;       // Map<string, cost>
let attackable = null;      // Set<string> — enemy hexes within melee reach
let phase = 'player';       // 'player' | 'enemy' | 'animating' | 'dialog'
function changePhase(p) { phase = p; hud.refreshOpenPanels(); }
function isPlayerTurn() { return phase === 'player' && !state.gameOver; }
const sound = new Sound();
let gameGeneration = 0;     // incremented on new game to stop old loops
let targeting = null;       // { skill, validHexes: Set } or null
let hoveredHex = null;
let threatOverlay = null;   // Map<string, number> or null — threat heatmap for Ground Weeps

// Turn timing metrics (session-only, rolling window of last 1000 turns).
const TURN_METRICS_CAP = 1000;
let turnStartTime = null;
const turnTimesAll = [];
const turnTimesNonPoi = [];

function recordTurnTime() {
    if (turnStartTime === null) return;
    const elapsed = performance.now() - turnStartTime;
    turnStartTime = null;
    turnTimesAll.push(elapsed);
    if (turnTimesAll.length > TURN_METRICS_CAP) turnTimesAll.shift();
    if (state.world && !state.world.poiAt(state.player.q, state.player.r)) {
        turnTimesNonPoi.push(elapsed);
        if (turnTimesNonPoi.length > TURN_METRICS_CAP) turnTimesNonPoi.shift();
    }
}

// Dependency bundle for action classes (actions.js). Live game state is exposed
// via getters so that loadGame()/initGame() reassignments of player/world/em/
// victory don't strand stale references inside the actions.
const actionCtx = {
    get player() { return state.player; },
    get world() { return state.world; },
    get em() { return state.em; },
    get victory() { return state.victory; },
    get sound() { return sound; },
    get reachable() { return reachable; },
    // combat callbacks
    dealDamageToEnemy: (...a) => engine.dealDamageToEnemy(...a),
    rollPlayerStun: (...a) => engine.rollPlayerStun(...a),
    dealDamageToPlayer: (...a) => engine.dealDamageToPlayer(...a),
    killEnemy: (...a) => engine.killEnemy(...a),
    gainXP: (...a) => engine.gainXP(...a),
    enemyDefense: (...a) => engine.enemyDefense(...a),
    enemyMeleeAttack: (...a) => engine.enemyMeleeAttack(...a),
    // orchestration
    logCombat: (...a) => hud.log(...a),
    refreshVision: () => engine.refreshVision(),
    checkHexEntry: () => engine.checkHexEntry(),
    centerOn: (h) => view.centerOn(h),
    closeBreach: (p) => engine.closeBreach(p),
    endGame: (won) => endGame(won),
    offerSettlementReward: (h) => engine.offerSettlementReward(h),
    showDialog: (...a) => showDialog(...a),
    showOnceDialog: (...a) => showOnceDialog(...a),
    showSkillChoiceDialog: () => engine.skillSeekInsight(),
    showLevelUpDialog: (spGained) => new LevelUpDialog(dialogCtx, spGained).open(),
    invokeSanctuary: () => engine.invokeSanctuary(),
    showTrainDialog: () => new TrainDialog(dialogCtx).open(),
    // selection / movement
    deselectPlayer: () => deselectPlayer(),
    refreshSelectionAfterAction: () => refreshSelectionAfterAction(),
    playerMoveCost: (h) => engine.playerMoveCost(h),
    playerTerrain: () => engine.playerTerrain(),
    // module-state setters
    setCombatAlerted: (v) => { state.combatAlerted = v; },
    setThreatOverlay: (v) => { threatOverlay = v; },
};

// ---- Quest context: what quests.js sees of the game ----
const questCtx = {
    get world() { return state.world; },
    get em() { return state.em; },
    get player() { return state.player; },
    get victory() { return state.victory; },
    get turn() { return state.turn; },
    // hexKey -> the warrior's movement cost over the best walking route from `from`, enemies ignored; no entry where there is none.
    pathCosts: (from) => bfsHexes(from, state.world.hexes, hex => engine.playerMoveCost(hex), Infinity),
};

// ---- Quest views context: what quest_views.js sees of the game ----
const questViewCtx = {
    get quests() { return state.quests; },
    get world() { return state.world; },
    get player() { return state.player; },
    get turn() { return state.turn; },
    questCtx,
    showDialog: (title, bodyHtml, buttons) => showDialog(title, bodyHtml, buttons),
    closeDialog: () => closeDialog(),
    dialogIsOpen: () => dialogIsOpen(),
    isPlayerTurn: () => isPlayerTurn(),
    render: () => view.render(),
    checkEndTurn: () => checkEndTurn(),
    logCombat: (msg, cls) => hud.log(msg, cls),
    poiSymbol: (type) => POI_SYMBOLS[type],
    settlementNameKey: (type) => SETTLEMENTS[type].nameKey,
};
const questViews = new QuestViews(questViewCtx);

// What hud.js reads of the game: live state through getters, the rest as index.js's own helpers.
const hudCtx = {
    get player() { return state.player; },
    get world() { return state.world; },
    get em() { return state.em; },
    get turn() { return state.turn; },
    get hoveredHex() { return hoveredHex; },
    get targeting() { return targeting; },
    levelCap: GameEngine.LEVEL_CAP,
    isPlayerTurn: () => isPlayerTurn(),
    checkSkillUsage: (skill) => checkSkillUsage(skill),
    enemyEffectiveMaxHp: (enemy) => engine.enemyEffectiveMaxHp(enemy),
    enemyMeleeAttack: (enemy, def) => engine.enemyMeleeAttack(enemy, def),
    enemyDefense: (enemy, def) => engine.enemyDefense(enemy, def),
    enemyRangedAttack: (enemy, def) => engine.enemyRangedAttack(enemy, def),
    terrainName: (terrain) => TERRAIN_NAMES[terrain],
    xpForLevel: (level) => GameEngine.xpForLevel(level),
};
const hud = new Hud(hudCtx);

// What game_engine.js reaches of the display (see its header).
const engineUi = {
    log: (msg, cls) => hud.log(msg, cls),
    sound,
    damageFloat: (q, r, n, who) => view.damageFloat(q, r, n, who),
    hitFlash: (q, r) => view.hitFlash(q, r),
    showDialog: (...a) => showDialog(...a),
    levelUp: (spGained) => setTimeout(() => new LevelUpDialog(dialogCtx, spGained).open(), 300),
    endGame: (won) => endGame(won),
    showSettlementReward: (poi, reward) => new SettlementRewardDialog(dialogCtx, poi, reward).open(),
    showOnceDialog: (...a) => showOnceDialog(...a),
    openPoi: (poi) => openPoiDialog(poi),
    refreshHud: () => hud.update(),
    refreshPanels: () => hud.refreshOpenPanels(),
    showSkillChoice: (skills) => new SkillChoiceDialog(dialogCtx, skills).open(),
    showBreachLoot: (loot) => new BreachLootDialog(dialogCtx, loot).open(),
    render: () => view.render(),
    checkQuests: () => { questViews.checkGoal(); questViews.checkTimeout(); },
    turnEnding: () => { recordTurnTime(); deselectPlayer(); },
    refreshSkills: () => { hud.updateSkillBar(); skillsPanel.update(); },
};
const engine = new GameEngine(state, engineUi);

// What panels.js reaches of the rest (see its header).
const panelCtx = {
    state,
    engine,
    hud,
    isPlayerTurn: () => isPlayerTurn(),
    checkSkillUsage: (skill) => checkSkillUsage(skill),
    activateSkill: (skillId) => activateSkill(skillId),
    render: () => view.render(),
    turnTimes: { all: turnTimesAll, nonPoi: turnTimesNonPoi },
};
const skillSummaries = new SkillSummaries(panelCtx);
const charPanel = new CharPanel(panelCtx);
const skillsPanel = new SkillsPanel(panelCtx, skillSummaries);
const inventoryPanel = new InventoryPanel(panelCtx);

// What dialog.js reaches of the display and the other dialogs.
const dialogCtx = {
    engine,
    showVerticalDialog: (...a) => showVerticalDialog(...a),
    showShopDialog: (poi, kind) => new ShopDialog(dialogCtx, poi, kind).open(),
    showTrainDialog: () => new TrainDialog(dialogCtx).open(),
    showOffers: (poi) => questViews.showOffers(poi, ''),
    showDialog: (...a) => showDialog(...a),
    formatLootHtml: (introHtml, loot) => formatLootHtml(introHtml, loot),
    skillBlurbHtml: (skill) => skillSummaries.blurbHtml(skill),
    dialogBody: () => document.getElementById('dialog-body'),
    closeDialog: () => closeDialog(),
    widenDialog: () => document.getElementById('dialog-box').classList.add('dialog-wide'),
    skillSummaryHtml: (skillId) => skillSummaries.html(skillId),
    rankInsignia: (rank) => SkillSummaries.rankInsignia(rank),
    hud,
    poiSymbol: (type) => POI_SYMBOLS[type],
    settlementTitle: (type) => say(SETTLEMENTS[type].titleKey, { symbol: POI_SYMBOLS[type] }),
};

// ---- Enemy AI context: see enemy_ai.js header for the contract ----
const enemyAiCtx = {
    get player() { return state.player; },
    get world() { return state.world; },
    get em() { return state.em; },
    get victory() { return state.victory; },
    get sound() { return sound; },
    // predicates
    combatAlerted: () => state.combatAlerted,
    isGameOver: () => state.gameOver,
    playerInForest: () => engine.playerInForest(),
    playerTerrain: () => engine.playerTerrain(),
    // combat math (game_engine.js)
    enemyMeleeAttack: (e, d) => engine.enemyMeleeAttack(e, d),
    enemyRangedAttack: (e, d) => engine.enemyRangedAttack(e, d),
    enemyDefense: (e, d) => engine.enemyDefense(e, d),
    enemyEffectiveMaxHp: (e) => engine.enemyEffectiveMaxHp(e),
    enemyOnCorruptedTerrain: (e, d) => engine.enemyOnCorruptedTerrain(e, d),
    // side-effects
    dealDamageToPlayer: (...a) => engine.dealDamageToPlayer(...a),
    killEnemy: (...a) => engine.killEnemy(...a),
    gainXP: (...a) => engine.gainXP(...a),
    logCombat: (...a) => hud.log(...a),
    damageFloat: (q, r, n, who) => view.damageFloat(q, r, n, who),
    render: () => view.render(),
    animDelay: (ms) => animDelay(ms),
    onScreen: (q, r) => view.onScreen(q, r),
    enemyActing: (e) => sprites.dropFace(e),
    // round bookkeeping
    tickGarrisons: () => engine.tickGarrisons(),
    advanceTurn: () => engine.advanceTurn(),
};

// ---- View state (the camera and the canvas are the GameView's) ----
let panning = false, dragCandidate = false, panStartX = 0, panStartY = 0, panOrigX = 0, panOrigY = 0;

// ---- Canvas and the view of the run (game_view.js) ----
const canvas = document.getElementById('game');
// What game_view.js reads of the rest (see its header): the selection and overlays through getters.
const viewCtx = {
    state,
    engine,
    hud,
    questViews,
    get sprites() { return sprites; },
    get selected() { return selected; },
    get hoveredHex() { return hoveredHex; },
    get reachable() { return reachable; },
    get attackable() { return attackable; },
    get targeting() { return targeting; },
    get threatOverlay() { return threatOverlay; },
    get phase() { return phase; },
};
const view = new IsometricView(viewCtx, canvas);
window.addEventListener('resize', () => view.resize());





// ================================================================
// FOG OF WAR
// ================================================================


// ================================================================
// COMBAT
// ================================================================















// introHtml: an already-rendered narration line from the text table.
function formatLootHtml(introHtml, loot) {
    let body = `${introHtml}<p style="color:#ffc107">${say('loot_gold', { gold: loot.goldFound })}</p>`;
    for (const item of loot.items) {
        const color = item.magical ? '#e040fb' : '#ffc107';
        const line = say(item.magical ? 'found_magic_item' : 'found_item', { item: item.name });
        body += `<p style="color:${color}">${line}</p>`;
    }
    return body;
}

function refreshSelectionAfterAction() {
    if (state.player.mp > 0) computeReachable();
    else deselectPlayer();
}

// Every player action (move, attack, skill) runs through here: the active
// quest's progress and goal are checked once it is done, and the screen redrawn if it changed.
function playerAct(action) {
    action.execute();
    if (questViews.checkGoal()) view.render();
}

function rangedAttack(targetQ, targetR) {
    playerAct(new RangedAction(actionCtx, targetQ, targetR));
}


// ================================================================
// SKILL EXECUTION  (handlers live in actions.js)
// ================================================================

// UI-side guard: returns null if the skill is usable in the current context,
// or a short reason string ("Too close to enemies!", "Cannot use on shattered
// terrain!") to display in tooltips and disable buttons. Skill handlers
// themselves don't call this — they trust the caller has filtered.
function checkSkillUsage(skill) {
    if (skill.id === 'phase_step' && state.player.phaseStepUsedThisTurn) return say('why_phase_step_used', {});
    if (skill.id === 'sprint' && state.player.sprintUsedThisTurn) return say('why_sprint_used', {});
    if (skill.id === 'dodge' && state.player.dodgeSkillBonus > 0) return say('why_dodge_active', {});
    if (skill.id === 'dimensional_rend' && state.player.hp <= 1) return say('why_rend_hp', {});
    const usage = skill.usage || SKILL_USAGE.ANYTIME;
    if (usage === SKILL_USAGE.ANYTIME) return null;
    const nearbyEnemy = state.em.enemies.some(e => hexDistance(state.player.q, state.player.r, e.q, e.r) <= SKILL_SAFE_RADIUS);
    if (nearbyEnemy) return say('why_too_close', {});
    if (usage === SKILL_USAGE.PRISTINE) {
        const hex = state.world.getHex(state.player.q, state.player.r);
        if (hex && UNSHATTERED_VERSION[hex.terrain] !== undefined) return say('why_shattered', {});
    }
    return null;
}

function executeSkill(skillId, targetQ, targetR) {
    const skill = SKILLS[skillId];
    if (isMeleeSkill(skill) && hexDistance(state.player.q, state.player.r, targetQ, targetR) > 1) {
        moveAdjacentForSkill(targetQ, targetR);
    }
    playerAct(new SkillAction(actionCtx, skillId, targetQ, targetR));
    targeting = null;
}

function isMeleeSkill(skill) {
    return skill && (skill.target === SKILL_TARGET.MELEE || skill.target === SKILL_TARGET.MELEE_EXECUTE);
}

function meleeSkillTargets(enemyFilter) {
    const result = new Set();
    const findEnemy = (q, r) => state.em.enemies.find(e => e.q === q && e.r === r);
    for (const n of hexNeighbors(state.player.q, state.player.r)) {
        const enemy = findEnemy(n.q, n.r);
        if (enemy && enemyFilter(enemy)) result.add(hexKey(n.q, n.r));
    }
    if (reachable) {
        for (const [key] of reachable) {
            const { q, r } = parseHexKey(key);
            for (const n of hexNeighbors(q, r)) {
                const enemy = findEnemy(n.q, n.r);
                if (enemy && enemyFilter(enemy)) result.add(hexKey(n.q, n.r));
            }
        }
    }
    return result;
}

function moveAdjacentForSkill(targetQ, targetR) {
    let bestHex = null, bestCost = Infinity;
    for (const n of hexNeighbors(targetQ, targetR)) {
        const cost = reachable ? reachable.get(hexKey(n.q, n.r)) : undefined;
        if (cost !== undefined && cost < bestCost) { bestCost = cost; bestHex = n; }
    }
    if (!bestHex || bestCost <= 0) return;
    state.player.q = bestHex.q;
    state.player.r = bestHex.r;
    state.player.mp -= bestCost;
    state.player.movedThisTurn = true;
    state.player.hexesMovedThisTurn += bestCost;
    engine.refreshVision();
}

// A ranged-class skill fires through the held bow: its range becomes the
// weapon's effective (terrain/POI-modified) range when a ranged weapon is
// equipped, otherwise it falls back to the skill's own range.
function effectiveSkillRange(skill) {
    if (skill.weaponClass === 'ranged' && weaponIsRanged(state.player.weapon())) {
        const poi = state.world.poiAt(state.player.q, state.player.r);
        return state.player.weaponRange(engine.playerTerrain(), poi ? poi.type : null);
    }
    return skill.range || 4;
}

function getSkillTargets(skillId) {
    // Resolve to the current tier so targeting ranges track the skill's level.
    const skill = effectiveSkill(SKILLS[skillId], state.player.rankOf(skillId));
    if (!skill) return new Set();
    // Haven's Light: only targetable at haven or village
    if (skillId === 'havens_light') {
        const poi = state.world.poiAt(state.player.q, state.player.r);
        if (!poi || (poi.type !== POI.HAVEN && poi.type !== POI.VILLAGE)) return new Set();
    }
    const targets = new Set();

    switch (skill.target) {
        case SKILL_TARGET.SELF:
            targets.add(hexKey(state.player.q, state.player.r));
            break;
        case SKILL_TARGET.MELEE: {
            for (const k of meleeSkillTargets(() => true)) targets.add(k);
            break;
        }
        case SKILL_TARGET.MELEE_EXECUTE: {
            const isExec = enemy => enemy && enemy.hp <= engine.enemyEffectiveMaxHp(enemy) / 2;
            for (const k of meleeSkillTargets(isExec)) targets.add(k);
            break;
        }
        case SKILL_TARGET.RANGED: {
            for (const k of engine.visibleRangedTargets(effectiveSkillRange(skill))) targets.add(k);
            break;
        }
        case SKILL_TARGET.RANGED_AOE: {
            const range = skill.range || 4;
            const inRange = hexesInRange(state.player.q, state.player.r, range);
            for (const h of inRange) {
                if (h.q === state.player.q && h.r === state.player.r) continue;
                const hex = state.world.getHex(h.q, h.r);
                if (hex && state.world.visible.has(hexKey(h.q, h.r)) && state.world.hasLOS(state.player, h)) {
                    targets.add(hexKey(h.q, h.r));
                }
            }
            break;
        }
        case SKILL_TARGET.TELEPORT: {
            const range = skill.range || 3;
            const inRange = hexesInRange(state.player.q, state.player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === state.player.q && h.r === state.player.r) continue;
                const hex = state.world.getHex(h.q, h.r);
                if (!hex || !state.world.isPassable(hex)) continue;
                if (state.em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (state.world.visible.has(key)) targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.TELEPORT_REVEALED: {
            const range = skill.range || 6;
            const inRange = hexesInRange(state.player.q, state.player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === state.player.q && h.r === state.player.r) continue;
                const hex = state.world.getHex(h.q, h.r);
                if (!hex || !state.world.isPassable(hex)) continue;
                if (state.em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (state.world.revealed.has(key)) targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.WATER_SKIP: {
            const range = skill.range || 4;
            const playerHex = state.world.getHex(state.player.q, state.player.r);
            const playerOnWater = playerHex && playerHex.terrain === TERRAIN.WATER;
            const inRange = hexesInRange(state.player.q, state.player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === state.player.q && h.r === state.player.r) continue;
                const hex = state.world.getHex(h.q, h.r);
                if (!hex || hex.isEdge) continue;
                const isWater = hex.terrain === TERRAIN.WATER;
                if (playerOnWater) {
                    if (!isWater && !state.world.isPassable(hex)) continue;
                } else {
                    if (!isWater) continue;
                }
                if (state.em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (!state.world.visible.has(key)) continue;
                if (!state.world.hasLOS(state.player, h)) continue;
                targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.MOUNTAIN_SKIP: {
            const range = skill.range || 4;
            const playerHex = state.world.getHex(state.player.q, state.player.r);
            const playerOnMountain = playerHex && playerHex.terrain === TERRAIN.MOUNTAIN;
            const inRange = hexesInRange(state.player.q, state.player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === state.player.q && h.r === state.player.r) continue;
                const hex = state.world.getHex(h.q, h.r);
                if (!hex || hex.isEdge) continue;
                const isMountain = hex.terrain === TERRAIN.MOUNTAIN;
                if (playerOnMountain) {
                    if (!isMountain && !state.world.isPassable(hex)) continue;
                } else {
                    if (!isMountain) continue;
                }
                if (state.em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (!state.world.visible.has(key)) continue;
                if (!state.world.hasLOS(state.player, h)) continue;
                targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.AOE_SELF:
            targets.add(hexKey(state.player.q, state.player.r));
            break;
    }
    return targets;
}


// ================================================================
// MOVEMENT & TURN LOGIC
// ================================================================

function selectPlayer() {
    if (!isPlayerTurn()) return;
    selected = true;
    computeReachable();
}

function deselectPlayer() {
    selected = false;
    reachable = null;
    attackable = null;
}


function computeReachable() {
    const reach = engine.reach();
    reachable = reach.reachable;
    attackable = reach.attackable;
}





function checkEndTurn() {
    if (!state.gameOver && state.player.mp <= 0 && phase === 'player') engine.endTurn();
}

function movePlayer(q, r) {
    const cost = reachable.get(hexKey(q, r));
    if (cost === undefined) return;
    playerAct(new MoveAction(actionCtx, q, r, cost));
}

function moveAndAttack(enemyQ, enemyR) {
    playerAct(new MoveAndAttackAction(actionCtx, enemyQ, enemyR));
}





// Dialog buttons set player.mp = 0 to make their action costly (turn ends
// via checkEndTurn); leaving MP alone keeps the action free.
function openPoiDialog(poi) {
    if (poi.type === POI.HAVEN) new HavenDialog(dialogCtx, poi).open();
    else if (poi.type === POI.VILLAGE) new VillageDialog(dialogCtx, poi).open();
    else if (poi.type === POI.HUT) new HutDialog(dialogCtx, poi).open();
    else if (poi.type === POI.RUIN) new RuinDialog(dialogCtx, poi).open();
    else if (poi.type === POI.SCROLL) new ScrollDialog(dialogCtx, poi).open();
}

// New hex-action types branch here.
function hexAction() {
    if (!isPlayerTurn()) return;
    const poi = state.world.poiAt(state.player.q, state.player.r);
    if (poi) { openPoiDialog(poi); return; }
    engine.endTurn();
}

async function runEnemyPhase() {
    await runEnemyAiPhase(enemyAiCtx);
}


function startPlayerTurn() {
    engine.startPlayerTurn();
    turnStartTime = performance.now();
    view.startTurnGains();
    selectPlayer();
    view.render();
}

async function gameLoop() {
    const gen = ++gameGeneration;
    while (!state.gameOver && gameGeneration === gen) {
        changePhase('player');
        startPlayerTurn();
        questViews.showNotice();        // one owed from the turn advance: a lapse, a goal met there

        await engine.waitForEndTurn();

        if (state.gameOver || gameGeneration !== gen) break;

        view.floatTurnGains();
        saves.save(state, sprites);
        changePhase('enemy');
        await runEnemyPhase();
    }
    if (state.gameOver) saves.delete();
}

function animDelay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ================================================================
// SAVE / LOAD
// ================================================================

const saves = new SaveStore(localStorage);

function loadGame() {
    const saved = saves.load(questCtx, mainSheet, guardianSheet);

    // Stop any existing game loop
    state.gameOver = true;
    engine.resolveEndTurn();

    state.replaceWith(saved.gameState);
    selected = false;
    reachable = null;
    attackable = null;
    targeting = null;
    threatOverlay = null;
    questViews.clearNotices();

    sprites = saved.sprites;

    computeMawDistances(state.world);
    engine.refreshVision();
    hud.closeAllPanels();
    document.getElementById('dialog-overlay').classList.add('hidden');
    document.getElementById('endgame-overlay').classList.add('hidden');
    document.getElementById('intro-overlay').classList.add('hidden');
    changePhase('player');

    view.fitCanvas();
    view.centerOn(state.player);
    hud.updateSkillBar();
    gameLoop();
}

// ================================================================
// GAME INIT
// ================================================================

function initGame() {
    if(view.showingWorldMap) view.hideWorldMap();
    // Stop any existing game loop
    state.gameOver = true;
    engine.resolveEndTurn();

    state.replaceWith(new GameState());
    selected = false;
    reachable = null;
    attackable = null;
    targeting = null;
    threatOverlay = null;
    questViews.clearNotices();

    resetEquipment();
    state.world = WorldBuilder.build();

    // Find starting settlement (farthest haven or village from the Maw by movement cost)
    const settlements = state.world.pois.filter(p => p.type === POI.HAVEN || p.type === POI.VILLAGE);
    const mawDists = state.world.mawDistanceMap();
    settlements.sort((a, b) => {
        const da = mawDists?.get(hexKey(a.q, a.r)) ?? -Infinity;
        const db = mawDists?.get(hexKey(b.q, b.r)) ?? -Infinity;
        return db - da;
    });
    // Never start on a hills hex — the rough start is too hard to survive. Take
    // the next-farthest settlement until one sits on non-hills terrain. Covers
    // every hills variant so the rule still holds if start conditions change.
    const START_HILLS = new Set([
        TERRAIN.HILLS, TERRAIN.SPECIAL_HILLS,
        TERRAIN.SHATTERED_HILLS, TERRAIN.DISTRESSED_HILLS,
    ]);
    const startHaven = settlements.find(s => !START_HILLS.has(state.world.getHex(s.q, s.r)?.terrain))
        || settlements[0] || state.world.pois[0];

    // Drop the map scrolls now that the start is known. One scroll per core
    // skill lies near the start (Channel Aether's nearest); STORY_SCROLL_SKILLS
    // story scrolls are scattered anywhere on the map. All must be reachable on
    // foot. The story scrolls are placed empty (poi.skill === null) and the
    // SkillLibrary deals one skill to each.
    state.skillLibrary.placeCoreScrolls(state.world, startHaven.q, startHaven.r);
    const storyScrolls = [];
    for (let i = 0; i < STORY_SCROLL_SKILLS; i++) {
        const scroll = state.world.placeScroll(null, startHaven.q, startHaven.r, () => true);
        if (scroll) storyScrolls.push(scroll);
    }

    state.player = new Player(startHaven.q, startHaven.r);

    // Deal this run's skill groups: optional skills are split into held out,
    // story-scroll and learnable; each Wise Man gets a distinct learnable skill.
    const huts = state.world.pois.filter(p => p.type === POI.HUT);
    state.skillLibrary.deal(storyScrolls, huts, state.player.learnedSkills);
    // A scroll is never blank: should fewer optional skills appear than there
    // are story scrolls (not expected), the unfilled ones are removed.
    for (const scroll of storyScrolls) if (scroll.skill === null) state.world.removePoi(scroll);

    // Every haven and village is dealt its quest offer slots.
    state.quests = new Quests(questCtx);
    state.quests.dealSlots();

    engine.refreshVision();
    computeMawDistances(state.world);
    state.em = new EnemyManager();
    state.em.generateCreatureTypes();
    state.em.spawnInitial(state.world, state.player.q, state.player.r);
    state.em.spawnInitialCreatures(state.world, state.player.q, state.player.r,
        (q, r) => pickSpawnPack(q, r, state.player, state.em),
        state.world.visible);

    sprites.assign([...Object.values(ENEMY_TYPE), ...Object.keys(state.em.creatureDefs)]);

    // Close panels and overlays
    hud.closeAllPanels();
    document.getElementById('dialog-overlay').classList.add('hidden');
    document.getElementById('endgame-overlay').classList.add('hidden');
    document.getElementById('intro-overlay').classList.add('hidden');
    saves.delete();
    changePhase('player');

    // Size the canvas before centering so centerOn has correct dimensions
    view.fitCanvas();
    view.centerOn(state.player);
    hud.updateSkillBar();
    gameLoop();
}



// ================================================================
// HUD & PANELS
// ================================================================

hud.addPanel('char-panel', () => charPanel.update());
hud.addPanel('skills-panel', () => skillsPanel.update());
hud.addPanel('inv-panel', () => inventoryPanel.update());
hud.addPanel('quest-panel', () => questViews.updatePanel());

// ================================================================
// DIALOGS
// ================================================================

function dialogIsOpen() { return !document.getElementById('dialog-overlay').classList.contains('hidden'); }

// Takes the dialog down and hands the turn back to the player. A quest notice
// that was on display has now been read; the next one owed is shown.
function closeDialog() {
    document.getElementById('dialog-overlay').classList.add('hidden');
    changePhase('player');
    questViews.dialogClosed();
}

function showDialog(title, bodyHtml, buttons) {
    changePhase('dialog');
    questViews.dialogOpened();
    const overlay = document.getElementById('dialog-overlay');
    document.getElementById('dialog-box').classList.remove('dialog-wide');
    document.getElementById('dialog-title').textContent = title;
    document.getElementById('dialog-body').innerHTML = bodyHtml;
    const btnContainer = document.getElementById('dialog-buttons');
    btnContainer.classList.remove('vertical');
    btnContainer.innerHTML = '';
    for (const { label, cls, action } of buttons) {
        const btn = document.createElement('button');
        btn.textContent = label;
        if (cls) btn.className = cls;
        btn.addEventListener('click', () => {
            closeDialog();
            if (action) action();
            view.render();
            hud.update();
            checkEndTurn();
        });
        btnContainer.appendChild(btn);
    }
    overlay.classList.remove('hidden');
}

// Same as showDialog, but stacks the buttons vertically (settlement menus).
function showVerticalDialog(title, bodyHtml, buttons) {
    showDialog(title, bodyHtml, buttons);
    document.getElementById('dialog-buttons').classList.add('vertical');
}

function showOnceDialog(key, title, bodyHtml, buttons) {
    if (state.player.seenDialogs.has(key)) return;
    state.player.seenDialogs.add(key);
    showDialog(title, bodyHtml, buttons);
}















// ================================================================
// GAME OVER
// ================================================================

function endGame(won) {
    state.gameOver = true;
    state.gameWon = won;
    engine.resolveEndTurn();
    changePhase('dialog');
    const overlay = document.getElementById('endgame-overlay');
    document.getElementById('endgame-title').textContent = say(won ? 'endgame_victory' : 'endgame_defeat', {});
    document.getElementById('endgame-title').style.color = won ? '#ffc107' : '#f44336';
    const rows = state.victory.breakdown().map(b =>
        `<div style="display:flex;justify-content:space-between;gap:16px"><span>${b.label}: ${b.value}</span><span style="color:#888">${b.points >= 0 ? '+' : ''}${b.points}</span></div>`
    ).join('');
    document.getElementById('endgame-body').innerHTML = `
        <div>${say('endgame_turns', { turn: state.turn })}</div>
        <div>${say('endgame_level', { level: state.player.level })}</div>
        <div style="margin:8px 0;border-top:1px solid #444;padding-top:8px">${rows}</div>
        <div style="margin-top:8px;border-top:1px solid #444;padding-top:8px;font-size:18px;color:#ffc107">${say('endgame_score', { score: state.victory.score() })}</div>
    `;
    overlay.classList.remove('hidden');
}

// ================================================================
// COMBAT LOG
// ================================================================

document.getElementById('log-pin-btn').addEventListener('click', () => hud.toggleLogPin());

// ================================================================
// INPUT HANDLING
// ================================================================

// A left press stays a click candidate until the pointer moves this many pixels;
// moving past it turns the gesture into a camera pan.
const DRAG_THRESHOLD = 4;

canvas.addEventListener('pointerdown', e => {
    sound.init();
    // Right button is cancel-targeting only (see the contextmenu handler). No pan.
    if (e.button !== 0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);

    // Arm a click-or-pan. The click action is deferred to mouseup and only fires
    // if the press stayed put; a drag past the threshold pans instead.
    dragCandidate = true;
    panning = false;
    panStartX = e.clientX; panStartY = e.clientY;
    panOrigX = view.panX; panOrigY = view.panY;
    e.preventDefault();
});

// The stationary-click action. Reached from mouseup only when the press didn't become a pan.
function handleClick(e) {
    if (view.showingWorldMap) {
        view.hideWorldMap();
        return;
    }

    if (!state.gameOver && phase === 'player') {
        // Dismiss threat overlay on click
        if (threatOverlay) {
            threatOverlay = null;
            view.render();
            return;
        }

        const hex = view.screenToHex(e.clientX, e.clientY);
        const key = hexKey(hex.q, hex.r);

        // Targeting mode
        if (targeting) {
            if (targeting.validHexes.has(key)) {
                if (targeting.skill === '__ranged__') {
                    rangedAttack(hex.q, hex.r);
                    targeting = null;
                } else if (targeting.skill === '__melee__') {
                    moveAndAttack(hex.q, hex.r);
                    targeting = null;
                } else {
                    executeSkill(targeting.skill, hex.q, hex.r);
                }
            } else {
                targeting = null;
            }
            view.render();
            hud.updateSkillBar();
            skillsPanel.update();
            checkEndTurn();
            return;
        }

        if (selected) {
            if (hex.q === state.player.q && hex.r === state.player.r) {
                deselectPlayer();
            } else if (attackable && attackable.has(key)) {
                const wep = state.player.weapon();
                if (weaponIsRanged(wep)) rangedAttack(hex.q, hex.r);
                else moveAndAttack(hex.q, hex.r);
            } else if (reachable && reachable.has(key)) {
                movePlayer(hex.q, hex.r);
            } else {
                deselectPlayer();
            }
        } else {
            if (hex.q === state.player.q && hex.r === state.player.r) {
                selectPlayer();
            }
        }
        view.render();
        hud.updateSkillBar();
        checkEndTurn();
    }
}

canvas.addEventListener('pointermove', e => {
    if (!e.isPrimary) return;
    if (dragCandidate && !panning) {
        const dx = e.clientX - panStartX;
        const dy = e.clientY - panStartY;
        if (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD) panning = true;
    }
    if (panning) {
        hoveredHex=null;
        view.panTo(panOrigX + (e.clientX - panStartX), panOrigY + (e.clientY - panStartY));
        view.requestCameraFrame();
        return;
    }
    const hex = view.screenToHex(e.clientX, e.clientY);
    if (hex.q !== hoveredHex?.q || hex.r !== hoveredHex?.r) {
        hoveredHex = hex;
        hud.updateContextBar();
        view.preview();
    }
});
canvas.addEventListener('pointerleave',()=>{
    hoveredHex=null;
    view.preview();
});

// On window, not the canvas: a drag released off-canvas must still end.
canvas.addEventListener('pointercancel', () => { dragCandidate = panning = false; });
window.addEventListener('pointerup', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    if (!dragCandidate) return;    // press didn't start on the map (e.g. a HUD button)
    const wasPan = panning;
    dragCandidate = false;
    panning = false;
    if (!wasPan) handleClick(e);
});
canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (targeting) { targeting = null; view.render(); hud.updateSkillBar(); }
});

document.getElementById('end-turn').addEventListener('click', hexAction);

document.getElementById('new-game').addEventListener('click', () => {
    if (confirm(say('confirm_new_game', {}))) initGame();
});

document.getElementById('endgame-newgame').addEventListener('click', initGame);

document.getElementById('btn-char').addEventListener('click', () => hud.showPanel('char-panel'));
document.getElementById('btn-skills').addEventListener('click', () => hud.showPanel('skills-panel'));
document.getElementById('btn-inv').addEventListener('click', () => hud.showPanel('inv-panel'));
document.getElementById('btn-quest').addEventListener('click', () => hud.showPanel('quest-panel'));
document.getElementById('btn-map').addEventListener('click', () => view.toggleWorldMap());
document.getElementById('btn-collapse').addEventListener('click', () => hud.toggleCollapse());

// Skill bar clicks
document.querySelectorAll('.skill-slot[data-slot]').forEach(slot => {
    slot.addEventListener('click', () => activateSkillSlot(parseInt(slot.dataset.slot)));
});
document.getElementById('ranged-slot').addEventListener('click', () => {
    if (phase === 'player') activateRangedWeapon();
});

window.addEventListener('keydown', e => {
    if (!state.player || document.querySelector('#manual').open) return;
    if (phase === 'dialog') return;
    if (state.gameOver) return;

    // Dismiss world map
    if (view.showingWorldMap && (e.key === 'm' || e.key === 'M' || e.key === 'Escape')) {
        e.preventDefault();
        view.hideWorldMap();
        return;
    }
    if (view.showingWorldMap) return;

    // Dismiss threat overlay
    if (threatOverlay && (e.key === ' ' || e.key === 'Escape')) {
        e.preventDefault();
        threatOverlay = null;
        view.render();
        return;
    }

    if (e.key === 'm' || e.key === 'M') {
        view.toggleWorldMap();
        return;
    }

    if (e.key === ' ' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        hexAction();
    } else if (e.key === 'Escape') {
        if (targeting) { targeting = null; view.render(); hud.updateSkillBar(); }
        else { deselectPlayer(); hud.closeAllPanels(); view.render(); }
    } else if (e.key === 'c' || e.key === 'C') {
        hud.showPanel('char-panel');
    } else if (e.key === 's' || e.key === 'S') {
        hud.showPanel('skills-panel');
    } else if (e.key === 'i' || e.key === 'I') {
        hud.showPanel('inv-panel');
    } else if (e.key === 'j' || e.key === 'J') {
        hud.showPanel('quest-panel');
    } else if (e.key >= '1' && e.key <= String(SKILL_SLOTS)) {
        activateSkillSlot(parseInt(e.key) - 1);
    } else if (e.key === 'r' || e.key === 'R') {
        if (phase !== 'player') return;
        activateRangedWeapon();
    } else if (e.key === 'a' || e.key === 'A') {
        if (phase !== 'player') return;
        activateMeleeAttack();
    }
});


function activateMeleeAttack() {
    computeReachable();
    const validHexes = engine.meleeAttackable(reachable);
    if (validHexes.size === 0) return;
    selected = false;
    attackable = null;
    targeting = { skill: '__melee__', validHexes };
    view.render();
    hud.updateSkillBar();
}

function activateRangedWeapon() {
    const wep = state.player.weapon();
    if (!weaponIsRanged(wep)) { hud.log(say('log_no_ranged_weapon', {}), 'log-info'); return; }
    const cost = weaponShotAetherCost(wep) > 0 ? 1 : 0;
    if (state.player.aether < cost) { hud.log(say('log_not_enough_aether', {}), 'log-info'); return; }
    const playerPoi = state.world.poiAt(state.player.q, state.player.r);
    const validHexes = engine.visibleRangedTargets(state.player.weaponRange(engine.playerTerrain(), playerPoi ? playerPoi.type : null));
    if (validHexes.size === 0) { hud.log(say('log_no_targets_in_range', {}), 'log-info'); return; }
    targeting = { skill: '__ranged__', validHexes };
    deselectPlayer();
    view.render();
    hud.updateSkillBar();
}

function activateSkill(skillId) {
    if (!isPlayerTurn()) return;
    const skill = SKILLS[skillId];
    if (!skill) return;
    if (state.player.aether < effectiveAetherCost(state.player, skill)) { hud.log(say('log_not_enough_aether', {}), 'log-info'); return; }
    const usageBlock = checkSkillUsage(skill);
    if (usageBlock) { hud.log(usageBlock, 'log-info'); return; }
    if (skillId === 'return') {
        showDialog(say('title_return', {}),
            say('return_confirm', {}),
            [{ label: say('btn_cancel', {}), action: () => {} },
             { label: say('btn_return', {}), cls: 'btn-primary', action: () => endGame(true) }]);
        return;
    }

    if (skill.target === SKILL_TARGET.SELF || skill.target === SKILL_TARGET.AOE_SELF) {
        executeSkill(skillId, state.player.q, state.player.r);
        // Sprint grants extra MP — open the move/attack display so the player
        // can immediately spend it, same as clicking the player counter.
        if (skillId === 'sprint') selectPlayer();
        else if (selected) computeReachable();
        view.render();
        hud.updateSkillBar();
        skillsPanel.update();
        checkEndTurn();
        return;
    }

    // Enter targeting mode. Melee skills need `reachable` populated so
    // getSkillTargets can find move-and-attack candidates and executeSkill
    // can move the player adjacent.
    if (isMeleeSkill(skill)) computeReachable();
    const validHexes = getSkillTargets(skillId);
    if (validHexes.size === 0) { hud.log(say('log_no_valid_targets', {}), 'log-info'); return; }
    targeting = { skill: skillId, validHexes };
    if (isMeleeSkill(skill)) selected = false; // hide selection box; keep reachable for the move step
    else deselectPlayer();
    view.render();
    hud.updateSkillBar();
}

function activateSkillSlot(slotIdx) {
    const skillId = state.player.skills[slotIdx];
    if (!skillId) return;
    activateSkill(skillId);
}

// ---- Start ----
function showIntro() {
    const overlay = document.getElementById('intro-overlay');
    const continueBtn = document.getElementById('intro-continue');
    const current = saves.isCurrent();
    continueBtn.disabled = !current;
    continueBtn.textContent = say(saves.exists() && !current ? 'btn_new_version' : 'btn_continue', {});
    overlay.classList.remove('hidden');
}

document.getElementById('intro-new').addEventListener('click', () => {
    document.getElementById('intro-overlay').classList.add('hidden');
    initGame();
});
document.getElementById('intro-continue').addEventListener('click', () => {
    if (saves.isCurrent()) loadGame();
});

showIntro();
