// Checks GameState: a fresh one holds no run yet, and a save round trip through
// JSON text restores every part (the world, the player, the enemies, the skill
// library, quests, victory, turn and the saved equipment registry).
// Run: node test/game_state.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const g = load(scripts.slice(0, scripts.indexOf('game_state.js') + 1),
    ['GameState', 'WorldBuilder', 'Player', 'EnemyManager', 'Quests', 'Victory', 'SkillLibrary', 'GameWorld', 'ALL_EQUIPMENT', 'resetEquipment']);

// A fresh state: no run yet.
const fresh = new g.GameState();
assert.equal(fresh.world, null);
assert.equal(fresh.player, null);
assert.equal(fresh.turn, 1);
assert.equal(fresh.gameOver, false);
assert.ok(fresh.victory instanceof g.Victory);

// A started run, built the way a new game does.
const state = new g.GameState();
state.world = g.WorldBuilder.build();
const start = state.world.pois.find(p => p.type === 'haven') || state.world.pois[0];
state.player = new g.Player(start.q, start.r);
state.em = new g.EnemyManager();
state.quests = new g.Quests({ get world() { return state.world; }, get turn() { return state.turn; } });
state.quests.dealSlots();
state.turn = 17;
state.victory.enemiesDefeated = 4;
state.player.gold = 123;
g.ALL_EQUIPMENT['test_item'] = { id: 'test_item', name: 'Test Blade', slot: 'weapon', damage: 3 };

const text = JSON.stringify(state.toJSON());
const record = JSON.parse(text);
assert.equal(record.version, g.GameState.SAVE_VERSION);
assert.deepEqual(Object.keys(record).sort(),
    ['enemies', 'equipment', 'player', 'quests', 'skillLibrary', 'turn', 'version', 'victory', 'world']);

// Restoring from an emptied registry puts the saved equipment back.
g.resetEquipment();
assert.equal(g.ALL_EQUIPMENT['test_item'], undefined);
const restored = g.GameState.fromJSON(record, { world: null, turn: 1 });
assert.ok(restored instanceof g.GameState);
assert.equal(restored.turn, 17);
assert.equal(restored.victory.enemiesDefeated, 4);
assert.equal(restored.player.gold, 123);
assert.ok(restored.world instanceof g.GameWorld);
assert.ok(restored.quests instanceof g.Quests);
assert.equal(restored.gameOver, false);
assert.equal(g.ALL_EQUIPMENT['test_item'].name, 'Test Blade');

// Saving the loaded state writes the same record.
assert.equal(JSON.stringify(restored.toJSON()), text, 'saving the loaded state writes the same record');

console.log('game_state ok: a fresh state, and a save round trip of ' + text.length + ' characters');
