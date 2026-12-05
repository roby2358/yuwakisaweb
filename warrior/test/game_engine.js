// Plays the rules of GameEngine headless, with a stub ui and no display: defense
// and attack numbers, damage to an enemy and to the player, a kill's gold, XP and
// drops, a level-up, the end of the game, stun, and the item rules.
// Run: node test/game_engine.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const g = load(scripts.slice(0, scripts.indexOf('game_engine.js') + 1),
    ['GameEngine', 'GameState', 'WorldBuilder', 'Player', 'EnemyManager', 'ENEMY_TYPE', 'POI', 'NON_MAGICAL_ITEMS', 'computeMawDistances']);

// ---- a stub ui that records what the rules asked the display to do ----
const seen = { log: [], floats: [], flashes: [], dialogs: [], levelUps: [], ended: [], gems: 0, rewards: 0, sounds: [] };
const sound = new Proxy({}, { get: (_, name) => () => seen.sounds.push(name) });
const ui = {
    log: (msg, cls) => seen.log.push([msg, cls]),
    sound,
    damageFloat: (q, r, n, who) => seen.floats.push([n, who]),
    hitFlash: () => seen.flashes.push(1),
    showDialog: title => seen.dialogs.push(title),
    levelUp: sp => seen.levelUps.push(sp),
    endGame: won => seen.ended.push(won),
    trySpawnSkillGem: () => { seen.gems++; },
    offerSettlementReward: () => { seen.rewards++; },
};

// ---- a started run ----
const state = new g.GameState();
state.world = g.WorldBuilder.build();
const haven = state.world.pois.find(p => p.type === g.POI.HAVEN);
state.player = new g.Player(haven.q, haven.r);
state.em = new g.EnemyManager();
state.em.generateCreatureTypes();
g.computeMawDistances(state.world);
const engine = new g.GameEngine(state, ui);

const spawnNear = type => {
    const hex = [...state.world.hexes.values()].find(h => state.world.isPassable(h) && !state.world.poiAt(h.q, h.r)
        && !state.em.enemies.some(e => e.q === h.q && e.r === h.r) && (h.q !== state.player.q || h.r !== state.player.r));
    return state.em.spawn(type, hex.q, hex.r, hex.q, hex.r);
};

// The XP curve and the cap.
assert.equal(g.GameEngine.xpForLevel(1), 50);
assert.ok(g.GameEngine.xpForLevel(5) > g.GameEngine.xpForLevel(4));

// Enemy numbers: a defense reduction lowers it, never below 0.
const drudge = spawnNear(g.ENEMY_TYPE.DRUDGE);
const def = state.em.getDef(drudge.type);
const baseDefense = engine.enemyDefense(drudge, def);
drudge.defReduction = 1;
assert.equal(engine.enemyDefense(drudge, def), Math.max(0, baseDefense - 1));
drudge.defReduction = 1000;
assert.equal(engine.enemyDefense(drudge, def), 0);
drudge.defReduction = 0;
assert.ok(engine.enemyEffectiveMaxHp(drudge) >= drudge.maxHp);

// Damage to an enemy: always at least 1, logged, floated, and a kill pays out.
const before = { gold: state.player.gold, dealt: state.victory.damageDealt, defeated: state.victory.enemiesDefeated, xp: state.player.xp };
const hit = engine.dealDamageToEnemy(drudge, 1, 'Test', { ignoreDefense: true });
assert.ok(hit.dealt >= 1);
assert.equal(state.victory.damageDealt, before.dealt + hit.dealt);
assert.equal(seen.floats.at(-1)[1], 'enemy');
assert.equal(seen.flashes.length, 1);
const victim = spawnNear(g.ENEMY_TYPE.DRUDGE);
const killed = engine.dealDamageToEnemy(victim, 10000, 'Test', { ignoreDefense: true });
assert.equal(killed.killed, true);
assert.equal(state.em.enemies.includes(victim), false);
assert.equal(state.victory.enemiesDefeated, before.defeated + 1);
assert.ok(state.player.gold > before.gold, 'a kill pays gold');
assert.ok(state.player.xp > before.xp || state.player.level > 1, 'a kill pays XP');
assert.ok(seen.gems >= 1, 'a kill offers the skill gem drop');

// A level-up: full vitals, stat points, a Skill Point, and the dialog asked for.
const level = state.player.level, statPoints = state.player.statPoints;
engine.gainXP(g.GameEngine.xpForLevel(level + 1));
assert.equal(state.player.level, level + 1);
assert.equal(state.player.statPoints, statPoints + 3);
assert.equal(state.player.hp, state.player.maxHP());
assert.equal(seen.levelUps.length >= 1, true);

// Damage to the player: a hit lowers HP; death ends the game, lost.
state.player.hp = state.player.maxHP();
state.player.warpShieldTurns = 0;
let took = 0;
for (let i = 0; i < 200 && took === 0; i++) took = engine.dealDamageToPlayer(50, 'Test', {}).dealt;
assert.ok(took >= 1 && state.player.hp < state.player.maxHP());
assert.equal(seen.floats.at(-1)[1], 'player');
state.player.hp = 1;
for (let i = 0; i < 200 && seen.ended.length === 0; i++) engine.dealDamageToPlayer(500, 'Test', {});
assert.deepEqual(seen.ended, [false]);
assert.equal(state.player.hp, 0);

// Stun: no bucket, no roll; one roll per enemy per turn.
const target = spawnNear(g.ENEMY_TYPE.DRUDGE);
assert.equal(engine.rollPlayerStun(target, 100, null, 0), false);
assert.equal(target.stunRolledThisTurn, undefined);
engine.rollPlayerStun(target, 100, 'primary', 1000);
assert.equal(target.stunRolledThisTurn, true);
assert.equal(engine.rollPlayerStun(target, 100, 'primary', 1000), false, 'a second roll in one turn');

// The item rules.
const item = g.NON_MAGICAL_ITEMS.find(i => !engine.playerHasItem(i.id));
assert.ok(engine.sellPrice(item) >= 1);
assert.equal(engine.playerHasItem(item.id), false);
state.player.inventory.push(item.id);
assert.equal(engine.playerHasItem(item.id), true);
const gold = state.player.gold;
const loot = engine.rollPoiLoot(5, 20);
assert.ok(loot.goldFound >= 5 && loot.goldFound <= 20);
assert.equal(state.player.gold, gold + loot.goldFound);
assert.ok(loot.items.some(i => i.magical), 'a search always finds a magical item');
assert.equal(engine.rollNonMagicalDrops(2, 2).length, 2);

console.log('game_engine ok: damage, kills, XP and levels, death, stun and the item rules, with no display');
