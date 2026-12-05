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
// to, a settlement exactly LOW_REACH away in reach at levels 0 and 1 and one a
// hex further not, goalMet on the dropoff hex alone, and the
// timeout of a normal and a tight quest over routes of known cost. Then the
// lifecycle through the Quests class: a settlement's random slots resolved into
// offers with the map unchanged, the accept rules (refusals, the target
// identified again, setup, the timeout, a withdrawn offer), completion paying
// the reward level's row, and abandon and timeout costing the real level's
// renown, never past the floor. And the Fetch template (Fetch): identify drawing
// a usable pickup hex in the level's band around the giver and a guard share,
// identifyAt withdrawing a pickup that no longer is, setup's guard around each
// pickup, the pickups taken by standing on them (advance), the goal back at the
// giver, the timeout over twice the path to the farthest pickup, and a level 0
// Fetch from a haven's offer through accept, the save, the walk out and back, to its pay.
// And Gather on the same template: gatherCount pickups (2 at level 0, 7 at level 10), none
// offered where the band has fewer usable hexes, the pickups taken in any order, and a
// level 0 Gather from offer to pay, complete only with all taken and the warrior back at the giver.
// And Rescue on the same template: one pickup (a stranded party), a guard share that is never 0 and
// never spawned on the party's hex, the party not taken while an enemy stands within RESCUE_RADIUS
// (a blocked line once a turn instead), taken once it is clear, the figure and the ring while it
// waits, and a level 0 Rescue from a haven's offer through accept and the save to its pay at the giver.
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
    questTimeout, bfsHexes, MOVEMENT_COST, PLAYER_MP, hexNeighbors, TIGHT_TRAVEL_FACTOR, TIGHT_BASE, TIGHT_GOLD_FACTOR,
    questRewards, questAbandonCost, Player, ALL_EQUIPMENT, WORDING_RANGE, LOW_REACH,
    FETCH_MIN_REACH_SHARE, FETCH_GUARD_SHARES, FETCH_GUARD_RADIUS, GATHER_BASE, GATHER_LEVELS_PER_ITEM, RESCUE_GUARD_SHARES, RESCUE_RADIUS } =
    load(scripts.slice(0, at + 1), ['Quests', 'QUEST_CURVES', 'offerLevels', 'offerAcceptable', 'windfallBoost', 'WINDFALL_BOOSTS',
        'QUEST_LEVEL_MAX', 'RENOWN_FLOOR', 'SLOTS_BY_POI', 'SLOT_STATE', 'SLOT_RANDOM_CHANCE', 'OFFER_TURNS', 'RANDOM_TURNS', 'NONE_TURNS',
        'GameWorld', 'POI', 'NUM_CREATURE_TIERS',
        'QUEST_DEFS', 'QUEST_TEMPLATES', 'CLEAR_FILTERS', 'questTemplate', 'EnemyManager', 'SkillAction', 'TERRAIN', 'ENEMY_TYPE', 'TEXT', 'say',
        'CHAOS_SPAWN_POOL', 'SHATTER_RADIUS', 'UNSHATTERED_VERSION', 'UNDISTRESSED_VERSION', 'DISTRESSED_VERSION',
        'CLEANSE_RADIUS', 'RELIEVE_RADIUS', 'CULL_RADIUS', 'CLEANSE_CHAOS_SHARE', 'WRAITH_CAP', 'TIMEOUT_TRAVEL_FACTOR', 'TIMEOUT_BASE', 'hexesInRange', 'hexDistance', 'hexKey',
        'questTimeout', 'bfsHexes', 'MOVEMENT_COST', 'PLAYER_MP', 'hexNeighbors', 'TIGHT_TRAVEL_FACTOR', 'TIGHT_BASE', 'TIGHT_GOLD_FACTOR',
        'questRewards', 'questAbandonCost', 'Player', 'ALL_EQUIPMENT', 'WORDING_RANGE', 'LOW_REACH',
        'FETCH_MIN_REACH_SHARE', 'FETCH_GUARD_SHARES', 'FETCH_GUARD_RADIUS', 'GATHER_BASE', 'GATHER_LEVELS_PER_ITEM', 'RESCUE_GUARD_SHARES', 'RESCUE_RADIUS']);

// Arrays made inside the vm context have another realm's prototype; copy them
// before a strict deepEqual.
const plain = value => JSON.parse(JSON.stringify(value));

// The world the checks run on, and the haven and the village they stand in: of
// each type the one with the most room around it, so a top-level setup is not
// cut short by water, mountains or the map's edge. Levels 0 and 1 reach
// LOW_REACH hexes, which is as close as two settlements may stand, and many
// checks below are about a source with no other settlement in that reach; a
// world where this haven or this village has one is generated again. (A
// settlement exactly LOW_REACH away is checked with one placed for it.)
let world, settlements, haven, village;
const around = (base, radius) => hexesInRange(base.q, base.r, radius).map(c => world.getHex(c.q, c.r)).filter(Boolean);
const openSpace = poi => around(poi, CLEANSE_RADIUS).filter(h => world.canShatter(h)).length
    + around(poi, CULL_RADIUS).filter(h => world.isPassable(h)).length;
const mostOpen = type => settlements.filter(p => p.type === type).sort((a, b) => openSpace(b) - openSpace(a))[0];
const standsAlone = poi => settlements.every(p => p === poi || hexDistance(p.q, p.r, poi.q, poi.r) > LOW_REACH);
do {
    world = new GameWorld();
    world.generate();
    settlements = world.pois.filter(p => p.type === POI.HAVEN || p.type === POI.VILLAGE);
    haven = mostOpen(POI.HAVEN);
    village = mostOpen(POI.VILLAGE);
} while (haven && village && !(standsAlone(haven) && standsAlone(village)));
const gctx = { world, turn: 1 };

// ---- New game: 3 slots per haven, 2 per village, each a placeholder ----
const TURN_RANGE = { [SLOT_STATE.RANDOM]: RANDOM_TURNS, [SLOT_STATE.NONE]: NONE_TURNS, [SLOT_STATE.OFFER]: OFFER_TURNS };
function assertEmptied(slot, turn, what) {
    assert.equal(slot.state, SLOT_STATE.NONE, what + ': state ' + slot.state);
    const left = slot.expiresTurn - turn;
    assert.ok(left >= NONE_TURNS[0] && left <= NONE_TURNS[1], what + ': expires in ' + left + ' turns');
    assert.ok(!('offer' in slot), what + ': an emptied slot holds an offer');
}

function assertFreshlyRolled(slot, turn, what) {
    assert.ok(slot.state === SLOT_STATE.RANDOM || slot.state === SLOT_STATE.NONE, what + ': state ' + slot.state);
    const [min, max] = TURN_RANGE[slot.state];
    const left = slot.expiresTurn - turn;
    assert.ok(Number.isInteger(left) && left >= min && left <= max, what + ': a ' + slot.state + ' slot expires in ' + left + ' turns');
    assert.ok(!('offer' in slot), what + ': a rolled slot holds an offer');
}

const quests = new Quests(gctx);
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
for (gctx.turn = 2; gctx.turn <= lastExpiry; gctx.turn++) {
    const before = allSlots().map(s => ({ slot: s, state: s.state, expiresTurn: s.expiresTurn }));
    quests.expireSlots();
    for (const was of before) {
        if (was.expiresTurn > gctx.turn) {
            assert.equal(was.slot.expiresTurn, was.expiresTurn, 'a slot was rolled before its time');
            assert.equal(was.slot.state, was.state, 'a slot changed state before its time');
            continue;
        }
        assert.equal(was.expiresTurn, gctx.turn, 'a slot outlived its expiresTurn');
        assertFreshlyRolled(was.slot, gctx.turn, 'expiry');
        rerolled++;
    }
    for (const slot of allSlots()) assert.ok(slot.expiresTurn > gctx.turn, 'an expired slot was left standing');
}
assert.ok(rerolled >= allSlots().length, 'every slot expired at least once');
for (const poi of settlements) assert.equal(quests.slotsAt(poi).length, SLOTS_BY_POI[poi.type], 'slot count after expiry');
// A slot holding an offer expires like any other.
const offered = allSlots()[0];
Object.assign(offered, { state: SLOT_STATE.OFFER, expiresTurn: gctx.turn, offer: { questId: 'cleanse' } });
quests.expireSlots();
assertFreshlyRolled(offered, gctx.turn, 'an expired offer');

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
    [0, 10, 6, 1, 4, 0, 10, 1, 1, 4],
    [1, 10, 8, 2, 5, 3, 28, 4, 1, 8],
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
// Reach at the two lowest levels is LOW_REACH.
assert.equal(LOW_REACH, 10);
for (const level of [0, 1]) assert.equal(QUEST_CURVES.reach(level), LOW_REACH, 'reach at level ' + level + ' is not LOW_REACH');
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
const ren = new Quests(gctx);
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
// The next level and the points it still needs: counting to level 0 at -1, nothing at the top.
ren.renown = RENOWN_FLOOR;
assert.deepEqual(plain(ren.renownNextLevel()), { level: 0, points: 1 });
ren.renown = 0;
assert.deepEqual(plain(ren.renownNextLevel()), { level: 1, points: QUEST_CURVES.RENOWN_FOR_LEVEL(1) });
ren.renown = QUEST_CURVES.RENOWN_FOR_LEVEL(5) + 2;
assert.deepEqual(plain(ren.renownNextLevel()), { level: 6, points: QUEST_CURVES.RENOWN_FOR_LEVEL(6) - QUEST_CURVES.RENOWN_FOR_LEVEL(5) - 2 });
ren.renown = QUEST_CURVES.RENOWN_FOR_LEVEL(QUEST_LEVEL_MAX);
assert.equal(ren.renownNextLevel(), null);
ren.renown = QUEST_CURVES.RENOWN_FOR_LEVEL(5);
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
const restored = Quests.fromJSON(JSON.parse(saved), gctx);
assert.ok(restored instanceof Quests);
assert.equal(restored.renown, 50);
assert.equal(restored.renownLevel(), quests.renownLevel());
assert.deepEqual(restored.active, plain(quests.active));
assert.equal(restored.slotsAt(first)[1].offer.wording, 47, 'an offer lost its wording in the save');
assert.equal(restored.slots.size, quests.slots.size);
for (const poi of settlements) assert.deepEqual(plain(restored.slotsAt(poi)), plain(quests.slotsAt(poi)), 'slots of poi ' + poi.id);
assert.equal(JSON.stringify(restored.toJSON()), saved, 'saving the loaded quests writes the same record');
// The restored instance works on: its slots still expire.
gctx.turn = Math.max(...restored.allSlots().map(s => s.expiresTurn));
restored.expireSlots();
for (const slot of restored.allSlots()) assert.ok(slot.expiresTurn > gctx.turn, 'a restored slot did not expire');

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
const TEMPLATE_FNS = ['identify', 'identifyAt', 'setup', 'advance', 'goalMet', 'goalKey', 'goalFacts', 'rangeHexes', 'markHexes', 'destinations'];
for (const fn of TEMPLATE_FNS) assert.equal(typeof clear[fn], 'function', 'the clear template lacks ' + fn);
assert.throws(() => questTemplate('nosuch'), /unknown quest: nosuch/);
QUEST_DEFS.probe = { id: 'probe', template: 'probing' };
assert.throws(() => questTemplate('probe'), /unknown quest template: probing/);
delete QUEST_DEFS.probe;

// A game with no enemy on the map, the warrior standing in a haven.
const em = new EnemyManager();
em.generateCreatureTypes();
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
const restore = hexes => SkillAction.prototype.restoreShatteredHexes.call({ gctx: game }, hexes);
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
// Levels 0 and 1 reach LOW_REACH hexes, and this haven and this village have
// no other settlement that close: the plan is about the source itself.
assert.ok(standsAlone(haven) && standsAlone(village), 'the haven or the village has a settlement within LOW_REACH');
for (const level of [0, 1]) {
    for (let i = 0; i < TRIES; i++) {
        assertFound(identify(cleanse, haven, level), haven, true, 'cleanse plan at a haven');
        assertFound(identify(relieve, haven, level), haven, true, 'relieve plan at a haven');
        assertFound(identify(relieve, village, level), village, true, 'relieve plan at a village');
        assertFound(identify(cull, village, level), village, true, 'cull plan at a village');
    }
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
assertFound(clear.identifyAt(game, relieve, questAt(relieve, village, 0)), village, true, 'identifyAt a village');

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
    assert.equal(clear.identifyAt(game, cleanse, questAt(cleanse, haven, 9)), null, 'identifyAt with no room');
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
for (const fn of TEMPLATE_FNS) assert.equal(typeof haul[fn], 'function', 'the haul template lacks ' + fn);
assert.deepEqual(plain([deliver.timeout, deliver.goldFactor, deliver.tagKey]), [{ travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE }, 1, null], 'Deliver has the normal timeout, pay and no tag');
assert.deepEqual(plain([courier.timeout, courier.goldFactor, courier.tagKey]), [{ travelFactor: TIGHT_TRAVEL_FACTOR, base: TIGHT_BASE }, TIGHT_GOLD_FACTOR, 'quest_tag_tight'], 'Courier is the tight one');
assert.deepEqual([TIMEOUT_TRAVEL_FACTOR, TIMEOUT_BASE, TIGHT_TRAVEL_FACTOR, TIGHT_BASE, TIGHT_GOLD_FACTOR], [10, 50, 2, 5, 1.5]);
assert.equal(say(courier.tagKey, {}), 'tight');
assert.deepEqual(plain({ ...courier, id: deliver.id, nameKey: deliver.nameKey, briefKey: deliver.briefKey, timeout: deliver.timeout, goldFactor: deliver.goldFactor, tagKey: deliver.tagKey }), plain(deliver),
    'Courier is Deliver but for its name, brief, timeout, gold factor and tag');

// ---- identify: another settlement within reach that can be walked to, never the source ----
const dropoffsFrom = (source, level) => {
    const costs = pathCosts(source);
    return settlements.filter(base =>
        base.id !== source.id && hexDistance(base.q, base.r, source.q, source.r) <= QUEST_CURVES.reach(level) && costs.has(hexKey(base.q, base.r)));
};
let offeredAtLevel2 = 0;
let outOfReach = 0;   // draws where some other settlement lay beyond reach, so the limit was put to the test
for (const def of hauls) {
    for (const source of settlements) {
        for (const level of LEVELS) {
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
// Levels 0 and 1 reach LOW_REACH hexes: a settlement exactly that far from the
// source is in reach, for a haul and for a clear quest, and one a hex further is not.
{
    const hexAt = distance => [...world.hexes.values()].find(h =>
        !h.poi && world.isPassable(h) && hexDistance(h.q, h.r, haven.q, haven.r) === distance && pathCost(haven, h) !== undefined);
    const anchorsDrawn = (def, level) => {
        const ids = new Set();
        for (let i = 0; i < TRIES * 5; i++) {
            const found = identify(def, haven, level);
            if (found) ids.add(found.anchorPoiId);
        }
        return [...ids].sort((a, b) => a - b);
    };
    const withVillageAt = (distance, fn) => {
        const hex = hexAt(distance);
        assert.ok(hex, 'no free hex ' + distance + ' from the haven that can be walked to');
        const added = world.addPoi(hex, POI.VILLAGE, {});
        fn(added);
        world.removePoi(added);
    };
    for (const level of [0, 1]) {
        const near = dropoffsFrom(haven, level).map(p => p.id);
        withVillageAt(LOW_REACH, edge => {
            assert.deepEqual(anchorsDrawn(deliver, level), [...near, edge.id].sort((a, b) => a - b), 'dropoffs at level ' + level + ' with a village at LOW_REACH');
            assert.ok(anchorsDrawn(relieve, level).includes(edge.id), 'relieve at level ' + level + ' never anchored on a village at LOW_REACH');
        });
        withVillageAt(LOW_REACH + 1, beyond => {
            assert.deepEqual(anchorsDrawn(deliver, level), [...near].sort((a, b) => a - b), 'dropoffs at level ' + level + ' with a village a hex past LOW_REACH');
            assert.ok(!anchorsDrawn(relieve, level).includes(beyond.id), 'relieve at level ' + level + ' anchored a hex past LOW_REACH');
        });
    }
}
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
assertFound(haul.identifyAt(game, deliver, questAt(deliver, village, 2)), village, false, 'identifyAt a dropoff');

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

// ================================================================
// The Fetch template: Fetch
// ================================================================
const fetchTemplate = QUEST_TEMPLATES.fetch;
const fetchDef = QUEST_DEFS.fetch;
assert.equal(em.enemies.length, 0);
Object.assign(player, { q: haven.q, r: haven.r });

// ---- The def, its text and dispatch ----
assert.equal(fetchDef.template, 'fetch');
assert.equal(questTemplate('fetch'), fetchTemplate, 'fetch is a fetch quest');
assert.deepEqual(plain([fetchDef.sources, fetchDef.timeout, fetchDef.goldFactor, fetchDef.tagKey]),
    [BOTH, { travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE }, 1, null], 'fetch: any settlement, the normal timeout, pay and no tag');
for (const level of LEVELS) assert.equal(fetchDef.params.pickupCount(level), 1, 'a Fetch has one pickup at level ' + level);
assert.deepEqual(plain(fetchDef.params.guardShares), [0, 0.5, 1]);
assert.equal(fetchDef.params.guardShares, FETCH_GUARD_SHARES);
assert.equal(fetchDef.params.clearRadius, 0, 'a Fetch pickup needs no clear ground');
assert.deepEqual([FETCH_MIN_REACH_SHARE, FETCH_GUARD_RADIUS], [0.5, 2]);
for (const fn of TEMPLATE_FNS) assert.equal(typeof fetchTemplate[fn], 'function', 'the fetch template lacks ' + fn);
assert.deepEqual([clear.tripLegs, haul.tripLegs, fetchTemplate.tripLegs], [1, 1, 2], 'only a fetch walks its route twice');
assert.equal(say(fetchDef.nameKey, {}), 'Fetch');
assert.equal(TEXT[fetchDef.briefKey].variants.length, 20, 'fetch brief variants');
assert.ok(say(fetchDef.briefKey, { anchor: 'this haven' }).includes('this haven'));
assert.match(say(fetchDef.goalKey, { base: 'this haven', n: 1 }), /1 left, then return to this haven/);
assert.equal(say(fetchDef.params.returnKey, { base: 'the haven to the north' }), 'Return to the haven to the north');
assert.equal(typeof say(fetchDef.params.takenKey, {}), 'string');
assert.equal(fetchDef.countKey, null, 'a Fetch card names no count');

// ---- Gather: the same template, more pickups as the level rises ----
const gatherDef = QUEST_DEFS.gather;
assert.equal(gatherDef.template, 'fetch');
assert.equal(questTemplate('gather'), fetchTemplate, 'gather is a fetch quest');
assert.deepEqual(plain([gatherDef.sources, gatherDef.timeout, gatherDef.goldFactor, gatherDef.tagKey]),
    [BOTH, { travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE }, 1, null], 'gather: any settlement, the normal timeout, pay and no tag');
assert.deepEqual([GATHER_BASE, GATHER_LEVELS_PER_ITEM], [2, 2]);
const GATHER_COUNTS = [2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7];
assert.equal(GATHER_COUNTS.length, QUEST_LEVEL_MAX + 1);
for (const level of LEVELS) {
    assert.equal(QUEST_CURVES.gatherCount(level), GATHER_COUNTS[level], 'gatherCount at level ' + level);
    assert.equal(gatherDef.params.pickupCount(level), GATHER_COUNTS[level], 'a Gather\'s pickups at level ' + level);
}
assert.equal(gatherDef.params.guardShares, FETCH_GUARD_SHARES, 'a Gather draws its guard as a Fetch does');
assert.equal(gatherDef.params.clearRadius, 0, 'a Gather pickup needs no clear ground');
assert.equal(say(gatherDef.nameKey, {}), 'Gather');
assert.equal(TEXT[gatherDef.briefKey].variants.length, 20, 'gather brief variants');
assert.ok(say(gatherDef.briefKey, { anchor: 'this haven' }).includes('this haven'));
assert.match(say(gatherDef.goalKey, { base: 'this haven', n: 3 }), /3 left, then return to this haven/);
assert.match(say(gatherDef.params.returnKey, { base: 'the haven to the north' }), /back to the haven to the north$/);
assert.equal(typeof say(gatherDef.params.takenKey, {}), 'string');
// Only a Gather's card names a count.
assert.match(say(gatherDef.countKey, { n: 7 }), /^7 /);
for (const def of Object.values(QUEST_DEFS)) assert.equal(def.countKey === null, def !== gatherDef, def.id + ': countKey');

// ---- Rescue: the same template, one pickup that needs clear ground, always guarded ----
const rescueDef = QUEST_DEFS.rescue;
assert.equal(rescueDef.template, 'fetch');
assert.equal(questTemplate('rescue'), fetchTemplate, 'rescue is a fetch quest');
assert.deepEqual(plain([rescueDef.sources, rescueDef.timeout, rescueDef.goldFactor, rescueDef.tagKey]),
    [BOTH, { travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE }, 1, null], 'rescue: any settlement, the normal timeout, pay and no tag');
assert.deepEqual([plain(RESCUE_GUARD_SHARES), RESCUE_RADIUS], [[0.5, 1], 2]);
for (const level of LEVELS) assert.equal(rescueDef.params.pickupCount(level), 1, 'a Rescue has one party at level ' + level);
assert.equal(rescueDef.params.guardShares, RESCUE_GUARD_SHARES);
assert.ok(RESCUE_GUARD_SHARES.every(share => share > 0), 'a Rescue with no guard');
assert.equal(rescueDef.params.clearRadius, RESCUE_RADIUS);
assert.deepEqual([fetchDef.params.guardMinDistance, gatherDef.params.guardMinDistance, rescueDef.params.guardMinDistance], [0, 0, 1], 'only a Rescue keeps its guard off the pickup hex');
assert.equal(say(rescueDef.nameKey, {}), 'Rescue');
assert.equal(TEXT[rescueDef.briefKey].variants.length, 20, 'rescue brief variants');
assert.ok(say(rescueDef.briefKey, { anchor: 'this haven' }).includes('this haven'));
assert.match(say(rescueDef.goalKey, { base: 'this haven', n: 3 }), /^Clear the way .*3.* lead them home to this haven$/);
assert.equal(say(rescueDef.params.returnKey, { base: 'the haven to the north' }), 'Lead them home to the haven to the north');
assert.equal(typeof say(rescueDef.params.takenKey, {}), 'string');
assert.match(say(rescueDef.params.blockedKey, {}), /[Cc]lear the way first/);

// ---- identify: the def's count of pickups in the level's band around the giver, the giver as anchor ----
const hasPrize = hex => hex.goldDeposit > 0 || hex.skillGem || hex.magicItem;
const fetchBand = level => {
    const reach = QUEST_CURVES.reach(level);
    return [FETCH_MIN_REACH_SHARE * (reach === Infinity ? 9 * 11 : reach), reach];
};
assert.deepEqual([fetchBand(0), fetchBand(1), fetchBand(2), fetchBand(9)], [[5, 10], [5, 10], [11, 22], [49.5, Infinity]]);
const guardsDrawn = new Set();
const FETCH_COUNTS = LEVELS.map(() => 1);
for (const [def, counts, base] of [[fetchDef, FETCH_COUNTS, haven], [fetchDef, FETCH_COUNTS, village], [gatherDef, GATHER_COUNTS, haven], [gatherDef, GATHER_COUNTS, village]]) {
    for (const level of LEVELS) {
        const [min, max] = fetchBand(level);
        const count = counts[level];
        const pickupsDrawn = new Set();
        for (let i = 0; i < TRIES; i++) {
            const found = identify(def, base, level);
            const what = def.id + ' at a ' + base.type + ', level ' + level;
            assert.ok(found, what + ': nothing found');
            assert.deepEqual(plain(found), { anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup: found.guard > 0,
                pickups: plain(found.pickups), guard: found.guard }, what);
            assert.ok(FETCH_GUARD_SHARES.includes(found.guard), what + ': guard ' + found.guard);
            assert.equal(found.pickups.length, count, what + ': pickups');
            assert.equal(new Set(found.pickups.map(p => hexKey(p.q, p.r))).size, count, what + ': two pickups on one hex');
            for (const pickup of found.pickups) {
                const hex = world.getHex(pickup.q, pickup.r);
                assert.deepEqual(Object.keys(pickup), ['q', 'r'], what + ': a pickup is a bare hex');
                assert.ok(world.isPassable(hex) && !hex.poi && !hasPrize(hex), what + ': a pickup on a hex that cannot hold one');
                assert.notEqual(pathCost(base, hex), undefined, what + ': a pickup that cannot be walked to');
                const distance = hexDistance(hex.q, hex.r, base.q, base.r);
                assert.ok(distance >= min && distance <= max, what + ': a pickup ' + distance + ' hexes out, outside ' + min + '..' + max);
                pickupsDrawn.add(hexKey(pickup.q, pickup.r));
            }
            guardsDrawn.add(found.guard);
        }
        assert.ok(pickupsDrawn.size > count, 'every ' + def.id + ' drew the same pickups');
    }
}
assert.deepEqual([...guardsDrawn].sort(), [0, 0.5, 1], 'guard shares drawn');
// A Rescue: one pickup in the same band, a guard share that is never 0, so setup is always needed.
{
    const rescueGuards = new Set();
    for (const level of LEVELS) {
        const [min, max] = fetchBand(level);
        for (let i = 0; i < TRIES; i++) {
            const found = identify(rescueDef, haven, level);
            assert.deepEqual(plain(found), { anchor: { q: haven.q, r: haven.r }, anchorPoiId: haven.id, needsSetup: true,
                pickups: plain(found.pickups), guard: found.guard }, 'rescue at level ' + level);
            assert.equal(found.pickups.length, 1);
            const distance = hexDistance(found.pickups[0].q, found.pickups[0].r, haven.q, haven.r);
            assert.ok(distance >= min && distance <= max, 'a stranded party ' + distance + ' hexes out, outside ' + min + '..' + max);
            rescueGuards.add(found.guard);
        }
    }
    assert.deepEqual([...rescueGuards].sort(), [0.5, 1], 'rescue guard shares drawn');
}

// A hex with a prize or a POI is no pickup: with every hex of the band but one
// holding something, that one is drawn; with all of them, nothing is offered.
{
    const band = [...world.hexes.values()].filter(h => {
        const distance = hexDistance(h.q, h.r, haven.q, haven.r);
        return distance >= 5 && distance <= 10 && world.isPassable(h) && !h.poi && !hasPrize(h) && pathCost(haven, h) !== undefined;
    });
    assert.ok(band.length > 4);
    const [last, ...rest] = band;
    const BLOCKS = [
        { set: h => { h.goldDeposit = 5; }, clear: h => { h.goldDeposit = 0; } },
        { set: h => { h.skillGem = true; }, clear: h => { h.skillGem = false; } },
        { set: h => { h.magicItem = true; }, clear: h => { h.magicItem = false; } },
        { set: h => { h.poi = POI.SCROLL; }, clear: h => { h.poi = null; } },
    ];
    rest.forEach((h, i) => BLOCKS[i % BLOCKS.length].set(h));
    for (let i = 0; i < TRIES; i++)
        assert.deepEqual(plain(identify(fetchDef, haven, 0).pickups), [{ q: last.q, r: last.r }], 'a pickup on a hex that holds something');
    // A Gather needs its whole count: nothing with one usable hex, and with as many as it needs, all of them.
    assert.equal(identify(gatherDef, haven, 0), null, 'a gather with fewer usable hexes than its count');
    BLOCKS[0].clear(rest[0]);
    const both = [last, rest[0]].map(h => hexKey(h.q, h.r)).sort();
    for (let i = 0; i < TRIES; i++)
        assert.deepEqual(plain(identify(gatherDef, haven, 0).pickups).map(p => hexKey(p.q, p.r)).sort(), both, 'a level 0 gather with two usable hexes');
    BLOCKS[0].set(rest[0]);
    // identifyAt: the standing offer's own pickup, with the taken flags accept adds.
    const offer = { ...questAt(fetchDef, haven, 0), ...identify(fetchDef, haven, 0) };
    assert.deepEqual(plain(fetchTemplate.identifyAt(game, fetchDef, offer)),
        { anchor: { q: haven.q, r: haven.r }, anchorPoiId: haven.id, needsSetup: offer.guard > 0, taken: [false], blockedTurn: null }, 'identifyAt a fetch');
    for (const block of BLOCKS) {
        block.set(last);
        assert.equal(identify(fetchDef, haven, 0), null, 'a fetch with no hex for its pickup');
        assert.equal(fetchTemplate.identifyAt(game, fetchDef, offer), null, 'identifyAt with the pickup hex no longer usable');
        block.clear(last);
    }
    rest.forEach((h, i) => BLOCKS[i % BLOCKS.length].clear(h));
    // A giver the warrior cannot walk out of has nothing to fetch.
    walledOff(haven, 1, () => {
        assert.equal(identify(fetchDef, haven, 0), null, 'a fetch from a walled-in haven');
        assert.equal(fetchTemplate.identifyAt(game, fetchDef, offer), null, 'identifyAt with no route to the pickup');
    });
    assert.ok(identify(fetchDef, haven, 0), 'the band was not put back');
}

// A fetch quest of the haven with these pickups, as accept would make it.
const fetchQuest = (def, level, pickups, guard) => ({ ...questAt(def, haven, level), needsSetup: guard > 0, guard,
    pickups: pickups.map(h => ({ q: h.q, r: h.r })), taken: pickups.map(() => false), blockedTurn: null, sourcePoiId: haven.id, timeoutTurn: 100000 });
// Two hexes for pickups, far enough apart that their guards do not mix.
const openHex = h => world.isPassable(h) && !h.poi && pathCost(haven, h) !== undefined;
const ring = (distance, ok) => around(haven, distance).filter(h => hexDistance(h.q, h.r, haven.q, haven.r) === distance && openHex(h) && ok(h));
const spotA = ring(6, () => true)[0];
const spotB = ring(8, h => hexDistance(h.q, h.r, spotA.q, spotA.r) > 2 * FETCH_GUARD_RADIUS + 1)[0];
assert.ok(spotA && spotB, 'no two hexes for the pickups');
const nearSpot = (spot, e) => hexDistance(e.q, e.r, spot.q, spot.r) <= FETCH_GUARD_RADIUS;

// ---- setup: wildlife around each pickup to the guard's share of the threat budget ----
for (const level of [0, TIER_LEVEL, QUEST_LEVEL_MAX]) {
    for (const guard of FETCH_GUARD_SHARES) {
        for (const spots of [[spotA], [spotA, spotB]]) {
            const what = 'fetch setup, level ' + level + ', guard ' + guard + ', ' + spots.length + ' pickups';
            const quest = fetchQuest(fetchDef, level, spots, guard);
            const terrain = [...world.hexes.values()].map(h => h.terrain + ':' + h.shatteredCount).join();
            fetchTemplate.setup(game, quest);
            assert.equal([...world.hexes.values()].map(h => h.terrain + ':' + h.shatteredCount).join(), terrain, what + ': the land changed');
            assert.ok(em.enemies.every(isWildlife), what + ': chaos in the guard');
            assert.ok(em.enemies.every(e => spots.some(spot => nearSpot(spot, e))), what + ': a guard outside FETCH_GUARD_RADIUS');
            assert.ok(em.enemies.every(e => e.homeQ === e.q && e.homeR === e.r), what + ': a guard away from its home');
            const budget = QUEST_CURVES.threatBudget(level) * guard / spots.length;
            for (const spot of spots) {
                const guards = em.enemies.filter(e => nearSpot(spot, e));
                if (guard === 0) assert.equal(guards.length, 0, what + ': a guard at share 0');
                else assertSpawnedToBudget(guards, budget, spot, FETCH_GUARD_RADIUS, what);
            }
            em.enemies.length = 0;
        }
    }
}
// The guard is spawned around the peak tier, both sides of it.
{
    const tiers = [];
    for (let i = 0; i < TRIES; i++) {
        fetchTemplate.setup(game, fetchQuest(fetchDef, TIER_LEVEL, [spotA], 1));
        tiers.push(...em.enemies.map(tierOf));
        em.enemies.length = 0;
    }
    const mean = tiers.reduce((a, b) => a + b, 0) / tiers.length;
    assert.ok(Math.abs(mean - peakTier) < 1, 'fetch guards average tier ' + mean + ' around peak ' + peakTier);
}
// Never on a settlement hex: a pickup beside the village leaves the village itself empty.
{
    const beside = hexNeighbors(village.q, village.r).map(c => world.getHex(c.q, c.r)).find(h => h && world.isPassable(h));
    for (let i = 0; i < TRIES; i++) {
        fetchTemplate.setup(game, fetchQuest(fetchDef, QUEST_LEVEL_MAX, [beside], 1));
        assert.ok(em.enemies.length >= 1);
        assert.ok(!em.enemyAt(village.q, village.r), 'fetch setup put a guard on a settlement hex');
        em.enemies.length = 0;
    }
}
// A Rescue's guard leaves the party's own hex free, and stands within the radius that holds the party back.
for (const guard of RESCUE_GUARD_SHARES) {
    for (let i = 0; i < TRIES; i++) {
        fetchTemplate.setup(game, fetchQuest(rescueDef, QUEST_LEVEL_MAX, [spotA], guard));
        assert.ok(em.enemies.length >= 1, 'a rescue with no guard spawned');
        assert.ok(!em.enemyAt(spotA.q, spotA.r), 'rescue setup put a guard on the party\'s hex');
        assert.ok(em.enemies.every(e => isWildlife(e) && hexDistance(e.q, e.r, spotA.q, spotA.r) <= RESCUE_RADIUS), 'a rescue guard outside RESCUE_RADIUS');
        em.enemies.length = 0;
    }
}

// ---- advance, the goal and what the screen reads: each pickup taken by standing on it, then back to the giver ----
{
    const standOn = at => Object.assign(player, { q: at.q, r: at.r });
    const TAKEN = [{ key: 'log_quest_fetch_taken', vars: {} }];
    const quest = fetchQuest(fetchDef, 0, [spotA, spotB], 0);
    const a = quest.pickups[0], b = quest.pickups[1];
    const reads = () => plain([fetchTemplate.goalKey(quest), fetchTemplate.goalFacts(game, quest), fetchTemplate.markHexes(quest),
        fetchTemplate.rangeHexes(quest), fetchTemplate.goalMet(game, quest), quest.taken]);
    assert.deepEqual(plain(fetchTemplate.destinations(quest)), [a, b]);
    standOn(haven);
    assert.deepEqual(plain(fetchTemplate.advance(game, quest)), [], 'something taken at the giver');
    assert.deepEqual(reads(), ['quest_goal_fetch', { n: 2 }, [a, b], 0, false, [false, false]], 'at the giver, nothing taken');
    for (const beside of hexNeighbors(spotA.q, spotA.r)) {
        standOn(beside);
        assert.deepEqual(plain(fetchTemplate.advance(game, quest)), [], 'a pickup taken from the hex beside it');
    }
    // An enemy beside the pickup does not stop a Fetch.
    const watcher = hexNeighbors(spotA.q, spotA.r).map(c => world.getHex(c.q, c.r)).find(h => h && world.isPassable(h));
    em.spawn(ENEMY_TYPE.DRUDGE, watcher.q, watcher.r, watcher.q, watcher.r);
    standOn(spotA);
    assert.deepEqual(plain(fetchTemplate.advance(game, quest)), TAKEN, 'the first pickup');
    em.enemies.length = 0;
    assert.deepEqual(reads(), ['quest_goal_fetch', { n: 1 }, [b], 0, false, [true, false]], 'one taken');
    assert.deepEqual(plain(fetchTemplate.advance(game, quest)), [], 'a pickup taken twice');
    standOn(haven);
    assert.equal(fetchTemplate.goalMet(game, quest), false, 'met at the giver with a pickup left');
    standOn(spotB);
    assert.deepEqual(plain(fetchTemplate.advance(game, quest)), TAKEN, 'the second pickup');
    assert.deepEqual(reads(), ['quest_goal_fetch_return', {}, [{ q: haven.q, r: haven.r }], 0, false, [true, true]], 'all taken, away from the giver');
    for (const beside of hexNeighbors(haven.q, haven.r)) {
        standOn(beside);
        assert.equal(fetchTemplate.goalMet(game, quest), false, 'met a hex short of the giver');
    }
    standOn(haven);
    assert.equal(fetchTemplate.goalMet(game, quest), true, 'not met back at the giver with everything taken');
    assert.deepEqual(plain(fetchTemplate.advance(game, quest)), []);
    // The goal lines take what goalFacts gives and the giver's name, and nothing else.
    assert.equal(say('quest_goal_fetch', { n: 2, base: 'this haven' }), 'Take what waits at the marked place: 2 left, then return to this haven');
    assert.equal(say(fetchTemplate.goalKey(quest), { ...fetchTemplate.goalFacts(game, quest), base: 'this haven' }), 'Return to this haven');

    // A Fetch draws no figure.
    assert.deepEqual(plain(fetchTemplate.figureHexes(fetchQuest(fetchDef, 0, [spotA], 0))), [], 'a Fetch pickup drawn as a figure');

    // A Rescue: the party is taken only with no enemy within RESCUE_RADIUS, and is watched that far.
    const rescue = fetchQuest(rescueDef, 0, [spotA], 1);
    const party = rescue.pickups[0];
    const BLOCKED = [{ key: 'log_quest_rescue_blocked', vars: {} }];
    const rescueReads = () => plain([fetchTemplate.goalKey(rescue), fetchTemplate.goalFacts(game, rescue), fetchTemplate.markHexes(rescue),
        fetchTemplate.rangeHexes(rescue), fetchTemplate.figureHexes(rescue), fetchTemplate.goalMet(game, rescue), rescue.taken]);
    const at = distance => around(spotA, distance).find(h => hexDistance(h.q, h.r, spotA.q, spotA.r) === distance && world.isPassable(h));
    const lurking = em.spawn(ENEMY_TYPE.DRUDGE, at(RESCUE_RADIUS).q, at(RESCUE_RADIUS).r, at(RESCUE_RADIUS).q, at(RESCUE_RADIUS).r);
    const distant = em.spawn(ENEMY_TYPE.DRUDGE, at(RESCUE_RADIUS + 1).q, at(RESCUE_RADIUS + 1).r, at(RESCUE_RADIUS + 1).q, at(RESCUE_RADIUS + 1).r);
    standOn(haven);
    assert.deepEqual(plain(fetchTemplate.advance(game, rescue)), [], 'a rescue line said away from the party');
    assert.deepEqual(rescueReads(), ['quest_goal_rescue', { n: 1 }, [party], RESCUE_RADIUS, [party], false, [false]], 'a party waiting, one enemy in the way');
    standOn(spotA);
    assert.equal(game.turn, 1);
    assert.deepEqual(plain(fetchTemplate.advance(game, rescue)), BLOCKED, 'taken with an enemy within RESCUE_RADIUS');
    assert.deepEqual(plain([rescue.taken, rescue.blockedTurn]), [[false], 1]);
    assert.deepEqual(plain(fetchTemplate.advance(game, rescue)), [], 'the blocked line twice in a turn');
    game.turn = 2;
    assert.deepEqual(plain(fetchTemplate.advance(game, rescue)), BLOCKED, 'no blocked line on the next turn');
    assert.deepEqual(plain(fetchTemplate.advance(game, rescue)), []);
    assert.equal(rescue.taken[0], false);
    assert.equal(fetchTemplate.goalMet(game, rescue), false);
    // The enemy a hex further out: the way is clear, even in a turn the blocked line was said.
    const beyond = at(RESCUE_RADIUS + 1);
    Object.assign(lurking, { q: beyond.q, r: beyond.r });
    assert.deepEqual(rescueReads()[1], { n: 0 }, 'an enemy past RESCUE_RADIUS counted as in the way');
    assert.deepEqual(plain(fetchTemplate.advance(game, rescue)), [{ key: 'log_quest_rescue_taken', vars: {} }], 'not taken with the enemies past RESCUE_RADIUS');
    assert.deepEqual(rescueReads(), ['quest_goal_rescue_return', {}, [{ q: haven.q, r: haven.r }], 0, [], false, [true]], 'the party taken: no figure, the ring on the giver');
    // Once with the warrior, the party is held by nothing: an enemy beside the giver does not stop the pay.
    Object.assign(lurking, { q: haven.q + 1, r: haven.r });
    standOn(haven);
    assert.deepEqual(plain(fetchTemplate.advance(game, rescue)), []);
    assert.equal(fetchTemplate.goalMet(game, rescue), true, 'a rescue not met at the giver with the party taken');
    assert.equal(say(fetchTemplate.goalKey(rescue), { ...fetchTemplate.goalFacts(game, rescue), base: 'this haven' }), 'Lead them home to this haven');
    game.turn = 1;
    em.enemies.length = 0;


    // ---- timeout: travel is twice the path cost to the farthest pickup ----
    const farCost = Math.max(pathCost(haven, spotA), pathCost(haven, spotB));
    for (const spots of [[spotA, spotB], [spotB, spotA]])
        assert.equal(questTimeout(game, fetchQuest(fetchDef, 0, spots, 0), haven), TIMEOUT_TRAVEL_FACTOR * Math.ceil(2 * farCost / PLAYER_MP) + TIMEOUT_BASE, 'fetch timeout');
    walledOff(haven, 1, () => assert.throws(() => questTimeout(game, fetchQuest(fetchDef, 0, [spotA], 0), haven), /no route/));
    // ---- A level 10 Gather: seven pickups, taken in any order, then the giver ----
    {
        const found = identify(gatherDef, haven, QUEST_LEVEL_MAX);
        assert.equal(found.pickups.length, 7, 'a level 10 Gather has 7 pickups');
        assert.equal(identify(gatherDef, haven, 0).pickups.length, 2, 'a level 0 Gather has 2 pickups');
        const gather = fetchQuest(gatherDef, QUEST_LEVEL_MAX, found.pickups, 0);
        assert.deepEqual(plain(fetchTemplate.identifyAt(game, gatherDef, { ...gather, ...found }).taken), [false, false, false, false, false, false, false]);
        const order = [3, 6, 0, 5, 1, 4, 2];
        order.forEach((index, done) => {
            const left = 7 - done;
            standOn(haven);
            assert.equal(fetchTemplate.goalMet(game, gather), false, 'a gather met at the giver with ' + left + ' left');
            assert.deepEqual(plain([fetchTemplate.goalKey(gather), fetchTemplate.goalFacts(game, gather), fetchTemplate.markHexes(gather).length]),
                ['quest_goal_gather', { n: left }, left]);
            standOn(gather.pickups[index]);
            assert.deepEqual(plain(fetchTemplate.advance(game, gather)), [{ key: 'log_quest_gather_taken', vars: {} }], 'pickup ' + index + ' out of order');
            assert.equal(gather.taken[index], true);
            assert.equal(fetchTemplate.goalMet(game, gather), false, 'a gather met on a pickup hex');
        });
        assert.deepEqual(plain([fetchTemplate.goalKey(gather), fetchTemplate.goalFacts(game, gather), fetchTemplate.markHexes(gather)]),
            ['quest_goal_gather_return', {}, [{ q: haven.q, r: haven.r }]]);
        standOn(haven);
        assert.equal(fetchTemplate.goalMet(game, gather), true, 'a gather not met at the giver with everything taken');
    }
    // The other templates lead to their anchor and mark it.
    for (const def of [cleanse, deliver]) {
        const anchored = questAt(def, village, 2);
        assert.deepEqual(plain(questTemplate(def.id).figureHexes(anchored)), [], def.id + ' draws a figure');
        assert.deepEqual(plain([questTemplate(def.id).destinations(anchored), questTemplate(def.id).markHexes(anchored), questTemplate(def.id).advance(game, anchored)]),
            [[anchored.anchor], [anchored.anchor], []], def.id + ' leads to its anchor');
        assert.equal(questTemplate(def.id).goalKey(anchored), def.goalKey);
    }
    standOn(haven);
}

// ================================================================
// The lifecycle: offers, accept, complete, abandon, timeout
// ================================================================
assert.equal(em.enemies.length, 0);
const warrior = new Player(haven.q, haven.r);
const life = { world, em, player: warrior, victory: { goldCollected: 0 }, turn: 100, pathCosts };
// The warrior stands on a hex (the helpers above read `player` for where that is).
const stand = at => { Object.assign(warrior, { q: at.q, r: at.r }); Object.assign(player, { q: at.q, r: at.r }); };
const settlementById = id => settlements.find(p => p.id === id);
const offerKey = offer => offer.questId + '@' + offer.anchorPoiId;
function assertExpiryInRange(slot, turn, what) {
    const [min, max] = TURN_RANGE[slot.state];
    const left = slot.expiresTurn - turn;
    assert.ok(left >= min && left <= max, what + ': a ' + slot.state + ' slot expires in ' + left + ' turns');
}
// A Quests with every slot empty, so each check puts in the offers it means to.
function freshQuests() {
    const fresh = new Quests(life);
    fresh.dealSlots();
    for (const slot of fresh.allSlots()) Object.assign(slot, { state: SLOT_STATE.NONE, expiresTurn: life.turn + 1000 });
    return fresh;
}
// Puts a hand-made offer in a slot of the settlement and returns the slot.
function standingOffer(q, base, slotIndex, def, anchorBase, level, rewardLevel, needsSetup) {
    const slot = q.slotsAt(base)[slotIndex];
    return Object.assign(slot, { state: SLOT_STATE.OFFER, expiresTurn: life.turn + 50,
        offer: { ...questAt(def, anchorBase, level), rewardLevel, wording: 0, magicItem: false, needsSetup } });
}
const makeRandom = slots => slots.forEach(slot => { slot.state = SLOT_STATE.RANDOM; delete slot.offer; });

// ---- Resolving a settlement's slots ----
// A new warrior (renown level 0) is offered levels 0 and 1, which reach
// LOW_REACH hexes. This haven and this village have no other settlement that
// close, so: each clear quest the settlement may offer, once, about itself, and
// a Fetch, a Gather and a Rescue, whose anchor is the giver too.
const OFFERED_AT_START = { [POI.HAVEN]: ['cleanse', 'fetch', 'gather', 'relieve', 'rescue'], [POI.VILLAGE]: ['cleanse', 'cull', 'fetch', 'gather', 'relieve', 'rescue'] };
for (const base of [haven, village]) {
    const q = freshQuests();
    stand(base);
    const slots = q.slotsAt(base);
    const drawn = new Set();
    const wordings = new Set();
    for (let i = 0; i < TRIES; i++) {
        makeRandom(slots);
        const before = mapState();
        const offers = q.offersAt(base);
        assert.equal(mapState(), before, 'working out offers changed the map');
        assert.equal(q.active, null);
        assert.ok(slots.every(s => s.state !== SLOT_STATE.RANDOM), 'a random slot was left unresolved');
        assert.deepEqual(offers, slots.filter(s => s.state === SLOT_STATE.OFFER));
        const possible = OFFERED_AT_START[base.type];
        assert.equal(offers.length, Math.min(slots.length, possible.length), base.type + ' offer count');
        assert.equal(new Set(offers.map(s => offerKey(s.offer))).size, offers.length, 'two offers share a quest and an anchor');
        for (const slot of slots) {
            assertExpiryInRange(slot, life.turn, 'resolved');
            assert.equal('offer' in slot, slot.state === SLOT_STATE.OFFER, 'only an offer slot holds an offer');
        }
        for (const { offer } of offers) {
            assert.ok(possible.includes(offer.questId), base.type + ' offered ' + offer.questId);
            assert.ok(offer.level === 0 || offer.level === 1, 'level ' + offer.level + ' offered at renown level 0');
            assert.ok(offer.rewardLevel >= offer.level && offer.rewardLevel <= offer.level + 5, 'reward level ' + offer.rewardLevel);
            assert.ok(Number.isInteger(offer.wording) && offer.wording >= 0 && offer.wording < WORDING_RANGE, 'wording ' + offer.wording);
            assert.equal(typeof offer.magicItem, 'boolean', 'magicItem ' + offer.magicItem);
            // A fetch offer carries its pickups and its guard share, and needs setup only for a guard.
            const fetched = questTemplate(offer.questId) === QUEST_TEMPLATES.fetch;
            const own = fetched ? { pickups: plain(offer.pickups), guard: offer.guard } : {};
            assert.deepEqual(plain(offer), { questId: offer.questId, level: offer.level, rewardLevel: offer.rewardLevel, wording: offer.wording, magicItem: offer.magicItem,
                anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup: fetched ? offer.guard > 0 : true, ...own });
            drawn.add(offer.questId);
            wordings.add(offer.wording);
        }
        // A slot in state offer keeps its offer when the offers are asked for again.
        const kept = JSON.stringify(slots);
        q.offersAt(base);
        assert.equal(JSON.stringify(slots), kept, 'asking again changed a standing offer');
    }
    assert.deepEqual([...drawn].sort(), OFFERED_AT_START[base.type], 'quests drawn at a ' + base.type);
    assert.ok(wordings.size > 1, 'every offer drew the same wording');
    // Slots that are not random are left alone; other settlements' slots too.
    const elsewhere = settlements.find(p => p !== base);
    makeRandom(q.slotsAt(elsewhere));
    slots.forEach(slot => { slot.state = SLOT_STATE.NONE; delete slot.offer; });
    assert.equal(q.offersAt(base).length, 0, 'a none slot produced an offer');
    assert.ok(q.slotsAt(elsewhere).every(s => s.state === SLOT_STATE.RANDOM), 'another settlement had its slots resolved');
    assert.throws(() => q.offersAt(elsewhere), /only at the settlement/);
}
// At renown level -1 only level 0 is offered.
{
    const q = freshQuests();
    q.renown = RENOWN_FLOOR;
    stand(haven);
    for (let i = 0; i < TRIES; i++) {
        makeRandom(q.slotsAt(haven));
        for (const { offer } of q.offersAt(haven)) assert.equal(offer.level, 0, 'level ' + offer.level + ' offered at renown level -1');
    }
}
// Where nothing can be offered, a random slot turns to none.
{
    const q = freshQuests();
    stand(haven);
    walledOff(haven, CLEANSE_RADIUS, () => {
        makeRandom(q.slotsAt(haven));
        assert.equal(q.offersAt(haven).length, 0, 'an offer with no target and no room for one');
        for (const slot of q.slotsAt(haven)) {
            assert.equal(slot.state, SLOT_STATE.NONE);
            assertExpiryInRange(slot, life.turn, 'nothing to offer');
        }
    });
}
// Further up, the level is drawn from the three on offer, hauls appear, anchors
// spread to other settlements and a windfall lifts some reward levels.
{
    const q = freshQuests();
    q.renown = QUEST_CURVES.RENOWN_FOR_LEVEL(5);
    stand(haven);
    const seen = { levels: new Set(), quests: new Set(), anchors: new Set(), boosts: new Set() };
    const items = { count: 0, expected: 0, variance: 0 };   // offers with an item, against each offer's own chance
    for (let i = 0; i < TRIES * 5; i++) {
        makeRandom(q.slotsAt(haven));
        const offers = q.offersAt(haven).map(s => s.offer);
        assert.equal(new Set(offers.map(offerKey)).size, offers.length, 'two offers share a quest and an anchor');
        for (const offer of offers) {
            const anchorBase = settlementById(offer.anchorPoiId);
            assert.ok(hexDistance(anchorBase.q, anchorBase.r, haven.q, haven.r) <= QUEST_CURVES.reach(offer.level), 'an anchor out of reach');
            assert.ok(QUEST_DEFS[offer.questId].sources.includes(POI.HAVEN), 'a haven offered ' + offer.questId);
            seen.levels.add(offer.level);
            seen.quests.add(offer.questId);
            seen.anchors.add(offer.anchorPoiId);
            seen.boosts.add(offer.rewardLevel - offer.level);
            const chance = Math.min(1, QUEST_CURVES.rewardItemChance(offer.rewardLevel));
            items.count += offer.magicItem ? 1 : 0;
            items.expected += chance;
            items.variance += chance * (1 - chance);
        }
    }
    assert.deepEqual([...seen.levels].sort(), [4, 5, 6], 'levels offered at renown level 5');
    assert.deepEqual([...seen.quests].sort(), ['cleanse', 'courier', 'deliver', 'fetch', 'gather', 'relieve', 'rescue'], 'quests a haven offers');
    assert.ok(seen.anchors.size > 1, 'every offer is anchored on the same settlement');
    assert.ok(seen.boosts.has(0) && seen.boosts.size > 1, 'no windfall in ' + TRIES * 15 + ' offers');
    // The magic item is rolled with the offer, at its reward level's chance.
    assert.ok(items.count > 0 && Math.abs(items.count - items.expected) < 6 * Math.sqrt(items.variance), items.count + ' offers carry an item against ' + items.expected + ' expected');
    assert.equal(em.enemies.length, 0);
}

// ---- Accept: the rules ----
{
    const q = freshQuests();
    stand(haven);
    const slot = standingOffer(q, haven, 0, cleanse, haven, 0, 0, true);
    const locked = standingOffer(q, haven, 1, relieve, haven, 1, 1, true);
    const refused = (s, why, what) => {
        const before = mapState() + JSON.stringify(q.toJSON());
        assert.equal(q.whyNotAccept(haven, s.offer), why, what + ': whyNotAccept');
        const result = q.accept(haven, s);
        assert.deepEqual([result.accepted, result.why, result.offer], [false, why, s.offer], what);
        assert.equal(mapState() + JSON.stringify(q.toJSON()), before, what + ': a refused accept changed something');
    };
    assert.equal(q.whyNotAccept(haven, slot.offer), null);
    // Not at the source.
    stand(hexNeighbors(haven.q, haven.r)[0]);
    refused(slot, 'why_quest_not_here', 'beside the source');
    stand(village);
    refused(slot, 'why_quest_not_here', 'at another settlement');
    stand(haven);
    // A quest is already active.
    q.active = { ...questAt(deliver, village, 2), needsSetup: false, sourcePoiId: haven.id, timeoutTurn: 100000 };
    refused(slot, 'why_quest_active', 'already active');
    q.active = null;
    // A level above the warrior's: locked until renown rises, and never withdrawn by trying it.
    refused(locked, 'why_quest_locked', 'level 1 at renown level 0');
    q.renown = QUEST_CURVES.RENOWN_FOR_LEVEL(1) - 1;
    refused(locked, 'why_quest_locked', 'a point short of level 1');
    walledOff(haven, RELIEVE_RADIUS, () => refused(locked, 'why_quest_locked', 'locked, with no target and no room'));
    assert.throws(() => q.accept(village, slot), /not one of settlement/);
    assert.throws(() => q.accept(haven, q.slotsAt(haven)[2]), /state none/);

    // Accepted: setup runs, the quest is active with its timeout, the slot is rolled.
    const offer = { ...slot.offer };
    const accepted = q.accept(haven, slot);
    assert.equal(accepted.accepted, true);
    assert.equal(accepted.turns, 50);
    assert.equal(q.active, accepted.quest);
    assert.deepEqual(plain(q.active), plain({ ...offer, sourcePoiId: haven.id, timeoutTurn: life.turn + 50 }));
    assert.equal(around(haven, CLEANSE_RADIUS).filter(isShattered).length, QUEST_CURVES.cleanseHexes(0), 'cleanse setup on accept');
    assert.ok(em.enemies.length >= 1, 'cleanse setup left no chaos');
    assertEmptied(slot, life.turn, 'an accepted slot');
    // With the renown, the locked offer opens.
    q.active = null;
    q.renown = QUEST_CURVES.RENOWN_FOR_LEVEL(1);
    // The target is identified again: enemies are there now, so relieve needs no setup.
    const enemiesBefore = em.enemies.length;
    const relieved = q.accept(haven, locked).quest;
    assert.equal(relieved.needsSetup, false, 'accept kept a setup plan with the target already there');
    assert.equal(em.enemies.length, enemiesBefore, 'setup ran with the target already there');
    assert.equal(relieved.level, 1);
    // The other way: the offer found a target that has since gone, so accept sets one up.
    q.active = null;
    em.enemies.length = 0;
    const gone = standingOffer(q, haven, 0, relieve, haven, 0, 0, false);
    const setUp = q.accept(haven, gone).quest;
    assert.equal(setUp.needsSetup, true);
    assert.ok(attackSum(em.enemies) >= QUEST_CURVES.threatBudget(0), 'accept did not set the gone target up again');
    assert.ok(em.enemies.every(e => !settlements.some(p => p.q === e.q && p.r === e.r)), 'setup put an enemy on a settlement hex');
    // A haul's timeout is from the source to the dropoff.
    q.active = null;
    q.renown = QUEST_CURVES.RENOWN_FOR_LEVEL(9);
    const travel = Math.ceil(pathCost(haven, village) / PLAYER_MP);
    for (const [def, expected] of [[deliver, TIMEOUT_TRAVEL_FACTOR * travel + TIMEOUT_BASE], [courier, TIGHT_TRAVEL_FACTOR * travel + TIGHT_BASE]]) {
        const hauled = q.accept(haven, standingOffer(q, haven, 0, def, village, 9, 9, false));
        assert.equal(hauled.turns, expected, def.id + ' timeout on accept');
        assert.equal(hauled.quest.timeoutTurn - life.turn, expected);
        assert.equal(hauled.quest.sourcePoiId, haven.id);
        q.active = null;
    }

    // Withdrawn: the target is gone and setup has no room. The slot is rolled, nothing else changes.
    restore(around(haven, CLEANSE_RADIUS).filter(isShattered));
    em.enemies.length = 0;
    q.renown = 0;
    for (const [def, needsSetup] of [[relieve, false], [cleanse, false], [relieve, true]]) {
        const withdrawn = standingOffer(q, haven, 0, def, haven, 0, 0, needsSetup);
        const offered = withdrawn.offer;
        walledOff(haven, CLEANSE_RADIUS, () => {
            const before = mapState();
            const result = q.accept(haven, withdrawn);
            assert.deepEqual([result.accepted, result.why, result.offer], [false, 'why_quest_withdrawn', offered]);
            assert.equal(mapState(), before, 'a withdrawn offer changed the map');
        });
        assert.equal(q.active, null);
        assertEmptied(withdrawn, life.turn, 'a withdrawn slot');
    }
    assert.equal(q.renown, 0, 'a withdrawn offer cost renown');
    assertShatterBookkeeping('after the accept rules');
}

// ---- Complete: the table's rewards at the quest's reward level ----
{
    const q = freshQuests();
    stand(haven);
    const paid = fn => {
        const before = { gold: warrior.gold, sp: warrior.sp, renown: q.renown, collected: life.victory.goldCollected, items: warrior.inventory.length };
        const reward = fn();
        return { reward, gold: warrior.gold - before.gold, sp: warrior.sp - before.sp, renown: q.renown - before.renown,
            collected: life.victory.goldCollected - before.collected, items: warrior.inventory.length - before.items };
    };
    const activeHaul = (def, level, rewardLevel, magicItem) => {
        q.active = { ...questAt(def, village, level), rewardLevel, magicItem, needsSetup: false, sourcePoiId: haven.id, timeoutTurn: life.turn + 1000 };
        return q.active;
    };
    assert.throws(() => q.complete(), /no active quest/);
    // Every row of the table, a real level of 2 throughout: the reward level alone sets the pay.
    for (const [rewardLevel, , , , , , gold, renown, sp] of CURVE_TABLE) {
        for (const [def, factor] of [[deliver, 1], [courier, TIGHT_GOLD_FACTOR]]) {
            const quest = activeHaul(def, 2, rewardLevel, false);
            const what = def.id + ' at reward level ' + rewardLevel;
            // What a card shows is what complete pays.
            assert.deepEqual(plain(questRewards(quest)), { gold: Math.round(gold * factor), renown, sp, magicItem: false }, what + ': questRewards');
            assert.equal(questAbandonCost(quest), 9, what + ': the abandon cost is the real level\'s');
            stand(haven);
            const unmet = paid(() => q.checkQuest());
            assert.deepEqual([unmet.reward, unmet.gold, unmet.sp, unmet.renown, q.active], [null, 0, 0, 0, quest], 'paid with the goal unmet');
            stand(village);   // paid where the goal is met: no trip back
            const got = paid(() => q.checkQuest());
            assert.equal(got.gold, Math.round(gold * factor), what + ': gold');
            assert.equal(got.collected, got.gold, what + ': gold counted in the score');
            assert.equal(got.renown, renown, what + ': renown');
            assert.equal(got.sp, sp, what + ': skill points');
            assert.equal(q.active, null, what + ': still active');
            assert.deepEqual(plain(got.reward), plain({ quest, gold: got.gold, renown: got.renown, sp: got.sp, item: null }), what + ': what complete returns');
            assert.equal(got.reward.quest, quest);
            assert.equal(got.items, 0, what + ': inventory');
            assert.equal(q.checkQuest(), null, 'a completed quest paid twice');
        }
    }
    assert.equal(TIGHT_GOLD_FACTOR, 1.5);
    // A windfall may carry the reward level past the top: the curves go on.
    activeHaul(deliver, QUEST_LEVEL_MAX, QUEST_LEVEL_MAX + 5, false);
    const windfall = paid(() => q.checkQuest());
    assert.deepEqual([windfall.gold, windfall.renown, windfall.sp], [640, 256, 4]);
    // The magic item: one, straight into the inventory, exactly when the quest carries one.
    assert.equal(questRewards(activeHaul(deliver, 0, 0, true)).magicItem, true);
    const sure = paid(() => q.checkQuest());
    assert.equal(sure.items, 1);
    assert.equal(warrior.inventory.at(-1), sure.reward.item.id);
    assert.equal(ALL_EQUIPMENT[sure.reward.item.id], sure.reward.item);
    assert.equal(sure.reward.item.magical, true);
    activeHaul(deliver, 0, 30, false);   // however high the reward level, no item without the offer's roll
    const none = paid(() => q.checkQuest());
    assert.deepEqual([none.items, none.reward.item], [0, null]);

    // A clear quest through accept: paid on the action that empties the area.
    q.renown = 0;
    stand(haven);
    q.accept(haven, standingOffer(q, haven, 0, cleanse, haven, 0, 3, true));
    assert.equal(q.checkQuest(), null, 'cleanse paid with the hexes still shattered');
    restore(around(haven, CLEANSE_RADIUS).filter(isShattered));
    const cleansed = paid(() => q.checkQuest());
    assert.deepEqual([cleansed.gold, cleansed.renown, cleansed.sp], [80, 16, 2], 'a level 0 cleanse with a +3 windfall pays as level 3');
    assert.equal(q.active, null);
    em.enemies.length = 0;
}

// ---- Abandon and timeout: the renown of the real level, the map as it was ----
{
    const q = freshQuests();
    stand(haven);
    q.renown = 10;
    // Accepts a level 1 relieve with a +3 windfall at the haven: enemies on the map.
    const acceptRelieve = () => {
        const { quest } = q.accept(haven, standingOffer(q, haven, 0, relieve, haven, 1, 4, true));
        assert.ok(em.enemies.length > 0);
        return quest;
    };
    const paidNothing = fn => {
        const state = () => JSON.stringify([warrior.gold, warrior.sp, warrior.inventory, life.victory.goldCollected, [...q.slots]]);
        const before = state();
        const map = mapState();
        const result = fn();
        assert.equal(mapState(), map, 'the map changed');
        assert.equal(state(), before, 'something was paid or a slot changed');
        return result;
    };
    // Abandon.
    assert.throws(() => q.abandon(), /no active quest/);
    const abandoning = acceptRelieve();
    assert.equal(questAbandonCost(abandoning), 4);
    const gaveUp = paidNothing(() => q.abandon());
    assert.equal(gaveUp.quest, abandoning);
    assert.equal(gaveUp.renownLost, 4);
    assert.equal(q.renown, 6, 'abandon costs the reward renown of level 1, not of reward level 4');
    assert.equal(q.active, null);
    em.enemies.length = 0;
    // Timeout: on the turn timeoutTurn comes, not before.
    const lapsing = acceptRelieve();
    const startTurn = life.turn;
    assert.equal(lapsing.timeoutTurn, startTurn + 50);
    for (life.turn = startTurn + 1; life.turn < lapsing.timeoutTurn; life.turn++) {
        assert.equal(paidNothing(() => q.checkTimeout()), null, 'lapsed early');
        assert.equal(q.active, lapsing);
    }
    const lapsed = paidNothing(() => q.checkTimeout());
    assert.equal(lapsed.quest, lapsing);
    assert.equal(lapsed.renownLost, 4);
    assert.equal(q.renown, 2);
    assert.equal(q.active, null);
    assert.equal(q.checkTimeout(), null, 'a lapsed quest lapsed again');
    // On turn advance the goal is checked first: a quest met on its last turn is paid.
    q.renown = 10;
    const justInTime = acceptRelieve();
    life.turn = justInTime.timeoutTurn;
    em.enemies.length = 0;
    assert.ok(q.checkQuest(), 'met on the last turn');
    assert.equal(q.checkTimeout(), null);
    assert.equal(q.renown, 10 + 25);

    // The floor: renown never passes below -1, by abandon or by timeout.
    acceptRelieve();
    q.renown = 2;
    assert.equal(q.abandon().renownLost, 3, 'the loss reported is the loss taken');
    assert.equal(q.renown, RENOWN_FLOOR);
    assert.equal(q.renownLevel(), -1);
    em.enemies.length = 0;
    for (const end of [() => q.abandon(), () => { life.turn = q.active.timeoutTurn; return q.checkTimeout(); }]) {
        q.active = { ...questAt(relieve, haven, QUEST_LEVEL_MAX), sourcePoiId: haven.id, timeoutTurn: life.turn + 5 };
        assert.equal(end().renownLost, 0);
        assert.equal(q.renown, -1, 'renown passed below the floor');
        assert.equal(q.active, null);
    }
    // At renown level -1 the warrior still takes level 0 work, and completing it lifts the renown back.
    const wayBack = q.accept(haven, standingOffer(q, haven, 0, relieve, haven, 0, 0, true));
    assert.equal(wayBack.accepted, true);
    em.enemies.length = 0;
    q.checkQuest();
    assert.equal(q.renown, 0);
    assert.equal(q.renownLevel(), 0);
}
// A level 0 offer of the quest `questId` as the haven makes it, rerolled until one comes
// up, with the guard share set and no windfall or magic item.
function level0OfferAt(q, questId, guard) {
    let slot;
    for (let i = 0; i < TRIES * 10 && !slot; i++) {
        makeRandom(q.slotsAt(haven));
        slot = q.offersAt(haven).find(s => s.offer.questId === questId && s.offer.level === 0);
    }
    assert.ok(slot, 'no level 0 ' + questId + ' offered at a haven');
    Object.assign(slot.offer, { guard, needsSetup: guard > 0, rewardLevel: 0, magicItem: false });
    return slot;
}
// ---- A Fetch from offer to pay: out to the pickup and back to the giver ----
{
    const q = freshQuests();
    assert.deepEqual(plain(q.advance()), [], 'advance with no active quest');
    for (const guard of FETCH_GUARD_SHARES) {
        stand(haven);
        q.renown = 0;
        const slot = level0OfferAt(q, 'fetch', guard);
        const offer = plain(slot.offer);
        const [pickup] = offer.pickups;
        const turns = TIMEOUT_TRAVEL_FACTOR * Math.ceil(2 * pathCost(haven, pickup) / PLAYER_MP) + TIMEOUT_BASE;
        assert.equal(questTimeout(life, slot.offer, haven), turns, 'the card\'s timeout');
        const accepted = q.accept(haven, slot);
        assert.equal(accepted.accepted, true);
        assert.equal(accepted.turns, turns, 'twice the walk to the pickup');
        assert.deepEqual(plain(q.active), { ...offer, taken: [false], blockedTurn: null, sourcePoiId: haven.id, timeoutTurn: life.turn + turns });
        // The guard: none at share 0, else wildlife around the pickup to that share of the budget.
        if (guard === 0) assert.equal(em.enemies.length, 0, 'a guard at share 0');
        else {
            assertSpawnedToBudget(em.enemies, QUEST_CURVES.threatBudget(0) * guard, pickup, FETCH_GUARD_RADIUS, 'fetch guard ' + guard);
            assert.ok(em.enemies.every(e => isWildlife(e) && hexDistance(e.q, e.r, pickup.q, pickup.r) <= FETCH_GUARD_RADIUS));
        }
        // The pickups, the guard and the taken flags are saved.
        const reloaded = Quests.fromJSON(JSON.parse(JSON.stringify(q.toJSON())), life);
        assert.deepEqual(plain(reloaded.active), plain(q.active), 'a fetch through the save');
        // At the giver with nothing taken: no progress, no pay.
        assert.deepEqual(plain(q.advance()), []);
        assert.equal(q.checkQuest(), null, 'a fetch paid before the pickup');
        // On the pickup hex (its guard dealt with): taken, and still to be carried back.
        em.enemies.length = 0;
        stand(pickup);
        assert.deepEqual(plain(q.advance()), [{ key: 'log_quest_fetch_taken', vars: {} }]);
        assert.deepEqual(plain(q.active.taken), [true]);
        assert.equal(q.checkQuest(), null, 'a fetch paid on the pickup hex');
        assert.deepEqual(plain(Quests.fromJSON(JSON.parse(JSON.stringify(q.toJSON())), life).active.taken), [true], 'taken through the save');
        // Back at the giver: paid, the level's normal rewards.
        stand(haven);
        assert.deepEqual(plain(q.advance()), []);
        const before = { gold: warrior.gold, sp: warrior.sp };
        const reward = q.checkQuest();
        assert.deepEqual([reward.gold, reward.renown, reward.sp, reward.item], [10, 1, 1, null], 'a level 0 fetch pays the level 0 row');
        assert.deepEqual([warrior.gold - before.gold, warrior.sp - before.sp, q.renown, q.active], [10, 1, 1, null]);
    }
    // Withdrawn: the pickup hex holds something now.
    stand(haven);
    q.renown = 0;
    const spot = around(haven, 6).find(h => hexDistance(h.q, h.r, haven.q, haven.r) === 6 && world.isPassable(h) && !h.poi && pathCost(haven, h) !== undefined);
    const stale = standingOffer(q, haven, 0, QUEST_DEFS.fetch, haven, 0, 0, true);
    Object.assign(stale.offer, { pickups: [{ q: spot.q, r: spot.r }], guard: 1 });
    const offered = stale.offer;
    spot.skillGem = true;
    const before = mapState();
    const result = q.accept(haven, stale);
    assert.deepEqual([result.accepted, result.why, result.offer], [false, 'why_quest_withdrawn', offered]);
    assert.equal(mapState(), before, 'a withdrawn fetch changed the map');
    assert.equal(q.active, null);
    assertEmptied(stale, life.turn, 'a withdrawn fetch slot');
    spot.skillGem = false;
    assert.equal(em.enemies.length, 0);
}
// ---- A Gather from offer to pay: both pickups in either order, then back to the giver ----
{
    const q = freshQuests();
    for (const [guard, order] of [[0, [0, 1]], [1, [1, 0]]]) {
        stand(haven);
        q.renown = 0;
        const slot = level0OfferAt(q, 'gather', guard);
        const offer = plain(slot.offer);
        assert.equal(offer.pickups.length, 2, 'a level 0 Gather has 2 pickups');
        const farCost = Math.max(...offer.pickups.map(pickup => pathCost(haven, pickup)));
        const turns = TIMEOUT_TRAVEL_FACTOR * Math.ceil(2 * farCost / PLAYER_MP) + TIMEOUT_BASE;
        const accepted = q.accept(haven, slot);
        assert.equal(accepted.accepted, true);
        assert.equal(accepted.turns, turns, 'twice the walk to the farthest pickup');
        assert.deepEqual(plain(q.active), { ...offer, taken: [false, false], blockedTurn: null, sourcePoiId: haven.id, timeoutTurn: life.turn + turns });
        // The guard is split over the pickups: none at share 0, else wildlife near each.
        assert.ok(em.enemies.every(e => isWildlife(e) && offer.pickups.some(p => hexDistance(e.q, e.r, p.q, p.r) <= FETCH_GUARD_RADIUS)), 'a gather guard away from the pickups');
        for (const pickup of offer.pickups)
            assert.equal(em.enemies.some(e => hexDistance(e.q, e.r, pickup.q, pickup.r) <= FETCH_GUARD_RADIUS), guard > 0, 'gather guard ' + guard + ' at a pickup');
        em.enemies.length = 0;
        assert.equal(q.checkQuest(), null, 'a gather paid with nothing taken');
        // One taken: not paid there, and not paid back at the giver.
        stand(offer.pickups[order[0]]);
        assert.deepEqual(plain(q.advance()), [{ key: 'log_quest_gather_taken', vars: {} }]);
        assert.equal(q.checkQuest(), null, 'a gather paid on its first pickup');
        stand(haven);
        assert.deepEqual(plain(q.advance()), []);
        assert.equal(q.checkQuest(), null, 'a gather paid at the giver with a pickup left');
        const reloaded = Quests.fromJSON(JSON.parse(JSON.stringify(q.toJSON())), life);
        assert.deepEqual(plain(reloaded.active), plain(q.active), 'a half-done gather through the save');
        assert.equal(reloaded.active.taken.filter(Boolean).length, 1);
        // The other taken: paid only back at the giver, the level's normal rewards.
        stand(offer.pickups[order[1]]);
        assert.deepEqual(plain(q.advance()), [{ key: 'log_quest_gather_taken', vars: {} }]);
        assert.deepEqual(plain(q.active.taken), [true, true]);
        assert.equal(q.checkQuest(), null, 'a gather paid on its last pickup');
        stand(haven);
        const reward = q.checkQuest();
        assert.deepEqual([reward.gold, reward.renown, reward.sp, reward.item, q.active], [10, 1, 1, null, null], 'a level 0 gather pays the level 0 row');
    }
    assert.equal(em.enemies.length, 0);
}
// ---- A Rescue from offer to pay: the party held while an enemy is near, taken once it is clear, paid at the giver ----
{
    const q = freshQuests();
    const turnWas = life.turn;
    for (const guard of RESCUE_GUARD_SHARES) {
        stand(haven);
        q.renown = 0;
        const slot = level0OfferAt(q, 'rescue', guard);
        const offer = plain(slot.offer);
        const [party] = offer.pickups;
        const turns = TIMEOUT_TRAVEL_FACTOR * Math.ceil(2 * pathCost(haven, party) / PLAYER_MP) + TIMEOUT_BASE;
        const accepted = q.accept(haven, slot);
        assert.equal(accepted.accepted, true);
        assert.equal(accepted.turns, turns, 'the normal timeout over twice the walk to the party');
        assert.deepEqual(plain(q.active), { ...offer, taken: [false], blockedTurn: null, sourcePoiId: haven.id, timeoutTurn: life.turn + turns });
        // The guard: wildlife, at least one, within RESCUE_RADIUS of the party and never on its hex.
        assert.ok(em.enemies.length >= 1, 'a rescue with no guard');
        assert.ok(em.enemies.every(e => isWildlife(e) && hexDistance(e.q, e.r, party.q, party.r) <= RESCUE_RADIUS));
        assert.ok(!em.enemyAt(party.q, party.r), 'a guard on the party\'s hex');
        const guards = em.enemies.length;
        // On the party's hex with the guard still there: not taken, the blocked line once a turn.
        stand(party);
        assert.deepEqual(plain(q.advance()), [{ key: 'log_quest_rescue_blocked', vars: {} }]);
        assert.deepEqual(plain(q.advance()), [], 'the blocked line twice in a turn');
        assert.deepEqual(plain(q.active.taken), [false]);
        assert.equal(q.checkQuest(), null);
        assert.deepEqual(plain(fetchTemplate.goalFacts(life, q.active)), { n: guards });
        assert.deepEqual(plain(fetchTemplate.figureHexes(q.active)), [party]);
        // Through the save, the turn of the blocked line with it: it stays said for the turn.
        const reloaded = Quests.fromJSON(JSON.parse(JSON.stringify(q.toJSON())), life);
        assert.deepEqual(plain(reloaded.active), plain(q.active), 'a rescue through the save');
        assert.equal(reloaded.active.blockedTurn, life.turn);
        assert.deepEqual(plain(reloaded.advance()), []);
        // Back at the giver without the party: not paid.
        stand(haven);
        assert.equal(q.checkQuest(), null, 'a rescue paid without the party');
        // All but one guard killed: still held, said again on a later turn.
        em.enemies.length = 1;
        life.turn++;
        stand(party);
        assert.deepEqual(plain(q.advance()), [{ key: 'log_quest_rescue_blocked', vars: {} }]);
        assert.deepEqual(plain(q.active.taken), [false]);
        // The last one killed: the party comes, and is paid for only at the giver.
        em.enemies.length = 0;
        assert.deepEqual(plain(q.advance()), [{ key: 'log_quest_rescue_taken', vars: {} }]);
        assert.deepEqual(plain(q.active.taken), [true]);
        assert.deepEqual(plain(fetchTemplate.figureHexes(q.active)), []);
        assert.equal(q.checkQuest(), null, 'a rescue paid on the party\'s hex');
        stand(haven);
        assert.deepEqual(plain(q.advance()), []);
        const reward = q.checkQuest();
        assert.deepEqual([reward.gold, reward.renown, reward.sp, reward.item, q.active], [10, 1, 1, null, null], 'a level 0 rescue pays the level 0 row');
    }
    life.turn = turnWas;
    assert.equal(em.enemies.length, 0);
}
assertShatterBookkeeping('after the lifecycle');

console.log('quests ok: ' + settlements.length + ' settlements, ' + allSlots().length + ' slots dealt, rolled and expired; levels, curves, windfall and the save round trip; '
    + 'the Clear template: identify, setup and goalMet of Cleanse, Relieve and Cull; '
    + 'the Haul template: identify and goalMet of Deliver and Courier, and the timeout of a normal and a tight quest; '
    + 'the Fetch template: identify, setup, the pickups taken and the goal of Fetch, and its timeout; Gather\'s count of pickups, taken in any order; Rescue\'s party held until no enemy is near; '
    + 'offers resolved, accepted, completed, abandoned and lapsed');
