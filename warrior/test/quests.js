// test/quests.js — the quest system's state and arithmetic (quests.js): slots
// dealt at new game, rolled and expired; offerLevels and which levels can be
// accepted; renownLevel against the thresholds and the floor; every row of the
// curve table in docs/ONTOLOGY.md; the windfall distribution; a toJSON/fromJSON
// round trip. Run: node test/quests.js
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
    SLOTS_BY_POI, SLOT_STATE, SLOT_RANDOM_CHANCE, OFFER_TURNS, RANDOM_TURNS, NONE_TURNS, GameWorld, POI, NUM_CREATURE_TIERS } =
    load(scripts.slice(0, at + 1), ['Quests', 'QUEST_CURVES', 'offerLevels', 'offerAcceptable', 'windfallBoost', 'WINDFALL_BOOSTS',
        'QUEST_LEVEL_MAX', 'RENOWN_FLOOR', 'SLOTS_BY_POI', 'SLOT_STATE', 'SLOT_RANDOM_CHANCE', 'OFFER_TURNS', 'RANDOM_TURNS', 'NONE_TURNS',
        'GameWorld', 'POI', 'NUM_CREATURE_TIERS']);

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

console.log('quests ok: ' + settlements.length + ' settlements, ' + allSlots().length + ' slots dealt, rolled and expired; levels, curves, windfall and the save round trip');
