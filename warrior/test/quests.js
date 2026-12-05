// test/quests.js — the quest system's state and arithmetic (quests.js): slots
// dealt at new game, rolled and expired; offerLevels and which levels can be
// accepted; renownLevel against the thresholds and the floor; every row of the
// curve table in docs/ONTOLOGY.md; the windfall distribution; a toJSON/fromJSON
// round trip. Then the Clear template (Cleanse, Relieve, Cull) against the
// generated world: identify finding a target that is already there, falling
// back to a setup plan, finding nothing where there is no room and leaving out a
// settlement with no walking route from the source, the map
// unchanged each time; setup's hex count, threat sum and shatter bookkeeping;
// goalMet once the area is restored, emptied by killing or emptied by the
// enemies being lured out past the radius. Then the Haul template (Deliver,
// Courier): identify picking another settlement within reach that can be walked
// to and nothing at levels 0 and 1, goalMet on the dropoff hex alone, and the
// timeout of a normal and a tight quest over routes of known cost.
// Run: node test/quests.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

// index.html's scripts in order, up to quests.js.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const at = scripts.indexOf('quests.js');
assert.ok(at > scripts.indexOf('enemies.js') && at < scripts.indexOf('index.js'),
    'quests.js must be listed after enemies.js and before index.js');
const { Quests, QUEST_CURVES, offerLevels, offerAcceptable, windfallBoost, WINDFALL_BOOSTS, QUEST_LEVEL_MAX, RENOWN_FLOOR,
    SLOTS_BY_POI, SLOT_STATE, SLOT_RANDOM_CHANCE, OFFER_TURNS, RANDOM_TURNS, NONE_TURNS, GameWorld, POI, NUM_CREATURE_TIERS,
    QUEST_DEFS, QUEST_TEMPLATES, CLEAR_FILTERS, questTemplate, EnemyManager, SkillAction, TERRAIN, ENEMY_TYPE, TEXT, say,
    CHAOS_SPAWN_POOL, SHATTER_RADIUS, UNSHATTERED_VERSION, UNDISTRESSED_VERSION, DISTRESSED_VERSION,
    CLEANSE_RADIUS, RELIEVE_RADIUS, CULL_RADIUS, CLEANSE_CHAOS_SHARE, WRAITH_CAP, TIMEOUT_TRAVEL_FACTOR, TIMEOUT_BASE, hexesInRange, hexDistance, hexKey,
    questTimeout, bfsHexes, MOVEMENT_COST, PLAYER_MP, hexNeighbors, TIGHT_TRAVEL_FACTOR, TIGHT_BASE, TIGHT_GOLD_FACTOR } =
    load(scripts.slice(0, at + 1), ['Quests', 'QUEST_CURVES', 'offerLevels', 'offerAcceptable', 'windfallBoost', 'WINDFALL_BOOSTS',
        'QUEST_LEVEL_MAX', 'RENOWN_FLOOR', 'SLOTS_BY_POI', 'SLOT_STATE', 'SLOT_RANDOM_CHANCE', 'OFFER_TURNS', 'RANDOM_TURNS', 'NONE_TURNS',
        'GameWorld', 'POI', 'NUM_CREATURE_TIERS',
        'QUEST_DEFS', 'QUEST_TEMPLATES', 'CLEAR_FILTERS', 'questTemplate', 'EnemyManager', 'SkillAction', 'TERRAIN', 'ENEMY_TYPE', 'TEXT', 'say',
        'CHAOS_SPAWN_POOL', 'SHATTER_RADIUS', 'UNSHATTERED_VERSION', 'UNDISTRESSED_VERSION', 'DISTRESSED_VERSION',
        'CLEANSE_RADIUS', 'RELIEVE_RADIUS', 'CULL_RADIUS', 'CLEANSE_CHAOS_SHARE', 'WRAITH_CAP', 'TIMEOUT_TRAVEL_FACTOR', 'TIMEOUT_BASE', 'hexesInRange', 'hexDistance', 'hexKey',
        'questTimeout', 'bfsHexes', 'MOVEMENT_COST', 'PLAYER_MP', 'hexNeighbors', 'TIGHT_TRAVEL_FACTOR', 'TIGHT_BASE', 'TIGHT_GOLD_FACTOR']);

// Arrays made inside the vm context have another realm's prototype; copy them
// before a strict deepEqual.
const plain = value => JSON.parse(JSON.stringify(value));

const world = new GameWorld();
world.generate();
const ctx = { world, turn: 1 };
const settlements = world.pois.filter(p => p.type === POI.HAVEN || p.type === POI.VILLAGE);

// ---- New game: 3 slots per haven, 2 per village, each a placeholder ----
const TURN_RANGE = { [SLOT_STATE.RANDOM]: RANDOM_TURNS, [SLOT_STATE.NONE]: NONE_TURNS, [SLOT_STATE.OFFER]: OFFER_TURNS };
function assertFreshlyRolled(slot, turn, what) {
    assert.ok(slot.state === SLOT_STATE.RANDOM || slot.state === SLOT_STATE.NONE, what + ': state ' + slot.state);
    const [min, max] = TURN_RANGE[slot.state];
    const left = slot.expiresTurn - turn;
    assert.ok(Number.isInteger(left) && left >= min && left <= max, what + ': a ' + slot.state + ' slot expires in ' + left + ' turns');
    assert.ok(!('offer' in slot), what + ': a rolled slot holds an offer');
}

const quests = new Quests(ctx);
assert.equal(quests.renown, 0);
assert.equal(quests.active, null);
quests.dealSlots();
assert.ok(settlements.some(p => p.type === POI.HAVEN) && settlements.some(p => p.type === POI.VILLAGE), 'the generated world lacks a haven or a village');
assert.equal(new Set(settlements.map(p => p.id)).size, settlements.length, 'two settlements share a POI id');
assert.equal(quests.slots.size, settlements.length, 'one slot list per haven and village, and no other POI');
assert.equal(SLOTS_BY_POI[POI.HAVEN], 3);
assert.equal(SLOTS_BY_POI[POI.VILLAGE], 2);
for (const poi of settlements) {
    const slots = quests.slotsAt(poi);
    assert.equal(slots.length, SLOTS_BY_POI[poi.type], poi.type + ' slot count');
    slots.forEach(slot => assertFreshlyRolled(slot, 1, 'new game'));
}

// ---- Rolling: both placeholders at about SLOT_RANDOM_CHANCE; an offer is removed ----
const ROLLS = 20000;
let randoms = 0;
for (let i = 0; i < ROLLS; i++) {
    const slot = quests.rollSlot({ state: SLOT_STATE.OFFER, expiresTurn: 0, offer: { questId: 'cleanse' } });
    assertFreshlyRolled(slot, 1, 'roll');
    if (slot.state === SLOT_STATE.RANDOM) randoms++;
}
assert.ok(Math.abs(randoms / ROLLS - SLOT_RANDOM_CHANCE) < 0.02, 'random share ' + randoms / ROLLS);

// ---- Expiry: a slot is rolled again on the turn its expiresTurn comes, not before ----
const allSlots = () => quests.allSlots();
const lastExpiry = Math.max(...allSlots().map(s => s.expiresTurn));
let rerolled = 0;
for (ctx.turn = 2; ctx.turn <= lastExpiry; ctx.turn++) {
    const before = allSlots().map(s => ({ slot: s, state: s.state, expiresTurn: s.expiresTurn }));
    quests.expireSlots();
    for (const was of before) {
        if (was.expiresTurn > ctx.turn) {
            assert.equal(was.slot.expiresTurn, was.expiresTurn, 'a slot was rolled before its time');
            assert.equal(was.slot.state, was.state, 'a slot changed state before its time');
            continue;
        }
        assert.equal(was.expiresTurn, ctx.turn, 'a slot outlived its expiresTurn');
        assertFreshlyRolled(was.slot, ctx.turn, 'expiry');
        rerolled++;
    }
    for (const slot of allSlots()) assert.ok(slot.expiresTurn > ctx.turn, 'an expired slot was left standing');
}
assert.ok(rerolled >= allSlots().length, 'every slot expired at least once');
for (const poi of settlements) assert.equal(quests.slotsAt(poi).length, SLOTS_BY_POI[poi.type], 'slot count after expiry');
// A slot holding an offer expires like any other.
const offered = allSlots()[0];
Object.assign(offered, { state: SLOT_STATE.OFFER, expiresTurn: ctx.turn, offer: { questId: 'cleanse' } });
quests.expireSlots();
assertFreshlyRolled(offered, ctx.turn, 'an expired offer');

// ---- offerLevels, and which of those levels can be accepted ----
assert.equal(QUEST_LEVEL_MAX, 10);
const OFFERS = [
    // renown level, levels offered, levels of those that can be accepted
    [-1, [0], [0]],
    [0, [0, 1], [0]],
    [5, [4, 5, 6], [4, 5]],
    [10, [9, 10], [9, 10]],
];
for (const [R, levels, acceptable] of OFFERS) {
    assert.deepEqual(plain(offerLevels(R)), levels, 'offerLevels(' + R + ')');
    assert.deepEqual(levels.filter(level => offerAcceptable(level, R)), acceptable, 'acceptable at ' + R);
}

// ---- The curve table (docs/ONTOLOGY.md §6) ----
// level, reach, threat budget, peak tier, cleanse hexes, renown to reach the
// level, gold, renown, skill points, magic item chance (%).
const MAP = Infinity;
const CURVE_TABLE = [
    [0, 6, 6, 1, 4, 0, 10, 1, 1, 4],
    [1, 6, 8, 2, 5, 3, 28, 4, 1, 8],
    [2, 22, 12, 3, 6, 15, 52, 9, 2, 12],
    [3, 33, 16, 4, 7, 42, 80, 16, 2, 16],
    [4, 44, 23, 5, 8, 90, 112, 25, 2, 20],
    [5, 55, 32, 6, 9, 165, 147, 36, 2, 24],
    [6, 66, 45, 7, 10, 273, 185, 49, 3, 28],
    [7, 77, 63, 8, 11, 420, 226, 64, 3, 32],
    [8, 88, 89, 9, 12, 612, 270, 81, 3, 36],
    [9, MAP, 124, 10, 13, 855, 316, 100, 3, 40],
    [10, MAP, 174, 11, 14, 1155, 365, 121, 3, 44],
];
assert.equal(CURVE_TABLE.length, QUEST_LEVEL_MAX + 1);
for (const [level, reach, threat, tier, hexes, renownToReach, gold, renown, sp, itemPct] of CURVE_TABLE) {
    const where = ' at level ' + level;
    assert.equal(QUEST_CURVES.reach(level), reach, 'reach' + where);
    assert.equal(QUEST_CURVES.threatBudget(level), threat, 'threatBudget' + where);
    assert.equal(QUEST_CURVES.peakTier(level), tier, 'peakTier' + where);
    assert.equal(QUEST_CURVES.cleanseHexes(level), hexes, 'cleanseHexes' + where);
    assert.equal(QUEST_CURVES.RENOWN_FOR_LEVEL(level), renownToReach, 'RENOWN_FOR_LEVEL' + where);
    assert.equal(QUEST_CURVES.rewardGold(level), gold, 'rewardGold' + where);
    assert.equal(QUEST_CURVES.rewardRenown(level), renown, 'rewardRenown' + where);
    assert.equal(QUEST_CURVES.rewardSP(level), sp, 'rewardSP' + where);
    assert.ok(Math.abs(QUEST_CURVES.rewardItemChance(level) * 100 - itemPct) < 1e-9, 'rewardItemChance' + where);
}
// Peak tier never passes the top wildlife tier; a windfall's reward level may pass the top level.
assert.equal(QUEST_CURVES.peakTier(QUEST_LEVEL_MAX + 5), NUM_CREATURE_TIERS - 1);
assert.equal(QUEST_CURVES.rewardRenown(QUEST_LEVEL_MAX + 5), 256);

// ---- renownLevel against the thresholds and the floor ----
const ren = new Quests(ctx);
const levelAt = points => { ren.renown = points; return ren.renownLevel(); };
for (const [level, , , , , threshold] of CURVE_TABLE) {
    assert.equal(levelAt(threshold), level, 'level at its threshold, ' + threshold + ' points');
    if (level > 0) assert.equal(levelAt(threshold - 1), level - 1, 'level one point short of ' + threshold);
}
assert.equal(levelAt(1000000), QUEST_LEVEL_MAX, 'renown level stops at the top');
assert.equal(levelAt(-1), -1, 'below 0 points reads as level -1');
assert.equal(RENOWN_FLOOR, -1);
ren.renown = 0;
ren.addRenown(-1000);
assert.equal(ren.renown, RENOWN_FLOOR, 'renown never goes below the floor');
assert.equal(ren.renownLevel(), -1);
assert.deepEqual(plain(ren.offerLevels()), [0]);
assert.ok(ren.canAccept(0) && !ren.canAccept(1), 'a warrior at -1 takes level 0 only');
ren.addRenown(1 + 165);
assert.equal(ren.renown, 165);
assert.equal(ren.renownLevel(), 5);
assert.deepEqual(plain(ren.offerLevels()), [4, 5, 6]);
assert.ok(ren.canAccept(4) && ren.canAccept(5) && !ren.canAccept(6), 'the level above is locked');

// ---- Windfall: +0 62%, +1 20%, +2 10%, +3 5%, +4 2%, +5 1% ----
const WINDFALL_SHARE = { 0: 0.62, 1: 0.20, 2: 0.10, 3: 0.05, 4: 0.02, 5: 0.01 };
assert.equal(WINDFALL_BOOSTS.reduce((sum, w) => sum + w.weight, 0), 100, 'windfall weights are percentages');
const DRAWS = 200000;
const drawn = Object.fromEntries(Object.keys(WINDFALL_SHARE).map(boost => [boost, 0]));
for (let i = 0; i < DRAWS; i++) {
    const boost = windfallBoost();
    assert.ok(boost in WINDFALL_SHARE, 'windfall boost ' + boost);
    drawn[boost]++;
}
for (const [boost, share] of Object.entries(WINDFALL_SHARE)) {
    // Six standard deviations of a binomial share: a fair draw fails about once in a billion runs.
    const tolerance = 6 * Math.sqrt(share * (1 - share) / DRAWS);
    const got = drawn[boost] / DRAWS;
    assert.ok(Math.abs(got - share) < tolerance, 'windfall +' + boost + ': ' + got.toFixed(4) + ' against ' + share);
}

// ---- toJSON / fromJSON round trip (through JSON text, as a save does) ----
const first = settlements[0];
quests.addRenown(50);
quests.active = { questId: 'cleanse', level: 2, rewardLevel: 4, wording: 613, magicItem: true, anchor: { q: 3, r: 4 }, anchorPoiId: first.id,
    needsSetup: false, sourcePoiId: first.id, timeoutTurn: 60 };
Object.assign(quests.slotsAt(first)[1], { state: SLOT_STATE.OFFER,
    offer: { questId: 'relieve', level: 1, rewardLevel: 1, wording: 47, magicItem: false, anchor: { q: 1, r: 2 }, anchorPoiId: first.id, needsSetup: true } });
const record = quests.toJSON();
assert.deepEqual(Object.keys(record), ['renown', 'slots', 'active'], 'the save record of quests');
const saved = JSON.stringify(record);
const restored = Quests.fromJSON(JSON.parse(saved), ctx);
assert.ok(restored instanceof Quests);
assert.equal(restored.renown, 50);
assert.equal(restored.renownLevel(), quests.renownLevel());
assert.deepEqual(restored.active, plain(quests.active));
assert.equal(restored.slotsAt(first)[1].offer.wording, 47, 'an offer lost its wording in the save');
assert.equal(restored.slots.size, quests.slots.size);
for (const poi of settlements) assert.deepEqual(plain(restored.slotsAt(poi)), plain(quests.slotsAt(poi)), 'slots of poi ' + poi.id);
assert.equal(JSON.stringify(restored.toJSON()), saved, 'saving the loaded quests writes the same record');
// The restored instance works on: its slots still expire.
ctx.turn = Math.max(...restored.allSlots().map(s => s.expiresTurn));
restored.expireSlots();
for (const slot of restored.allSlots()) assert.ok(slot.expiresTurn > ctx.turn, 'a restored slot did not expire');

// POI ids come from world.nextPoiId and are never reused, so a slot keyed on one
// keeps meaning the same settlement after another POI is removed.
assert.equal(new Set(world.pois.map(p => p.id)).size, world.pois.length, 'two POIs share an id');
assert.ok(world.pois.every(p => p.id < world.nextPoiId), 'a POI id is not below nextPoiId');
const spare = world.passableHexes().find(h => !h.poi);
const scroll = world.addPoi(spare, POI.SCROLL, { skill: 'x' });
assert.equal(scroll.id, world.nextPoiId - 1);
assert.equal(world.poiById(scroll.id), scroll);
world.removePoi(scroll);
assert.throws(() => world.poiById(scroll.id), /No POI with id/);
const later = world.addPoi(spare, POI.SCROLL, { skill: 'x' });
assert.notEqual(later.id, scroll.id, 'a removed POI\'s id was given out again');
for (const poi of settlements) assert.equal(world.poiById(poi.id), poi);
assert.equal(GameWorld.fromJSON(plain(world.toJSON())).nextPoiId, world.nextPoiId, 'nextPoiId is not saved');
world.removePoi(later);

// ================================================================
// The Clear template: Cleanse, Relieve, Cull
// ================================================================
const clear = QUEST_TEMPLATES.clear;
const { cleanse, relieve, cull } = QUEST_DEFS;
const BOTH = [POI.HAVEN, POI.VILLAGE];

// ---- The defs, and dispatch through the tables ----
for (const def of [cleanse, relieve, cull]) {
    assert.equal(QUEST_DEFS[def.id], def);
    assert.equal(def.template, 'clear');
    assert.equal(questTemplate(def.id), clear, def.id + ' is a clear quest');
    assert.deepEqual(plain([def.timeout, def.goldFactor, def.tagKey]), [{ travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE }, 1, null], def.id + ': the normal timeout, pay and no tag');
    // The text keys exist; the brief takes {anchor} and has 20 variants, the goal line takes {base} and {n}.
    assert.equal(typeof say(def.nameKey, {}), 'string');
    assert.equal(TEXT[def.briefKey].variants.length, 20, def.id + ' brief variants');
    assert.ok(say(def.briefKey, { anchor: 'this haven' }).includes('this haven'));
    assert.match(say(def.goalKey, { base: 'this haven', n: 3 }), /this haven: 3 left/);
}
assert.deepEqual(plain([cleanse.sources, cleanse.params.anchors, cleanse.params.radius]), [BOTH, BOTH, CLEANSE_RADIUS]);
assert.deepEqual(plain([relieve.sources, relieve.params.anchors, relieve.params.radius]), [BOTH, BOTH, RELIEVE_RADIUS]);
assert.deepEqual(plain([cull.sources, cull.params.anchors, cull.params.radius]), [[POI.VILLAGE], [POI.VILLAGE], CULL_RADIUS], 'Cull is offered by and anchored on villages only');
assert.equal(cleanse.params.filter, CLEAR_FILTERS.shattered);
assert.equal(relieve.params.filter, CLEAR_FILTERS.enemies);
assert.equal(cull.params.filter, CLEAR_FILTERS.peakWildlife);
for (const filter of Object.values(CLEAR_FILTERS))
    for (const fn of ['matches', 'hasRoom', 'setup']) assert.equal(typeof filter[fn], 'function', 'a clear filter lacks ' + fn);
for (const fn of ['identify', 'identifyAt', 'setup', 'goalMet', 'goalFacts']) assert.equal(typeof clear[fn], 'function', 'the clear template lacks ' + fn);
assert.throws(() => questTemplate('nosuch'), /unknown quest: nosuch/);
QUEST_DEFS.probe = { id: 'probe', template: 'probing' };
assert.throws(() => questTemplate('probe'), /unknown quest template: probing/);
delete QUEST_DEFS.probe;

// A game with no enemy on the map, the warrior standing in a haven.
const em = new EnemyManager();
em.generateCreatureTypes();
const around = (base, radius) => hexesInRange(base.q, base.r, radius).map(c => world.getHex(c.q, c.r)).filter(Boolean);
// The haven and the village with the most room around them, so a top-level
// setup is not cut short by water, mountains or the map's edge.
const openSpace = poi => around(poi, CLEANSE_RADIUS).filter(h => world.canShatter(h)).length
    + around(poi, CULL_RADIUS).filter(h => world.isPassable(h)).length;
const mostOpen = type => settlements.filter(p => p.type === type).sort((a, b) => openSpace(b) - openSpace(a))[0];
const haven = mostOpen(POI.HAVEN);
const village = mostOpen(POI.VILLAGE);
const player = { q: haven.q, r: haven.r };
// The path costs index.js gives questCtx: one search from a hex over the
// terrain's own movement costs, enemies ignored, with no entry where no walking
// route leads.
const walkCost = hex => world.isPassable(hex) ? MOVEMENT_COST[hex.terrain] : Infinity;
// A search is kept per starting hex for as long as the terrain stays as it was.
const searches = new Map();
let searchedTerrain;
const pathCosts = from => {
    const terrain = [...world.hexes.values()].map(h => h.terrain).join();
    if (terrain !== searchedTerrain) searches.clear();
    searchedTerrain = terrain;
    const key = hexKey(from.q, from.r);
    if (!searches.has(key)) searches.set(key, bfsHexes(from, world.hexes, walkCost, Infinity));
    return searches.get(key);
};
const pathCost = (from, to) => pathCosts(from).get(hexKey(to.q, to.r));
const game = { world, em, player, turn: 1, pathCosts };
assert.equal(pathCost(haven, haven), 0, 'the path cost at the source');
assert.notEqual(pathCost(haven, village), undefined, 'the village cannot be walked to from the haven');

const isShattered = hex => UNSHATTERED_VERSION[hex.terrain] !== undefined;
const isDistressed = hex => UNDISTRESSED_VERSION[hex.terrain] !== undefined;
const isWildlife = e => !em.getDef(e.type).chaosSpawned;
const tierOf = e => em.getDef(e.type).tier;
const attackSum = enemies => enemies.reduce((sum, e) => sum + em.getDef(e.type).attack, 0);
const freeNear = (base, radius) => around(base, radius).filter(h =>
    world.isPassable(h) && !em.enemyAt(h.q, h.r) && !(h.q === player.q && h.r === player.r));
// What a quest could change on the map: terrain, shatter counts, POIs, enemies.
const mapState = () => [...world.hexes.values()].map(h => h.terrain + ':' + h.shatteredCount).join(' ')
    + JSON.stringify([world.pois, em.enemies]);
const questAt = (def, base, level) =>
    ({ questId: def.id, level, rewardLevel: level, wording: 7, magicItem: false, anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup: true });
const assertFound = (found, base, needsSetup, what) =>
    assert.deepEqual(plain(found), { anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup }, what);
// identify, with the check that it changed nothing on the map.
function identify(def, poi, level) {
    const before = mapState();
    const found = questTemplate(def.id).identify(game, def, poi, level);
    assert.equal(mapState(), before, def.id + ': identify changed the map');
    return found;
}
// Every hex's shatteredCount is the number of shattered hexes within
// SHATTER_RADIUS (0 on a settlement hex), a hex with a count is distressed if
// its terrain can be, and no settlement hex is shattered or distressed.
function assertShatterBookkeeping(what) {
    const settlementKeys = new Set(settlements.map(p => hexKey(p.q, p.r)));
    for (const hex of world.hexes.values()) {
        const isSettlement = settlementKeys.has(hexKey(hex.q, hex.r));
        const near = isSettlement ? 0 : around(hex, SHATTER_RADIUS).filter(isShattered).length;
        assert.equal(hex.shatteredCount, near, what + ': shatteredCount at ' + hex.q + ',' + hex.r);
        assert.ok(!(isSettlement && (isShattered(hex) || isDistressed(hex))), what + ': a settlement hex took damage');
        assert.ok(!(near > 0 && DISTRESSED_VERSION[hex.terrain] !== undefined), what + ': an undistressed hex beside a shatter');
        assert.ok(!(near === 0 && isDistressed(hex)), what + ': a distressed hex with no shatter near');
    }
}
// The game's own restore routine (Restore, Salvage), on these hexes.
const restore = hexes => SkillAction.prototype.restoreShatteredHexes.call({ ctx: game }, hexes);
// Runs fn with every hex around the settlement, but the one under the warrior,
// turned to mountain: nothing there can shatter and nothing can be spawned
// there. (A settlement's own hex is passable, so with the warrior elsewhere it
// is room for a spawn.)
function walledOff(base, radius, fn) {
    const hexes = around(base, radius).filter(h => !(h.q === player.q && h.r === player.r));
    const was = hexes.map(h => h.terrain);
    hexes.forEach(h => { h.terrain = TERRAIN.MOUNTAIN; });
    fn();
    hexes.forEach((h, i) => { h.terrain = was[i]; });
}

assert.equal(em.enemies.length, 0);
assertShatterBookkeeping('new world');
assert.equal([...world.hexes.values()].filter(isShattered).length, 0, 'a new world has a shattered hex');
const LEVELS = Array.from({ length: QUEST_LEVEL_MAX + 1 }, (_, level) => level);
const TRIES = 40;   // identify draws at random among equal candidates

// ---- identify: nothing on the map, so a setup plan ----
// Levels 0 and 1 reach no further than the source itself.
for (const level of [0, 1]) {
    assertFound(identify(cleanse, haven, level), haven, true, 'cleanse plan at a haven');
    assertFound(identify(relieve, haven, level), haven, true, 'relieve plan at a haven');
    assertFound(identify(relieve, village, level), village, true, 'relieve plan at a village');
    assertFound(identify(cull, village, level), village, true, 'cull plan at a village');
}
// From level 9 the whole map is in reach: any settlement of an allowed type.
const plannedAt = { cleanse: new Set(), cull: new Set() };
for (let i = 0; i < TRIES * 5; i++) {
    for (const def of [cleanse, cull]) {
        const found = identify(def, village, 9);
        assert.equal(found.needsSetup, true);
        const base = world.poiById(found.anchorPoiId);
        assert.ok(def.params.anchors.includes(base.type), def.id + ' anchored on a ' + base.type);
        assert.deepEqual(plain(found.anchor), { q: base.q, r: base.r });
        plannedAt[def.id].add(base.id);
    }
}
assert.ok(plannedAt.cleanse.size > 1 && plannedAt.cull.size > 1, 'a whole-map plan always lands on the same settlement');
// In between, only settlements within reach(level) of the source.
for (let i = 0; i < TRIES; i++) {
    const found = identify(relieve, haven, 2);
    assert.ok(hexDistance(found.anchor.q, found.anchor.r, haven.q, haven.r) <= QUEST_CURVES.reach(2), 'an anchor out of reach');
}
// identifyAt looks at the one settlement and no other.
assertFound(clear.identifyAt(game, relieve, village, 0), village, true, 'identifyAt a village');

// ---- identify: a target already on the map is preferred ----
const peak0 = QUEST_CURVES.peakTier(0);
const wildlifeOfTier = tier => 'creature_' + tier;
assert.equal(em.getDef(wildlifeOfTier(peak0)).tier, peak0);
const spawnNear = (type, base, radius) => {
    const spot = freeNear(base, radius).find(h => hexDistance(h.q, h.r, base.q, base.r) === radius);
    const enemy = em.spawn(type, spot.q, spot.r, spot.q, spot.r);
    assert.ok(enemy, 'no enemy type ' + type);
    return enemy;
};
// Relieve: any enemy within its radius, and not one a hex further out.
const lurker = spawnNear(ENEMY_TYPE.DRUDGE, haven, RELIEVE_RADIUS + 1);
assertFound(identify(relieve, haven, 0), haven, true, 'an enemy outside the radius is no target');
em.remove(lurker);
const raider = spawnNear(ENEMY_TYPE.DRUDGE, haven, RELIEVE_RADIUS);
assertFound(identify(relieve, haven, 0), haven, false, 'relieve target at the source');
for (let i = 0; i < TRIES; i++) assertFound(identify(relieve, village, 9), haven, false, 'relieve prefers the settlement with enemies');
assert.equal(clear.goalMet(game, questAt(relieve, haven, 0)), false);
assert.deepEqual(plain(clear.goalFacts(game, questAt(relieve, haven, 0))), { n: 1 });
// Cull: chaos and wildlife below the peak tier are not its targets.
const chaosByVillage = spawnNear(ENEMY_TYPE.DRUDGE, village, CULL_RADIUS);
const smallFry = spawnNear(wildlifeOfTier(peak0 - 1), village, CULL_RADIUS);
assertFound(identify(cull, village, 0), village, true, 'chaos and low wildlife are no cull target');
const bigGame = spawnNear(wildlifeOfTier(peak0), village, CULL_RADIUS);
assertFound(identify(cull, village, 0), village, false, 'cull target at the source');
for (let i = 0; i < TRIES; i++) assert.equal(identify(cull, village, 9).needsSetup, true, 'tier ' + peak0 + ' is no target at level 9');
[raider, chaosByVillage, smallFry, bigGame].forEach(e => em.remove(e));
// Cleanse: a shattered hex within its radius. The distressed hexes around it are no target.
const crack = around(village, CLEANSE_RADIUS).find(h => world.canShatter(h));
world.shatterHex(crack);
assert.ok(around(village, CLEANSE_RADIUS).some(isDistressed), 'a shatter left nothing distressed');
assert.deepEqual(plain(clear.goalFacts(game, questAt(cleanse, village, 0))), { n: 1 }, 'cleanse counts shattered hexes only');
assertFound(identify(cleanse, village, 0), village, false, 'cleanse target at the source');
for (let i = 0; i < TRIES; i++) assertFound(identify(cleanse, haven, 9), village, false, 'cleanse prefers the settlement with shattered hexes');
restore([crack]);
assertShatterBookkeeping('after one shatter and its restore');
assertFound(identify(cleanse, village, 0), village, true, 'restored: a plan again');

// ---- identify: nothing where setup has no room ----
walledOff(haven, CLEANSE_RADIUS, () => {
    assert.equal(identify(cleanse, haven, 0), null, 'cleanse with nothing to shatter');
    assert.equal(identify(relieve, haven, 0), null, 'relieve with no free hex');
    assert.equal(clear.identifyAt(game, cleanse, haven, 9), null, 'identifyAt with no room');
});
walledOff(village, CULL_RADIUS, () => assert.equal(identify(cull, village, 0), null, 'cull with no free hex'));
// A settlement hex cannot shatter, and the warrior's own hex is not free.
assert.equal(world.canShatter(world.getHex(haven.q, haven.r)), false);
assert.equal(freeNear(haven, 0).length, 0);
// Cull has no room either when every hex is taken, even by things it does not count.
for (const spot of freeNear(village, CULL_RADIUS)) em.spawn(ENEMY_TYPE.DRUDGE, spot.q, spot.r, spot.q, spot.r);
assert.equal(identify(cull, village, 0), null, 'cull with every hex taken by chaos');
for (let i = 0; i < TRIES; i++) assert.notEqual(identify(cull, haven, 9).anchorPoiId, village.id, 'a plan at a settlement with no room');
em.enemies.length = 0;

// ---- identify: only a settlement the warrior can walk to from the source ----
walledOff(village, 1, () => {
    assert.equal(pathCost(haven, village), undefined, 'a walled-off village can still be walked to');
    // Not as a plan, and not for a target already standing there.
    for (let i = 0; i < TRIES; i++) assert.notEqual(identify(cleanse, haven, 9).anchorPoiId, village.id, 'a plan with no walking route to it');
    const besieger = spawnNear(ENEMY_TYPE.DRUDGE, village, RELIEVE_RADIUS);
    for (let i = 0; i < TRIES; i++) assert.notEqual(identify(relieve, haven, 9).anchorPoiId, village.id, 'a target with no walking route to it');
    // The source itself always qualifies, and from in there it is the only one.
    for (let i = 0; i < TRIES; i++) assertFound(identify(relieve, village, 9), village, false, 'relieve from a walled-off source');
    em.remove(besieger);
    for (let i = 0; i < TRIES; i++) assertFound(identify(cleanse, village, 9), village, true, 'cleanse from a walled-off source');
});

// A setup that stopped at its budget: the last enemy is the one that reached it.
// (Where the free hexes ran out first, it filled them all and stopped there.)
function assertSpawnedToBudget(spawned, budget, base, radius, what) {
    assert.ok(spawned.length >= 1, what + ': nothing spawned');
    if (attackSum(spawned) < budget) assert.equal(freeNear(base, radius).length, 0, what + ': threat ' + attackSum(spawned) + ' under ' + budget + ' with room left');
    assert.ok(attackSum(spawned.slice(0, -1)) < budget, what + ': went on spawning past the budget');
}

// ---- setup, cleanse: cleanseHexes(level) hexes shattered, chaos to half the threat budget ----
for (const level of LEVELS) {
    const quest = questAt(cleanse, haven, level);
    assert.equal(clear.goalMet(game, quest), true, 'nothing shattered yet');
    clear.setup(game, quest);
    const shattered = [...world.hexes.values()].filter(isShattered);
    assert.equal(shattered.length, QUEST_CURVES.cleanseHexes(level), 'cleanse hexes at level ' + level);
    assert.ok(shattered.every(h => hexDistance(h.q, h.r, haven.q, haven.r) <= CLEANSE_RADIUS), 'a hex shattered outside the radius');
    assertShatterBookkeeping('cleanse setup at level ' + level);
    const chaos = em.enemies.slice();
    assert.ok(chaos.every(e => CHAOS_SPAWN_POOL.includes(e.type)), 'cleanse spawned something outside CHAOS_SPAWN_POOL');
    assert.ok(chaos.every(e => hexDistance(e.q, e.r, haven.q, haven.r) <= CLEANSE_RADIUS), 'chaos spawned outside the radius');
    assert.ok(chaos.every(e => e.homeQ === e.q && e.homeR === e.r), 'a spawned enemy is not at home');
    assertSpawnedToBudget(chaos, QUEST_CURVES.threatBudget(level) * CLEANSE_CHAOS_SHARE, haven, CLEANSE_RADIUS, 'cleanse at level ' + level);
    // The goal is the hexes alone: restoring them meets it with the chaos still there.
    assert.deepEqual(plain(clear.goalFacts(game, quest)), { n: shattered.length });
    assert.equal(clear.goalMet(game, quest), false);
    restore(shattered.slice(1));
    assert.equal(clear.goalMet(game, quest), false, 'one shattered hex left');
    restore(shattered.slice(0, 1));
    assert.equal(clear.goalMet(game, quest), true, 'cleanse: restored');
    assert.ok(em.enemies.length >= 1, 'restoring removed the chaos');
    assertShatterBookkeeping('after restoring at level ' + level);
    em.enemies.length = 0;
}

// ---- setup, relieve and cull: wildlife until the summed attack reaches the threat budget ----
// The warrior stands in the haven the whole time: the budget is spent in full there too.
function assertWildlifeSetup(def, base, level) {
    const quest = questAt(def, base, level);
    const radius = def.params.radius;
    assert.equal(clear.goalMet(game, quest), true, def.id + ': nothing there yet');
    clear.setup(game, quest);
    const spawned = em.enemies.slice();
    const what = def.id + ' at level ' + level;
    assert.ok(spawned.every(isWildlife), what + ': spawned chaos');
    assert.ok(spawned.every(e => hexDistance(e.q, e.r, base.q, base.r) <= radius), what + ': spawned outside the radius');
    assert.ok(spawned.every(e => world.isPassable(world.getHex(e.q, e.r))), what + ': spawned on an impassable hex');
    assert.ok(!spawned.some(e => e.q === player.q && e.r === player.r), what + ': spawned under the warrior');
    assert.equal(new Set(spawned.map(e => hexKey(e.q, e.r))).size, spawned.length, what + ': two on one hex');
    assertSpawnedToBudget(spawned, QUEST_CURVES.threatBudget(level), base, radius, what);
    assert.equal(clear.goalMet(game, quest), false, what + ': goal met with the spawn standing');
    assert.deepEqual(plain(clear.goalFacts(game, quest)), { n: spawned.length }, what + ': goalFacts');
    return { quest, spawned };
}
const tiersSpawned = { relieve: [], cull: [] };
const TIER_LEVEL = 4;   // peak tier 5, with room either side
for (const level of LEVELS) {
    for (const [def, base] of [[relieve, haven], [cull, village]]) {
        // Emptied by killing, one at a time.
        const killed = assertWildlifeSetup(def, base, level);
        for (const enemy of killed.spawned) {
            assert.equal(clear.goalMet(game, killed.quest), false, def.id + ': met with an enemy left');
            em.remove(enemy);
        }
        assert.equal(clear.goalMet(game, killed.quest), true, def.id + ': all killed');
        // Emptied by the enemies leaving: nobody is hurt.
        const lured = assertWildlifeSetup(def, base, level);
        const outside = hexesInRange(base.q, base.r, def.params.radius + 1)
            .filter(h => hexDistance(h.q, h.r, base.q, base.r) === def.params.radius + 1);
        const homes = lured.spawned.map(e => ({ q: e.q, r: e.r }));
        lured.spawned.forEach((e, i) => Object.assign(e, outside[i % outside.length]));
        assert.equal(clear.goalMet(game, lured.quest), true, def.id + ': all lured out');
        // Live: one that comes back counts again.
        Object.assign(lured.spawned[0], homes[0]);
        assert.equal(clear.goalMet(game, lured.quest), false, def.id + ': one came back');
        if (level === TIER_LEVEL) tiersSpawned[def.id].push(...lured.spawned.map(tierOf));
        em.enemies.length = 0;
    }
}
// Cull spawns only tiers at or above the peak, and counts only those.
for (const level of LEVELS) {
    const { quest, spawned } = assertWildlifeSetup(cull, village, level);
    const peak = QUEST_CURVES.peakTier(level);
    assert.ok(spawned.every(e => tierOf(e) >= peak), 'cull spawned below tier ' + peak);
    em.enemies.length = 0;
    spawnNear(wildlifeOfTier(peak - 1), village, 1);
    spawnNear(ENEMY_TYPE.BRUTE, village, 1);
    assert.equal(clear.goalMet(game, quest), true, 'cull counts wildlife below the peak, or chaos');
    assert.equal(clear.goalMet(game, questAt(relieve, village, level)), false, 'relieve counts every enemy');
    em.enemies.length = 0;
}
// Relieve spawns around the peak tier, both sides of it.
for (let i = 0; i < 60; i++) {
    tiersSpawned.relieve.push(...assertWildlifeSetup(relieve, haven, TIER_LEVEL).spawned.map(tierOf));
    em.enemies.length = 0;
}
const peakTier = QUEST_CURVES.peakTier(TIER_LEVEL);
const meanTier = tiersSpawned.relieve.reduce((a, b) => a + b, 0) / tiersSpawned.relieve.length;
assert.ok(Math.abs(meanTier - peakTier) < 1, 'relieve tiers centre on ' + meanTier.toFixed(2) + ', not ' + peakTier);
assert.ok(tiersSpawned.relieve.some(t => t < peakTier) && tiersSpawned.relieve.some(t => t > peakTier), 'relieve spawned one side of the peak only');
assert.ok(tiersSpawned.cull.every(t => t >= peakTier));

// ---- Cleanse's chaos ignores WRAITH_CAP: wraiths already on the map do not stop more ----
const far = settlements.filter(p => p !== haven && p !== village);
for (const poi of far) for (const spot of freeNear(poi, 1)) em.spawn(ENEMY_TYPE.PHASE_WRAITH, spot.q, spot.r, spot.q, spot.r);
const wraithsBefore = em.enemies.length;
assert.ok(wraithsBefore >= WRAITH_CAP, 'too few wraiths placed to reach the cap: ' + wraithsBefore);
let wraiths = 0;
for (let i = 0; i < 30; i++) {
    clear.setup(game, questAt(cleanse, haven, QUEST_LEVEL_MAX));
    wraiths += em.enemies.slice(wraithsBefore).filter(e => e.type === ENEMY_TYPE.PHASE_WRAITH).length;
    em.enemies.length = wraithsBefore;
    restore([...world.hexes.values()].filter(isShattered));
}
assert.ok(wraiths > 0, 'cleanse spawned no wraith with the cap reached');
em.enemies.length = 0;
assertShatterBookkeeping('after the wraith runs');

// ---- setup where room is short: it fills what there is and stops ----
walledOff(haven, RELIEVE_RADIUS, () => {
    const gap = world.getHex(haven.q + 1, haven.r);
    gap.terrain = TERRAIN.PLAINS;
    clear.setup(game, questAt(relieve, haven, QUEST_LEVEL_MAX));
    assert.equal(em.enemies.length, 1, 'one free hex, one enemy');
    assert.ok(em.enemyAt(gap.q, gap.r));
    em.enemies.length = 0;
    clear.setup(game, questAt(cleanse, haven, QUEST_LEVEL_MAX));
    assert.deepEqual([...world.hexes.values()].filter(isShattered), [gap], 'one hex that can shatter, one shattered');
    restore([gap]);
    em.enemies.length = 0;
});
assertShatterBookkeeping('at the end');

// ================================================================
// The Haul template: Deliver, Courier
// ================================================================
const haul = QUEST_TEMPLATES.haul;
const { deliver, courier } = QUEST_DEFS;
const hauls = [deliver, courier];
for (const def of hauls) {
    assert.equal(questTemplate(def.id), haul, def.id + ' is a haul quest');
    assert.deepEqual(plain(def.sources), BOTH);
    assert.equal(typeof say(def.nameKey, {}), 'string');
    assert.equal(TEXT[def.briefKey].variants.length, 20, def.id + ' brief variants');
    assert.ok(say(def.briefKey, { anchor: 'the village to the north' }).includes('the village to the north'));
    // The goal line names the dropoff and takes nothing else: goalFacts gives nothing.
    assert.equal(say(def.goalKey, { base: 'the village to the north', ...haul.goalFacts(game, questAt(def, village, 2)) }), 'Deliver to the village to the north');
}
for (const fn of ['identify', 'identifyAt', 'setup', 'goalMet', 'goalFacts']) assert.equal(typeof haul[fn], 'function', 'the haul template lacks ' + fn);
assert.deepEqual(plain([deliver.timeout, deliver.goldFactor, deliver.tagKey]), [{ travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE }, 1, null], 'Deliver has the normal timeout, pay and no tag');
assert.deepEqual(plain([courier.timeout, courier.goldFactor, courier.tagKey]), [{ travelFactor: TIGHT_TRAVEL_FACTOR, base: TIGHT_BASE }, TIGHT_GOLD_FACTOR, 'quest_tag_tight'], 'Courier is the tight one');
assert.deepEqual([TIMEOUT_TRAVEL_FACTOR, TIMEOUT_BASE, TIGHT_TRAVEL_FACTOR, TIGHT_BASE, TIGHT_GOLD_FACTOR], [10, 50, 2, 5, 1.5]);
assert.equal(say(courier.tagKey, {}), 'tight');
assert.deepEqual(plain({ ...courier, id: deliver.id, nameKey: deliver.nameKey, briefKey: deliver.briefKey, timeout: deliver.timeout, goldFactor: deliver.goldFactor, tagKey: deliver.tagKey }), plain(deliver),
    'Courier is Deliver but for its name, brief, timeout, gold factor and tag');

// ---- identify: another settlement within reach that can be walked to, never the source; nothing at levels 0 and 1 ----
const dropoffsFrom = (source, level) => {
    const costs = pathCosts(source);
    return settlements.filter(base =>
        base.id !== source.id && hexDistance(base.q, base.r, source.q, source.r) <= QUEST_CURVES.reach(level) && costs.has(hexKey(base.q, base.r)));
};
let offeredAtLevel2 = 0;
let outOfReach = 0;   // draws where some other settlement lay beyond reach, so the limit was put to the test
for (const def of hauls) {
    for (const source of settlements) {
        for (const level of [0, 1]) assert.equal(identify(def, source, level), null, def.id + ' offered at level ' + level);
        for (const level of LEVELS.slice(2)) {
            const dropoffs = dropoffsFrom(source, level);
            if (dropoffs.length === 0) {
                assert.equal(identify(def, source, level), null, def.id + ' with no settlement in reach');
                continue;
            }
            if (level === 2) offeredAtLevel2++;
            if (dropoffs.length < settlements.length - 1) outOfReach++;
            for (let i = 0; i < 5; i++) {
                const found = identify(def, source, level);
                const base = dropoffs.find(p => p.id === found.anchorPoiId);
                assert.ok(base, def.id + ' at level ' + level + ': the dropoff is the source, out of reach or no settlement');
                assertFound(found, base, false, def.id + ' dropoff');
            }
        }
    }
}
assert.ok(offeredAtLevel2 > 0, 'no settlement of the generated world offers a haul at level 2');
assert.ok(outOfReach > 0, 'every settlement is in reach of every other: the reach limit went unchecked');
// Any settlement in reach may be drawn, not always the same one.
const dropoffsDrawn = new Set();
for (let i = 0; i < TRIES * 5; i++) dropoffsDrawn.add(identify(deliver, haven, 9).anchorPoiId);
assert.ok(settlements.length > 2, 'the generated world has too few settlements to tell a random dropoff');
assert.ok(dropoffsDrawn.size > 1 && !dropoffsDrawn.has(haven.id), 'a whole-map haul always lands on the same settlement');
// A settlement the warrior cannot walk to is no dropoff, and offers no haul itself.
walledOff(village, 1, () => {
    assert.equal(pathCost(haven, village), undefined, 'a walled-off village can still be walked to');
    for (let i = 0; i < TRIES * 5; i++) assert.notEqual(identify(deliver, haven, 9).anchorPoiId, village.id, 'a dropoff with no walking route to it');
    for (const def of hauls) assert.equal(identify(def, village, 9), null, def.id + ' offered where no settlement can be walked to');
});
// identifyAt: a settlement is always there to deliver to.
assertFound(haul.identifyAt(game, deliver, village, 2), village, false, 'identifyAt a dropoff');

// ---- setup does nothing; goalMet only with the warrior on the anchor hex ----
for (const def of hauls) {
    const quest = { ...questAt(def, village, 2), needsSetup: false };
    const before = mapState();
    haul.setup(game, quest);
    assert.equal(mapState(), before, def.id + ': setup changed the map');
    Object.assign(player, { q: haven.q, r: haven.r });
    assert.equal(haul.goalMet(game, quest), false, def.id + ': met at the source');
    for (const beside of hexNeighbors(village.q, village.r)) {
        Object.assign(player, { q: beside.q, r: beside.r });
        assert.equal(haul.goalMet(game, quest), false, def.id + ': met a hex short of the dropoff');
    }
    Object.assign(player, { q: village.q, r: village.r });
    assert.equal(haul.goalMet(game, quest), true, def.id + ': not met on the dropoff');
    assert.deepEqual(plain(haul.goalFacts(game, quest)), {}, def.id + ': goalFacts');
    Object.assign(player, { q: haven.q, r: haven.r });
    assert.equal(haul.goalMet(game, quest), false, def.id + ': still met after leaving');
}

// ---- timeout: 10 x travel + 50, or tight 2 x travel + 5; travel = ceil(path cost / PLAYER_MP) ----
assert.equal(PLAYER_MP, 4);
// A known route: a straight line of plains out of the haven. No step costs
// under 1, so the hex n steps along it is exactly n away.
const LANE = 9;
const laneOut = hexNeighbors(0, 0)
    .map(dir => Array.from({ length: LANE }, (_, i) => world.getHex(haven.q + dir.q * (i + 1), haven.r + dir.r * (i + 1))))
    .find(hexes => hexes.every(h => h && !h.isEdge));
assert.ok(laneOut, 'no straight line of ' + LANE + ' hexes out of the haven');
const laneWas = laneOut.map(h => h.terrain);
laneOut.forEach(h => { h.terrain = TERRAIN.PLAINS; });
assert.equal(MOVEMENT_COST[TERRAIN.PLAINS], 1);
const questTo = (def, anchor) => ({ ...questAt(def, haven, 2), anchor: { q: anchor.q, r: anchor.r } });
// [path cost, travel, normal timeout, tight timeout]
const TIMEOUTS = [[0, 0, 50, 5], [1, 1, 60, 7], [4, 1, 60, 7], [5, 2, 70, 9], [8, 2, 70, 9], [9, 3, 80, 11]];
for (const [cost, travel, normal, tight] of TIMEOUTS) {
    const anchor = cost === 0 ? haven : laneOut[cost - 1];
    assert.equal(pathCost(haven, anchor), cost, 'the line of plains is not the known route');
    assert.equal(Math.ceil(cost / PLAYER_MP), travel);
    assert.equal(questTimeout(game, questTo(deliver, anchor), haven), normal, 'deliver timeout over a path of ' + cost);
    assert.equal(questTimeout(game, questTo(courier, anchor), haven), tight, 'courier timeout over a path of ' + cost);
    // Every quest has a timeout, the normal one unless it is tight.
    for (const def of [cleanse, relieve, cull]) assert.equal(questTimeout(game, questTo(def, anchor), haven), normal, def.id + ' timeout');
}
// Enemies are ignored: one standing on the route changes nothing.
const blocker = em.spawn(ENEMY_TYPE.DRUDGE, laneOut[0].q, laneOut[0].r, laneOut[0].q, laneOut[0].r);
assert.equal(questTimeout(game, questTo(courier, laneOut[8]), haven), 11, 'an enemy on the route changed the timeout');
em.remove(blocker);
// Costlier terrain on the route lengthens it: the detour or the crossing, whichever is cheaper.
laneOut[0].terrain = TERRAIN.FOREST;
assert.equal(MOVEMENT_COST[TERRAIN.FOREST], 2);
assert.equal(pathCost(haven, laneOut[0]), 2);
assert.equal(questTimeout(game, questTo(courier, laneOut[0]), haven), 7);
laneOut.forEach((h, i) => { h.terrain = laneWas[i]; });
// An anchor no route reaches is an error, not a number.
walledOff(village, 1, () => {
    assert.throws(() => questTimeout(game, questTo(deliver, village), haven), /no route/);
});
assert.equal(em.enemies.length, 0);
assertShatterBookkeeping('after the haul checks');

console.log('quests ok: ' + settlements.length + ' settlements, ' + allSlots().length + ' slots dealt, rolled and expired; levels, curves, windfall and the save round trip; '
    + 'the Clear template: identify, setup and goalMet of Cleanse, Relieve and Cull; '
    + 'the Haul template: identify and goalMet of Deliver and Courier, and the timeout of a normal and a tight quest');
