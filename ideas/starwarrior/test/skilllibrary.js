// Checks SkillLibrary's per-run skill groups: core, fixed, held-out and dealt
// optional skills (distinct hermitage skills while they last), the core and story
// beacons placed on generated worlds (none blank, story beacons anywhere on the
// map), HERMITAGE_COUNT hermitages per world, and that generation itself places no beacons.
// Run: node test/skilllibrary.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

// Load index.html's scripts in order, up to and including skilllibrary.js
// (world.js loads before it).
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const g = load(scripts.slice(0, scripts.indexOf('skilllibrary.js') + 1),
    ['SKILLS', 'SkillLibrary', 'Rando', 'STORY_BEACON_SKILLS', 'SKILL_HELD_OUT_FRACTION', 'GameWorld', 'POI', 'HERMITAGE_COUNT',
        'hexDistance', 'hexKey', 'CHANNEL_BEACON_RADIUS', 'NEAR_CORE_BEACON_RADIUS', 'NEAR_CORE_SKILLS', 'SPECIAL_TERRAINS']);
const { SKILLS, SkillLibrary, Rando, STORY_BEACON_SKILLS, SKILL_HELD_OUT_FRACTION, GameWorld, POI, HERMITAGE_COUNT,
    hexDistance, hexKey, CHANNEL_BEACON_RADIUS, NEAR_CORE_BEACON_RADIUS, NEAR_CORE_SKILLS, SPECIAL_TERRAINS } = g;

const all = Object.values(SKILLS);
const CORE = new Set(['channel', 'jump_drive', 'respec', 'retrain']);
assert.deepEqual(new Set(all.filter(s => s.core).map(s => s.id)), CORE);
for (const id of CORE) assert.ok(!SKILLS[id].beaconOnly && !SKILLS[id].shopOnly, 'core skill also fixed: ' + id);
assert.deepEqual(new Set(NEAR_CORE_SKILLS), new Set([...CORE].filter(id => id !== 'channel')));
assert.equal(NEAR_CORE_SKILLS.length, CORE.size - 1);
// The skill a new Player already knows: an inline literal in the Player
// constructor (player.js, learnedSkills), so keep this in step with it.
const STARTING = 'restore';
const fixed = new Set(all.filter(s => s.shopOnly || s.beaconOnly).map(s => s.id).concat([STARTING]));
const optional = all.filter(s => !s.core && !fixed.has(s.id)).map(s => s.id);
const DEALS = 2000;
// The main deals assume at least one learnable skill per hermitage (exactly one with
// the current table).
const learnableCount = optional.length - Math.floor(optional.length * SKILL_HELD_OUT_FRACTION) - STORY_BEACON_SKILLS;
assert.ok(learnableCount >= HERMITAGE_COUNT, 'fewer learnable skills (' + learnableCount + ') than hermitages (' + HERMITAGE_COUNT + ')');

for (let n = 0; n < DEALS; n++) {
    const lib = new SkillLibrary();
    const learned = new Set([STARTING]);
    const beacons = Array.from({ length: STORY_BEACON_SKILLS }, () => ({ skill: null }));
    const hermitages = Array.from({ length: HERMITAGE_COUNT }, () => ({ skill: null }));
    lib.deal(beacons, hermitages, learned);
    // Every message names the failing deal, so a random failure can be read back.
    const deal = ' [heldOut ' + [...lib.heldOut].join(',') + ']';
    const why = msg => msg + deal;

    for (const id of CORE) {
        assert.ok(!lib.taken.has(id), why('core taken: ' + id));
        assert.ok(!lib.heldOut.has(id), why('core held out: ' + id));
    }
    assert.equal(lib.heldOut.size, Math.floor(optional.length * SKILL_HELD_OUT_FRACTION), why('held-out count'));
    for (const id of lib.heldOut) assert.ok(optional.includes(id), why('non-optional held out: ' + id));

    const dealt = beacons.filter(p => p.skill !== null).map(p => p.skill);
    assert.equal(dealt.length, STORY_BEACON_SKILLS, why('story beacon count'));
    assert.equal(new Set(dealt).size, STORY_BEACON_SKILLS, why('story beacon skills not distinct'));
    assert.equal(beacons.filter(p => p.skill === null).length, 0, why('blank story beacon'));
    for (const id of dealt) {
        assert.ok(optional.includes(id) && !lib.heldOut.has(id), why('bad story beacon skill: ' + id));
        assert.ok(lib.taken.has(id), why('story beacon skill not taken: ' + id));
    }
    assert.equal(lib.taken.size, STORY_BEACON_SKILLS, why('taken count'));

    // Hermitages: learnable optional skills only, all different when there are enough.
    const hermitageBad = id => !optional.includes(id) || lib.heldOut.has(id) || lib.taken.has(id);
    for (const h of hermitages) assert.ok(h.skill !== null && !hermitageBad(h.skill), why('bad hermitage skill: ' + h.skill));
    assert.equal(new Set(hermitages.map(h => h.skill)).size, HERMITAGE_COUNT, why('hermitage skills not distinct'));

    // poolSkills and hermitage rerolls with a random learned set and level.
    const someLearned = new Set([STARTING, ...all.filter(() => Rando.bool(0.3)).map(s => s.id)]);
    const level = Rando.int(0, 12);
    const pool = lib.poolSkills(someLearned, level).map(s => s.id);
    for (const id of pool) {
        assert.ok(!lib.heldOut.has(id) && !fixed.has(id) && !lib.taken.has(id), why('bad pool skill: ' + id));
        assert.ok(!someLearned.has(id) && SKILLS[id].minLevel <= level, why('pool skill learned or over level: ' + id));
    }
    for (const id of CORE) assert.ok(!pool.includes(id), why('core in pool: ' + id));
    const reroll = lib.rerollHermitageSkill(someLearned);
    const rerollBad = id => !optional.includes(id) || lib.heldOut.has(id) || lib.taken.has(id) || someLearned.has(id);
    if (reroll !== null) assert.ok(!rerollBad(reroll), why('bad hermitage reroll: ' + reroll));
    const rerollPool = lib.obtainable(someLearned).map(s => s.id);
    for (const id of rerollPool) assert.ok(!rerollBad(id), why('bad obtainable skill: ' + id));
    // Even with nothing learned, no core skill is obtainable.
    const freshPool = lib.obtainable(new Set()).map(s => s.id);
    for (const id of CORE) assert.ok(!freshPool.includes(id), why('core obtainable: ' + id));

    // Save round-trip.
    const back = SkillLibrary.fromJSON(JSON.parse(JSON.stringify(lib.toJSON())));
    assert.deepEqual(back.taken, lib.taken, why('round-trip taken'));
    assert.deepEqual(back.heldOut, lib.heldOut, why('round-trip heldOut'));
    assert.deepEqual(back.poolSkills(someLearned, level), lib.poolSkills(someLearned, level), why('round-trip poolSkills'));
}

// More hermitages than learnable skills: every learnable skill sits in a hermitage and the
// spare hermitages repeat one; with nothing learnable the hermitages stay empty.
for (let n = 0; n < 200; n++) {
    const lib = new SkillLibrary();
    const learned = new Set([STARTING]);
    const hermitages = Array.from({ length: learnableCount + 5 }, () => ({ skill: null }));
    lib.deal(Array.from({ length: STORY_BEACON_SKILLS }, () => ({ skill: null })), hermitages, learned);
    const learnable = lib.obtainable(learned).map(s => s.id);
    assert.deepEqual(new Set(hermitages.map(h => h.skill)), new Set(learnable), 'spare hermitages: deal ' + n);
}
const allKnown = new Set([STARTING, ...optional]);
const emptyHermitages = Array.from({ length: HERMITAGE_COUNT }, () => ({ skill: null }));
new SkillLibrary().deal([], emptyHermitages, allKnown);
assert.ok(emptyHermitages.every(h => h.skill === null), 'hermitage skill with nothing learnable');

// Core beacons on generated worlds: exactly one beacon per core skill, Channel
// Energy's the nearest and within CHANNEL_BEACON_RADIUS, the rest past it and
// within NEAR_CORE_BEACON_RADIUS.
const WORLDS = 10;
let nearMawStory = 0;   // story beacons in the half of the map near the Maw
for (let n = 0; n < WORLDS; n++) {
    const world = new GameWorld();
    world.generate();
    // Generation places no beacons (prizes are credits, datacores and xenotech items), and
    // xenotech-item prizes sit only on prize hexes.
    assert.equal(world.pois.filter(p => p.type === POI.BEACON).length, 0, 'generation placed a beacon');
    for (const h of world.hexes.values())
        if (h.xenotechItem) assert.ok(SPECIAL_TERRAINS.has(h.terrain) && !h.poi, 'xenotech item off a prize hex');
    const start = world.pois.find(p => p.type === POI.STARBASE);
    const placed = new SkillLibrary().placeCoreBeacons(world, start.q, start.r);
    const beacons = world.pois.filter(p => p.type === POI.BEACON);
    assert.deepEqual(new Set(placed), new Set(beacons), 'placed beacons are the core beacons');
    for (const id of CORE)
        assert.equal(beacons.filter(p => p.skill === id).length, 1, 'one beacon for ' + id);
    const dist = p => hexDistance(p.q, p.r, start.q, start.r);
    const channel = beacons.find(p => p.skill === 'channel');
    assert.ok(dist(channel) <= CHANNEL_BEACON_RADIUS, 'channel beacon within ' + CHANNEL_BEACON_RADIUS);
    for (const p of beacons.filter(p => p !== channel)) {
        assert.ok(dist(p) > dist(channel), 'channel beacon not nearest: ' + p.skill);
        assert.ok(dist(p) <= NEAR_CORE_BEACON_RADIUS, 'core beacon past ' + NEAR_CORE_BEACON_RADIUS + ': ' + p.skill);
    }
    // Story beacons and hermitages as new-game setup deals them: STORY_BEACON_SKILLS
    // beacons anywhere reachable, each dealt a skill, and HERMITAGE_COUNT hermitages with
    // HERMITAGE_COUNT different skills.
    const story = [];
    for (let i = 0; i < STORY_BEACON_SKILLS; i++) story.push(world.placeBeacon(null, start.q, start.r, () => true));
    const hermitages = world.pois.filter(p => p.type === POI.HERMITAGE);
    assert.equal(hermitages.length, HERMITAGE_COUNT, 'hermitage count');
    new SkillLibrary().deal(story, hermitages, new Set([STARTING]));
    assert.ok(story.every(p => p !== null && p.skill !== null), 'blank story beacon on a generated world');
    assert.equal(new Set(hermitages.map(h => h.skill)).size, HERMITAGE_COUNT, 'hermitage skills not distinct on a generated world');
    const mawDists = world.mawDistanceMap();
    let mawMax = 1;
    for (const c of mawDists.values()) if (c > mawMax) mawMax = c;
    for (const p of story) if ((mawDists.get(hexKey(p.q, p.r)) ?? 0) <= mawMax * 0.5) nearMawStory++;
    assert.equal(world.pois.filter(p => p.type === POI.BEACON).length, CORE.size + STORY_BEACON_SKILLS, 'beacon count');
}

// Story beacons are spread over the whole map, not only the far-from-Maw half.
assert.ok(nearMawStory > 0, 'no story beacon near the Maw in ' + WORLDS + ' worlds');
console.log('skilllibrary ok: ' + optional.length + ' optional, ' + DEALS + ' deals, ' + WORLDS + ' worlds');
