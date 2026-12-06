// Checks SaveStore against a plain in-memory storage: nothing saved, a save written and found current, read back
// whole (the run and the sprite picks), a save of another version never current, and deleting it.
// Run: node test/persist.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const g = load(scripts.slice(0, scripts.indexOf('persist.js') + 1),
    ['SaveStore', 'SAVE_KEY', 'GameState', 'WorldBuilder', 'Player', 'EnemyManager', 'Quests', 'Sprites', 'ENEMY_TYPE']);

// a storage that is a Map with the three calls the store makes
const items = new Map();
const storage = { getItem: k => (items.has(k) ? items.get(k) : null), setItem: (k, v) => items.set(k, v), removeItem: k => items.delete(k) };
const store = new g.SaveStore(storage);

// nothing saved yet
assert.equal(store.exists(), false);
assert.equal(store.isCurrent(), false);

// a started run and its sprite picks
const state = new g.GameState();
state.world = g.WorldBuilder.build();
const start = state.world.pois.find(p => p.type === 'haven') || state.world.pois[0];
state.player = new g.Player(start.q, start.r);
state.em = new g.EnemyManager();
state.quests = new g.Quests({ get world() { return state.world; }, get turn() { return state.turn; } });
state.quests.dealSlots();
state.turn = 9;
state.player.gold = 77;
const sheet = { name: 'sheet' };
const sprites = new g.Sprites(sheet, sheet);
sprites.assign([g.ENEMY_TYPE.DRUDGE]);

store.save(state, sprites);
assert.ok(items.has(g.SAVE_KEY), 'it is written under the one key');
assert.equal(store.exists(), true);
assert.equal(store.isCurrent(), true);

// read back whole
const saved = store.load({ world: null, turn: 1 }, sheet, sheet);
assert.equal(saved.gameState.turn, 9);
assert.equal(saved.gameState.player.gold, 77);
assert.equal(JSON.stringify(saved.sprites.toJSON()), JSON.stringify(sprites.toJSON()), 'the sprite picks come back');
store.save(saved.gameState, saved.sprites);
assert.equal(items.get(g.SAVE_KEY), JSON.stringify({ ...state.toJSON(), ...sprites.toJSON() }), 'and saving what was loaded writes the same record');

// another version, or none, is on file but never current
const record = JSON.parse(items.get(g.SAVE_KEY));
items.set(g.SAVE_KEY, JSON.stringify({ ...record, version: g.GameState.SAVE_VERSION + 1 }));
assert.equal(store.exists(), true);
assert.equal(store.isCurrent(), false);
delete record.version;
items.set(g.SAVE_KEY, JSON.stringify(record));
assert.equal(store.isCurrent(), false, 'a save with no version is not current');

store.delete();
assert.equal(store.exists(), false);
assert.equal(items.size, 0);

console.log('persist ok: save, found, current by version, read back whole, deleted');
