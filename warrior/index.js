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


// ---- Sprite sheets ----

const SELL_PRICE_RATIO = 0.4;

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

const STAT_POINTS_PER_LEVEL = 3;
const MAX_STUN_CHANCE = 90;
const STUN_DIVISOR_PRIMARY = 40;
const STUN_DIVISOR_OTHER = 60;

// ---- XP curve: 50 * level^1.8 rounded to nearest 10 ----
function xpForLevel(level) {
    return Math.round(50 * Math.pow(level, 1.8) / 10) * 10;
}

const POI_DEFENSE_BONUS = {
    [POI.HAVEN]: 3,
    [POI.VILLAGE]: 2,
    [POI.GARRISON]: 3
};

const POI_SYMBOLS = {
    [POI.HAVEN]: '\u{1F3F0}', // 🏰 castle
    [POI.VILLAGE]: '\u{1F3E1}', // 🏡 house with garden
    [POI.RUIN]: '\u26EB',    // ⛫ castle ruins
    [POI.BREACH]: '\u058D',  // ֍ swirl
    [POI.MAW]: '\u2738',     // ✸ pulsing star
    [POI.HUT]: '\u2302',     // ⌂ house
    [POI.SCROLL]: '\u{1F4DC}', // 📜 scroll
    [POI.GARRISON_BUILD]: '\u{1F6A7}', // 🚧 construction sign
    [POI.GARRISON]: '\u265C'  // ♜ black rook
};

const POI_COLORS = {
    [POI.HAVEN]: '#4fc3f7',
    [POI.VILLAGE]: '#ffb74d',
    [POI.RUIN]: '#b0bec5',
    [POI.BREACH]: '#e040fb',
    [POI.MAW]: '#ff1744',
    [POI.HUT]: '#b0bec5',
    [POI.SCROLL]: '#d8c690',
    [POI.GARRISON_BUILD]: '#ffb74d',
    [POI.GARRISON]: '#fff'
};

// Player
const LEVEL_CAP = 10;
const SKILL_SAFE_RADIUS = 2;         // non-combat skills need no enemy this close
const SKILL_SEEK_OFFERS = 3;
const ENGAGED_MP_DIVISOR = 2;
const NEAR_DEATH_FRACTION = 0.10;
const SETTLEMENT_MOVE_COST = 1;

// Huts, villages, shops, loot
const HUT_GIFT_CHANCE = 0.02;
const HUT_REST_HP_FRACTION = 0.25;
const HUT_REST_AE_FRACTION = 0.5;
const VILLAGE_REST_FRACTION = 0.5;
const VILLAGE_CROP_CHANCE = 0.25;
const CROP_GOLD = [1, 3];
const CROP_HEAL_DIVISOR = 10;        // eating a crop heals maxHP / this
const SHOP_NEW_ITEM_CHANCE = 0.03;
const KILL_GOLD = [1, 5];
const OPPORTUNIST_CHANCE = 0.25;
const CHAOS_DROP_MUNDANE = [0, 3];
const CHAOS_DROP_MAGIC_CHANCE = 0.10;
const RUIN_LOOT_GOLD = [5, 20];
const BREACH_LOOT_GOLD = [50, 100];
const GEM_DROP_RADIUS = 5;
const GEM_SP_SPAN = 100;             // SP owned at which skill gems stop dropping

// Ruins
const RUIN_CLEAR_RADIUS = 2;
const RUIN_MIGHT_PER_LEVEL = 10;
const RUIN_RESTIR_CHANCE = 0.10;

// Restore, sealing, corruption
const MAW_SCROLL_RADIUS = 3;
const CORRUPT_DEFENSE = 2;
const CORRUPT_ATTACK = 3;

const SPRITE_COLS = 5;
const SPRITE_ROWS = 20;
const mainSheet = new SpriteSheet('sprites.png', 48, 51);
// Guardian sheet: 5 cols × 2 rows, row 0 = breach guardians, row 1 = Unraveler
const GSPRITE_COLS = 5;
const guardianSheet = new SpriteSheet('sprites_guardians.png', 1024 / 5, 412 / 2);
// Shape-shifters wear a random face from their row of the guardian sheet. A
// face lasts until that shifter next acts (enemyAiCtx.enemyActing drops it).
const SHIFTER_ROW = { [ENEMY_TYPE.BREACH_GUARDIAN]: 0, [ENEMY_TYPE.UNRAVELER]: 1 };
const shifterFaces = new WeakMap();   // enemy -> column on the guardian sheet
let playerSprite = null;    // { col, row }
let enemySprites = {};      // { [enemyType]: { col, row } }

// HUD skill hotbar size (keys 1-N). Must match the .skill-slot count in index.html.
const SKILL_SLOTS = 5;

// Assign sprites: player gets row 0 or 1, enemies get shuffled from rows 2-20
function assignSprites() {
    playerSprite = { col: Rando.int(0, SPRITE_COLS - 1), row: Rando.int(0, 1) };
    const enemyRows = [];
    for (let r = 2; r < SPRITE_ROWS; r++) enemyRows.push(r);
    Rando.shuffle(enemyRows);
    const allTypes = [...Object.values(ENEMY_TYPE), ...Object.keys(em.creatureDefs)];
    enemySprites = {};
    for (let i = 0; i < allTypes.length; i++) {
        enemySprites[allTypes[i]] = { col: Rando.int(0, SPRITE_COLS - 1), row: enemyRows[i % enemyRows.length] };
    }
}

// ---- Display constants ----
const COUNTER_SIZE = 28;
const TERRAIN_COLORS = {
    [TERRAIN.WATER]: '#2a6faa',
    [TERRAIN.PLAINS]: '#7db344',
    [TERRAIN.HILLS]: '#c4a44a',
    [TERRAIN.MOUNTAIN]: '#7a7a7a',
    [TERRAIN.FOREST]: '#2d6e2d',
    [TERRAIN.QUARRY]: '#9e8c6c',
    // Prize hexes — noticeably lighter tints of plains / forest / hills.
    [TERRAIN.SPECIAL_PLAINS]: '#95d23f',
    [TERRAIN.SPECIAL_FOREST]: '#58aa3e',
    [TERRAIN.SPECIAL_HILLS]: '#dec474',
    [TERRAIN.SHATTERED_PLAINS]: '#5a3020',
    [TERRAIN.SHATTERED_HILLS]: '#6e3e1e',
    [TERRAIN.SHATTERED_FOREST]: '#321a12',
    [TERRAIN.SHATTERED_QUARRY]: '#4e2c24',
    [TERRAIN.DISTRESSED_PLAINS]: '#8a9a6a',
    [TERRAIN.DISTRESSED_HILLS]: '#9a8a5a',
    [TERRAIN.DISTRESSED_FOREST]: '#5a7a3a',
    [TERRAIN.DISTRESSED_QUARRY]: '#7a7a6a',
    [TERRAIN.RUINS]: '#c8c8c8',
    [TERRAIN.BREACH]: '#3a1040',
    [TERRAIN.MAW]: '#400810',
};
const PLAYER_COLOR = '#daa520';

// A "special" hex hides its reward — gold, a skill gem, a magic item, or a
// story scroll — behind a single sparkle, so you can't tell what you're getting
// until you step on it.
// (SPECIAL_TERRAINS is defined in world.js.)
const PRIZE_GLYPH = '✨'; // ✨
function specialPrizeHex(hex) {
    return SPECIAL_TERRAINS.has(hex.terrain)
        && (hex.goldDeposit > 0 || hex.skillGem || hex.magicItem || hex.poi === POI.SCROLL);
}

// ---- Game state ----
let world = null;           // GameWorld instance
let player = null;          // { q, r, stats, hp, aether, xp, level, gold, equipment, skills, inventory, statPoints, ... }
let em = null;              // EnemyManager instance
let selected = false;
let reachable = null;       // Map<string, cost>
let attackable = null;      // Set<string> — enemy hexes within melee reach
let turn = 1;
let phase = 'player';       // 'player' | 'enemy' | 'animating' | 'dialog'
function changePhase(p) { phase = p; refreshOpenPanels(); }
let gameOver = false;
function isPlayerTurn() { return phase === 'player' && !gameOver; }
let gameWon = false;
let victory = new Victory();
const sound = new Sound();
let endTurnResolve = null;  // promise resolver for game loop
let gameGeneration = 0;     // incremented on new game to stop old loops
let targeting = null;       // { skill, validHexes: Set } or null
let hoveredHex = null;
let threatOverlay = null;   // Map<string, number> or null — threat heatmap for Ground Weeps
let showingWorldMap = false;
let combatAlerted = false;  // set when player attacks; nearby enemies ignore forest stealth
let skillLibrary = new SkillLibrary();  // authority for skill discovery/partition this run
let quests = null;          // Quests instance: renown, offer slots, the active quest
const questNotices = [];        // owed reward and lapse dialogs, { title, body }, oldest first; not saved
let shownQuestNotice = null;    // the owed notice on display in the dialog, if any (always the oldest)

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
    if (world && !world.poiAt(player.q, player.r)) {
        turnTimesNonPoi.push(elapsed);
        if (turnTimesNonPoi.length > TURN_METRICS_CAP) turnTimesNonPoi.shift();
    }
}

function turnTimeStats(arr) {
    if (arr.length === 0) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    const pct = p => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    return {
        n: sorted.length,
        avg: sum / sorted.length,
        p10: pct(0.10), p25: pct(0.25), p50: pct(0.50),
        p75: pct(0.75), p90: pct(0.90),
    };
}

// Dependency bundle for action classes (actions.js). Live game state is exposed
// via getters so that loadGame()/initGame() reassignments of player/world/em/
// victory don't strand stale references inside the actions.
const actionCtx = {
    get player() { return player; },
    get world() { return world; },
    get em() { return em; },
    get victory() { return victory; },
    get sound() { return sound; },
    get reachable() { return reachable; },
    // combat callbacks
    dealDamageToEnemy: (...a) => dealDamageToEnemy(...a),
    rollPlayerStun: (...a) => rollPlayerStun(...a),
    dealDamageToPlayer: (...a) => dealDamageToPlayer(...a),
    killEnemy: (...a) => killEnemy(...a),
    gainXP: (...a) => gainXP(...a),
    enemyDefense: (...a) => enemyDefense(...a),
    enemyMeleeAttack: (...a) => enemyMeleeAttack(...a),
    // orchestration
    logCombat: (...a) => logCombat(...a),
    refreshVision: () => refreshVision(),
    checkHexEntry: () => checkHexEntry(),
    centerOn: (h) => centerOn(h),
    closeBreach: (p) => closeBreach(p),
    endGame: (won) => endGame(won),
    offerSettlementReward: (h) => offerSettlementReward(h),
    showDialog: (...a) => showDialog(...a),
    showOnceDialog: (...a) => showOnceDialog(...a),
    showSkillChoiceDialog: () => showSkillChoiceDialog(),
    showLevelUpDialog: (spGained) => showLevelUpDialog(spGained),
    invokeSanctuary: () => invokeSanctuary(),
    showTrainDialog: () => showTrainDialog(),
    // selection / movement
    deselectPlayer: () => deselectPlayer(),
    refreshSelectionAfterAction: () => refreshSelectionAfterAction(),
    playerMoveCost: (h) => playerMoveCost(h),
    playerTerrain: () => playerTerrain(),
    // module-state setters
    setCombatAlerted: (v) => { combatAlerted = v; },
    setThreatOverlay: (v) => { threatOverlay = v; },
};

// ---- Quest context: what quests.js sees of the game ----
const questCtx = {
    get world() { return world; },
    get em() { return em; },
    get player() { return player; },
    get victory() { return victory; },
    get turn() { return turn; },
    // hexKey -> the warrior's movement cost over the best walking route from `from`, enemies ignored; no entry where there is none.
    pathCosts: (from) => bfsHexes(from, world.hexes, playerMoveCost, Infinity),
};

// ---- Enemy AI context: see enemy_ai.js header for the contract ----
const enemyAiCtx = {
    get player() { return player; },
    get world() { return world; },
    get em() { return em; },
    get victory() { return victory; },
    get sound() { return sound; },
    // predicates
    combatAlerted: () => combatAlerted,
    isGameOver: () => gameOver,
    playerInForest: () => playerInForest(),
    playerTerrain: () => playerTerrain(),
    // combat math (still owned by index.js)
    enemyMeleeAttack: (e, d) => enemyMeleeAttack(e, d),
    enemyRangedAttack: (e, d) => enemyRangedAttack(e, d),
    enemyDefense: (e, d) => enemyDefense(e, d),
    enemyEffectiveMaxHp: (e) => enemyEffectiveMaxHp(e),
    enemyOnCorruptedTerrain: (e, d) => enemyOnCorruptedTerrain(e, d),
    // side-effects
    dealDamageToPlayer: (...a) => dealDamageToPlayer(...a),
    killEnemy: (...a) => killEnemy(...a),
    gainXP: (...a) => gainXP(...a),
    logCombat: (...a) => logCombat(...a),
    render: () => render(),
    animDelay: (ms) => animDelay(ms),
    onScreen: (q, r) => {
        const { x, y } = hexToScreen(q, r);
        return x >= -HEX_SIZE * 2 && x <= canvas.width + HEX_SIZE * 2 &&
               y >= -HEX_SIZE * 2 && y <= canvas.height + HEX_SIZE * 2;
    },
    enemyActing: (e) => shifterFaces.delete(e),
    // round bookkeeping
    tickGarrisons: () => tickGarrisons(),
    advanceTurn: () => advanceTurn(),
};

// ---- View state ----
let panX = 0, panY = 0;
let panning = false, dragCandidate = false, panStartX = 0, panStartY = 0, panOrigX = 0, panOrigY = 0;

// ---- Canvas ----
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; render(); }
window.addEventListener('resize', resize);

// ---- Coordinate helpers ----
function hexToScreen(q, r) { const p = hexToPixel(q, r); return { x: p.x + panX, y: p.y + panY }; }
function screenToHex(sx, sy) { return pixelToHex(sx - panX, sy - panY); }

function playerTerrain() { return world.getHex(player.q, player.r)?.terrain; }
function playerInForest() { const t = playerTerrain(); return t === TERRAIN.FOREST || t === TERRAIN.DISTRESSED_FOREST; }
function playerPoiDefense() { const poi = world.poiAt(player.q, player.r); return poi ? (POI_DEFENSE_BONUS[poi.type] || 0) : 0; }
function playerDefense() { return player.defense(playerTerrain()) + playerPoiDefense(); }

// ---- Drawing helpers ----
function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}

function contrastText(hexColor) {
    const r = parseInt(hexColor.slice(1, 3), 16) / 255;
    const g = parseInt(hexColor.slice(3, 5), 16) / 255;
    const b = parseInt(hexColor.slice(5, 7), 16) / 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) > 0.4 ? '#000' : '#fff';
}

function drawStunOverlay(cx, cy) {
    ctx.fillStyle = 'rgba(180, 180, 180, 0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, COUNTER_SIZE / 4, 0, Math.PI * 2);
    ctx.fill();
}

// Ranged-threat badge: an amber disc with a dark arrow in the token's top-right
// corner, clear of the sprite (centered) and the stats (bottom row).
const RANGED_MARKER_FILL = '#ffb300';

function drawRangedMarker(cx, cy) {
    const r = 5.5;
    const bx = cx + COUNTER_SIZE / 2 - 1, by = cy - COUNTER_SIZE / 2 + 1;
    ctx.fillStyle = RANGED_MARKER_FILL;
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Arrow: shaft lower-left to upper-right, head at the upper right
    const a = r * 0.55;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(bx - a, by + a); ctx.lineTo(bx + a, by - a);
    ctx.moveTo(bx + a, by - a); ctx.lineTo(bx + a - 3, by - a);
    ctx.moveTo(bx + a, by - a); ctx.lineTo(bx + a, by - a + 3);
    ctx.stroke();
}

const ATTACK_ICON_STROKE = 'rgba(200, 200, 200, 0.9)';

function drawCrosshair(cx, cy) {
    const r = HEX_SIZE * 0.35, arm = HEX_SIZE * 0.55;
    ctx.strokeStyle = ATTACK_ICON_STROKE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.moveTo(cx - arm, cy); ctx.lineTo(cx + arm, cy);
    ctx.moveTo(cx, cy - arm); ctx.lineTo(cx, cy + arm);
    ctx.stroke();
}

function drawSword(cx, cy) {
    const h = HEX_SIZE * 0.95;
    const top = cy - h * 0.5;
    const shoulderY = top + HEX_SIZE * 0.16;
    const crossY = cy + h * 0.18;
    const gripBot = cy + h * 0.45;
    const bladeW = HEX_SIZE * 0.13;
    const gripW = HEX_SIZE * 0.11;
    const crossW = HEX_SIZE * 0.5;
    ctx.strokeStyle = ATTACK_ICON_STROKE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    // Blade: pointy tip + parallel sides to crossguard
    ctx.moveTo(cx, top);
    ctx.lineTo(cx - bladeW / 2, shoulderY);
    ctx.lineTo(cx - bladeW / 2, crossY);
    ctx.moveTo(cx, top);
    ctx.lineTo(cx + bladeW / 2, shoulderY);
    ctx.lineTo(cx + bladeW / 2, crossY);
    // Crossguard
    ctx.moveTo(cx - crossW / 2, crossY);
    ctx.lineTo(cx + crossW / 2, crossY);
    // Grip: open at the crossguard, closed at the bottom
    ctx.moveTo(cx - gripW / 2, crossY);
    ctx.lineTo(cx - gripW / 2, gripBot);
    ctx.lineTo(cx + gripW / 2, gripBot);
    ctx.lineTo(cx + gripW / 2, crossY);
    ctx.stroke();
}

function drawStarBurst(cx, cy) {
    // 7-pointed star traced out-in-out-in around the perimeter (no crossing lines).
    const outer = HEX_SIZE * 0.45, inner = HEX_SIZE * 0.2, N = 7;
    ctx.strokeStyle = ATTACK_ICON_STROKE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < N * 2; i++) {
        const a = (i * Math.PI / N) - Math.PI / 2;
        const rad = i % 2 === 0 ? outer : inner;
        const x = cx + rad * Math.cos(a), y = cy + rad * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
}

// --- Damage "bang" impact stars ------------------------------------------
// One filled spiky star pops over a counter each time it takes damage, lasting
// the length of the hit sfx. Position, rotation, and point count are slightly
// randomized per hit; color is randomly red or yellow.
const HIT_FLASH_MS = 100;            // matches the hit sfx (sound.js NOTE_DUR)
const HIT_BANG_COLORS = ['#ff3b30', '#ffd60a'];
let hitFlashes = [];

// --- Motion: token slides and floating damage numbers (see fx.js) ---------
const fx = new Fx();
const SLIDE_MAX_JUMP = HEX_SIZE * 12;   // further than this (teleports, Return) just appears
const FLOAT_RISE = HEX_SIZE * 0.9;
const FLOAT_COLOR_ENEMY = '#fff3c4';
const FLOAT_COLOR_PLAYER = '#ff6b5e';
let animFrame = 0;

// Screen position to draw a token at: its hex, or mid-glide toward it.
function tokenScreenPos(entity) {
    const p = fx.tokenPos(entity, hexToPixel(entity.q, entity.r), SLIDE_MAX_JUMP);
    return { x: p.x + panX, y: p.y + panY };
}

function spawnFloat(q, r, text, color) {
    fx.floatText(q, r, text, color, Rando.float(-COUNTER_SIZE * 0.3, COUNTER_SIZE * 0.3), performance.now());
}

function spawnDamageFloat(q, r, amount, color) {
    spawnFloat(q, r, '-' + amount, color);
}

// HP and aether are restored in many places, so gains are noticed here instead:
// any rise in a token's stat since the previous frame floats a "+N" in that
// stat's colour. Called for each token as it is drawn; one that wasn't drawn
// last frame (out of sight, new game, load) is only noted, so nothing floats
// for a gain nobody watched. During the player's turn the player's own rises
// are added to turnGains instead and float once, as a turn total, when the
// turn ends (floatTurnGains).
const GAIN_FLOATS = {
    hp:     { color: '#8fe07a', seen: new WeakMap() },   // entity -> { value, frame }
    aether: { color: '#6fb8ff', seen: new WeakMap() },
};
const turnGains = { hp: 0, aether: 0 };
let totallingTurnGains = false;   // true from startPlayerTurn until floatTurnGains
// The rise in an entity's stat since it was noted at sinceFrame (0 when it
// wasn't noted then, or didn't rise); notes the current value at fx.frame.
function sampleGain(entity, stat, sinceFrame) {
    const { seen } = GAIN_FLOATS[stat];
    const last = seen.get(entity);
    seen.set(entity, { value: entity[stat], frame: fx.frame });
    if (!last || last.frame !== sinceFrame || entity[stat] <= last.value) return 0;
    return entity[stat] - last.value;
}
function floatGain(entity, stat) {
    const rise = sampleGain(entity, stat, fx.frame - 1);
    if (rise === 0) return;
    if (entity === player && totallingTurnGains) turnGains[stat] += rise;
    else spawnFloat(entity.q, entity.r, '+' + rise, GAIN_FLOATS[stat].color);
}
function resetTurnGains() {
    for (const stat in turnGains) turnGains[stat] = 0;
}
// Picks up any gain since the last drawn frame first (an action can end the
// turn before a frame shows its gain), then floats each stat's total.
function floatTurnGains() {
    totallingTurnGains = false;
    for (const stat in turnGains) {
        turnGains[stat] += sampleGain(player, stat, fx.frame);
        if (turnGains[stat] > 0) spawnFloat(player.q, player.r, '+' + turnGains[stat], GAIN_FLOATS[stat].color);
    }
    resetTurnGains();
    kickAnim();
}

function drawFloats() {
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = '#000';
    for (const f of fx.liveFloats()) {
        const { x, y } = hexToScreen(f.q, f.r);
        const fy = y - COUNTER_SIZE / 2 - FLOAT_RISE * f.t;
        ctx.globalAlpha = 1 - f.t * f.t;
        ctx.strokeText(f.text, x + f.dx, fy);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, x + f.dx, fy);
    }
    ctx.globalAlpha = 1;
}

// Keep redrawing the map (not the HUD or panels) while anything is in motion.
function kickAnim() {
    if (animFrame || !fx.busy) return;
    animFrame = requestAnimationFrame(() => {
        animFrame = 0;
        if (!showingWorldMap) drawScene();
    });
}

function drawHitBang(cx, cy, color, rot, points) {
    const outer = HEX_SIZE * 0.5, inner = HEX_SIZE * 0.2, N = points;
    ctx.beginPath();
    for (let i = 0; i < N * 2; i++) {
        const a = rot + (i * Math.PI / N);
        const rad = i % 2 === 0 ? outer : inner;
        const x = cx + rad * Math.cos(a), y = cy + rad * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function spawnHitFlash(q, r) {
    hitFlashes.push({
        q, r,
        expiry: performance.now() + HIT_FLASH_MS,
        dx: Rando.float(-COUNTER_SIZE * 0.18, COUNTER_SIZE * 0.18),
        dy: Rando.float(-COUNTER_SIZE * 0.18, COUNTER_SIZE * 0.18),
        rot: Rando.float(0, Math.PI * 2),
        points: Rando.int(6, 8),
        color: Rando.choice(HIT_BANG_COLORS),
    });
    render();                        // show it now...
    setTimeout(render, HIT_FLASH_MS + 16);  // ...and clear it after it expires
}

function drawHitFlashes() {
    if (!hitFlashes.length) return;
    const now = performance.now();
    hitFlashes = hitFlashes.filter(f => f.expiry > now);
    for (const f of hitFlashes) {
        const { x, y } = hexToScreen(f.q, f.r);
        drawHitBang(x + f.dx, y + f.dy, f.color, f.rot, f.points);
    }
}

function attackIconForTargeting(t) {
    if (t.skill === '__ranged__') return drawCrosshair;
    if (t.skill === '__melee__') return drawSword;
    const skill = SKILLS[t.skill];
    if (!skill) return null;
    if (skill.target === SKILL_TARGET.MELEE) return drawSword;
    if (skill.target === SKILL_TARGET.RANGED) return drawCrosshair;
    if (skill.target === SKILL_TARGET.RANGED_AOE) return drawStarBurst;
    return null;
}

function drawIconOnHexes(iconFn, hexKeys) {
    for (const key of hexKeys) {
        const { q, r } = parseHexKey(key);
        const { x, y } = hexToScreen(q, r);
        iconFn(x, y);
    }
}

function drawAttackIcons() {
    if (targeting) {
        const iconFn = attackIconForTargeting(targeting);
        if (iconFn) drawIconOnHexes(iconFn, targeting.validHexes);
        return;
    }
    if (selected && attackable) {
        const wep = player.weapon();
        const iconFn = weaponIsRanged(wep) ? drawCrosshair : drawSword;
        drawIconOnHexes(iconFn, attackable);
    }
}

// stats: { atk, def, mov } — all required for player/enemy counters
// hpPct: 0..1 — draws HP bar when < 1; pass 1 to skip bar
// labelColor: explicit text color; pass null to auto-contrast
function drawCounter(cx, cy, color, label, hpPct, labelColor, stats, sprite, spriteTint) {
    const s = COUNTER_SIZE;
    const x = cx - s / 2, y = cy - s / 2;
    const r = 4;
    const textColor = labelColor || contrastText(color);
    // Shadow
    ctx.strokeStyle = '#888'; ctx.lineWidth = 1;
    for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(x + r + i, y + s + 1 + i);
        ctx.arcTo(x + s + 1 + i, y + s + 1 + i, x + s + 1 + i, y + s - r + 1 + i, r);
        ctx.lineTo(x + s + 1 + i, y + r + i);
        ctx.stroke();
    }
    // Body
    roundRect(ctx, x, y, s, s, r);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke();
    // Sprite or label
    const sheet = sprite && (sprite.sheet || mainSheet);
    const spriteDrawn = sprite && sheet.isReady();
    if (spriteDrawn) {
        const ds = 16, dx = cx - ds / 2, dy = cy - ds / 2 - 2;
        sheet.draw(ctx, sprite.col, sprite.row, dx, dy, ds, ds, spriteTint);
    }
    if (!spriteDrawn) {
        ctx.fillStyle = textColor;
        ctx.font = 'bold ' + Math.floor(s * 0.55) + 'px monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, cy - 2);
    }
    // Stats: atk-def bottom-left, movement bottom-right
    if (stats) {
        ctx.font = Math.floor(s * 0.28) + 'px monospace';
        ctx.fillStyle = textColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(stats.atk + '-' + stats.def, x + 1, y + s - 1);
        ctx.textAlign = 'right';
        ctx.fillText(stats.mov, x + s - 1, y + s - 1);
    }
    // HP bar under counter
    if (hpPct < 1) {
        const bw = s, bh = 3, bx = cx - bw / 2, by = cy + s / 2 + 3;
        ctx.fillStyle = '#333'; ctx.fillRect(bx, by, bw, bh);
        const g = Math.round(hpPct * 255);
        const rd = Math.round((1 - hpPct) * 255);
        ctx.fillStyle = `rgb(${rd},${g},0)`;
        ctx.fillRect(bx, by, bw * hpPct, bh);
    }
}


// ================================================================
// FOG OF WAR
// ================================================================

function refreshVision() {
    const hasCompass = !!player.equipped('reveal_maw');
    const unraveler = em && em.enemies.find(e => e.type === ENEMY_TYPE.UNRAVELER);
    // Compass reveals the Maw plus every chaos unit and its adjacent hexes
    world.updateVision(player.q, player.r, player.vision(), hasCompass);
    if (hasCompass && em) {
        for (const enemy of em.enemies) {
            if (!em.getDef(enemy.type)?.chaosSpawned) continue;
            for (const h of hexesInRange(enemy.q, enemy.r, 1)) {
                const key = hexKey(h.q, h.r);
                if (world.hexes.has(key)) { world.revealed.add(key); world.visible.add(key); }
            }
        }
    }
    // First-sight intro for the Unraveler
    if (unraveler && world.visible.has(hexKey(unraveler.q, unraveler.r))) {
        showOnceDialog('unravelerSighted', say('title_unraveler', {}),
            say('unraveler_sighted', {}),
            [{ label: say('btn_steady', {}), cls: 'btn-primary' }]);
    }
}

// ================================================================
// COMBAT
// ================================================================

function enemyOnCorruptedTerrain(enemy, def) {
    if (!def.chaosSpawned) return false;
    const hex = world.getHex(enemy.q, enemy.r);
    return hex && (UNSHATTERED_VERSION[hex.terrain] !== undefined || UNDISTRESSED_VERSION[hex.terrain] !== undefined);
}

function enemyEffectiveMaxHp(enemy) {
    const bonus = mawProximityBonus(enemy.q, enemy.r);
    return enemy.maxHp + bonus.hp;
}

function enemyDefense(enemy, def) {
    let d = def.defense + mawProximityBonus(enemy.q, enemy.r).defense;
    if (enemy.defReduction) d = Math.max(0, d - enemy.defReduction);
    if (enemyOnCorruptedTerrain(enemy, def)) d += CORRUPT_DEFENSE;
    return d;
}

function enemyMeleeAttack(enemy, def) {
    let atk = def.attack + mawProximityBonus(enemy.q, enemy.r).attack;
    if (enemyOnCorruptedTerrain(enemy, def)) atk += CORRUPT_ATTACK;
    return atk;
}

function enemyRangedAttack(enemy, def) {
    let atk = def.rangedAttack + mawProximityBonus(enemy.q, enemy.r).attack;
    if (enemyOnCorruptedTerrain(enemy, def)) atk += CORRUPT_ATTACK;
    return atk;
}

function dealDamageToEnemy(enemy, damage, source, opts) {
    const def = em.getDef(enemy.type);
    const rolled = Rando.bellCurve(damage);
    let eDef = opts.ignoreDefense ? 0 : enemyDefense(enemy, def);
    if (opts.pierceAmount) eDef = Math.max(0, eDef - opts.pierceAmount);
    const dealt = Math.max(1, rolled - eDef);
    enemy.hp -= dealt;
    victory.damageDealt += dealt;
    logCombat(say('log_dmg_to_enemy', { source, dmg: dealt, name: def.name }), 'log-dmg');
    sound.hitEnemy();
    spawnDamageFloat(enemy.q, enemy.r, dealt, FLOAT_COLOR_ENEMY);
    spawnHitFlash(enemy.q, enemy.r);
    const stunned = rollPlayerStun(enemy, rolled, opts.stunBucket, opts.stunBonus || 0);
    const killed = enemy.hp <= 0;
    if (killed) killEnemy(enemy, {});
    return { dealt, killed, stunned };
}

// One stun roll per enemy per player turn (enemy.stunRolledThisTurn gates this).
// bucket: 'primary' = melee/Might-coded (damage/40 + melee weapon stun affix),
//         'other'   = ranged/Reflex/Warding (damage/60, no weapon bonus).
// bonusPct: flat skill-driven addition to the chance (e.g. Stun skill = +50).
// Falsy bucket = no stun roll. Cap 90%. Dead enemies skip.
function rollPlayerStun(enemy, rolledDmg, bucket, bonusPct) {
    if (!bucket || !enemy || enemy.hp <= 0 || enemy.stunRolledThisTurn) return false;
    enemy.stunRolledThisTurn = true;
    const divisor = bucket === 'primary' ? STUN_DIVISOR_PRIMARY : STUN_DIVISOR_OTHER;
    let pct = rolledDmg / divisor * 100;
    if (bucket === 'primary') {
        const wep = player.weapon();
        if (wep && wep.special === 'stun') pct += wep.stunBonus;
    }
    pct += bonusPct;
    pct = Math.min(pct, MAX_STUN_CHANCE);
    if (Rando.bool(pct / 100)) {
        enemy.stunnedNextTurn = true;
        logCombat(say('log_stunned', {}), 'log-info');
        return true;
    }
    return false;
}

function dealDamageToPlayer(damage, source, opts) {
    if (opts.isRanged && player.equipped('ranged_immune')) {
        logCombat(say('log_ranged_negated', {}), 'log-info');
        return { dealt: 0, avoided: true };
    }
    if (player.warpShieldTurns > 0) {
        const ws = effectiveSkill(SKILLS.warp_shield, player.rankOf('warp_shield'));
        if (Rando.bool(ws.effectStrength / 10)) {
            logCombat(say('log_warp_absorbed', {}), 'log-info');
            return { dealt: 0, avoided: true };
        }
        logCombat(say('log_warp_flickers', {}), 'log-info');
    }
    if (Rando.bool(player.dodge() / 100)) {
        logCombat(say('log_dodged', {}), 'log-info');
        return { dealt: 0, avoided: true };
    }
    const rolled = Rando.bellCurve(damage);
    let defense = playerDefense();
    if (opts.isRanged) defense += player.sumEquipped('ranged_defense', 'rangedDefenseBonus');
    let dealt = Math.max(1, rolled - defense);
    let reflected = 0;
    if (player.reflectTurns > 0 && opts.attacker && !opts.isRanged) {
        const r = effectiveSkill(SKILLS.reflect, player.rankOf('reflect'));
        if (Rando.bool(r.effectStrength / 10)) {
            reflected = Math.max(1, Math.round(dealt * r.reflectPercent / 100));
            dealt = Math.max(1, Math.round(dealt * r.takePercent / 100));
        } else {
            logCombat(say('log_reflect_fails', {}), 'log-info');
        }
    }
    player.hp -= dealt;
    victory.damageTaken += dealt;
    logCombat(say('log_dmg_to_you', { source, dmg: dealt }), 'log-dmg');
    sound.hitPlayer();
    spawnDamageFloat(player.q, player.r, dealt, FLOAT_COLOR_PLAYER);
    spawnHitFlash(player.q, player.r);
    if (reflected > 0) {
        opts.attacker.hp -= reflected;
        logCombat(say('log_reflect_hit', { dmg: reflected, name: em.getDef(opts.attacker.type).name }), 'log-dmg');
        sound.hitEnemy();
        if (opts.attacker.hp <= 0) killEnemy(opts.attacker, {});
    }

    if (opts.attacker && !opts.isRanged && opts.attacker.hp > 0) {
        const thornsItem = player.equipped('thorns');
        if (thornsItem) {
            const thornDmg = Math.round(dealt * thornsItem.thornsPercent / 100);
            opts.attacker.hp -= thornDmg;
            logCombat(say('log_thorns', { dmg: thornDmg, name: em.getDef(opts.attacker.type).name }), 'log-dmg');
            sound.hitEnemy();
            if (opts.attacker.hp <= 0) killEnemy(opts.attacker, {});
        }
        const burnAura = player.equipped('burning_aura');
        if (burnAura) {
            for (const n of hexNeighbors(player.q, player.r)) {
                const adj = em.enemies.find(e => e.q === n.q && e.r === n.r);
                if (adj) {
                    adj.burnDamage = (adj.burnDamage || 0) + burnAura.burnAuraDamage;
                    logCombat(say('log_burning_aura', { name: em.getDef(adj.type).name }), 'log-dmg');
                }
            }
        }
    }
    if (player.hp <= 0) { player.hp = 0; endGame(false); }
    return { dealt, avoided: false };
}

function killEnemy(enemy, opts) {
    const def = em.getDef(enemy.type);
    em.remove(enemy);
    // Unraveler hunt: first kill respawns it in place of a random chaos unit
    if (enemy.type === ENEMY_TYPE.UNRAVELER) {
        const chaosTargets = em.enemies.filter(e => em.getDef(e.type)?.chaosSpawned);
        if (chaosTargets.length > 0) {
            const target = Rando.choice(chaosTargets);
            const tq = target.q, tr = target.r;
            em.remove(target);
            const respawned = em.spawn(ENEMY_TYPE.UNRAVELER, tq, tr, tq, tr);
            if (respawned) {
                respawned.noSpawn = true;
                const maw = world.pois.find(p => p.type === POI.MAW);
                if (maw) maw.guardianId = respawned.id;
                logCombat(say('log_unraveler_reforms', {}), 'log-dmg');
            }
            gainXP(def.xp);
            sound.killEnemy();
            showDialog(say('title_unraveler', {}), say('unraveler_jumped', {}), [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
            return;
        }
        showDialog(say('title_unraveler_vanquished', {}), say('unraveler_vanquished', {}), [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
        sound.victory(2);
    }
    victory.enemiesDefeated++;
    if (enemy.type === ENEMY_TYPE.BREACH_GUARDIAN) {
        victory.guardiansDefeated++;
        sound.victory();
    } else if (enemy.type !== ENEMY_TYPE.UNRAVELER) {
        sound.killEnemy();
    }
    if (opts.byGarrison) victory.garrisonKills++;
    const goldGain = Rando.int(...KILL_GOLD) + (def.gold || 0);
    player.gold += goldGain;
    victory.goldCollected += goldGain;
    logCombat(say('log_defeated', { name: def.name }), 'log-info');
    logCombat(say('log_gold', { gold: goldGain }), 'log-gold');
    if (def.chaosSpawned) {
        player.aether = Math.min(player.maxAether(), player.aether + 1);
        logCombat(say('log_one_ae', {}), 'log-info');
    }
    // Heal on kill
    const healKill = player.equipped('heal_on_kill');
    if (healKill) {
        player.hp = Math.min(player.maxHP(), player.hp + healKill.healOnKill);
        logCombat(say('log_heal_on_kill', { n: healKill.healOnKill }), 'log-heal');
    }
    gainXP(def.xp);
    // Soul Harvest: bonus XP on kill
    const soulXP = player.sumEquipped('soul_harvest', 'soulHarvestXP');
    if (soulXP) {
        gainXP(soulXP);
        logCombat(say('log_soul_harvest', { n: soulXP }), 'log-xp');
    }
    // Opportunist: chance for bonus gold on kill
    if (player.equipped('opportunist') && Rando.bool(OPPORTUNIST_CHANCE)) {
        const bonusGold = Rando.int(3, 8);
        player.gold += bonusGold;
        victory.goldCollected += bonusGold;
        logCombat(say('log_opportunist', { gold: bonusGold }), 'log-gold');
    }

    // Skill gem drop: likelier the further SP sits below its ceiling.
    trySpawnSkillGem(enemy.q, enemy.r);

    // Settlement bounty: felling a monster or ruins-guardian near a haven/village rewards the player
    if (def.behavior === 'monster' || def.behavior === 'ruins-guardian') {
        offerSettlementReward([{ q: enemy.q, r: enemy.r }]);
    }

    // Crawler and Guardian drops: CHAOS_DROP_MUNDANE non-magical + CHAOS_DROP_MAGIC_CHANCE magical
    if (enemy.type === ENEMY_TYPE.BREACH_CRAWLER || enemy.type === ENEMY_TYPE.BREACH_GUARDIAN) {
        const nmDrops = rollNonMagicalDrops(...CHAOS_DROP_MUNDANE);
        for (const item of nmDrops) {
            player.inventory.push(item.id);
            logCombat(say('found_item', { item: item.name }), 'log-gold');
        }
        if (Rando.bool(CHAOS_DROP_MAGIC_CHANCE)) {
            const magicalDrop = MagicItems.roll();
            player.inventory.push(magicalDrop.id);
            logCombat(say('found_magic_item', { item: magicalDrop.name }), 'log-gold');
        }
    }

    // Check if breach can be closed
    for (const poi of world.pois) {
        if ((poi.type === POI.BREACH || poi.type === POI.MAW) && poi.guardianId === enemy.id) {
            poi.guardianDefeated = true;
            logCombat(say('log_guardian_falls', {}), 'log-info');
        }
    }
}

function sellPrice(item) { return Math.max(1, Math.floor(item.price * SELL_PRICE_RATIO)); }

function guessSlot(item) {
    if (item.damage !== undefined) return EQUIP_SLOT.WEAPON;
    if (item.defense !== undefined) return EQUIP_SLOT.ARMOR;
    return EQUIP_SLOT.ARTIFACT;
}

function playerHasItem(id) {
    return player.inventory.includes(id) ||
        player.equipment.weapon === id ||
        player.equipment.armor === id ||
        player.equipment.artifact === id;
}

function rollNonMagicalDrops(min, max) {
    const count = Rando.int(min, max);
    const pool = [...NON_MAGICAL_ITEMS];
    Rando.shuffle(pool);
    return pool.slice(0, count);
}

// Roll loot for a POI search/seal: 1-3 unique non-magical + 1 magical item,
// plus gold in [goldMin, goldMax]. Mutates player + victory; returns dialog data.
function rollPoiLoot(goldMin, goldMax) {
    const goldFound = Rando.int(goldMin, goldMax);
    player.gold += goldFound;
    victory.goldCollected += goldFound;

    const items = [];
    const available = NON_MAGICAL_ITEMS.filter(i => !playerHasItem(i.id));
    Rando.shuffle(available);
    const nonMagicalCount = Math.min(Rando.int(1, 3), available.length);
    for (let i = 0; i < nonMagicalCount; i++) {
        player.inventory.push(available[i].id);
        items.push({ name: available[i].name, magical: false });
    }

    const magicalDrop = MagicItems.roll();
    player.inventory.push(magicalDrop.id);
    items.push({ name: magicalDrop.name, magical: true });

    return { goldFound, items };
}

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
    if (player.mp > 0) computeReachable();
    else deselectPlayer();
}

// Every player action (move, attack, skill) runs through here: the active
// quest's progress and goal are checked once it is done, and the screen redrawn if it changed.
function playerAct(action) {
    action.execute();
    if (checkQuestGoal()) render();
}

function rangedAttack(targetQ, targetR) {
    playerAct(new RangedAction(actionCtx, targetQ, targetR));
}

function gainXP(amount) {
    player.xp += amount;
    logCombat(say('log_xp', { n: amount }), 'log-xp');
    const needed = xpForLevel(player.level + 1);
    if (player.xp >= needed && player.level < LEVEL_CAP) {
        player.level++;
        player.xp -= needed;
        player.hp = player.maxHP();
        player.aether = player.maxAether();
        player.statPoints += STAT_POINTS_PER_LEVEL;
        logCombat(say('log_level_up', { level: player.level }), 'log-info');
        // Skills come only from places and actions; levelling grants a Skill Point.
        const spGained = 1;
        player.gainSP(spGained);
        logCombat(say('log_skill_point', { n: spGained }), 'log-info');
        // Show level-up dialog after a short delay
        setTimeout(() => showLevelUpDialog(spGained), 300);
    }
}

// ================================================================
// SKILL EXECUTION  (handlers live in actions.js)
// ================================================================

// UI-side guard: returns null if the skill is usable in the current context,
// or a short reason string ("Too close to enemies!", "Cannot use on shattered
// terrain!") to display in tooltips and disable buttons. Skill handlers
// themselves don't call this — they trust the caller has filtered.
function checkSkillUsage(skill) {
    if (skill.id === 'phase_step' && player.phaseStepUsedThisTurn) return say('why_phase_step_used', {});
    if (skill.id === 'sprint' && player.sprintUsedThisTurn) return say('why_sprint_used', {});
    if (skill.id === 'dodge' && player.dodgeSkillBonus > 0) return say('why_dodge_active', {});
    if (skill.id === 'dimensional_rend' && player.hp <= 1) return say('why_rend_hp', {});
    const usage = skill.usage || SKILL_USAGE.ANYTIME;
    if (usage === SKILL_USAGE.ANYTIME) return null;
    const nearbyEnemy = em.enemies.some(e => hexDistance(player.q, player.r, e.q, e.r) <= SKILL_SAFE_RADIUS);
    if (nearbyEnemy) return say('why_too_close', {});
    if (usage === SKILL_USAGE.PRISTINE) {
        const hex = world.getHex(player.q, player.r);
        if (hex && UNSHATTERED_VERSION[hex.terrain] !== undefined) return say('why_shattered', {});
    }
    return null;
}

function executeSkill(skillId, targetQ, targetR) {
    const skill = SKILLS[skillId];
    if (isMeleeSkill(skill) && hexDistance(player.q, player.r, targetQ, targetR) > 1) {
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
    const findEnemy = (q, r) => em.enemies.find(e => e.q === q && e.r === r);
    for (const n of hexNeighbors(player.q, player.r)) {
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
    player.q = bestHex.q;
    player.r = bestHex.r;
    player.mp -= bestCost;
    player.movedThisTurn = true;
    player.hexesMovedThisTurn += bestCost;
    refreshVision();
}

// A ranged-class skill fires through the held bow: its range becomes the
// weapon's effective (terrain/POI-modified) range when a ranged weapon is
// equipped, otherwise it falls back to the skill's own range.
function effectiveSkillRange(skill) {
    if (skill.weaponClass === 'ranged' && weaponIsRanged(player.weapon())) {
        const poi = world.poiAt(player.q, player.r);
        return player.weaponRange(playerTerrain(), poi ? poi.type : null);
    }
    return skill.range || 4;
}

function getSkillTargets(skillId) {
    // Resolve to the current tier so targeting ranges track the skill's level.
    const skill = effectiveSkill(SKILLS[skillId], player.rankOf(skillId));
    if (!skill) return new Set();
    // Haven's Light: only targetable at haven or village
    if (skillId === 'havens_light') {
        const poi = world.poiAt(player.q, player.r);
        if (!poi || (poi.type !== POI.HAVEN && poi.type !== POI.VILLAGE)) return new Set();
    }
    const targets = new Set();

    switch (skill.target) {
        case SKILL_TARGET.SELF:
            targets.add(hexKey(player.q, player.r));
            break;
        case SKILL_TARGET.MELEE: {
            for (const k of meleeSkillTargets(() => true)) targets.add(k);
            break;
        }
        case SKILL_TARGET.MELEE_EXECUTE: {
            const isExec = enemy => enemy && enemy.hp <= enemyEffectiveMaxHp(enemy) / 2;
            for (const k of meleeSkillTargets(isExec)) targets.add(k);
            break;
        }
        case SKILL_TARGET.RANGED: {
            for (const k of visibleRangedTargets(effectiveSkillRange(skill))) targets.add(k);
            break;
        }
        case SKILL_TARGET.RANGED_AOE: {
            const range = skill.range || 4;
            const inRange = hexesInRange(player.q, player.r, range);
            for (const h of inRange) {
                if (h.q === player.q && h.r === player.r) continue;
                const hex = world.getHex(h.q, h.r);
                if (hex && world.visible.has(hexKey(h.q, h.r)) && world.hasLOS(player, h)) {
                    targets.add(hexKey(h.q, h.r));
                }
            }
            break;
        }
        case SKILL_TARGET.TELEPORT: {
            const range = skill.range || 3;
            const inRange = hexesInRange(player.q, player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === player.q && h.r === player.r) continue;
                const hex = world.getHex(h.q, h.r);
                if (!hex || !world.isPassable(hex)) continue;
                if (em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (world.visible.has(key)) targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.TELEPORT_REVEALED: {
            const range = skill.range || 6;
            const inRange = hexesInRange(player.q, player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === player.q && h.r === player.r) continue;
                const hex = world.getHex(h.q, h.r);
                if (!hex || !world.isPassable(hex)) continue;
                if (em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (world.revealed.has(key)) targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.WATER_SKIP: {
            const range = skill.range || 4;
            const playerHex = world.getHex(player.q, player.r);
            const playerOnWater = playerHex && playerHex.terrain === TERRAIN.WATER;
            const inRange = hexesInRange(player.q, player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === player.q && h.r === player.r) continue;
                const hex = world.getHex(h.q, h.r);
                if (!hex || hex.isEdge) continue;
                const isWater = hex.terrain === TERRAIN.WATER;
                if (playerOnWater) {
                    if (!isWater && !world.isPassable(hex)) continue;
                } else {
                    if (!isWater) continue;
                }
                if (em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (!world.visible.has(key)) continue;
                if (!world.hasLOS(player, h)) continue;
                targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.MOUNTAIN_SKIP: {
            const range = skill.range || 4;
            const playerHex = world.getHex(player.q, player.r);
            const playerOnMountain = playerHex && playerHex.terrain === TERRAIN.MOUNTAIN;
            const inRange = hexesInRange(player.q, player.r, range);
            for (const h of inRange) {
                const key = hexKey(h.q, h.r);
                if (h.q === player.q && h.r === player.r) continue;
                const hex = world.getHex(h.q, h.r);
                if (!hex || hex.isEdge) continue;
                const isMountain = hex.terrain === TERRAIN.MOUNTAIN;
                if (playerOnMountain) {
                    if (!isMountain && !world.isPassable(hex)) continue;
                } else {
                    if (!isMountain) continue;
                }
                if (em.enemies.some(e => e.q === h.q && e.r === h.r)) continue;
                if (!world.visible.has(key)) continue;
                if (!world.hasLOS(player, h)) continue;
                targets.add(key);
            }
            break;
        }
        case SKILL_TARGET.AOE_SELF:
            targets.add(hexKey(player.q, player.r));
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

function playerMoveCost(hex) {
    const baseCost = MOVEMENT_COST[hex.terrain] ?? Infinity;
    if (baseCost === Infinity) return Infinity;
    const poi = world.poiAt(hex.q, hex.r);
    if (poi && (poi.type === POI.HAVEN || poi.type === POI.VILLAGE)) return SETTLEMENT_MOVE_COST;
    if (player.equipped('strider') && baseCost > 1) return 1;
    return baseCost;
}

function computeReachable() {
    if (player.mp <= 0) { reachable = new Map(); attackable = new Set(); return; }
    const enemyKeys = new Set(em.enemies.map(e => hexKey(e.q, e.r)));
    reachable = bfsHexes(player, world.hexes, hex => {
        if (enemyKeys.has(hexKey(hex.q, hex.r))) return Infinity;
        return playerMoveCost(hex);
    }, player.mp);
    reachable.delete(hexKey(player.q, player.r));

    attackable = computeAttackable(enemyKeys);
}

function computeAttackable(enemyKeys) {
    const wep = player.weapon();
    if (weaponIsRanged(wep)) return computeRangedAttackable();
    return computeMeleeAttackable(enemyKeys);
}

// Hex keys within range where an enemy stands, the hex is in current vision, and the player
// has LOS to it. Shared by ranged weapon shots and ranged-enemy skill targeting.
function visibleRangedTargets(range) {
    const result = new Set();
    for (const h of hexesInRange(player.q, player.r, range)) {
        const key = hexKey(h.q, h.r);
        if (!world.visible.has(key)) continue;
        if (!em.enemies.some(en => en.q === h.q && en.r === h.r)) continue;
        if (!world.hasLOS(player, h)) continue;
        result.add(key);
    }
    return result;
}

function computeRangedAttackable() {
    const wep = player.weapon();
    const cost = (!wep.magical || wep.special === 'free_ranged' || wep.special === 'channel') ? 0 : 1;
    if (player.aether < cost) return new Set();
    const playerPoi = world.poiAt(player.q, player.r);
    return visibleRangedTargets(player.weaponRange(playerTerrain(), playerPoi ? playerPoi.type : null));
}

function computeMeleeAttackable(enemyKeys) {
    const result = new Set();
    for (const n of hexNeighbors(player.q, player.r)) {
        const nk = hexKey(n.q, n.r);
        if (enemyKeys.has(nk)) result.add(nk);
    }
    for (const [key] of reachable) {
        const { q, r } = parseHexKey(key);
        for (const n of hexNeighbors(q, r)) {
            const nk = hexKey(n.q, n.r);
            if (enemyKeys.has(nk)) result.add(nk);
        }
    }
    const blinkItem = player.equipped('blink_ring');
    if (blinkItem) {
        const blinkRange = blinkItem.blinkRange;
        for (const enemy of em.enemies) {
            const dist = hexDistance(player.q, player.r, enemy.q, enemy.r);
            if (dist <= blinkRange && dist > 1) {
                result.add(hexKey(enemy.q, enemy.r));
            }
        }
    }
    return result;
}

function checkEndTurn() {
    if (!gameOver && player.mp <= 0 && phase === 'player') endTurn();
}

function resolveEndTurn() {
    if (endTurnResolve) { const r = endTurnResolve; endTurnResolve = null; r(); }
}

function movePlayer(q, r) {
    const cost = reachable.get(hexKey(q, r));
    if (cost === undefined) return;
    playerAct(new MoveAction(actionCtx, q, r, cost));
}

function moveAndAttack(enemyQ, enemyR) {
    playerAct(new MoveAndAttackAction(actionCtx, enemyQ, enemyR));
}

function eatCrop() {
    const heal = Math.ceil(player.maxHP() / CROP_HEAL_DIVISOR);
    const before = player.hp;
    player.hp = Math.min(player.maxHP(), player.hp + heal);
    const gained = player.hp - before;
    if (gained > 0) logCombat(say('log_food', { n: gained }), 'log-heal');
}

function checkHexEntry() {
    const hex = world.getHex(player.q, player.r);
    if (!hex) return;

    // Gold pickup
    if (hex.goldDeposit > 0) {
        const goldAmt = hex.goldDeposit;
        player.gold += goldAmt;
        victory.goldCollected += goldAmt;
        hex.goldDeposit = 0;
        logCombat(say(hex.crop ? 'log_gold_harvest' : 'log_gold_deposit', { gold: goldAmt }), 'log-gold');
        if (hex.crop) eatCrop();
        hex.crop = false;
    }

    // Skill gem pickup
    if (hex.skillGem) {
        hex.skillGem = false;
        grantConsolation();
        logCombat(say('log_gem_sp', {}), 'log-info');
        refreshOpenPanels();
    }

    // Magic-item prize pickup: a random-category magic item, rolled now.
    if (hex.magicItem) {
        hex.magicItem = false;
        const item = MagicItems.roll();
        player.inventory.push(item.id);
        logCombat(say('found_magic_item', { item: item.name }), 'log-gold');
        refreshOpenPanels();
    }

    const enteredPoi = world.poiAt(player.q, player.r);
    if (enteredPoi) openPoiDialog(enteredPoi);
}

function closeBreach(poi) {
    world.closeBreach(poi);
    // A sealed rift is no longer impassable chaos terrain — it settles into hills.
    const hex = world.getHex(poi.q, poi.r);
    if (hex) hex.terrain = TERRAIN.HILLS;
    victory.breachesSealed++;
    logCombat(say('log_breach_sealed', { n: world.breachesClosed }), 'log-info');
    sound.victory(poi.type === POI.MAW ? 2 : 1);
    if (poi.type === POI.BREACH) showBreachLootDialog();
    if (poi.type === POI.MAW) sealMaw(poi);
    render();
}

// Sealing the Maw leaves a RETURN scroll within MAW_SCROLL_RADIUS of the settling ground.
// The scroll is NOT revealed — the player seals from within 3 hexes, so it will
// usually be in sight, but must be sought out and stepped on to be claimed.
function sealMaw(maw) {
    world.dropScroll('return', maw.q, maw.r, h => hexDistance(h.q, h.r, maw.q, maw.r) <= MAW_SCROLL_RADIUS);
    logCombat(say('log_maw_sealed', {}), 'log-info');
    showDialog(say('title_maw_sealed', {}), say('maw_sealed', {}),
        [{ label: say('btn_continue', {}), cls: 'btn-primary' }]);
}

function showBreachLootDialog() {
    const loot = rollPoiLoot(...BREACH_LOOT_GOLD);
    const body = formatLootHtml(say('breach_loot', {}), loot);
    showDialog(say('title_breach_sealed', {}), body, [{ label: say('btn_continue', {}), cls: 'btn-primary' }]);
}

// Dialog buttons set player.mp = 0 to make their action costly (turn ends
// via checkEndTurn); leaving MP alone keeps the action free.
function openPoiDialog(poi) {
    if (poi.type === POI.HAVEN) showHavenDialog(poi);
    else if (poi.type === POI.VILLAGE) showVillageDialog(poi);
    else if (poi.type === POI.HUT) showHutDialog(poi);
    else if (poi.type === POI.RUIN) tryRuinInteraction(poi);
    else if (poi.type === POI.SCROLL) pickUpScroll(poi);
}

// New hex-action types branch here.
function hexAction() {
    if (!isPlayerTurn()) return;
    const poi = world.poiAt(player.q, player.r);
    if (poi) { openPoiDialog(poi); return; }
    endTurn();
}

function endTurn() {
    if (gameOver) return;
    recordTurnTime();
    deselectPlayer();
    resolveEndTurn();
}

function shifterSprite(enemy) {
    if (!shifterFaces.has(enemy)) shifterFaces.set(enemy, Rando.int(0, GSPRITE_COLS - 1));
    return { sheet: guardianSheet, col: shifterFaces.get(enemy), row: SHIFTER_ROW[enemy.type] };
}

async function runEnemyPhase() {
    await runEnemyAiPhase(enemyAiCtx);
}

function advanceTurn() {
    turn++;
    quests.expireSlots();
    checkQuestGoal();
    checkQuestTimeout();
    player.mp = player.maxMP();
    if (player.isEngaged(em.enemies) && !player.equipped('disengage')) {
        player.mp = Math.max(1, Math.floor(player.mp / ENGAGED_MP_DIVISOR));
        logCombat(say('log_engaged', {}), 'log-info');
    }
    player.movedThisTurn = false;
    player.hexesMovedThisTurn = 0;
    player.phaseStepUsedThisTurn = false;
    player.sprintUsedThisTurn = false;
    player.dodgeSkillBonus = 0;
    for (const e of em.enemies) e.stunRolledThisTurn = false;
}

function startPlayerTurn() {
    combatAlerted = false;
    if (player.hp > 0 && player.hp / player.maxHP() < NEAR_DEATH_FRACTION) victory.nearDeathMoments++;
    turnStartTime = performance.now();
    resetTurnGains();
    totallingTurnGains = true;
    render();
}

async function gameLoop() {
    const gen = ++gameGeneration;
    while (!gameOver && gameGeneration === gen) {
        changePhase('player');
        startPlayerTurn();
        showQuestNotice();        // one owed from the turn advance: a lapse, a goal met there

        await new Promise(r => { endTurnResolve = r; });

        if (gameOver || gameGeneration !== gen) break;

        floatTurnGains();
        saveGame();
        changePhase('enemy');
        await runEnemyPhase();
    }
    if (gameOver) deleteSave();
}

function animDelay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ================================================================
// SAVE / LOAD
// ================================================================

const SAVE_KEY = 'warrior_save';
// Bump by 1 whenever a change breaks old saves (a field added to or renamed in any
// toJSON/fromJSON, a changed save shape); leave it for non-breaking changes.
const SAVE_VERSION = 12;

function saveGame() {
    const data = {
        version: SAVE_VERSION,
        turn, victory: victory.toJSON(),
        player: player.toJSON(),
        world: world.toJSON(),
        enemies: em.toJSON(),
        equipment: ALL_EQUIPMENT,
        playerSprite, enemySprites,
        skillLibrary: skillLibrary.toJSON(),
        quests: quests.toJSON()
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

function hasSave() {
    return localStorage.getItem(SAVE_KEY) !== null;
}

// A save written before versioning has no version field and is not current.
function saveIsCurrent() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    return JSON.parse(raw).version === SAVE_VERSION;
}

function deleteSave() {
    localStorage.removeItem(SAVE_KEY);
}

function loadGame() {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));

    // Stop any existing game loop
    gameOver = true;
    resolveEndTurn();

    gameOver = false;
    gameWon = false;
    turn = data.turn;
    victory = Victory.fromJSON(data.victory);
    selected = false;
    reachable = null;
    attackable = null;
    targeting = null;
    threatOverlay = null;
    clearQuestNotices();

    // Restore equipment registry (runtime-generated magic items must be re-registered)
    resetEquipment();
    for (const [id, item] of Object.entries(data.equipment)) {
        ALL_EQUIPMENT[id] = item;
    }

    world = GameWorld.fromJSON(data.world);
    player = Player.fromJSON(data.player);
    em = EnemyManager.fromJSON(data.enemies);
    skillLibrary = SkillLibrary.fromJSON(data.skillLibrary);
    quests = Quests.fromJSON(data.quests, questCtx);

    playerSprite = data.playerSprite;
    enemySprites = data.enemySprites;

    computeMawDistances(world);
    refreshVision();
    closeAllPanels();
    document.getElementById('dialog-overlay').classList.add('hidden');
    document.getElementById('endgame-overlay').classList.add('hidden');
    document.getElementById('intro-overlay').classList.add('hidden');
    changePhase('player');

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    centerOn(player);
    updateSkillBar();
    gameLoop();
}

// ================================================================
// GAME INIT
// ================================================================

function initGame() {
    // Stop any existing game loop
    gameOver = true;
    resolveEndTurn();

    gameOver = false;
    gameWon = false;
    turn = 1;
    victory = new Victory();
    selected = false;
    reachable = null;
    attackable = null;
    targeting = null;
    threatOverlay = null;
    clearQuestNotices();

    resetEquipment();
    world = new GameWorld();
    world.generate();

    // Find starting settlement (farthest haven or village from the Maw by movement cost)
    const settlements = world.pois.filter(p => p.type === POI.HAVEN || p.type === POI.VILLAGE);
    const mawDists = world.mawDistanceMap();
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
    const startHaven = settlements.find(s => !START_HILLS.has(world.getHex(s.q, s.r)?.terrain))
        || settlements[0] || world.pois[0];

    // Drop the map scrolls now that the start is known. One scroll per core
    // skill lies near the start (Channel Aether's nearest); STORY_SCROLL_SKILLS
    // story scrolls are scattered anywhere on the map. All must be reachable on
    // foot. The story scrolls are placed empty (poi.skill === null) and the
    // SkillLibrary deals one skill to each.
    skillLibrary = new SkillLibrary();
    skillLibrary.placeCoreScrolls(world, startHaven.q, startHaven.r);
    const storyScrolls = [];
    for (let i = 0; i < STORY_SCROLL_SKILLS; i++) {
        const scroll = world.placeScroll(null, startHaven.q, startHaven.r, () => true);
        if (scroll) storyScrolls.push(scroll);
    }

    player = new Player(startHaven.q, startHaven.r);

    // Deal this run's skill groups: optional skills are split into held out,
    // story-scroll and learnable; each Wise Man gets a distinct learnable skill.
    const huts = world.pois.filter(p => p.type === POI.HUT);
    skillLibrary.deal(storyScrolls, huts, player.learnedSkills);
    // A scroll is never blank: should fewer optional skills appear than there
    // are story scrolls (not expected), the unfilled ones are removed.
    for (const scroll of storyScrolls) if (scroll.skill === null) world.removePoi(scroll);

    // Every haven and village is dealt its quest offer slots.
    quests = new Quests(questCtx);
    quests.dealSlots();

    refreshVision();
    computeMawDistances(world);
    em = new EnemyManager();
    em.generateCreatureTypes();
    em.spawnInitial(world, player.q, player.r);
    em.spawnInitialCreatures(world, player.q, player.r,
        (q, r) => pickSpawnPack(q, r, player, em),
        world.visible);

    assignSprites();

    // Close panels and overlays
    closeAllPanels();
    document.getElementById('dialog-overlay').classList.add('hidden');
    document.getElementById('endgame-overlay').classList.add('hidden');
    document.getElementById('intro-overlay').classList.add('hidden');
    deleteSave();
    changePhase('player');

    // Set canvas size before centering so centerOn has correct dimensions
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    centerOn(player);
    updateSkillBar();
    gameLoop();
}


function centerOn(hex) {
    const p = hexToPixel(hex.q, hex.r);
    panX = canvas.width / 2 - p.x;
    panY = canvas.height / 2 - p.y;
}

// ================================================================
// RENDERING
// ================================================================

function render() {
    drawScene();
    if (!em || !world || !player) return;
    updateHUD();
    refreshOpenPanels();
}

// The mark on a hex the active quest marks (its anchor, or a pickup): a ring with a thin one inside
// it, the same on the map and on the world map.
const QUEST_MARKER_COLOR = '#ffd54a';
const QUEST_MARKER_HEXES = 0.9;            // ring radius on the map, in hex sizes
const QUEST_MARKER_WORLD_MAP_HEXES = 1.8;  // and on the world map, where a hex is small
const QUEST_MARKER_MIN_RADIUS = 5;         // px, so it shows on a small world map
const QUEST_MARKER_RINGS = [[1, 2.5], [0.72, 1]];   // each ring: [share of the radius, line width in px]
function drawQuestMarker(cx, cy, radius) {
    ctx.strokeStyle = QUEST_MARKER_COLOR;
    for (const [share, width] of QUEST_MARKER_RINGS) {
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * share, 0, Math.PI * 2);
        ctx.stroke();
    }
}

// The active quest's mark on one of its marked hexes, on a map whose hexes are
// hexSize px: for a goal that watches an area ("within range of") a circle
// that takes in every hex of it, otherwise the marker on the hex.
const QUEST_RANGE_LINE_WIDTH = 2;
function drawQuestMarks(cx, cy, hexSize, markerRadius) {
    const range = questTemplate(quests.active.questId).rangeHexes(quests.active);
    if (range === 0) { drawQuestMarker(cx, cy, markerRadius); return; }
    // the farthest hex centre is range hex-widths out, and its corner one size more
    ctx.strokeStyle = QUEST_MARKER_COLOR;
    ctx.lineWidth = QUEST_RANGE_LINE_WIDTH;
    ctx.beginPath();
    ctx.arc(cx, cy, hexSize * (Math.sqrt(3) * range + 1), 0, Math.PI * 2);
    ctx.stroke();
}

// The figure on a hex where the active quest has someone waiting (a Rescue's
// stranded party): two small people, in the marker's colour.
const QUEST_FIGURE_OUTLINE = '#222';
const QUEST_FIGURE_PEOPLE = [[-0.2, 0.05, 0.9], [0.2, -0.05, 1]];   // each: [x, y offset in hex sizes, scale]
const QUEST_FIGURE_HEAD = 0.13;     // head radius, in hex sizes
const QUEST_FIGURE_BODY = 0.42;     // body height, in hex sizes
const QUEST_FIGURE_WIDTH = 0.17;    // half the body's width at its foot, in hex sizes
const QUEST_FIGURE_HEAD_RISE = 0.6; // how far above the neck the head's centre sits, in head radii
function drawQuestFigure(cx, cy, hexSize) {
    ctx.fillStyle = QUEST_MARKER_COLOR;
    ctx.strokeStyle = QUEST_FIGURE_OUTLINE;
    ctx.lineWidth = 1;
    for (const [dx, dy, scale] of QUEST_FIGURE_PEOPLE) {
        const size = hexSize * scale;
        const x = cx + dx * hexSize, neck = cy + dy * hexSize - size * QUEST_FIGURE_BODY / 2;
        ctx.beginPath();
        ctx.moveTo(x, neck);
        ctx.lineTo(x + size * QUEST_FIGURE_WIDTH, neck + size * QUEST_FIGURE_BODY);
        ctx.lineTo(x - size * QUEST_FIGURE_WIDTH, neck + size * QUEST_FIGURE_BODY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, neck - size * QUEST_FIGURE_HEAD * QUEST_FIGURE_HEAD_RISE, size * QUEST_FIGURE_HEAD, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
}

// The canvas alone — what the motion loop redraws each frame.
function drawScene() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!em || !world || !player) return;
    fx.beginFrame(performance.now());

    // Terrain
    for (const [key, hex] of world.hexes) {
        const { x, y } = hexToScreen(hex.q, hex.r);
        if (x < -HEX_SIZE * 2 || x > canvas.width + HEX_SIZE * 2 ||
            y < -HEX_SIZE * 2 || y > canvas.height + HEX_SIZE * 2) continue;

        const isRevealed = world.revealed.has(key);
        const isVisible = world.visible.has(key);

        if (!isRevealed) {
            // Black fog
            drawHexPath(ctx, x, y, HEX_SIZE);
            ctx.fillStyle = '#0a0a0a';
            ctx.fill();
            ctx.strokeStyle = '#00000044'; ctx.lineWidth = 1; ctx.stroke();
            continue;
        }

        // Draw terrain
        drawHexPath(ctx, x, y, HEX_SIZE);
        ctx.fillStyle = TERRAIN_COLORS[hex.terrain] || '#555';
        ctx.fill();
        ctx.strokeStyle = '#00000044'; ctx.lineWidth = 1; ctx.stroke();

        // Dim if not currently visible
        if (!isVisible) {
            drawHexPath(ctx, x, y, HEX_SIZE);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.fill();
        }

        if (specialPrizeHex(hex)) {
            // Mystery prize — a little sparkle in the wild, reward concealed until claimed.
            ctx.font = 'bold ' + Math.floor(HEX_SIZE * 0.6) + 'px monospace';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(PRIZE_GLYPH, x, y);
        } else {
            // Gold / crop indicator
            if (hex.goldDeposit > 0) {
                ctx.fillStyle = hex.crop ? '#66bb6a' : '#ffd700';
                ctx.font = 'bold ' + Math.floor(HEX_SIZE * 1.2) + 'px monospace';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(hex.crop || '\u{1FA99}', x, y);
            }

            // Skill gem indicator
            if (hex.skillGem) {
                ctx.fillStyle = '#4dd0e1';
                ctx.font = 'bold ' + Math.floor(HEX_SIZE * 1.1) + 'px monospace';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText('✦', x, y);
            }

            // POI symbols
            if (hex.poi) {
                const poi = world.poiAt(hex.q, hex.r);
                if (poi) {
                    const symbol = POI_SYMBOLS[poi.type] || '?';
                    let color = POI_COLORS[poi.type] || '#fff';
                    if ((poi.type === POI.BREACH || poi.type === POI.MAW) && poi.closed) color = '#555';
                    if (poi.type === POI.RUIN) color = poi.ruinState === 'explored' ? '#000' : '#fff';
                    ctx.fillStyle = color;
                    ctx.font = 'bold ' + Math.floor(HEX_SIZE * 1.2) + 'px monospace';
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText(symbol, x, y);
                }
            }
        }
    }

    // Reachable highlights
    if (reachable && selected && !targeting) {
        for (const [key] of reachable) {
            const { q, r } = parseHexKey(key);
            const { x, y } = hexToScreen(q, r);
            drawHexPath(ctx, x, y, HEX_SIZE);
            ctx.fillStyle = 'rgba(255, 255, 0, 0.25)';
            ctx.fill();
        }
        // Attackable highlights
        if (attackable) {
            for (const key of attackable) {
                const { q, r } = parseHexKey(key);
                const { x, y } = hexToScreen(q, r);
                drawHexPath(ctx, x, y, HEX_SIZE);
                ctx.fillStyle = 'rgba(255, 60, 60, 0.35)';
                ctx.fill();
            }
        }
    }

    // Threat heatmap overlay (Ground Weeps)
    if (threatOverlay) {
        let maxThreat = 0;
        for (const t of threatOverlay.values()) if (t > maxThreat) maxThreat = t;
        if (maxThreat > 0) {
            for (const [key, threat] of threatOverlay) {
                const { q, r } = parseHexKey(key);
                const { x, y } = hexToScreen(q, r);
                const intensity = threat / maxThreat;
                // Blue (safe) → Yellow → Red (deadly)
                let red, green, blue;
                if (intensity < 0.5) {
                    const t = intensity * 2;
                    red = Math.round(255 * t); green = Math.round(255 * t); blue = Math.round(180 * (1 - t));
                } else {
                    const t = (intensity - 0.5) * 2;
                    red = 255; green = Math.round(255 * (1 - t)); blue = 0;
                }
                drawHexPath(ctx, x, y, HEX_SIZE);
                ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, 0.45)`;
                ctx.fill();
            }
        }
        // Draw "Press Space to dismiss" label
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(canvas.width / 2 - 120, 50, 240, 30);
        ctx.fillStyle = '#fff';
        ctx.font = '13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(say('hud_threat_map', {}), canvas.width / 2, 70);
        ctx.textAlign = 'left';
    }

    // Targeting highlights
    if (targeting) {
        const skill = SKILLS[targeting.skill];
        const isMovement = skill && (skill.target === SKILL_TARGET.TELEPORT || skill.target === SKILL_TARGET.TELEPORT_REVEALED || skill.target === SKILL_TARGET.WATER_SKIP || skill.target === SKILL_TARGET.MOUNTAIN_SKIP);
        const color = isMovement ? 'rgba(100, 200, 255, 0.3)' : 'rgba(255, 60, 60, 0.35)';
        for (const key of targeting.validHexes) {
            const { q, r } = parseHexKey(key);
            const { x, y } = hexToScreen(q, r);
            drawHexPath(ctx, x, y, HEX_SIZE);
            ctx.fillStyle = color;
            ctx.fill();
        }
    }

    // The hexes the active quest marks, seen or not, under the tokens
    if (quests.active) {
        for (const hex of questTemplate(quests.active.questId).markHexes(quests.active)) {
            const { x, y } = hexToScreen(hex.q, hex.r);
            drawQuestMarks(x, y, HEX_SIZE, HEX_SIZE * QUEST_MARKER_HEXES);
        }
        // Whoever waits for the warrior there, on a hex that has been seen
        for (const hex of questTemplate(quests.active.questId).figureHexes(quests.active)) {
            const key = hexKey(hex.q, hex.r);
            if (!world.visible.has(key) && !world.revealed.has(key)) continue;
            const { x, y } = hexToScreen(hex.q, hex.r);
            drawQuestFigure(x, y, HEX_SIZE);
        }
    }

    // Enemies (only visible ones)
    for (const enemy of em.enemies) {
        const ek = hexKey(enemy.q, enemy.r);
        if (!world.visible.has(ek)) continue;
        const def = em.getDef(enemy.type);
        if (!def) { console.warn('Missing def for enemy type:', enemy.type); continue; }
        const { x, y } = tokenScreenPos(enemy);
        const color = enemyColor(enemy.type);
        const effMaxHp = enemyEffectiveMaxHp(enemy);
        const isGuardianSprite = enemy.type in SHIFTER_ROW;
        const sprite = isGuardianSprite ? shifterSprite(enemy) : enemySprites[enemy.type];
        const chaosLabelColor = (def.chaosSpawned && enemy.type !== ENEMY_TYPE.PHASE_WRAITH && !isGuardianSprite) ? '#d580ff' : null;
        const spriteTint = (def.chaosSpawned && !isGuardianSprite) ? '#d580ff' : null;
        drawCounter(x, y, color, def.label, enemy.hp / effMaxHp, chaosLabelColor, { atk: enemyMeleeAttack(enemy, def), def: enemyDefense(enemy, def), mov: def.speed || 1 }, sprite, spriteTint);
        if (enemyIsRanged(def)) drawRangedMarker(x, y);
        if (enemy.stunnedNextTurn) drawStunOverlay(x, y);
        floatGain(enemy, 'hp');
    }

    // Player
    if (player) {
        floatGain(player, 'hp');
        floatGain(player, 'aether');
        const { x, y } = tokenScreenPos(player);
        const playerLabelColor = phase === 'player' ? '#000' : '#b8941a';
        const wep = player.weapon();
        const pAtk = (wep ? wep.damage : 0) + (weaponIsRanged(wep) ? player.stats.reflex : player.stats.might);
        const pDef = playerDefense();
        drawCounter(x, y, PLAYER_COLOR, 'C', player.hp / player.maxHP(), playerLabelColor, { atk: pAtk, def: pDef, mov: player.mp }, playerSprite);
        if (selected) {
            const s = COUNTER_SIZE + 4;
            roundRect(ctx, x - s / 2, y - s / 2, s, s, 6);
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        }
        // Warp Shield indicator
        if (player.warpShieldTurns > 0) {
            ctx.strokeStyle = '#7c4dff'; ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, COUNTER_SIZE / 2 + 6, 0, Math.PI * 2);
            ctx.stroke();
        }
        // Reflect indicator
        if (player.reflectTurns > 0) {
            ctx.strokeStyle = '#ffb74d'; ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, COUNTER_SIZE / 2 + 6, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    // Damage bangs — over the counters that just took a hit
    drawHitFlashes();

    // Attack-target icon overlays — drawn after enemies/player so sprites don't cover them
    drawAttackIcons();

    drawFloats();
    kickAnim();
}

function renderWorldMap() {
    const pad = 40;
    const padBottom = 80;
    const cw = canvas.width, ch = canvas.height;
    // Compute hex size to fit the full map on screen
    // hexToPixel: x = size * (sqrt3 * q + sqrt3/2 * r), y = size * (3/2 * r)
    // For a rect grid: col 0..MAP_COLS-1, row 0..MAP_ROWS-1
    // Max pixel extent at size=1: x ~ sqrt3 * MAP_COLS, y ~ 1.5 * MAP_ROWS
    const mapPixelW = Math.sqrt(3) * MAP_COLS;
    const mapPixelH = 1.5 * MAP_ROWS;
    const scale = Math.min((cw - pad * 2) / mapPixelW, (ch - pad - padBottom) / mapPixelH);
    const miniSize = scale; // hex size in minimap pixels
    const sqrt3 = Math.sqrt(3);

    // Find pixel bounds to center
    const miniRaw = (q, r) => ({
        x: miniSize * (sqrt3 * q + sqrt3 / 2 * r),
        y: miniSize * (1.5 * r)
    });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [, hex] of world.hexes) {
        const { x, y } = miniRaw(hex.q, hex.r);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const offX = (cw - (maxX - minX)) / 2 - minX;
    const offY = (ch - padBottom + pad - (maxY - minY)) / 2 - minY;
    const mini = (q, r) => ({ x: miniRaw(q, r).x + offX, y: miniRaw(q, r).y + offY });

    // Background
    ctx.fillStyle = 'rgba(0,0,0,0.92)';
    ctx.fillRect(0, 0, cw, ch);

    // Draw hexes
    for (const [key, hex] of world.hexes) {
        const { x: mx, y: my } = mini(hex.q, hex.r);

        const isRevealed = world.revealed.has(key);
        if (!isRevealed) {
            drawHexPath(ctx, mx, my, miniSize);
            ctx.fillStyle = '#0a0a0a';
            ctx.fill();
            continue;
        }

        drawHexPath(ctx, mx, my, miniSize);
        ctx.fillStyle = TERRAIN_COLORS[hex.terrain] || '#555';
        ctx.fill();

        if (!world.visible.has(key)) {
            drawHexPath(ctx, mx, my, miniSize);
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fill();
        }
    }

    // Draw POIs on revealed hexes
    const poiFontSize = Math.max(6, Math.floor(miniSize * 1.4));
    ctx.font = 'bold ' + poiFontSize + 'px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const poi of world.pois) {
        if (!world.revealed.has(hexKey(poi.q, poi.r))) continue;
        const { x: mx, y: my } = mini(poi.q, poi.r);
        const poiHex = world.getHex(poi.q, poi.r);
        if (poiHex && specialPrizeHex(poiHex)) {
            ctx.fillText(PRIZE_GLYPH, mx, my);
            continue;
        }
        const symbol = POI_SYMBOLS[poi.type] || '?';
        let color = POI_COLORS[poi.type] || '#fff';
        if ((poi.type === POI.BREACH || poi.type === POI.MAW) && poi.closed) color = '#555';
        if (poi.type === POI.RUIN) color = poi.ruinState === 'explored' ? '#000' : '#fff';
        ctx.fillStyle = color;
        ctx.fillText(symbol, mx, my);
    }

    // The hexes the active quest marks, seen or not, under the tokens
    if (quests.active) {
        for (const hex of questTemplate(quests.active.questId).markHexes(quests.active)) {
            const { x: ax, y: ay } = mini(hex.q, hex.r);
            drawQuestMarks(ax, ay, miniSize, Math.max(QUEST_MARKER_MIN_RADIUS, miniSize * QUEST_MARKER_WORLD_MAP_HEXES));
        }
    }

    // Draw enemies on visible hexes
    const enemySize = Math.max(2, miniSize * 0.5);
    for (const enemy of em.enemies) {
        if (!world.visible.has(hexKey(enemy.q, enemy.r))) continue;
        const { x: ex, y: ey } = mini(enemy.q, enemy.r);
        ctx.fillStyle = enemyColor(enemy.type);
        ctx.beginPath();
        ctx.arc(ex, ey, enemySize, 0, Math.PI * 2);
        ctx.fill();
    }

    // Draw player
    const { x: px, y: py } = mini(player.q, player.r);
    const pr = Math.max(3, miniSize * 0.8);
    ctx.fillStyle = PLAYER_COLOR;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Label
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(cw / 2 - 100, ch - 36, 200, 28);
    ctx.fillStyle = '#aaa';
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(say('hud_world_map', {}), cw / 2, ch - 18);
    ctx.textAlign = 'left';
}

function toggleWorldMap() {
    showingWorldMap = !showingWorldMap;
    if (showingWorldMap) {
        renderWorldMap();
    } else {
        render();
    }
}

function enemyColor(type) {
    const def = em.getDef(type);
    if (def && def.color) return def.color;
    switch (type) {
        case ENEMY_TYPE.VOID_STALKER: return '#2a2a2a';
        case ENEMY_TYPE.BREACH_CRAWLER: return '#3a3a3a';
        case ENEMY_TYPE.FLUX_ARCHER: return '#333333';
        case ENEMY_TYPE.PHASE_WRAITH: return '#9b59b6';
        case ENEMY_TYPE.DRUDGE: return '#3b3226';
        case ENEMY_TYPE.BRUTE: return '#4a2424';
        case ENEMY_TYPE.BREACH_GUARDIAN: return '#b890d8';
        case ENEMY_TYPE.UNRAVELER: return '#d580ff';
        default: return '#cc3333';
    }
}

// ================================================================
// HUD & PANELS
// ================================================================

function refreshOpenPanels() {
    for (const [id, update] of Object.entries(SIDE_PANELS)) {
        if (!document.getElementById(id).classList.contains('hidden')) update();
    }
}

function updateHUD() {
    document.getElementById('turn-info').textContent = say('hud_turn', { turn });
    const mhp = player.maxHP();
    document.getElementById('hp-text').textContent = player.hp + '/' + mhp;
    document.getElementById('hp-fill').style.width = (player.hp / mhp * 100) + '%';
    // HP bar color
    const hpPct = player.hp / mhp;
    const hpFill = document.getElementById('hp-fill');
    if (hpPct > 0.5) hpFill.style.background = 'var(--life)';
    else if (hpPct > 0.25) hpFill.style.background = 'var(--warn)';
    else hpFill.style.background = 'var(--blood)';

    const mae = player.maxAether();
    document.getElementById('ae-text').textContent = player.aether + '/' + mae;
    document.getElementById('ae-fill').style.width = (player.aether / mae * 100) + '%';
    updateMpPips();
    document.getElementById('level-info').textContent = say('hud_level', { level: player.level });
    const xpNeeded = player.level < LEVEL_CAP ? xpForLevel(player.level + 1) : null;
    document.getElementById('xp-text').textContent = player.xp + '/' + (xpNeeded ?? '---');
    document.getElementById('xp-fill').style.width = (xpNeeded ? (player.xp / xpNeeded * 100) : 100) + '%';
    document.getElementById('gold-info').textContent = say('hud_gold', { gold: player.gold });

    // Context bar
    if (hoveredHex) {
        const hex = world.getHex(hoveredHex.q, hoveredHex.r);
        if (hex && world.revealed.has(hexKey(hex.q, hex.r))) {
            document.getElementById('ctx-terrain').textContent = TERRAIN_NAMES[hex.terrain] || say('hud_unknown', {});
            const enemy = em.enemies.find(e => e.q === hoveredHex.q && e.r === hoveredHex.r && world.visible.has(hexKey(e.q, e.r)));
            if (enemy) {
                const def = em.getDef(enemy.type);
                const vitals = { name: def.name, hp: enemy.hp, max: enemyEffectiveMaxHp(enemy) };
                document.getElementById('ctx-entity').textContent = enemyIsRanged(def)
                    ? say('hud_enemy_ranged', { ...vitals, atk: enemyRangedAttack(enemy, def), range: def.range })
                    : say('hud_enemy', vitals);
            } else {
                document.getElementById('ctx-entity').textContent = '';
            }
        } else {
            document.getElementById('ctx-terrain').textContent = say('hud_unknown', {});
            document.getElementById('ctx-entity').textContent = '';
        }
    }
}

// MP as pips: one per point of this turn's allowance, lit while unspent. Points
// beyond the normal maximum (Sprint and the like) show as extra bonus pips.
function updateMpPips() {
    const el = document.getElementById('mp-info');
    const max = player.maxMP();
    const key = player.mp + '/' + max;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.title = say('hud_mp', { mp: key });
    let html = '';
    for (let i = 0; i < Math.max(player.mp, max); i++) {
        const cls = i >= player.mp ? 'pip spent' : (i >= max ? 'pip bonus' : 'pip');
        html += `<span class="${cls}"></span>`;
    }
    el.innerHTML = html;
}

// One glyph per targeting kind — the skill bar's icon says how a skill is aimed.
const SKILL_TARGET_GLYPH = {
    [SKILL_TARGET.SELF]: '✦',
    [SKILL_TARGET.MELEE]: '⚔',
    [SKILL_TARGET.MELEE_EXECUTE]: '☠',
    [SKILL_TARGET.RANGED]: '➶',
    [SKILL_TARGET.RANGED_AOE]: '✸',
    [SKILL_TARGET.AOE_SELF]: '◎',
    [SKILL_TARGET.TELEPORT]: '⇝',
    [SKILL_TARGET.TELEPORT_REVEALED]: '⇝',
    [SKILL_TARGET.WATER_SKIP]: '≈',
    [SKILL_TARGET.MOUNTAIN_SKIP]: '▲',
};
const RANGED_SLOT_GLYPH = '➶';

// Why an aether-costed action can't be used right now, or null. Only reasons the
// player can act on — the enemy's turn dims the bar without comment.
function aetherShortfall(cost) {
    return player.aether < cost ? say('why_need_ae', { n: cost }) : null;
}

// Paint one skill-bar slot. `why` (a reason string or null) replaces the cost line.
function paintSkillSlot(slot, view) {
    slot.querySelector('.skill-icon').textContent = view.icon;
    slot.querySelector('.skill-name').textContent = view.name;
    const costEl = slot.querySelector('.skill-cost');
    costEl.textContent = view.why || view.cost;
    costEl.classList.toggle('blocked', !!view.why);
    slot.title = view.why || '';
    slot.classList.toggle('disabled', !view.usable);
    slot.classList.toggle('active', view.active);
}

function updateSkillBar() {
    // Ranged slot
    const rangedSlot = document.getElementById('ranged-slot');
    const wep = player.weapon();
    const hasRanged = weaponIsRanged(wep);
    const rangedCost = hasRanged && wep.magical && wep.special !== 'free_ranged' && wep.special !== 'channel' ? 1 : 0;
    const myTurn = isPlayerTurn();
    const rangedWhy = aetherShortfall(rangedCost);
    paintSkillSlot(rangedSlot, {
        icon: RANGED_SLOT_GLYPH, name: say('slot_ranged', {}),
        cost: rangedCost ? say('ae_n', { n: rangedCost }) : '',
        why: rangedWhy, usable: hasRanged && myTurn && !rangedWhy,
        active: !!targeting && targeting.skill === '__ranged__',
    });
    rangedSlot.style.display = hasRanged ? '' : 'none';

    // Skill slots 1-N
    for (let i = 0; i < SKILL_SLOTS; i++) {
        const slot = document.querySelector(`.skill-slot[data-slot="${i}"]`);
        const skillId = player.skills[i];
        if (!skillId) {
            paintSkillSlot(slot, { icon: '', name: '-', cost: '', why: null, usable: false, active: false });
            continue;
        }
        const skill = SKILLS[skillId];
        const cost = effectiveAetherCost(player, skill);
        const why = aetherShortfall(cost) || checkSkillUsage(skill);
        paintSkillSlot(slot, {
            icon: SKILL_TARGET_GLYPH[skill.target], name: skill.name,
            cost: say('ae_n', { n: cost }), why, usable: myTurn && !why,
            active: !!targeting && targeting.skill === skillId,
        });
    }
}

function updateCharPanel() {
    const panel = document.getElementById('char-stats');
    const stats = ['might', 'reflex', 'warding', 'vigor'];
    let html = '';
    if (player.statPoints > 0) html += `<div style="color:#ffc107;margin-bottom:8px">${say('char_points', { n: player.statPoints })}</div>`;
    for (const s of stats) {
        html += `<div class="stat-row"><span>${say('stat_line', { stat: say('stat_' + s, {}), n: player.stats[s] })}</span>`;
        if (player.statPoints > 0) {
            html += `<button class="plus-btn" data-stat="${s}">+</button>`;
        }
        html += '</div>';
    }
    html += `<div class="stat-row"><span>${say('char_sp', { sp: player.sp, applied: player.appliedSP(), max: MAX_SP })}</span></div>`;
    panel.innerHTML = html;

    // Derived
    const derived = document.getElementById('char-derived');
    const wep = player.weapon();
    derived.innerHTML = `<div class="derived-section">
        <div>${say('char_attack', { wpn: wep ? wep.damage : 0, stat: weaponIsRanged(wep) ? player.stats.reflex : player.stats.might })}</div>
        <div>${say('char_defense', { n: playerDefense() })}</div>
        <div>${say('char_dodge', { n: player.dodge() })}</div>
        <div>${say('char_vision', { n: player.vision() })}</div>
        <div>${say('char_mp', { n: player.maxMP() })}</div>
    </div>`;

    // Equipment
    const equip = document.getElementById('char-equipment');
    let ehtml = '<div class="equip-section">';
    for (const slot of [EQUIP_SLOT.WEAPON, EQUIP_SLOT.ARMOR, EQUIP_SLOT.ARTIFACT]) {
        const id = player.equipment[slot];
        const item = id ? ALL_EQUIPMENT[id] : null;
        ehtml += `<div class="equip-item"><span style="color:#888">${slot}:</span> <span class="${item ? itemRarityClass(item) : 'rar-poor'}">${item ? item.name : say('char_empty_slot', {})}</span></div>`;
    }
    ehtml += '</div>';
    equip.innerHTML = ehtml;

    // Turn timing metrics (rolling, last 1000 turns)
    const metrics = document.getElementById('char-metrics');
    const fmt = v => v == null ? '–' : say('metric_ms', { ms: Math.round(v) });
    const row = (label, s) => s
        ? `<div style="margin-top:6px;color:#888;font-size:11px">${say('metric_row', { label, n: s.n })}</div>
           <div style="font-size:11px">${say('metric_stats', { avg: fmt(s.avg), p10: fmt(s.p10), p25: fmt(s.p25), p50: fmt(s.p50), p75: fmt(s.p75), p90: fmt(s.p90) })}</div>`
        : `<div style="margin-top:6px;color:#888;font-size:11px">${label}</div><div style="font-size:11px;color:#555">${say('metric_no_data', {})}</div>`;
    metrics.innerHTML = `<div class="derived-section" style="margin-top:10px"><div style="color:#888;font-size:11px;margin-bottom:2px">${say('metric_title', {})}</div>${row(say('metric_all_turns', {}), turnTimeStats(turnTimesAll))}${row(say('metric_outside_poi', {}), turnTimeStats(turnTimesNonPoi))}</div>`;

    // Stat point buttons
    panel.querySelectorAll('.plus-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const stat = btn.dataset.stat;
            player.stats[stat]++;
            player.statPoints--;
            player.hp = Math.min(player.hp, player.maxHP());
            player.aether = Math.min(player.aether, player.maxAether());
            updateCharPanel();
            updateHUD();
            updateSkillBar();
            render();
        });
    });
}

// The single path every discovery channel uses to grant a skill. Returns false
// if the player already has it (a no-op the caller can fall back from). Scroll
// skills come pre-attuned (active) when an SP slot is free; every other channel
// grants the skill latent, to be trained later at a Magicsmith.
function learnSkill(skillId, { active = false } = {}) {
    if (player.learnedSkills.has(skillId)) return false;
    player.learnedSkills.add(skillId);
    // freeAttune skills (RETURN, Channel Aether) cost no SP, so they come active
    // the moment they're learned — no Magicsmith trip, no SP slot needed.
    if (SKILLS[skillId].freeAttune || (active && player.freeSP() > 0)) setSkillActive(skillId, true);
    autoEquipIfActive(skillId);
    updateSkillBar();
    updateSkillsPanel();
    return true;
}

// The consolation for a reward that carries no skill — a skill gem, or a Skill
// Seek with nothing left to learn: a Skill Point. The caller logs its own line.
function grantConsolation() {
    player.gainSP(1);
    updateHUD();
}

// Auto-equip a freshly learned skill, but only if it's trained (active). New
// skills are latent by default, so this is a no-op until the player trains them.
function autoEquipIfActive(skillId) {
    if (!player.activeSkills.has(skillId)) return;
    const emptySlot = player.skills.indexOf(null);
    if (emptySlot >= 0) player.skills[emptySlot] = skillId;
}

// Make latent (active=false) or train (active=true) a learned skill. Going
// latent also clears it from any hotbar slot, since latent skills can't be equipped.
function setSkillActive(skillId, active) {
    if (active) {
        player.activeSkills.add(skillId);
        player.skillRanks[skillId] = 1;
    } else {
        player.activeSkills.delete(skillId);
        delete player.skillRanks[skillId];
        for (let i = 0; i < player.skills.length; i++) {
            if (player.skills[i] === skillId) player.skills[i] = null;
        }
    }
}

function updateSkillsPanel() {
    const list = document.getElementById('skills-list');
    let html = '';
    // Show equipped slots
    html += `<div style="color:#888;margin-bottom:4px;font-size:11px">${say('skills_equipped', {})}</div>`;
    for (let i = 0; i < SKILL_SLOTS; i++) {
        const skillId = player.skills[i];
        if (skillId) {
            const skill = SKILLS[skillId];
            html += `<div class="skill-entry" style="cursor:pointer;border-left:2px solid #7c4dff;padding-left:6px" data-unequip="${i}">
                <div><span class="s-name">${skill.name}</span> <span class="s-cost">(${skillCostLabel(skill, player)})</span> <span style="color:#555">[${i + 1}]</span></div>
                <div class="s-desc">${skill.desc}</div>
                ${powerLine(skillId)}
            </div>`;
        } else {
            html += `<div class="skill-entry"><span style="color:#555">${say('skills_empty_slot', { n: i + 1 })}</span></div>`;
        }
    }
    // Show learned, trained (active), but not equipped
    const equipped = new Set(player.skills.filter(Boolean));
    const byName = (a, b) => SKILLS[a].name.localeCompare(SKILLS[b].name);
    const learnedUnequipped = [...player.learnedSkills].filter(id => !equipped.has(id));
    const unequipped = learnedUnequipped.filter(id => player.activeSkills.has(id)).sort(byName);
    const latent = learnedUnequipped.filter(id => !player.activeSkills.has(id)).sort(byName);
    const canInvokeFromPanel = isPlayerTurn();
    if (unequipped.length > 0) {
        html += `<div style="color:#888;margin-top:8px;margin-bottom:4px;font-size:11px">${say('skills_learned', {})}</div>`;
        for (const skillId of unequipped) {
            const skill = SKILLS[skillId];
            const isUsable = canInvokeFromPanel
                && skill.panelInvoke
                && player.aether >= effectiveAetherCost(player, skill)
                && !checkSkillUsage(skill);
            const nameStyle = isUsable ? 'cursor:pointer;color:#b388ff;border:1px solid #7c4dff;border-radius:3px;padding:1px 6px;background:rgba(124,77,255,0.15)' : '';
            const dim = 'opacity:0.7';
            html += `<div class="skill-entry" style="cursor:pointer" data-equip="${skillId}">
                <div><span class="s-name" ${isUsable ? `data-use="${skillId}" style="${nameStyle}"` : `style="${dim}"`}>${skill.name}</span> <span class="s-cost" style="${dim}">(${skillCostLabel(skill, player)})</span></div>
                <div class="s-desc" style="${dim}">${skill.desc}</div>
                ${powerLine(skillId, dim)}
            </div>`;
        }
    }
    // Latent skills: learned but not trained — grayed and unavailable
    if (latent.length > 0) {
        html += `<div style="color:#888;margin-top:8px;margin-bottom:4px;font-size:11px">${say('skills_latent', {})}</div>`;
        for (const skillId of latent) {
            const skill = SKILLS[skillId];
            html += `<div class="skill-entry" style="opacity:0.4">
                <div><span class="s-name">${skill.name}</span> <span class="s-cost">(${skillCostLabel(skill, player)})</span></div>
                <div class="s-desc">${skill.desc}</div>
                ${powerLine(skillId)}
            </div>`;
        }
    }
    list.innerHTML = html;

    // Wire up equip/unequip
    list.querySelectorAll('[data-unequip]').forEach(el => {
        el.addEventListener('click', () => {
            const slot = parseInt(el.dataset.unequip);
            player.skills[slot] = null;
            updateSkillsPanel();
            updateSkillBar();
        });
    });
    list.querySelectorAll('[data-equip]').forEach(el => {
        el.addEventListener('click', (e) => {
            if (e.target.closest('[data-use]')) return; // don't equip when clicking Use
            const skillId = el.dataset.equip;
            const emptySlot = player.skills.indexOf(null);
            if (emptySlot >= 0) {
                player.skills[emptySlot] = skillId;
            } else {
                // No opening — swap into the last slot
                player.skills[SKILL_SLOTS - 1] = skillId;
            }
            updateSkillsPanel();
            updateSkillBar();
        });
    });
    // Wire up direct invoke from panel
    list.querySelectorAll('[data-use]').forEach(el => {
        el.addEventListener('click', (e) => {
            e.stopPropagation();
            activateSkill(el.dataset.use);
        });
    });
}

function updateInvPanel() {
    const disabled = isPlayerTurn() ? '' : ' disabled';
    document.getElementById('inv-gold').innerHTML = `<div style="color:#ffc107;margin-bottom:8px">${say('inv_gold', { gold: player.gold })}</div>`;
    const list = document.getElementById('inv-list');
    let html = '';

    // Show equipped items first
    for (const slot of [EQUIP_SLOT.WEAPON, EQUIP_SLOT.ARMOR, EQUIP_SLOT.ARTIFACT]) {
        const id = player.equipment[slot];
        if (!id) continue;
        const item = ALL_EQUIPMENT[id];
        if (!item) continue;
        html += `<div class="inv-item equipped">
            <div><span class="${itemRarityClass(item)}">${item.name}</span> <span style="color:#888">(${slot})</span><br>
            <span style="color:#aaa;font-size:11px">${itemStatLine(item)}</span></div>
            <button data-action="unequip" data-id="${id}" data-slot="${slot}"${disabled}>${say('btn_unequip', {})}</button>
        </div>`;
    }

    // Inventory items
    for (const id of player.inventory) {
        const item = ALL_EQUIPMENT[id];
        if (!item) continue;
        const slot = item.slot;
        html += `<div class="inv-item">
            <div><span class="${itemRarityClass(item)}">${item.name}</span> <span style="color:#888">(${slot})</span> ${compareToEquippedHtml(item)}<br>
            <span style="color:#aaa;font-size:11px">${itemStatLine(item)}</span></div>
            <button data-action="equip" data-id="${id}" data-slot="${slot}"${disabled}>${say('btn_equip', {})}</button>
        </div>`;
    }

    if (!html) html = `<div style="color:#555">${say('inv_no_items', {})}</div>`;
    list.innerHTML = html;

    list.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!isPlayerTurn()) return;
            const action = btn.dataset.action;
            const id = btn.dataset.id;
            const slot = btn.dataset.slot;
            if (action === 'equip') {
                equipFromInventory(id);
            } else if (action === 'unequip') {
                player.equipment[slot] = null;
                player.inventory.unshift(id);
            }
            clampPlayerVitals();
            updateInvPanel();
            updateCharPanel();
            updateHUD();
            updateSkillBar();
            render();
        });
    });
}

// Rarity class for an item's name: magical gear stands apart; mundane gear
// steps up by smith tier.
function itemRarityClass(item) {
    if (item.magical) return 'rar-magic';
    if (item.tier >= 3) return 'rar-fine';
    if (item.tier === 0) return 'rar-poor';
    return 'rar-common';
}

// The numeric stats worth comparing between two pieces of gear in the same slot.
const COMPARE_STATS = [
    { key: 'damage', label: 'stat_short_damage' },
    { key: 'range', label: 'stat_short_range' },
    { key: 'defense', label: 'stat_short_defense' },
];

// How an item's numbers differ from what's equipped in its slot, as HTML
// ("Dmg +2 Range −1"). Empty when the slot is empty or the numbers match.
function compareToEquippedHtml(item) {
    const equippedId = player.equipment[item.slot];
    if (!equippedId || equippedId === item.id) return '';
    const equipped = ALL_EQUIPMENT[equippedId];
    return COMPARE_STATS
        .filter(st => item[st.key] !== undefined && equipped[st.key] !== undefined)
        .map(st => ({ label: say(st.label, {}), diff: item[st.key] - equipped[st.key] }))
        .filter(d => d.diff !== 0)
        .map(d => `<span class="delta ${d.diff > 0 ? 'up' : 'down'}">${d.label} ${d.diff > 0 ? '+' : '−'}${Math.abs(d.diff)}</span>`)
        .join(' ');
}

function itemStatLine(item) {
    const parts = [];
    if (item.damage !== undefined) parts.push(say('stat_damage', { n: item.damage }));
    if (item.range) parts.push(say('stat_range', { n: item.range }));
    if (item.type === 'melee' || item.type === 'ranged') parts.push(say('mp_n', { n: weaponMpCost(item) }));
    if (item.defense !== undefined) parts.push(say('stat_defense', { n: item.defense }));
    if (item.special) {
        parts.push(itemSpecialText(item));
    }
    return parts.join(' | ');
}

// The shop's inspect pane: a fuller readout of one item than its terse row —
// name, slot, and full effect list — shown when a shop row is clicked.
// Puts a carried item on; whatever was in its slot goes to the front of the inventory.
// Shared by the Inventory panel and the smiths' sell lists.
function equipFromInventory(id) {
    const slot = ALL_EQUIPMENT[id].slot;
    const current = player.equipment[slot];
    if (current) player.inventory.unshift(current);
    player.equipment[slot] = id;
    player.inventory.splice(player.inventory.indexOf(id), 1);
}

// Gear changes can lower the maximums; HP and Aether never sit above them.
function clampPlayerVitals() {
    player.hp = Math.min(player.hp, player.maxHP());
    player.aether = Math.min(player.aether, player.maxAether());
}

function shopItemDetailHtml(item) {
    return `<span class="si-name ${itemRarityClass(item)}">${item.name}</span>`
        + ` <span style="color:#888">(${item.slot})</span> ${compareToEquippedHtml(item)}`
        + `<div class="si-stats">${itemStatLine(item)}</div>`;
}

// Side panels keyed by id → the function that refreshes their contents.
const SIDE_PANELS = {
    'char-panel': updateCharPanel,
    'skills-panel': updateSkillsPanel,
    'inv-panel': updateInvPanel,
    'quest-panel': updateQuestPanel,
};
let activePanel = 'char-panel';  // last panel selected via C/S/I/J — what the collapse button re-opens

function closeAllPanels() {
    Object.keys(SIDE_PANELS).forEach(id => document.getElementById(id).classList.add('hidden'));
    updateCollapseBtn();
}

function anyPanelOpen() {
    return Object.keys(SIDE_PANELS).some(id => !document.getElementById(id).classList.contains('hidden'));
}

function updateCollapseBtn() {
    const btn = document.getElementById('btn-collapse');
    if (!btn) return;
    const open = anyPanelOpen();
    btn.textContent = open ? '' : '☰';   // open: an up chevron, drawn in CSS
    btn.classList.toggle('open', open);
}

// Select a panel: always show it (never toggles off) — pressing S then S stays on Skills.
function showPanel(id) {
    activePanel = id;
    closeAllPanels();
    document.getElementById(id).classList.remove('hidden');
    SIDE_PANELS[id]();
    updateCollapseBtn();
}

// The ☰ / chevron button is the only hide/show control.
function toggleCollapse() {
    if (anyPanelOpen()) closeAllPanels();
    else showPanel(activePanel);
}

// ================================================================
// DIALOGS
// ================================================================

function dialogIsOpen() { return !document.getElementById('dialog-overlay').classList.contains('hidden'); }

// Takes the dialog down and hands the turn back to the player. A quest notice
// that was on display has now been read; the next one owed is shown.
function closeDialog() {
    document.getElementById('dialog-overlay').classList.add('hidden');
    changePhase('player');
    if (shownQuestNotice) questNotices.shift();
    shownQuestNotice = null;
    showQuestNotice();
}

function showDialog(title, bodyHtml, buttons) {
    changePhase('dialog');
    shownQuestNotice = null;      // whatever was on display is covered; a covered notice stays owed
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
            render();
            updateHUD();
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
    if (player.seenDialogs.has(key)) return;
    player.seenDialogs.add(key);
    showDialog(title, bodyHtml, buttons);
}

// Per-settlement text and the gold a restored settlement offers, keyed by POI type.
const SETTLEMENTS = {
    [POI.HAVEN]:   { titleKey: 'title_haven',   nameKey: 'word_haven',   gratitudeKey: 'gratitude_haven',   rewardKey: 'log_reward_haven',   reward: [5, 20] },
    [POI.VILLAGE]: { titleKey: 'title_village', nameKey: 'word_village', gratitudeKey: 'gratitude_village', rewardKey: 'log_reward_village', reward: [1, 10] }
};

function offerSettlementReward(originHexes) {
    for (const poi of world.pois) {
        const settlement = SETTLEMENTS[poi.type];
        if (!settlement) continue;
        if (!originHexes.some(h => hexDistance(poi.q, poi.r, h.q, h.r) <= SETTLEMENT_REWARD_RADIUS)) continue;
        const reward = Rando.int(settlement.reward[0], settlement.reward[1]);
        const symbol = POI_SYMBOLS[poi.type];
        const title = say(settlement.titleKey, { symbol });
        const msg = say(settlement.gratitudeKey, {});
        const thanks = say(settlement.rewardKey, { gold: reward });
        showDialog(title, `${msg}<p style="color:#ffc107">${say('offering', { gold: reward })}</p>`, [
            { label: say('btn_accept', {}), cls: 'primary', action: () => { player.gold += reward; victory.goldCollected += reward; victory.settlementsRestored++; logCombat(thanks, 'log-gold'); }},
            { label: say('btn_decline', {}) }
        ]);
        return true;
    }
    return false;
}

// First time the player reaches a given haven or hut, award +1 SP. Keyed on the
// POI id via seenDialogs so re-opening the menu (e.g. Back from Train) never
// double-grants.
function grantVisitSP(poi) {
    const key = 'sp:' + poi.id;
    if (player.seenDialogs.has(key)) return;
    player.seenDialogs.add(key);
    player.gainSP(1);
    logCombat(say('log_one_sp', {}), 'log-info');
    refreshOpenPanels();
}

function showHavenDialog(poi) {
    grantVisitSP(poi);
    showVerticalDialog(say(SETTLEMENTS[POI.HAVEN].titleKey, { symbol: POI_SYMBOLS[POI.HAVEN] }), say('haven_intro', {}), [
        {
            label: say('btn_rest', {}), cls: 'primary', action: () => {
                player.hp = player.maxHP();
                player.aether = player.maxAether();
                player.mp = 0;
                logCombat(say('log_fully_rested', {}), 'log-heal');
            }
        },
        { label: say('btn_weaponsmith', {}), action: () => showShopDialog(poi, 'weapon') },
        { label: say('btn_magicsmith', {}), action: () => showShopDialog(poi, 'magic') },
        { label: say('btn_train', {}), action: () => showTrainDialog() },
        { label: say('btn_quests', {}), action: () => showQuestsDialog(poi, '') },
        { label: say('btn_leave', {}) }
    ]);
}

// CROP_ICONS lives in config.js (used by bountiful_harvest in actions.js)

// Gem-drop chance as a Beta(2,2) hump over SP owned (sp / GEM_SP_SPAN): low up
// front, peaking at the midpoint, tapering to zero at GEM_SP_SPAN and staying
// there. 4·t·(1-t) is the unit-height Beta(2,2) shape; GEM_DROP_PEAK_CHANCE
// scales its midpoint height.
const GEM_DROP_PEAK_CHANCE = 0.25;
function skillGemDropChance() {
    if (player.sp >= GEM_SP_SPAN) return 0;
    const t = player.sp / GEM_SP_SPAN;
    return GEM_DROP_PEAK_CHANCE * 4 * t * (1 - t);
}

// On a kill, roll skillGemDropChance() to drop a skill gem on a passable hex near
// the fallen enemy — never on the kill hex, under the player, an existing gem, or
// a POI. Prefer adjacent; widen out to GEM_DROP_RADIUS only when nothing closer is free.
function trySpawnSkillGem(q, r) {
    if (!Rando.bool(skillGemDropChance())) return;
    const valid = hexesInRange(q, r, GEM_DROP_RADIUS).filter(n => {
        const h = world.getHex(n.q, n.r);
        return h && world.isPassable(h) && !h.poi && !h.skillGem
            && !(n.q === player.q && n.r === player.r)
            && !(n.q === q && n.r === r);
    });
    if (valid.length === 0) return;
    const scored = valid.map(n => ({ n, dist: hexDistance(q, r, n.q, n.r) }));
    const nearest = Math.min(...scored.map(s => s.dist));
    const spot = Rando.choice(scored.filter(s => s.dist === nearest)).n;
    world.getHex(spot.q, spot.r).skillGem = true;
    logCombat(say('log_gem_glints', {}), 'log-info');
}

function trySpawnVillageCrop(poi) {
    if (!Rando.bool(VILLAGE_CROP_CHANCE)) return;
    const candidates = hexNeighbors(poi.q, poi.r).filter(n => {
        const h = world.getHex(n.q, n.r);
        return h && world.isPassable(h) && h.goldDeposit <= 0;
    });
    if (candidates.length === 0) return;
    const spot = Rando.choice(candidates);
    const hex = world.getHex(spot.q, spot.r);
    hex.goldDeposit = Rando.int(...CROP_GOLD);
    hex.crop = Rando.choice(CROP_ICONS);
}

// Heal the given HP/AE amounts (capped at max) and burn remaining MP — shared by
// village Rest, Sanctuary and hut Rest. Each caller works out its own amounts.
function restHeal(hpAmt, aeAmt) {
    player.hp = Math.min(player.maxHP(), player.hp + hpAmt);
    player.aether = Math.min(player.maxAether(), player.aether + aeAmt);
    player.mp = 0;
    logCombat(say('log_rested', { hp: hpAmt, ae: aeAmt }), 'log-heal');
}

// Village Rest and Sanctuary: the same fraction of max HP and max AE, rounded down.
function restByFraction(fraction) {
    restHeal(Math.floor(player.maxHP() * fraction), Math.floor(player.maxAether() * fraction));
}

function showVillageDialog(poi) {
    trySpawnVillageCrop(poi);
    showVerticalDialog(say(SETTLEMENTS[POI.VILLAGE].titleKey, { symbol: POI_SYMBOLS[POI.VILLAGE] }), say('village_intro', {}), [
        { label: say('btn_rest', {}), cls: 'primary', action: () => { restByFraction(VILLAGE_REST_FRACTION); } },
        { label: say('btn_weaponsmith', {}), action: () => showShopDialog(poi, 'weapon') },
        { label: say('btn_quests', {}), action: () => showQuestsDialog(poi, '') },
        { label: say('btn_leave', {}) }
    ]);
}

// ---- Quest offers (docs/ONTOLOGY.md §4 "Opening the offer panel", §7 "What an offer card shows") ----

// The eight compass points as text keys, clockwise from east (screen y grows southward).
const COMPASS_KEYS = ['dir_e', 'dir_se', 'dir_s', 'dir_sw', 'dir_w', 'dir_nw', 'dir_n', 'dir_ne'];
function compassDirection(from, to) {
    const a = hexToPixel(from.q, from.r), b = hexToPixel(to.q, to.r);
    const octant = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4));
    return say(COMPASS_KEYS[(octant + COMPASS_KEYS.length) % COMPASS_KEYS.length], {});
}

// Where a haven or village lies from the hex `from`: its name ("this haven",
// "the village to the north-east") and a distance-and-direction line.
function settlementWhereText(from, poi) {
    const base = say(SETTLEMENTS[poi.type].nameKey, {});
    const distance = hexDistance(from.q, from.r, poi.q, poi.r);
    if (distance === 0) return { name: say('quest_anchor_here', { base }), where: say('quest_card_here', { base }) };
    return { name: say('quest_anchor_away', { base, direction: compassDirection(from, poi) }), where: hexAwayText(from, poi) };
}

// The straight distance and the compass point from one hex to another ("6 hexes north-east").
function hexAwayText(from, to) {
    const distance = hexDistance(from.q, from.r, to.q, to.r);
    const hexes = sayCount(distance, { one: 'word_hex', many: 'word_hexes' }, {});
    return say('quest_card_away', { distance, hexes, direction: compassDirection(from, to) });
}

// The distance-and-direction line from `from` to a hex a quest leads to: the
// settlement's own line when the hex is the settlement `poi`, which may read
// "At this haven", and a line of its own when `from` is on any other marked hex
// (a Rescue's party with enemies still near), not "0 hexes".
function questWhereText(from, hex, poi) {
    if (hex.q === poi.q && hex.r === poi.r) return settlementWhereText(from, poi).where;
    if (from.q === hex.q && from.r === hex.r) return say('quest_card_at_mark', {});
    return hexAwayText(from, hex);
}

// The hexes ordered by straight distance from `from`, nearest first.
function hexesByDistance(from, hexes) {
    return [...hexes].sort((a, b) => hexDistance(from.q, from.r, a.q, a.r) - hexDistance(from.q, from.r, b.q, b.r));
}

// A refusal's line; the locked one names the renown level the offer needs.
const questRefusalText = (key, offer) => say(key, textVarsFrom(key, { level: offer.level }));

// Name and level, as an offer card, the journal and the lapse dialog give them.
function questTitleText(offer) {
    return say('quest_card_title', { quest: questName(offer), level: offer.level });
}

// Name and level, with the def's tag beside it ("tight" on a Courier).
function questTitleHtml(offer) {
    const { tagKey } = QUEST_DEFS[offer.questId];
    const tag = tagKey ? ` <span class="qc-tag">${say(tagKey, {})}</span>` : '';
    return `<span class="qc-name">${questTitleText(offer)}</span>${tag}`;
}

// What the offer pays, from the function complete() pays by: the amounts at
// the reward level, with no mark on a windfall and no odds on the item.
function questRewardsText(offer) {
    const { gold, renown, sp, magicItem } = questRewards(offer);
    return say(magicItem ? 'quest_card_rewards_item' : 'quest_card_rewards', { gold, renown, sp });
}

// One offer of the settlement `poi` as a card; `index` is its place among the
// settlement's offers. The brief reads as the variant the offer drew for
// itself (offer.wording), so the card says the same thing each time it is drawn.
// Its distance and direction are to the farthest hex the quest leads out to,
// after the count of those hexes where the def has a line for it (a Gather).
function questCardHtml(poi, offer, index) {
    const def = QUEST_DEFS[offer.questId];
    const anchorPoi = world.poiById(offer.anchorPoiId);
    const anchor = settlementWhereText(poi, anchorPoi);
    const destinations = questTemplate(offer.questId).destinations(offer);
    const farthest = hexesByDistance(poi, destinations).at(-1);
    const count = def.countKey ? say(def.countKey, { n: destinations.length }) + ' ' : '';
    const why = quests.whyNotAccept(poi, offer);
    // Every reason that holds: a locked offer names the level it needs even while a quest is active.
    const locked = quests.canAccept(offer.level) ? null : 'why_quest_locked';
    const reason = [...new Set([why, locked])].filter(Boolean).map(key => questRefusalText(key, offer)).join(' ');
    return `<div class="quest-card">
        <div>${questTitleHtml(offer)}</div>
        <div class="qc-brief">${sayVariant(def.briefKey, offer.wording, { anchor: anchor.name })}</div>
        <div class="qc-facts">${count}${questWhereText(poi, farthest, anchorPoi)} · ${say('quest_card_timeout', { turns: questTimeout(questCtx, offer, poi) })}</div>
        <div class="qc-rewards">${questRewardsText(offer)}</div>
        <div class="qc-abandon">${say('quest_card_abandon', { renown: questAbandonCost(offer) })}</div>
        <div class="qc-foot"><span class="qc-why">${reason}</span><button data-accept="${index}" ${why ? 'disabled' : ''}>${say('btn_accept', {})}</button></div>
    </div>`;
}

// The offers of the settlement the warrior is at, each with an Accept button.
// Opening it works out the settlement's 'random' slots. `notice` is a line
// shown above the list ('' for none): a withdrawn offer says so there. Reading
// the offers and accepting one are free; Done leaves MP alone.
function showQuestsDialog(poi, notice) {
    const slots = quests.offersAt(poi);
    const noticeHtml = notice ? `<div class="quest-notice">${notice}</div>` : '';
    const listHtml = slots.length === 0
        ? `<div class="quest-none">${say('quest_none_on_offer', {})}</div>`
        : '<div class="shop-scroll">' + slots.map((slot, i) => questCardHtml(poi, slot.offer, i)).join('') + '</div>';
    const body = noticeHtml + listHtml;
    showDialog(say('title_quests', { symbol: POI_SYMBOLS[poi.type] }), body, [{ label: say('btn_done', {}) }]);
    document.getElementById('dialog-box').classList.add('dialog-wide');

    document.getElementById('dialog-body').querySelectorAll('button[data-accept]').forEach(btn => {
        btn.addEventListener('click', () => {
            const slot = slots[parseInt(btn.dataset.accept)];
            const offer = slot.offer;
            const result = acceptQuest(poi, slot);
            // Refused: the offer was withdrawn (accept rolled its slot), so the list is drawn again.
            if (!result.accepted) { showQuestsDialog(poi, questRefusalText(result.why, offer)); return; }
            closeDialog();
            render();
            checkEndTurn();
        });
    });
}

// ---- The quest journal (docs/ONTOLOGY.md §7 "What the journal shows") ----

// The active quest as the journal shows it: where things lie is told from the
// warrior, and the goal's count is live. Its distance and direction are to the
// nearest hex the quest marks.
function activeQuestHtml(quest) {
    const template = questTemplate(quest.questId);
    const anchorPoi = world.poiById(quest.anchorPoiId);
    const anchor = settlementWhereText(player, anchorPoi);
    const source = settlementWhereText(player, world.poiById(quest.sourcePoiId));
    const goalFacts = template.goalFacts(questCtx, quest);
    const nearest = hexesByDistance(player, template.markHexes(quest))[0];
    return `<div class="quest-card">
        <div>${questTitleHtml(quest)}</div>
        <div class="qc-facts">${say('journal_source', { source: source.name })}</div>
        <div class="qc-goal">${say(template.goalKey(quest), { ...goalFacts, base: anchor.name })}</div>
        <div class="qc-facts">${questWhereText(player, nearest, anchorPoi)}</div>
        <div class="qc-turns">${say('journal_turns_left', { turns: quest.timeoutTurn - turn })}</div>
        <div class="qc-rewards">${questRewardsText(quest)}</div>
        <div class="qc-foot"><span class="qc-abandon">${say('quest_card_abandon', { renown: questAbandonCost(quest) })}</span><button${isPlayerTurn() ? '' : ' disabled'}>${say('btn_abandon', {})}</button></div>
    </div>`;
}

// Renown points, the level they make, and the points the next level needs
// (nothing at the top level).
function renownHtml() {
    const next = quests.renownNextLevel();
    const nextHtml = next ? `<div class="qr-next">${say('journal_next_level', next)}</div>` : '';
    return `<div>${say('journal_renown', { points: quests.renown })}</div>
        <div>${say('journal_renown_level', { level: quests.renownLevel() })}</div>${nextHtml}`;
}

function updateQuestPanel() {
    const active = document.getElementById('quest-active');
    active.innerHTML = quests.active ? activeQuestHtml(quests.active) : `<div class="quest-none">${say('journal_none', {})}</div>`;
    document.getElementById('quest-renown').innerHTML = renownHtml();
    active.querySelectorAll('button').forEach(btn => btn.addEventListener('click', confirmAbandonQuest));
}

// Abandon in the journal: asks once, stating the cost. Abandoning costs no MP.
function confirmAbandonQuest() {
    if (!isPlayerTurn()) return;
    const quest = quests.active;
    showDialog(say('title_abandon_quest', {}),
        say('quest_abandon_confirm', { quest: questName(quest), renown: questAbandonCost(quest) }),
        [{ label: say('btn_keep_quest', {}) },
         { label: say('btn_abandon', {}), cls: 'btn-primary', action: abandonQuest }]);
}

// ---- Quest notices: the reward dialog and the lapse dialog (docs/ONTOLOGY.md §7 Events) ----
// A quest can end where its dialog cannot show at once: with another dialog
// up (a delivery lands on the settlement's own menu) or outside the player
// phase (the timeout passes on turn advance). So a notice is owed: it waits
// until the player phase has no dialog showing, and stays owed until it is
// closed while on display, so a dialog that opens over it (a level-up) does
// not lose it. Notices are not saved. The list is with the game state above.

function clearQuestNotices() {
    questNotices.length = 0;
    shownQuestNotice = null;
}

function oweQuestNotice(notice) {
    questNotices.push(notice);
    showQuestNotice();
}

function showQuestNotice() {
    if (questNotices.length === 0 || !isPlayerTurn() || dialogIsOpen()) return;
    const notice = questNotices[0];
    showDialog(notice.title, notice.body, [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
    shownQuestNotice = notice;
}

// The reward dialog: the gains, the renown they leave, and a level rise if there was one.
function questRewardNotice(reward, levelBefore) {
    const level = quests.renownLevel();
    const lines = [
        `<div>${questTitleHtml(reward.quest)}</div>`,
        `<div class="qc-rewards">${say('quest_reward_gains', { gold: reward.gold, renown: reward.renown, sp: reward.sp })}</div>`,
        reward.item ? `<div class="qc-rewards">${say('quest_reward_item', { item: reward.item.name })}</div>` : '',
        `<div class="qc-facts">${say('quest_reward_renown', { points: quests.renown, level })}</div>`,
        level > levelBefore ? `<div class="qc-rise">${say('quest_reward_level_rise', { level })}</div>` : '',
    ];
    return { title: say('title_quest_complete', {}), body: `<div class="quest-card quest-result">${lines.join('')}</div>` };
}

// The lapse dialog: a line of prose, then the quest and the renown it cost.
function questLapseNotice(lapse) {
    return { title: say('title_quest_lapsed', {}),
        body: say('quest_lapse_prose', {}) + say('quest_lapse_body', { quest: questTitleText(lapse.quest), renown: lapse.renownLost }) };
}

// Sanctuary skill: rest in place in one cast — heal half HP/AE, roll the usual
// crop chance, end turn (MP spent to 0). No dialog, no persistent POI.
function invokeSanctuary() {
    logCombat(say('log_sanctuary', {}), 'log-heal');
    trySpawnVillageCrop({ q: player.q, r: player.r });
    const sanct = effectiveSkill(SKILLS.sanctuary, player.rankOf('sanctuary'));
    restByFraction(1 / sanct.effectStrength);
}

// A Wise Man's Hut, case by case: its assigned optional skill if the player
// lacks it, then HUT_REROLL_CHANCE per turn visited to dig up a fresh skill from the
// obtainable pool (optional only; never core, held out, shop or scroll-taken),
// which becomes the hut's standing assignment. Huts are never spent: camping
// one until the roll hits is fine. Separately, HUT_GIFT_CHANCE per
// turn visited the sage hands over a magic item instead, leaving the hut's skill state
// untouched for the next visit. Every outcome ends in showHutMenu, the one place
// a hut dialog opens; Rest there is a small, unlimited heal (see hutRest).
function showHutDialog(poi) {
    grantVisitSP(poi);

    // The gift and reroll chances are rolled once per hut per turn, so leaving and
    // stepping back in on the same turn is not another try.
    const firstVisitThisTurn = poi.rolledTurn !== turn;
    poi.rolledTurn = turn;

    if (firstVisitThisTurn && Rando.bool(HUT_GIFT_CHANCE)) { giveHutGift(); return; }

    if (poi.skill && !player.learnedSkills.has(poi.skill)) { offerHutLesson(poi.skill); return; }

    const foundId = firstVisitThisTurn && Rando.bool(HUT_REROLL_CHANCE) ? skillLibrary.rerollHutSkill(player.learnedSkills) : null;
    if (foundId) { poi.skill = foundId; offerHutLesson(foundId); return; }

    showHutMenu(say('sage_peers', {}) + `<div style="color:#a1887f">${say('sage_nothing', {})}</div>`, null);
}

// The hut dialog: Learn (only when a lesson is offered; null otherwise), Rest,
// Train, Leave, stacked like the village menu.
function showHutMenu(bodyHtml, learnButton) {
    const lesson = learnButton ? [learnButton] : [];
    showVerticalDialog(hutTitle(), bodyHtml, [
        ...lesson,
        { label: say('btn_rest', {}), action: hutRest },
        { label: say('btn_train', {}), action: () => showTrainDialog() },
        { label: say('btn_leave', {}) }
    ]);
}

// Hut Rest: a quarter of max HP rounded down (at least 1), half of max AE rounded up.
function hutRest() {
    restHeal(
        Math.max(1, Math.floor(player.maxHP() * HUT_REST_HP_FRACTION)),
        Math.ceil(player.maxAether() * HUT_REST_AE_FRACTION));
}

// The sage's gift: a random magic item straight into the inventory.
function giveHutGift() {
    const item = MagicItems.roll();
    player.inventory.push(item.id);
    logCombat(say('log_sage_gift', { item: item.name }), 'log-gold');
    showHutMenu(say('sage_rummages', {}) + `<div style="color:#a1887f">${say('sage_gift', {})}</div><p style="color:#e040fb">${say('gift_item', { item: item.name })}</p>`, null);
}

function hutTitle() {
    return say('title_hut', { symbol: POI_SYMBOLS[POI.HUT] });
}

// The hut's lesson for one skill: the sage's pitch plus the Learn button.
function offerHutLesson(teachId) {
    const skill = SKILLS[teachId];
    showHutMenu(
        say('sage_eyes_light', {}) + `<div style="color:#b388ff">${say('sage_teach', { skill: skill.name })}</div>${skillBlurbHtml(skill)}`,
        {
            label: say('btn_learn', {}), cls: 'primary', action: () => {
                learnSkill(teachId);
                player.mp = 0;
                logCombat(say('log_sage_teaches', { skill: skill.name }), 'log-info');
            }
        });
}

// Stepping onto a scroll claims its skill and consumes the scroll. Every scroll
// carries a skill nothing else gives (core, story or RETURN), so a scroll with no
// skill, or one the player already knows, is a bug.
function pickUpScroll(poi) {
    if (!poi.skill) throw new Error(`scroll at ${poi.q},${poi.r} carries no skill`);
    if (player.learnedSkills.has(poi.skill)) throw new Error(`scroll at ${poi.q},${poi.r} teaches known skill ${poi.skill}`);
    const skill = SKILLS[poi.skill];
    world.removePoi(poi);
    learnSkill(poi.skill, { active: true });

    logCombat(say('log_scroll_learn', { skill: skill.name }), 'log-info');

    const intro = poi.skill === 'return' ? say('scroll_return', {}) + say('scroll_return_how', {}) : say('scroll_learn', {});
    showDialog(say('title_scroll', { skill: skill.name }),
        intro +
        skillBlurbHtml(skill) +
        `<p style="color:#aaa;font-size:12px">${say('scroll_added', {})}</p>`,
        [{ label: say('btn_continue', {}), cls: 'btn-primary' }]);
}

// Haven shops are split into two smiths. Each shows a different slice of the
// same shopItems list (by magical/non-magical); skills are arcane knowledge so
// they live with the Magicsmith. The Sell section is identical in both.
const SMITHS = {
    weapon: { titleKey: 'title_weaponsmith', greetKey: 'shop_greet_weapon', itemFilter: equip => !equip.magical, showSkills: false, sellAll: true },
    magic:  { titleKey: 'title_magicsmith',  greetKey: 'shop_greet_magic',  itemFilter: equip => equip.magical,   showSkills: true,  sellAll: false },
};

function showShopDialog(poi, kind) {
    if (Rando.bool(SHOP_NEW_ITEM_CHANCE)) {
        const newItem = MagicItems.roll();
        poi.shopItems.push(newItem);
        logCombat(say('log_shop_new_item', { item: newItem.name }), 'log-info');
    }
    renderShopDialog(poi, kind);
}

// Draws the shop without the new-stock roll, so a free action (Equip) can redraw it.
function renderShopDialog(poi, kind) {
    const smith = SMITHS[kind];
    let bodyHtml = say(smith.greetKey, {});
    bodyHtml += `<div style="margin-bottom:8px;color:#ffc107" data-gold-display>${say('shop_gold', { gold: player.gold })}</div>`;
    bodyHtml += '<div class="shop-scroll">';
    const owned = new Set([...Object.values(player.equipment).filter(Boolean), ...player.inventory]);
    for (const item of poi.shopItems) {
        const equip = ALL_EQUIPMENT[item.id];
        if (!equip) continue;
        if (owned.has(item.id)) continue;
        if (!smith.itemFilter(equip)) continue;
        const shopPrice = item.price;
        bodyHtml += `<div class="shop-item" data-detail="${item.id}">
            <div><span class="${itemRarityClass(equip)}">${item.name}</span> ${compareToEquippedHtml(equip)}<br><span style="color:#aaa;font-size:11px">${itemStatLine(equip)}</span></div>
            <button data-id="${item.id}" data-price="${shopPrice}" ${player.gold < shopPrice ? 'disabled' : ''}>${say('btn_buy', { gold: shopPrice })}</button>
        </div>`;
    }

    // Shop-only skills (Magicsmith only), listed after items
    const skillsForSale = smith.showSkills
        ? skillLibrary.shopSkills(player.learnedSkills)
        : [];
    if (skillsForSale.length > 0) {
        bodyHtml += `<div style="margin-top:12px;border-top:1px solid #333;padding-top:8px"><strong>${say('shop_skills', {})}</strong></div>`;
        for (const skill of skillsForSale) {
            bodyHtml += `<div class="shop-item">
                <div><span style="color:#ffd700">${skill.name}</span><br><span style="color:#aaa;font-size:11px">${skill.desc}</span></div>
                <button data-buy-skill="${skill.id}" data-price="${skill.shopPrice}" ${player.gold < skill.shopPrice ? 'disabled' : ''}>${say('btn_buy', { gold: skill.shopPrice })}</button>
            </div>`;
        }
    }

    // Sell section — each smith only buys back the kind of gear it deals in.
    const sellable = player.inventory.filter(id => { const it = ALL_EQUIPMENT[id]; return it && smith.itemFilter(it); });
    if (sellable.length > 0) {
        bodyHtml += `<div style="margin-top:12px;border-top:1px solid #333;padding-top:8px"><strong>${say('shop_sell', {})}</strong></div>`;
        if (smith.sellAll) {
            const sellAllTotal = sellable.reduce((sum, id) => sum + sellPrice(ALL_EQUIPMENT[id]), 0);
            bodyHtml += `<div class="shop-item">
                <div style="color:#aaa">${say('shop_sell_all_items', {})}</div>
                <button data-sell-all-nm data-price="${sellAllTotal}">${say('btn_sell_all', { gold: sellAllTotal })}</button>
            </div>`;
        }
        for (let i = 0; i < player.inventory.length; i++) {
            const id = player.inventory[i];
            const item = ALL_EQUIPMENT[id];
            if (!item) continue;
            if (!smith.itemFilter(item)) continue;
            const sp = sellPrice(item);
            bodyHtml += `<div class="shop-item" data-detail="${id}">
                <div class="${itemRarityClass(item)}">${item.name}</div>
                <span class="shop-actions">
                    <button data-shop-equip="${id}">${say('btn_equip', {})}</button>
                    <button data-sell="${id}" data-sell-idx="${i}" data-price="${sp}">${say('btn_sell', { gold: sp })}</button>
                </span>
            </div>`;
        }
    }

    bodyHtml += '</div>'; // .shop-scroll
    bodyHtml += `<div class="shop-info" data-shop-info><span class="si-hint">${say('shop_hint', {})}</span></div>`;

    showDialog(say(smith.titleKey, { symbol: POI_SYMBOLS[poi.type] || POI_SYMBOLS[POI.HAVEN] }), bodyHtml, [{ label: say('btn_done', {}), action: () => { player.mp = 0; } }]);

    // Wire up buy/sell buttons
    const body = document.getElementById('dialog-body');

    // Clicking a row (anywhere but its buy/sell button) inspects the item below.
    const infoPane = body.querySelector('[data-shop-info]');
    body.querySelectorAll('.shop-item[data-detail]').forEach(row => {
        row.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            const item = ALL_EQUIPMENT[row.dataset.detail];
            if (item && infoPane) infoPane.innerHTML = shopItemDetailHtml(item);
        });
    });
    body.querySelectorAll('button[data-buy-skill]').forEach(btn => {
        btn.addEventListener('click', () => {
            const skillId = btn.dataset.buySkill;
            const price = parseInt(btn.dataset.price);
            if (player.gold < price) return;
            player.gold -= price;
            learnSkill(skillId);
            logCombat(say('log_bought_skill', { skill: SKILLS[skillId].name }), 'log-gold');
            refreshOpenPanels();
            showShopDialog(poi, kind);
        });
    });
    body.querySelectorAll('button[data-id]').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            const price = parseInt(btn.dataset.price);
            if (player.gold >= price) {
                player.gold -= price;
                player.inventory.push(id);
                logCombat(say('log_bought', { item: ALL_EQUIPMENT[id].name }), 'log-gold');
                refreshOpenPanels();
                showShopDialog(poi, kind); // refresh
            }
        });
    });
    const sellAllBtn = body.querySelector('button[data-sell-all-nm]');
    if (sellAllBtn) {
        sellAllBtn.addEventListener('click', () => {
            const total = parseInt(sellAllBtn.dataset.price);
            const sold = [];
            for (let i = player.inventory.length - 1; i >= 0; i--) {
                const it = ALL_EQUIPMENT[player.inventory[i]];
                if (it && smith.itemFilter(it)) {
                    sold.push(it.name);
                    player.inventory.splice(i, 1);
                }
            }
            player.gold += total;
            logCombat(say('log_sold_all', { n: sold.length, gold: total }), 'log-gold');
            // Remove the sold rows and the sell-all button itself
            body.querySelectorAll('button[data-sell]').forEach(b => {
                const it = ALL_EQUIPMENT[b.dataset.sell];
                if (it && smith.itemFilter(it)) b.closest('.shop-item').remove();
            });
            sellAllBtn.closest('.shop-item').remove();
            // Reindex remaining sell buttons
            body.querySelectorAll('button[data-sell-idx]').forEach((b, i) => { b.dataset.sellIdx = i; });
            const goldDisplay = body.querySelector('[data-gold-display]');
            if (goldDisplay) goldDisplay.textContent = say('shop_gold', { gold: player.gold });
            body.querySelectorAll('button[data-id]').forEach(b => {
                b.disabled = player.gold < parseInt(b.dataset.price);
            });
            refreshOpenPanels();
        });
    }
    body.querySelectorAll('button[data-shop-equip]').forEach(btn => {
        btn.addEventListener('click', () => {
            equipFromInventory(btn.dataset.shopEquip);
            clampPlayerVitals();
            updateSkillBar();
            refreshOpenPanels();
            renderShopDialog(poi, kind);
        });
    });
    body.querySelectorAll('button[data-sell]').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.sell;
            const price = parseInt(btn.dataset.price);
            const rmIdx = parseInt(btn.dataset.sellIdx);
            player.inventory.splice(rmIdx, 1);
            player.gold += price;
            logCombat(say('log_sold', { item: ALL_EQUIPMENT[id].name, gold: price }), 'log-gold');
            // Remove just this row and update gold display
            btn.closest('.shop-item').remove();
            const goldDisplay = body.querySelector('[data-gold-display]');
            if (goldDisplay) goldDisplay.textContent = say('shop_gold', { gold: player.gold });
            // Shift down indices of remaining sell buttons after the removed one
            body.querySelectorAll('button[data-sell-idx]').forEach(b => {
                const idx = parseInt(b.dataset.sellIdx);
                if (idx > rmIdx) b.dataset.sellIdx = idx - 1;
            });
            // Re-enable buy buttons player can now afford
            body.querySelectorAll('button[data-id]').forEach(b => {
                b.disabled = player.gold < parseInt(b.dataset.price);
            });
            refreshOpenPanels();
        });
    });
}

// ---- Skill summaries (shared by the Skills overlay and the Train panel) ----
// One model, so the two panels can't drift apart from each other or from the
// real formulas. The score, the expected output of a SINGLE hit on ONE target,
// comes from the skill's SKILL_FORMULAS entry in actions.js, the same function
// its execute*() calls. Each SKILL_POWER entry is only the terse factors text
// for the rank-resolved skill `e`: AoE radius, multi-hit, chains and riders
// are shown there, never folded into the score.
const SKILL_POWER = {
    // Flat: base damage + a stat.
    cosmic_bolt:     e => say('pow_cosmic_bolt', { base: e.baseDamage }),
    shockwave:       e => say('pow_shockwave', { base: e.baseDamage, range: e.range }),
    piercing_shot:   e => say('pow_piercing_shot', { base: e.baseDamage }),
    breach_pulse:    e => say('pow_breach_pulse', { base: e.baseDamage, range: e.range }),
    chain_lightning: e => say('pow_chain_lightning', { base: e.baseDamage, n: e.hitCount }),
    meteor:          e => say('pow_meteor', { base: e.baseDamage, radius: e.effectStrength }),
    starfall:        e => say('pow_starfall', { base: e.baseDamage, range: e.range }),
    void_salvo:      e => say('pow_void_salvo', { base: e.baseDamage, n: e.hitCount }),
    ricochet:        e => say('pow_ricochet', { base: e.baseDamage, n: e.hitCount }),
    lifedrain_blast: e => say('pow_lifedrain_blast', { base: e.baseDamage, range: e.range, n: e.hpPerHit }),
    aether_blast:    e => say('pow_aether_blast', { base: e.baseDamage, range: e.range, n: e.aetherPerHit }),
    havens_light:    e => say('pow_havens_light', { base: e.baseDamage, range: e.range }),
    // Weapon-scaling melee.
    void_strike:     e => say('pow_void_strike', { mult: (e.effectStrength / 5).toFixed(1) }),
    siphon_strike:   e => say('pow_siphon_strike', { mult: (e.effectStrength / 10).toFixed(1) }),
    execute:         e => say('pow_execute', { mult: (e.effectStrength / 10).toFixed(1) }),
    dimensional_rend:e => say('pow_dimensional_rend', { mult: (e.effectStrength / 5).toFixed(1), hp: rendHpCost(e) }),
    sweep:           e => say('pow_sweep', { n: e.hitCount }),
    stun_blow:       e => say('pow_stun_blow', { n: e.effectStrength }),
    immolate:        e => say('pow_immolate', { n: e.effectStrength }),
    sundering_blow:  e => say('pow_sundering_blow', { n: e.effectStrength }),
    // Heal.
    mending_light:   e => say('pow_mending_light', { n: e.effectStrength }),
    // No score. Untiered, but range scales with character level (see executeRestore).
    restore:         () => say('stat_range', { n: RESTORE_BASE_RANGE + Math.floor(player.level / RESTORE_LEVELS_PER_RANGE) }),
};

// Per-skill rendering of the effectStrength axis for utility skills that aren't
// in SKILL_POWER (no damage/heal score). effectStrength means something different
// per skill, so the trickiness is centralized here keyed by skill id.
const EFFECT_STRENGTH_DISPLAY = {
    sprint:           es => say('es_sprint', { n: es }),
    dodge:            es => say('es_dodge', { n: es }),
    warp_shield:      es => say('es_warp_shield', { n: es * 10 }),
    reflect:          es => say('es_reflect', { n: es * 10 }),
    channel:          es => say('es_channel', { n: es }),
    aether_tap:       es => say('es_aether_tap', { n: es }),
    skill_seek:       es => say('es_skill_seek', { n: es }),
    sanctuary:        es => say('es_sanctuary', { n: es }),
    loot:             es => say('es_loot', { mult: (es / 10).toFixed(1) }),
};

// Unified summary of a skill at its current rank with current stats: an optional
// power score (expected damage/heal of one hit on one target) plus a terse list
// of the factors that drive it. null for untiered ("just do it") skills.
function skillSummary(skillId) {
    const def = SKILLS[skillId];
    const eff = effectiveSkill(def, player.rankOf(skillId));
    const factorsText = SKILL_POWER[skillId];
    if (factorsText) {
        const formula = SKILL_FORMULAS[skillId];
        const score = formula ? formula(eff, player.stats, matchedWeaponDamage(player, eff)) : null;
        return { score, factors: factorsText(eff) };
    }
    if (!def.tiers) return null;
    const factors = def.scales.map(axis => {
        if (axis === 'baseDamage') return say('stat_damage', { n: eff.baseDamage });
        if (axis === 'range') return say('stat_range', { n: eff.range });
        if (axis === 'hitCount') return say('pow_hits', { n: eff.hitCount });
        return EFFECT_STRENGTH_DISPLAY[skillId] ? EFFECT_STRENGTH_DISPLAY[skillId](eff.effectStrength) : '';
    }).filter(Boolean).join(' · ');
    return { score: null, factors };
}

// A skill introduced in a dialog (sage, scroll): what it does, then its cost as a
// quiet footnote.
function skillBlurbHtml(skill) {
    return `<p class="s-desc">${skill.desc}</p><p class="s-cost">(${skillCostLabel(skill, player)})</p>`;
}

// The summary as a one-line HTML fragment, shared by both panels. Empty string
// for untiered skills (their prose desc carries everything).
function skillSummaryHtml(skillId) {
    const sum = skillSummary(skillId);
    if (!sum || !sum.factors) return '';
    // Weapon class, marked at the end of the line: bow for ranged-weapon skills,
    // dagger for melee-weapon skills, comet for "direct" skills that fire from
    // nothing (no weapon leveraged), whatever stat they scale with.
    const glyph = { ranged: ' 🏹', melee: ' 🗡️', direct: ' ☄️' }[SKILLS[skillId].weaponClass] || '';
    const score = sum.score != null ? `<span class="s-pow">⚔ ${sum.score}</span> ` : '';
    return `${score}<span class="s-fac">${sum.factors}</span>${glyph}`;
}

// Skills-overlay row: the shared summary as a styled line, or nothing for
// untiered skills. `dim` carries the row's dimming style, if any.
function powerLine(skillId, dim = '') {
    const html = skillSummaryHtml(skillId);
    return html ? `<div class="s-power" style="${dim}">${html}</div>` : '';
}

// A skill's rank as an insignia, not a number: 1–2 small stars, a single big
// star at 3, a big star flanked by flower punctuation at 4, and a big star
// flanked by floral hearts at 5 (left one mirrored).
function rankInsignia(rank) {
    if (rank >= SKILL_MAX_RANK) return '<span class="rank-fl rank-fl-l">❧</span><span class="rank-lg">★</span><span class="rank-fl">❧</span>';
    if (rank === 4) return '<span class="rank-fl">⁕</span><span class="rank-lg">★</span><span class="rank-fl">⁕</span>';
    if (rank === 3) return '<span class="rank-lg">★</span>';
    return `<span class="rank-sm">${'★'.repeat(Math.max(1, rank))}</span>`;
}

// The box below the train list: the last-touched skill's name, state, prose
// description, and current-rank values — the same content the Skills overlay shows.
function trainInfoHtml(skillId) {
    if (!skillId || !player.learnedSkills.has(skillId)) {
        return `<span class="ti-hint">${say('train_hint', {})}</span>`;
    }
    const def = SKILLS[skillId];
    const active = player.activeSkills.has(skillId);
    const state = !active ? say('train_state_latent', {}) : (def.tiers ? rankInsignia(player.rankOf(skillId)) : say('train_state_trained', {}));
    const summary = skillSummaryHtml(skillId);
    const vals = summary ? `<div class="ti-vals">${summary}</div>` : '';
    return `<div><span class="ti-name">${def.name}</span> <span style="color:#888">${state}</span></div>`
        + `<div class="ti-desc">${def.desc}</div>${vals}`;
}

let lastTrainSkill = null;

// Train panel: learned skills as a dual list — latent (left) vs trained (right,
// usable). → trains or levels up a skill (rising SP cost); ← levels it down or
// makes it latent. The info box previews whatever row was last clicked.
function showTrainDialog() {
    // freeAttune skills are always-on and cost no SP, so they have no place in the
    // Train (SP allocation) list — keep them out so they can't be made latent.
    const learned = [...player.learnedSkills].filter(id => !SKILLS[id].freeAttune).sort((a, b) => SKILLS[a].name.localeCompare(SKILLS[b].name));
    const free = player.freeSP();
    let body = `<p style="color:#aaa;font-size:12px">${say('train_help', {})}</p>`;
    body += `<p style="color:${free > 0 ? '#b388ff' : '#888'};font-size:13px">${say('train_sp', { free, applied: player.appliedSP(), max: MAX_SP, sp: player.sp })}</p>`;
    body += '<div class="train-scroll">';
    body += `<div class="train-row train-head-row"><div class="train-side">${say('train_col_latent', {})}</div><div class="train-mid"></div><div class="train-side right">${say('train_col_trained', {})}</div></div>`;
    for (const id of learned) {
        const def = SKILLS[id];
        const active = player.activeSkills.has(id);
        const rank = player.rankOf(id);
        const tiered = !!def.tiers;
        const lvl = (active && tiered) ? ' ' + rankInsignia(rank) : '';
        // → advances: trains a latent skill, or levels up an active tiered one.
        // Dead (dimmed) at max rank, on untiered active skills, or with no free SP.
        // Each step costs the target rank (+1, +2, +3, +4, +5); activating costs 1.
        const advanceCost = active ? rank + 1 : 1;
        let canAdvance, advTitle;
        if (!active) {
            canAdvance = free >= 1;
            advTitle = say(canAdvance ? 'train_tip_train' : 'train_tip_need_one', {});
        } else if (!tiered) {
            canAdvance = false;
            advTitle = say('train_tip_no_levels', {});
        } else if (rank >= SKILL_MAX_RANK) {
            canAdvance = false;
            advTitle = say('train_tip_max', {});
        } else {
            canAdvance = free >= advanceCost;
            advTitle = say(canAdvance ? 'train_tip_level_up' : 'train_tip_need', { n: advanceCost });
        }
        const advance = canAdvance
            ? `<button class="train-arrow" data-advance="${id}" title="${advTitle}">→</button>`
            : `<span class="train-arrow" style="opacity:0.3;cursor:default" title="${advTitle}">→</span>`;
        // ← steps the rank down, dropping to latent from level 1.
        const reduceBtn = active ? `<button class="train-arrow" data-reduce="${id}" title="${say(rank > 1 ? 'train_tip_level_down' : 'train_tip_make_latent', {})}">←</button>` : '';
        body += `<div class="train-row" data-row="${id}">`
            + `<div class="train-side">${active ? '' : def.name}</div>`
            + `<div class="train-mid">${reduceBtn}${advance}</div>`
            + `<div class="train-side right">${active ? def.name + lvl : ''}</div>`
            + '</div>';
    }
    body += '</div>';
    body += `<div class="train-info">${trainInfoHtml(lastTrainSkill)}</div>`;
    showDialog(say('title_train', { symbol: POI_SYMBOLS[POI.HAVEN] }), body, [
        { label: say('btn_done', {}), action: () => { player.mp = 0; } }
    ]);
    document.getElementById('dialog-box').classList.add('dialog-wide');
    const root = document.getElementById('dialog-body');
    // Rebuilding the dialog recreates the scroll container, so preserve its
    // position or the list jumps to the top on every level change.
    const rerender = () => {
        const prev = root.querySelector('.train-scroll');
        const top = prev ? prev.scrollTop : 0;
        refreshOpenPanels();
        updateSkillBar();
        showTrainDialog();
        const next = root.querySelector('.train-scroll');
        if (next) next.scrollTop = top;
    };
    const advance = (id) => {
        const active = player.activeSkills.has(id);
        if (active && (!SKILLS[id].tiers || player.rankOf(id) >= SKILL_MAX_RANK)) return;
        const targetRank = active ? player.rankOf(id) + 1 : 1;
        if (player.freeSP() < targetRank) return;  // step cost = target rank
        if (active) player.skillRanks[id] = targetRank;
        else setSkillActive(id, true);
        lastTrainSkill = id;
        rerender();
    };
    const reduceRank = (id) => {
        if (!player.activeSkills.has(id)) return;
        if (player.rankOf(id) > 1) {
            player.skillRanks[id] = player.rankOf(id) - 1;
        } else {
            setSkillActive(id, false);
        }
        lastTrainSkill = id;
        rerender();
    };
    // Arrows level the skill (and re-render); clicking the row itself only
    // previews the skill in the info box, so stop arrow clicks from bubbling.
    root.querySelectorAll('[data-advance]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); advance(btn.dataset.advance); }));
    root.querySelectorAll('[data-reduce]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); reduceRank(btn.dataset.reduce); }));
    root.querySelectorAll('[data-row]').forEach(rowEl => rowEl.addEventListener('click', () => {
        lastTrainSkill = rowEl.dataset.row;
        root.querySelector('.train-info').innerHTML = trainInfoHtml(lastTrainSkill);
    }));
}

function ruinEnemiesNearby(poi) {
    return em.enemies.some(e => hexDistance(e.q, e.r, poi.q, poi.r) <= RUIN_CLEAR_RADIUS);
}

// Ruins are deliberately tougher than the surrounding field: same Maw-distance
// gradient as wildlife, biased up by RUIN_TIER_BIAS so the modal creature is
// a rung above what's wandering nearby. The Gaussian tail still allows surprise
// elite encounters even at far ruins.
const RUIN_TIER_BIAS = 2;

function spawnRuinCreatures(poi) {
    if (Object.keys(em.creatureDefs).length === 0) return 0;
    const spots = em.freeHexesAround(world, poi.q, poi.r, RUIN_CLEAR_RADIUS, player);
    const peak = Math.min(NUM_CREATURE_TIERS - 1, mawDistancePeak(poi.q, poi.r) + RUIN_TIER_BIAS);
    const weights = spawnTierWeights(em.creatureDefs, peak);
    const budget = player.level * RUIN_MIGHT_PER_LEVEL;
    return em.spawnToThreat(() => Rando.weighted(weights), spots, budget).length;
}

function activateRuinSpawn(poi, message) {
    const spawned = spawnRuinCreatures(poi);
    if (spawned > 0) {
        poi.ruinState = 'spawned';
        logCombat(message, 'log-info');
    }
    render();
    return spawned;
}

function tryRuinInteraction(poi) {
    if (ruinEnemiesNearby(poi)) {
        logCombat(say('log_ruins_clear_first', {}), 'log-info');
        return;
    }

    const ruinTitle = say('title_ruins', { symbol: POI_SYMBOLS[POI.RUIN] });

    if (poi.ruinState === 'new') {
        showDialog(ruinTitle, say('ruins_new', {}), [
            { label: say('btn_search', {}), cls: 'primary', action: () => {
                const spawned = activateRuinSpawn(poi, say('log_ruins_stir', {}));
                if (spawned === 0) player.mp = 0;
            }},
            { label: say('btn_leave', {}) }
        ]);
    } else if (poi.ruinState === 'spawned') {
        showRuinLootDialog(poi);
    } else {
        showDialog(ruinTitle, say('ruins_quiet', {}), [
            { label: say('btn_search', {}), cls: 'primary', action: () => {
                let spawned = 0;
                if (Rando.bool(RUIN_RESTIR_CHANCE)) {
                    spawned = activateRuinSpawn(poi, say('log_ruins_new_creatures', {}));
                } else {
                    logCombat(say('log_ruins_nothing', {}), 'log-info');
                }
                if (spawned === 0) player.mp = 0;
            }},
            { label: say('btn_leave', {}) }
        ]);
    }
}

function showRuinLootDialog(poi) {
    poi.ruinState = 'explored';
    victory.ruinsExplored++;
    const loot = rollPoiLoot(...RUIN_LOOT_GOLD);
    const body = formatLootHtml(say('ruins_loot', {}), loot);
    showDialog(say('title_ruins', { symbol: POI_SYMBOLS[POI.RUIN] }), body, [{ label: say('btn_continue', {}), action: () => {
        player.mp = 0;
    }}]);
}

// spGained: Skill Points the level-up granted (0 for Renew's stat refund).
function showLevelUpDialog(spGained) {
    // Stat allocation
    let body = `<p style="color:#ffc107;font-size:16px">${say('levelup_level', { level: player.level })}</p>`;
    if (spGained > 0) body += `<p style="color:#ffc107">${say('log_skill_point', { n: spGained })}</p>`;
    body += say('levelup_prose', {});
    body += say('levelup_assign', { n: player.statPoints });
    const stats = ['might', 'reflex', 'warding', 'vigor'];
    for (const s of stats) {
        body += `<div class="alloc-row"><span>${say('stat_line', { stat: say('stat_' + s, {}), n: `<span id="alloc-${s}">${player.stats[s]}</span>` })}</span>
            <button data-stat="${s}">+</button></div>`;
    }
    body += `<div id="alloc-remaining" style="margin-top:8px;color:#ffc107">${say('levelup_remaining', { n: player.statPoints })}</div>`;

    showDialog(say('title_assign_stats', {}), body, [{ label: say('btn_done', {}), cls: 'primary' }]);

    // Wire up allocation buttons
    const dialogBody = document.getElementById('dialog-body');
    dialogBody.querySelectorAll('button[data-stat]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (player.statPoints <= 0) return;
            const stat = btn.dataset.stat;
            player.stats[stat]++;
            player.statPoints--;
            document.getElementById(`alloc-${stat}`).textContent = player.stats[stat];
            document.getElementById('alloc-remaining').textContent = say('levelup_remaining', { n: player.statPoints });
            player.hp = Math.min(player.hp, player.maxHP());
            player.aether = Math.min(player.aether, player.maxAether());
            updateHUD();
        });
    });
}

function showSkillChoiceDialog() {
    const available = skillLibrary.poolSkills(player.learnedSkills, player.level);
    if (available.length === 0) {
        // Nothing left to learn at this level — the insight condenses into a Skill Point.
        grantConsolation();
        logCombat(say('log_no_arts_sp', {}), 'log-info');
        return;
    }
    Rando.shuffle(available);
    const offered = available.slice(0, SKILL_SEEK_OFFERS);

    let body = say('skill_choice_prompt', {}) + '<div style="max-height:260px;overflow-y:auto">';
    for (const skill of offered) {
        body += `<div class="skill-choice" data-skill="${skill.id}">
            <div><span class="sc-name">${skill.name}</span> <span class="sc-cost">(${skillCostLabel(skill, player)})</span></div>
            <div class="sc-desc">${skill.desc}</div>
        </div>`;
    }
    body += '</div>';

    showDialog(say('title_new_skill', {}), body, []);

    // Wire up choices
    document.getElementById('dialog-body').querySelectorAll('.skill-choice').forEach(el => {
        el.addEventListener('click', () => {
            const skillId = el.dataset.skill;
            learnSkill(skillId);
            closeDialog();
            logCombat(say('log_learned', { skill: SKILLS[skillId].name }), 'log-info');
            render();
            updateHUD();
        });
    });
}

// ================================================================
// GAME OVER
// ================================================================

function endGame(won) {
    gameOver = true;
    gameWon = won;
    resolveEndTurn();
    changePhase('dialog');
    const overlay = document.getElementById('endgame-overlay');
    document.getElementById('endgame-title').textContent = say(won ? 'endgame_victory' : 'endgame_defeat', {});
    document.getElementById('endgame-title').style.color = won ? '#ffc107' : '#f44336';
    const rows = victory.breakdown().map(b =>
        `<div style="display:flex;justify-content:space-between;gap:16px"><span>${b.label}: ${b.value}</span><span style="color:#888">${b.points >= 0 ? '+' : ''}${b.points}</span></div>`
    ).join('');
    document.getElementById('endgame-body').innerHTML = `
        <div>${say('endgame_turns', { turn })}</div>
        <div>${say('endgame_level', { level: player.level })}</div>
        <div style="margin:8px 0;border-top:1px solid #444;padding-top:8px">${rows}</div>
        <div style="margin-top:8px;border-top:1px solid #444;padding-top:8px;font-size:18px;color:#ffc107">${say('endgame_score', { score: victory.score() })}</div>
    `;
    overlay.classList.remove('hidden');
}

// ================================================================
// COMBAT LOG
// ================================================================

let logPinned = false;
const LOG_FADE_MS = 4500;

// ---- The quest lifecycle's log lines (docs/ONTOLOGY.md §4 "Accept", "Checking the goal", "Complete", "Abandon and timeout") ----
// The Quests class changes the state and returns what happened; these say it.

const questName = quest => say(QUEST_DEFS[quest.questId].nameKey, {});

// Accepts the offer in a slot of the settlement `poi`. Returns what
// Quests.accept does; a refusal that changed nothing (not here, a quest
// active, locked) logs nothing.
function acceptQuest(poi, slot) {
    const result = quests.accept(poi, slot);
    if (result.accepted) {
        logCombat(say('log_quest_accepted', { quest: questName(result.quest), level: result.quest.level, turns: result.turns }), 'log-info');
    } else if (result.why === WHY_QUEST_WITHDRAWN) {
        logCombat(say('log_quest_withdrawn', { quest: questName(result.offer) }), 'log-info');
    }
    return result;
}

// After every player action and on turn advance: what the warrior has just
// done toward the active quest is logged (a pickup taken), then a met goal pays
// the quest where the warrior stands and owes the reward dialog. Returns
// whether the quest changed: something was taken or it was paid.
function checkQuestGoal() {
    const progress = quests.advance();
    for (const line of progress) logCombat(say(line.key, line.vars), 'log-info');
    const levelBefore = quests.renownLevel();
    const reward = quests.checkQuest();
    if (!reward) return progress.length > 0;
    logCombat(say('log_quest_completed', { quest: questName(reward.quest), gold: reward.gold, renown: reward.renown, sp: reward.sp }), 'log-gold');
    if (reward.item) logCombat(say('found_magic_item', { item: reward.item.name }), 'log-gold');
    oweQuestNotice(questRewardNotice(reward, levelBefore));
    return true;
}

// On turn advance, after the goal check: a quest out of time lapses and owes
// the lapse dialog. Returns { quest, renownLost }, or null.
function checkQuestTimeout() {
    const lapse = quests.checkTimeout();
    if (!lapse) return null;
    logCombat(say('log_quest_lapsed', { quest: questName(lapse.quest), renown: lapse.renownLost }), 'log-info');
    oweQuestNotice(questLapseNotice(lapse));
    return lapse;
}

// The player gives the active quest up. Returns { quest, renownLost }.
function abandonQuest() {
    const given = quests.abandon();
    logCombat(say('log_quest_abandoned', { quest: questName(given.quest), renown: given.renownLost }), 'log-info');
    return given;
}

function logCombat(msg, cls) {
    const log = document.getElementById('combat-log');
    const entry = document.createElement('div');
    entry.className = 'log-entry ' + (cls || '');
    entry.textContent = msg;
    log.appendChild(entry);
    log.scrollTop = log.scrollHeight;
    if (!logPinned) armLogEntryFade(entry);
}

function armLogEntryFade(entry) {
    entry.fadeTimeout = setTimeout(() => { if (entry.parentNode) entry.remove(); }, LOG_FADE_MS);
}

function toggleLogPin() {
    logPinned = !logPinned;
    const log = document.getElementById('combat-log');
    log.classList.toggle('log-pinned', logPinned);
    document.getElementById('log-pin-btn').classList.toggle('active', logPinned);
    for (const entry of log.querySelectorAll('.log-entry')) {
        if (entry.fadeTimeout) { clearTimeout(entry.fadeTimeout); entry.fadeTimeout = null; }
        if (!logPinned) armLogEntryFade(entry);
    }
}

document.getElementById('log-pin-btn').addEventListener('click', toggleLogPin);

// ================================================================
// INPUT HANDLING
// ================================================================

// A left press stays a click candidate until the pointer moves this many pixels;
// moving past it turns the gesture into a camera pan.
const DRAG_THRESHOLD = 4;

canvas.addEventListener('mousedown', e => {
    sound.init();
    // Right button is cancel-targeting only (see the contextmenu handler). No pan.
    if (e.button !== 0) return;

    // Arm a click-or-pan. The click action is deferred to mouseup and only fires
    // if the press stayed put; a drag past the threshold pans instead.
    dragCandidate = true;
    panning = false;
    panStartX = e.clientX; panStartY = e.clientY;
    panOrigX = panX; panOrigY = panY;
    e.preventDefault();
});

// The stationary-click action. Reached from mouseup only when the press didn't become a pan.
function handleClick(e) {
    if (showingWorldMap) {
        showingWorldMap = false;
        render();
        return;
    }

    if (!gameOver && phase === 'player') {
        // Dismiss threat overlay on click
        if (threatOverlay) {
            threatOverlay = null;
            render();
            return;
        }

        const hex = screenToHex(e.clientX, e.clientY);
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
            render();
            updateSkillBar();
            updateSkillsPanel();
            checkEndTurn();
            return;
        }

        if (selected) {
            if (hex.q === player.q && hex.r === player.r) {
                deselectPlayer();
            } else if (attackable && attackable.has(key)) {
                const wep = player.weapon();
                if (weaponIsRanged(wep)) rangedAttack(hex.q, hex.r);
                else moveAndAttack(hex.q, hex.r);
            } else if (reachable && reachable.has(key)) {
                movePlayer(hex.q, hex.r);
            } else {
                deselectPlayer();
            }
        } else {
            if (hex.q === player.q && hex.r === player.r) {
                selectPlayer();
            }
        }
        render();
        updateSkillBar();
        checkEndTurn();
    }
}

canvas.addEventListener('mousemove', e => {
    if (dragCandidate && !panning) {
        const dx = e.clientX - panStartX;
        const dy = e.clientY - panStartY;
        if (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD) panning = true;
    }
    if (panning) {
        panX = panOrigX + (e.clientX - panStartX);
        panY = panOrigY + (e.clientY - panStartY);
        render();
        return;
    }
    const hex = screenToHex(e.clientX, e.clientY);
    if (hex.q !== hoveredHex?.q || hex.r !== hoveredHex?.r) {
        hoveredHex = hex;
        updateHUD();
    }
});

// On window, not the canvas: a drag released off-canvas must still end.
window.addEventListener('mouseup', e => {
    if (e.button !== 0) return;
    if (!dragCandidate) return;    // press didn't start on the map (e.g. a HUD button)
    const wasPan = panning;
    dragCandidate = false;
    panning = false;
    if (!wasPan) handleClick(e);
});
canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (targeting) { targeting = null; render(); updateSkillBar(); }
});

document.getElementById('end-turn').addEventListener('click', hexAction);

document.getElementById('new-game').addEventListener('click', () => {
    if (confirm(say('confirm_new_game', {}))) initGame();
});

document.getElementById('endgame-newgame').addEventListener('click', initGame);

document.getElementById('btn-char').addEventListener('click', () => showPanel('char-panel'));
document.getElementById('btn-skills').addEventListener('click', () => showPanel('skills-panel'));
document.getElementById('btn-inv').addEventListener('click', () => showPanel('inv-panel'));
document.getElementById('btn-quest').addEventListener('click', () => showPanel('quest-panel'));
document.getElementById('btn-map').addEventListener('click', toggleWorldMap);
document.getElementById('btn-collapse').addEventListener('click', toggleCollapse);

// Skill bar clicks
document.querySelectorAll('.skill-slot[data-slot]').forEach(slot => {
    slot.addEventListener('click', () => activateSkillSlot(parseInt(slot.dataset.slot)));
});
document.getElementById('ranged-slot').addEventListener('click', () => {
    if (phase === 'player') activateRangedWeapon();
});

window.addEventListener('keydown', e => {
    if (phase === 'dialog') return;
    if (gameOver) return;

    // Dismiss world map
    if (showingWorldMap && (e.key === 'm' || e.key === 'M' || e.key === 'Escape')) {
        e.preventDefault();
        showingWorldMap = false;
        render();
        return;
    }
    if (showingWorldMap) return;

    // Dismiss threat overlay
    if (threatOverlay && (e.key === ' ' || e.key === 'Escape')) {
        e.preventDefault();
        threatOverlay = null;
        render();
        return;
    }

    if (e.key === 'm' || e.key === 'M') {
        toggleWorldMap();
        return;
    }

    if (e.key === ' ' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        hexAction();
    } else if (e.key === 'Escape') {
        if (targeting) { targeting = null; render(); updateSkillBar(); }
        else { deselectPlayer(); closeAllPanels(); render(); }
    } else if (e.key === 'c' || e.key === 'C') {
        showPanel('char-panel');
    } else if (e.key === 's' || e.key === 'S') {
        showPanel('skills-panel');
    } else if (e.key === 'i' || e.key === 'I') {
        showPanel('inv-panel');
    } else if (e.key === 'j' || e.key === 'J') {
        showPanel('quest-panel');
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

const GARRISON_BUILD_CHANCE = 0.10;
const GARRISON_KILL_RANGE = 5;

function tickGarrisons() {
    // Build progress
    for (const poi of world.pois) {
        if (poi.type !== POI.GARRISON_BUILD) continue;
        if (Rando.bool(GARRISON_BUILD_CHANCE)) {
            poi.type = POI.GARRISON;
            const hex = world.getHex(poi.q, poi.r);
            if (hex) hex.poi = POI.GARRISON;
            victory.garrisonsCompleted++;
            if (world.visible.has(hexKey(poi.q, poi.r))) {
                logCombat(say('log_garrison_ready', {}), 'log-info');
            }
        }
    }
    // Defense fire
    for (const poi of world.pois) {
        if (poi.type !== POI.GARRISON) continue;
        const inRange = em.enemies
            .filter(e => {
                const def = em.getDef(e.type);
                return def && def.chaosSpawned && hexDistance(poi.q, poi.r, e.q, e.r) <= GARRISON_KILL_RANGE;
            })
            .sort((a, b) => hexDistance(poi.q, poi.r, a.q, a.r) - hexDistance(poi.q, poi.r, b.q, b.r));
        if (inRange.length === 0) continue;
        const nearestDist = hexDistance(poi.q, poi.r, inRange[0].q, inRange[0].r);
        const nearest = inRange.filter(e => hexDistance(poi.q, poi.r, e.q, e.r) === nearestDist);
        const target = Rando.choice(nearest);
        const def = em.getDef(target.type);
        killEnemy(target, { byGarrison: true });
        if (world.visible.has(hexKey(poi.q, poi.r)) || world.visible.has(hexKey(target.q, target.r))) {
            logCombat(say('log_garrison_slays', { name: def.name }), 'log-dmg');
        }
    }
}

function activateMeleeAttack() {
    computeReachable();
    const enemyKeys = new Set(em.enemies.map(e => hexKey(e.q, e.r)));
    const validHexes = computeMeleeAttackable(enemyKeys);
    if (validHexes.size === 0) return;
    selected = false;
    attackable = null;
    targeting = { skill: '__melee__', validHexes };
    render();
    updateSkillBar();
}

function activateRangedWeapon() {
    const wep = player.weapon();
    if (!weaponIsRanged(wep)) { logCombat(say('log_no_ranged_weapon', {}), 'log-info'); return; }
    const cost = (!wep.magical || wep.special === 'free_ranged' || wep.special === 'channel') ? 0 : 1;
    if (player.aether < cost) { logCombat(say('log_not_enough_aether', {}), 'log-info'); return; }
    const playerPoi = world.poiAt(player.q, player.r);
    const validHexes = visibleRangedTargets(player.weaponRange(playerTerrain(), playerPoi ? playerPoi.type : null));
    if (validHexes.size === 0) { logCombat(say('log_no_targets_in_range', {}), 'log-info'); return; }
    targeting = { skill: '__ranged__', validHexes };
    deselectPlayer();
    render();
    updateSkillBar();
}

function activateSkill(skillId) {
    if (!isPlayerTurn()) return;
    const skill = SKILLS[skillId];
    if (!skill) return;
    if (player.aether < effectiveAetherCost(player, skill)) { logCombat(say('log_not_enough_aether', {}), 'log-info'); return; }
    const usageBlock = checkSkillUsage(skill);
    if (usageBlock) { logCombat(usageBlock, 'log-info'); return; }
    if (skillId === 'return') {
        showDialog(say('title_return', {}),
            say('return_confirm', {}),
            [{ label: say('btn_cancel', {}), action: () => {} },
             { label: say('btn_return', {}), cls: 'btn-primary', action: () => endGame(true) }]);
        return;
    }

    if (skill.target === SKILL_TARGET.SELF || skill.target === SKILL_TARGET.AOE_SELF) {
        executeSkill(skillId, player.q, player.r);
        // Sprint grants extra MP — open the move/attack display so the player
        // can immediately spend it, same as clicking the player counter.
        if (skillId === 'sprint') selectPlayer();
        else if (selected) computeReachable();
        render();
        updateSkillBar();
        updateSkillsPanel();
        checkEndTurn();
        return;
    }

    // Enter targeting mode. Melee skills need `reachable` populated so
    // getSkillTargets can find move-and-attack candidates and executeSkill
    // can move the player adjacent.
    if (isMeleeSkill(skill)) computeReachable();
    const validHexes = getSkillTargets(skillId);
    if (validHexes.size === 0) { logCombat(say('log_no_valid_targets', {}), 'log-info'); return; }
    targeting = { skill: skillId, validHexes };
    if (isMeleeSkill(skill)) selected = false; // hide selection box; keep reachable for the move step
    else deselectPlayer();
    render();
    updateSkillBar();
}

function activateSkillSlot(slotIdx) {
    const skillId = player.skills[slotIdx];
    if (!skillId) return;
    activateSkill(skillId);
}

// ---- Start ----
function showIntro() {
    const overlay = document.getElementById('intro-overlay');
    const continueBtn = document.getElementById('intro-continue');
    const current = saveIsCurrent();
    continueBtn.disabled = !current;
    continueBtn.textContent = say(hasSave() && !current ? 'btn_new_version' : 'btn_continue', {});
    overlay.classList.remove('hidden');
}

document.getElementById('intro-new').addEventListener('click', () => {
    document.getElementById('intro-overlay').classList.add('hidden');
    initGame();
});
document.getElementById('intro-continue').addEventListener('click', () => {
    if (saveIsCurrent()) loadGame();
});

showIntro();
