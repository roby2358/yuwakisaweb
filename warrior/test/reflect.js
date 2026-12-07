// Reflect: with the stance up, an enemy melee hit is mostly sent back at the attacker; ranged hits and a lapsed stance are not.
// Run: node test/reflect.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const g = load(scripts.slice(0, scripts.indexOf('game_engine.js') + 1),
    ['GameEngine', 'GameState', 'WorldBuilder', 'Player', 'EnemyManager', 'ENEMY_TYPE', 'POI', 'NON_MAGICAL_ITEMS', 'computeMawDistances', 'Quests', 'TERRAIN', 'hexKey', 'hexNeighbors', 'Rando', 'SKILLS', 'hexDistance', 'ALL_EQUIPMENT', 'MagicItems', 'SKILL_MAX_RANK']);

// ---- a stub ui that records what the rules asked the display to do ----
const seen = { log: [], floats: [], flashes: [], dialogs: [], levelUps: [], ended: [], rewards: [], skillChoices: [], sounds: [], pois: [], breachLoots: 0, questChecks: 0, hudRefreshes: 0, panelRefreshes: 0, renders: 0, turnEnds: 0, skillRefreshes: 0 };
const sound = new Proxy({}, { get: (_, name) => () => seen.sounds.push(name) });
const ui = {
    log: (msg, cls) => seen.log.push([msg, cls]),
    sound,
    damageFloat: (q, r, n, who) => seen.floats.push([n, who]),
    hitFlash: () => seen.flashes.push(1),
    showDialog: title => seen.dialogs.push(title),
    levelUp: sp => seen.levelUps.push(sp),
    endGame: won => seen.ended.push(won),
    showSettlementReward: (poi, gold) => { seen.rewards.push({ poi, gold }); },
    showOnceDialog: () => {},
    openPoi: poi => seen.pois.push(poi),
    refreshHud: () => { seen.hudRefreshes++; },
    refreshPanels: () => { seen.panelRefreshes++; },
    showSkillChoice: skills => { seen.skillChoices.push(skills); },
    showBreachLoot: loot => { seen.breachLoots++; seen.lastBreachLoot = loot; },
    render: () => { seen.renders++; },
    checkQuests: () => { seen.questChecks++; },
    turnEnding: () => { seen.turnEnds++; },
    refreshSkills: () => { seen.skillRefreshes++; },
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

const reflectRank = 5;
const spawnNear = type => {
    const hex = [...state.world.hexes.values()].find(h => state.world.isPassable(h) && !state.world.poiAt(h.q, h.r)
        && !state.em.enemies.some(e => e.q === h.q && e.r === h.r) && (h.q !== state.player.q || h.r !== state.player.r));
    return state.em.spawn(type, hex.q, hex.r, hex.q, hex.r);
};
state.player.skills.reflect = { rank: reflectRank };
const run = (turns, opts) => {
    state.player.hp = state.player.maxHP();
    state.player.reflectTurns = turns;
    const foe = spawnNear(g.ENEMY_TYPE.DRUDGE);
    foe.hp = 10000;
    state.player.dodge = () => 0;
    seen.log.length = 0;
    for (let i = 0; i < 100; i++) engine.dealDamageToPlayer(40, 'Test', { attacker: foe, ...opts });
    return { foe, lost: 10000 - foe.hp, logs: seen.log.map(l => l[0]) };
};
const up = run(1, {});
assert.ok(up.lost > 0, 'a melee hit under Reflect hurts the attacker; logs: ' + up.logs.slice(0, 4).join(' | '));
assert.ok(up.logs.some(l => /Reflect/.test(l)));
const floated = seen.floats.filter(f => f[1] === 'enemy').length;
assert.ok(floated > 0, 'the attacker\'s loss floats a number over it');
assert.equal(run(0, {}).lost, 0, 'no stance, no reflect');
assert.equal(run(1, { isRanged: true }).lost, 0, 'ranged is not reflected');
console.log('reflect ok: sent back at melee attackers, shown as floats, not at range or without the stance');
