// test/world.js — GameWorld's POI ids: every POI of a game has its own id, a
// removed POI's id is never handed out again, and the counter survives a
// toJSON/fromJSON round trip. Also that GameWorld.addPoi is the only place
// in the game's scripts that adds to world.pois.
// Run: node test/world.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { GameWorld, SkillLibrary, POI } = load(scripts.slice(0, scripts.indexOf('skilllibrary.js') + 1),
    ['GameWorld', 'SkillLibrary', 'POI']);

function assertDistinctIds(world, what) {
    const ids = world.pois.map(p => p.id);
    assert.ok(ids.every(Number.isInteger), what + ': a POI id is not an integer');
    assert.equal(new Set(ids).size, ids.length, what + ': two POIs share an id');
}

const freeHex = world => world.passableHexes().find(h => !h.poi);

const world = new GameWorld();
world.generate();
assert.ok(world.pois.length > 0, 'generation placed no POI');
assertDistinctIds(world, 'after generation');

// Beacons, the way a new game places them.
const start = world.pois.find(p => p.type === POI.STARBASE);
const beacons = new SkillLibrary().placeCoreBeacons(world, start.q, start.r);
assert.ok(beacons.length > 0, 'no core beacon was placed');
assertDistinctIds(world, 'after the core beacons');

// Remove one from the middle of the list, then create another: the old code
// took pois.length here, which is the last POI's id.
const everIssued = new Set(world.pois.map(p => p.id));
const removed = beacons[0];
world.removePoi(removed);
assert.ok(!world.pois.includes(removed), 'removePoi left the POI in the list');
const platform = world.addPoi(freeHex(world), POI.PLATFORM_BUILD);
assert.equal(world.getHex(platform.q, platform.r).poi, POI.PLATFORM_BUILD, 'addPoi did not mark the hex');
assert.ok(world.pois.includes(platform), 'addPoi did not list the POI');
assert.ok(!everIssued.has(platform.id), 'a new POI took an id already issued (' + platform.id + ')');
assertDistinctIds(world, 'after a removal and a new POI');
everIssued.add(platform.id);

// Round trip: the counter is saved, so a POI made after a load is still new.
const loaded = GameWorld.fromJSON(JSON.parse(JSON.stringify(world.toJSON())));
assert.equal(loaded.nextPoiId, world.nextPoiId, 'nextPoiId did not survive the round trip');
// (Compared as strings: arrays made inside the vm context have another realm's prototype.)
assert.equal(String(loaded.pois.map(p => p.id)), String(world.pois.map(p => p.id)), 'POI ids changed in the round trip');
loaded.removePoi(loaded.pois[0]);
const afterLoad = loaded.addPoi(freeHex(loaded), POI.BEACON);
assert.ok(!everIssued.has(afterLoad.id), 'a POI made after a load took an id already issued (' + afterLoad.id + ')');
assertDistinctIds(loaded, 'after a round trip, a removal and a new POI');

// One creation point: nothing but GameWorld.addPoi pushes onto a POI list.
const pushes = scripts.flatMap(file => fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')
    .filter(line => /pois\.push\(/.test(line)).map(line => file + ': ' + line.trim()));
assert.deepEqual(pushes, ['world.js: this.pois.push(poi);'], 'POIs are created outside GameWorld.addPoi');

console.log('world ok: ' + world.pois.length + ' POIs, ids distinct');
