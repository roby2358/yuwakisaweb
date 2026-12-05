// Checks the GameView against a fake canvas and a real run: the camera, the damage numbers and hit flashes, the
// gains floated for HP and aether, the turn totals, what drawScene and the world map draw, and the pure helpers.
// Run: node test/game_view.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadWith } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);

// ---- fakes: a canvas whose context records its text, a clock we set, timers we fire ourselves ----
const drawn = { text: [], fills: 0 };
const ctx = new Proxy({}, {
    get: (target, name) => {
        if (name === 'fillText') return (text) => { drawn.text.push(String(text)); };
        if (name === 'fill') return () => { drawn.fills++; };
        if (name in target) return target[name];
        return () => {};
    },
    set: (target, name, value) => { target[name] = value; return true; },
});
const canvas = { width: 800, height: 600, getContext: () => ctx };
const clock = { now: 1000 };
const timers = [];
const g = loadWith(scripts.slice(0, scripts.indexOf('game_state.js') + 1),
    ['GameView', 'GameState', 'WorldBuilder', 'Player', 'EnemyManager', 'POI', 'POI_SYMBOLS', 'hexKey', 'hexToPixel', 'HEX_SIZE', 'say', 'computeMawDistances', 'ENEMY_TYPE', 'TERRAIN', 'SPECIAL_TERRAINS'],
    { window: { innerWidth: 1000, innerHeight: 700 }, performance: { now: () => clock.now }, requestAnimationFrame: fn => { timers.push(fn); return timers.length; }, setTimeout: fn => { timers.push(fn); return timers.length; } });

// ---- a started run and the view's context ----
const state = new g.GameState();
state.world = g.WorldBuilder.build();
const haven = state.world.pois.find(p => p.type === g.POI.HAVEN);
state.player = new g.Player(haven.q, haven.r);
state.em = new g.EnemyManager();
state.em.generateCreatureTypes();
state.quests = { active: null };
g.computeMawDistances(state.world);
state.world.revealed.add(g.hexKey(haven.q, haven.r));
state.world.visible.add(g.hexKey(haven.q, haven.r));

const calls = [];
const hud = { update: () => calls.push('hud.update'), refreshOpenPanels: () => calls.push('hud.refreshOpenPanels') };
const engine = { enemyEffectiveMaxHp: e => e.hp, enemyMeleeAttack: () => 3, enemyDefense: () => 2, playerDefense: () => 4 };
const shut = { isReady: () => false, draw() {} };
const vctx = {
    state, engine, hud,
    questViews: { drawMarks() {}, drawFigure() {} },
    sprites: { forPlayer: () => shut, forEnemy: () => shut, isShifter: () => false },
    selected: false, reachable: null, attackable: null, targeting: null, threatOverlay: null, phase: 'player',
};
const view = new g.GameView(vctx, canvas);
const fire = () => { for (const fn of timers.splice(0)) fn(); };

// ---- the camera ----
view.panTo(30, -20);
const p = g.hexToPixel(3, 4);
assert.deepEqual({ ...view.hexToScreen(3, 4) }, { x: p.x + 30, y: p.y - 20 });
const back = view.screenToHex(p.x + 30, p.y - 20);
assert.equal(back.q, 3);
assert.equal(back.r, 4);
view.centerOn(haven);
const mid = view.hexToScreen(haven.q, haven.r);
assert.equal(Math.round(mid.x), canvas.width / 2);
assert.equal(Math.round(mid.y), canvas.height / 2);
assert.ok(view.onScreen(haven.q, haven.r));
assert.ok(!view.onScreen(haven.q + 400, haven.r), 'a hex far off is not on screen');
view.fitCanvas();
assert.equal(canvas.width, 1000);
assert.equal(canvas.height, 700);

// ---- render: the canvas, then the HUD and the open panels ----
calls.length = 0;
view.render();
assert.deepEqual(calls, ['hud.update', 'hud.refreshOpenPanels']);
const empty = new g.GameView({ ...vctx, state: { em: null, world: null, player: null } }, canvas);
calls.length = 0;
empty.render();
assert.deepEqual(calls, [], 'nothing to draw before a run starts');

// ---- damage numbers and hit flashes ----
view.damageFloat(1, 2, 7, 'enemy');
view.damageFloat(1, 2, 3, 'player');
view.fx.beginFrame(clock.now);
const floats = view.fx.liveFloats();
assert.deepEqual(Array.from(floats.map(f => f.text)), ['-7', '-3']);
assert.notEqual(floats[0].color, floats[1].color, 'an enemy and the player take different colours');
calls.length = 0;
view.hitFlash(1, 2);
assert.equal(view.hitFlashes.length, 1);
assert.ok(calls.includes('hud.update'), 'it shows at once');
clock.now += 500;
view.drawHitFlashes();
assert.equal(view.hitFlashes.length, 0, 'and is gone once it has expired');
fire();

// ---- gains: a rise in HP or aether floats once, a turn's total for the player ----
const enemy = { q: 5, r: 5, hp: 10 };
const frame = () => view.fx.beginFrame(clock.now += 16);
frame(); view.floatGain(enemy, 'hp');
frame(); enemy.hp = 14; view.floatGain(enemy, 'hp');
assert.deepEqual(Array.from(view.fx.liveFloats().map(f => f.text).filter(t => t.startsWith('+'))), ['+4'], 'a rise floats');
frame(); view.floatGain(enemy, 'hp');
assert.equal(view.fx.liveFloats().filter(f => f.text === '+4').length, 1, 'and only once');

const hero = state.player;
view.fx.floats.length = 0;
view.startTurnGains();
frame(); view.floatGain(hero, 'hp');
frame(); hero.hp += 2; view.floatGain(hero, 'hp');
frame(); hero.hp += 3; view.floatGain(hero, 'hp');
assert.equal(view.fx.liveFloats().length, 0, 'the player\'s rises are held during the turn');
view.floatTurnGains();
assert.deepEqual(Array.from(view.fx.liveFloats().map(f => f.text)), ['+5'], 'and float as one total');
assert.equal(view.totallingTurnGains, false);
assert.deepEqual({ ...view.turnGains }, { hp: 0, aether: 0 });

// ---- drawScene: the map, the hex the player stands on, the player's token ----
drawn.text.length = 0;
view.centerOn(haven);
view.drawScene();
assert.ok(drawn.text.includes(g.POI_SYMBOLS[g.POI.HAVEN]), 'the haven under the warrior is drawn');
assert.ok(drawn.text.includes('C'), 'the warrior\'s token carries its label when there is no sprite');
state.em.enemies.push({ id: 99, type: g.ENEMY_TYPE.DRUDGE, q: haven.q, r: haven.r + 1, hp: 5, stunnedNextTurn: false });
state.world.visible.add(g.hexKey(haven.q, haven.r + 1));
assert.doesNotThrow(() => view.drawScene(), 'a visible enemy is drawn');
vctx.selected = true; vctx.reachable = new Map([[g.hexKey(haven.q, haven.r + 1), 1]]); vctx.attackable = new Set([g.hexKey(haven.q, haven.r + 1)]);
assert.doesNotThrow(() => view.drawScene(), 'the selection is drawn');
vctx.targeting = { skill: '__ranged__', validHexes: new Set([g.hexKey(haven.q, haven.r + 1)]) };
assert.doesNotThrow(() => view.drawScene(), 'the targeting is drawn');
vctx.threatOverlay = new Map([[g.hexKey(haven.q, haven.r), 4]]);
drawn.text.length = 0;
view.drawScene();
assert.ok(drawn.text.includes(g.say('hud_threat_map', {})), 'the threat map names how to dismiss it');
Object.assign(vctx, { selected: false, reachable: null, attackable: null, targeting: null, threatOverlay: null });

// ---- the world map ----
drawn.text.length = 0;
view.toggleWorldMap();
assert.ok(view.showingWorldMap);
assert.ok(drawn.text.includes(g.say('hud_world_map', {})), 'the map is labelled');
calls.length = 0;
view.hideWorldMap();
assert.ok(!view.showingWorldMap);
assert.deepEqual(calls, ['hud.update', 'hud.refreshOpenPanels'], 'closing it redraws the game');
view.toggleWorldMap();
view.toggleWorldMap();
assert.ok(!view.showingWorldMap);

// ---- the pure helpers ----
assert.equal(g.GameView.contrastText('#ffffff'), '#000');
assert.equal(g.GameView.contrastText('#101010'), '#fff');
const special = [...state.world.hexes.values()].find(h => g.SPECIAL_TERRAINS.has(h.terrain) && (h.goldDeposit > 0 || h.skillGem || h.magicItem));
if (special) assert.ok(g.GameView.specialPrizeHex(special));
assert.ok(!g.GameView.specialPrizeHex({ terrain: g.TERRAIN.WATER, goldDeposit: 5 }));
assert.equal(view.enemyColor(g.ENEMY_TYPE.UNRAVELER), '#d580ff');

console.log('game_view ok: the camera, render, damage floats, hit flashes, gains and turn totals, drawScene, the world map');
