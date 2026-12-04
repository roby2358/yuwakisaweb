// test/missions.js — the mission system's core (missions/missions.js): slots
// dealt at new game, rolled and expired; offerLevels and which levels can be
// accepted; reputationLevel against the thresholds and the floor; every row of
// the curve table in missions/ONTOLOGY.md; the windfall distribution; the
// template dispatch; a toJSON/fromJSON round trip.
// Run: node test/missions.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

// index.html's scripts in order, up to and including missions/missions.js.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const at = scripts.indexOf('missions/missions.js');
assert.ok(at > scripts.indexOf('enemies.js') && at < scripts.indexOf('index.js'),
    'missions/missions.js must be listed after enemies.js and before index.js');
const g = load(scripts.slice(0, at + 1), ['Missions', 'MISSION_CURVES', 'MISSION_DEFS', 'MISSION_TEMPLATES', 'missionTemplate',
    'offerLevels', 'offerAcceptable', 'windfallBoost', 'WINDFALL_BOOSTS', 'MISSION_LEVEL_MAX', 'REPUTATION_FLOOR',
    'SLOTS_BY_POI', 'SLOT_STATE', 'SLOT_RANDOM_CHANCE', 'RANDOM_TURNS', 'NONE_TURNS', 'GameWorld', 'POI', 'NUM_CREATURE_TIERS']);
const { Missions, MISSION_CURVES, MISSION_DEFS, MISSION_TEMPLATES, missionTemplate, offerLevels, offerAcceptable,
    windfallBoost, WINDFALL_BOOSTS, MISSION_LEVEL_MAX, REPUTATION_FLOOR, SLOTS_BY_POI, SLOT_STATE, SLOT_RANDOM_CHANCE,
    RANDOM_TURNS, NONE_TURNS, GameWorld, POI, NUM_CREATURE_TIERS } = g;

// Arrays made inside the vm context have another realm's prototype; copy them
// before a strict deepEqual.
const plain = value => JSON.parse(JSON.stringify(value));

const world = new GameWorld();
world.generate();
const ctx = { world, turn: 1 };
const bases = world.pois.filter(p => p.type === POI.STARBASE || p.type === POI.OUTPOST);

// ---- New game: 3 slots per starbase, 2 per outpost, each a placeholder ----
const TURN_RANGE = { [SLOT_STATE.RANDOM]: RANDOM_TURNS, [SLOT_STATE.NONE]: NONE_TURNS };
function assertFreshlyRolled(slot, turn, what) {
    assert.ok(slot.state === SLOT_STATE.RANDOM || slot.state === SLOT_STATE.NONE, what + ': state ' + slot.state);
    const [min, max] = TURN_RANGE[slot.state];
    const left = slot.expiresTurn - turn;
    assert.ok(Number.isInteger(left) && left >= min && left <= max, what + ': a ' + slot.state + ' slot expires in ' + left + ' turns');
    assert.ok(!('offer' in slot), what + ': a rolled slot holds an offer');
}

const missions = new Missions(ctx);
assert.equal(missions.reputation, 0);
assert.equal(missions.active, null);
missions.dealSlots();
assert.ok(bases.length > 0, 'the generated world has no starbase or outpost');
assert.equal(missions.slots.size, bases.length, 'one slot list per starbase and outpost, and no other POI');
assert.equal(SLOTS_BY_POI[POI.STARBASE], 3);
assert.equal(SLOTS_BY_POI[POI.OUTPOST], 2);
for (const poi of bases) {
    const slots = missions.slotsAt(poi);
    assert.equal(slots.length, SLOTS_BY_POI[poi.type], poi.type + ' slot count');
    slots.forEach(slot => assertFreshlyRolled(slot, 1, 'new game'));
}

// ---- Rolling: both placeholders at about SLOT_RANDOM_CHANCE; an offer is removed ----
const ROLLS = 20000;
let randoms = 0;
for (let i = 0; i < ROLLS; i++) {
    const slot = missions.rollSlot({ state: SLOT_STATE.OFFER, expiresTurn: 0, offer: { missionId: 'clean' } });
    assertFreshlyRolled(slot, 1, 'roll');
    if (slot.state === SLOT_STATE.RANDOM) randoms++;
}
assert.ok(Math.abs(randoms / ROLLS - SLOT_RANDOM_CHANCE) < 0.02, 'random share ' + randoms / ROLLS);

// ---- Expiry: a slot is rolled again on the turn its expiresTurn comes, not before ----
const allSlots = () => [...missions.slots.values()].flat();
const lastExpiry = Math.max(...allSlots().map(s => s.expiresTurn));
let rerolled = 0;
for (ctx.turn = 2; ctx.turn <= lastExpiry; ctx.turn++) {
    const before = allSlots().map(s => ({ slot: s, state: s.state, expiresTurn: s.expiresTurn }));
    missions.expireSlots();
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
for (const poi of bases) assert.equal(missions.slotsAt(poi).length, SLOTS_BY_POI[poi.type], 'slot count after expiry');
// A slot holding an offer expires like any other.
const offered = allSlots()[0];
Object.assign(offered, { state: SLOT_STATE.OFFER, expiresTurn: ctx.turn, offer: { missionId: 'clean' } });
missions.expireSlots();
assertFreshlyRolled(offered, ctx.turn, 'an expired offer');

// ---- offerLevels, and which of those levels can be accepted ----
assert.equal(MISSION_LEVEL_MAX, 10);
const OFFERS = [
    // reputation level, levels offered, levels of those that can be accepted
    [-1, [0], [0]],
    [0, [0, 1], [0]],
    [5, [4, 5, 6], [4, 5]],
    [10, [9, 10], [9, 10]],
];
for (const [R, offered, acceptable] of OFFERS) {
    assert.deepEqual(plain(offerLevels(R)), offered, 'offerLevels(' + R + ')');
    assert.deepEqual(offered.filter(level => offerAcceptable(level, R)), acceptable, 'acceptable at ' + R);
}

// ---- The curve table (missions/ONTOLOGY.md §6) ----
// level, reach, threat budget, peak tier, clean hexes, reputation to reach the
// level, credits, reputation, skill points, xenotech chance (%).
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
assert.equal(CURVE_TABLE.length, MISSION_LEVEL_MAX + 1);
for (const [level, reach, threat, tier, hexes, repToReach, credits, reputation, sp, xenotechPct] of CURVE_TABLE) {
    const at = ' at level ' + level;
    assert.equal(MISSION_CURVES.reach(level), reach, 'reach' + at);
    assert.equal(MISSION_CURVES.threatBudget(level), threat, 'threatBudget' + at);
    assert.equal(MISSION_CURVES.peakTier(level), tier, 'peakTier' + at);
    assert.equal(MISSION_CURVES.cleanHexes(level), hexes, 'cleanHexes' + at);
    assert.equal(MISSION_CURVES.REPUTATION_FOR_LEVEL(level), repToReach, 'REPUTATION_FOR_LEVEL' + at);
    assert.equal(MISSION_CURVES.rewardCredits(level), credits, 'rewardCredits' + at);
    assert.equal(MISSION_CURVES.rewardReputation(level), reputation, 'rewardReputation' + at);
    assert.equal(MISSION_CURVES.rewardSP(level), sp, 'rewardSP' + at);
    assert.ok(Math.abs(MISSION_CURVES.rewardXenotechChance(level) * 100 - xenotechPct) < 1e-9, 'rewardXenotechChance' + at);
}
// Peak tier never passes the top fauna tier; a windfall's reward level may pass the top level.
assert.equal(MISSION_CURVES.peakTier(MISSION_LEVEL_MAX + 5), NUM_CREATURE_TIERS - 1);
assert.equal(MISSION_CURVES.rewardReputation(MISSION_LEVEL_MAX + 5), 256);

// ---- reputationLevel against the thresholds and the floor ----
const rep = new Missions(ctx);
const levelAt = points => { rep.reputation = points; return rep.reputationLevel(); };
for (const [level, , , , , threshold] of CURVE_TABLE) {
    assert.equal(levelAt(threshold), level, 'level at its threshold, ' + threshold + ' points');
    if (level > 0) assert.equal(levelAt(threshold - 1), level - 1, 'level one point short of ' + threshold);
}
assert.equal(levelAt(1000000), MISSION_LEVEL_MAX, 'reputation level stops at the top');
assert.equal(levelAt(-1), -1, 'below 0 points reads as level -1');
assert.equal(REPUTATION_FLOOR, -1);
rep.reputation = 0;
rep.addReputation(-1000);
assert.equal(rep.reputation, REPUTATION_FLOOR, 'reputation never goes below the floor');
assert.equal(rep.reputationLevel(), -1);
assert.deepEqual(plain(rep.offerLevels()), [0]);
assert.ok(rep.canAccept(0) && !rep.canAccept(1), 'a ship in disgrace takes level 0 only');
rep.addReputation(1 + 165);
assert.equal(rep.reputation, 165);
assert.equal(rep.reputationLevel(), 5);
assert.deepEqual(plain(rep.offerLevels()), [4, 5, 6]);
assert.ok(rep.canAccept(5) && !rep.canAccept(6), 'the level above is locked');

// ---- Windfall: +0 62%, +1 20%, +2 10%, +3 5%, +4 2%, +5 1% ----
const WINDFALL_SHARE = { 0: 0.62, 1: 0.20, 2: 0.10, 3: 0.05, 4: 0.02, 5: 0.01 };
assert.equal(WINDFALL_BOOSTS.reduce((sum, w) => sum + w.weight, 0), 100, 'windfall weights are percentages');
const DRAWS = 200000;
const drawn = {};
for (let i = 0; i < DRAWS; i++) {
    const boost = windfallBoost();
    assert.ok(boost in WINDFALL_SHARE, 'windfall boost ' + boost);
    drawn[boost] = (drawn[boost] || 0) + 1;
}
for (const [boost, share] of Object.entries(WINDFALL_SHARE)) {
    // Six standard deviations of a binomial share: a fair draw fails about once in a billion runs.
    const tolerance = 6 * Math.sqrt(share * (1 - share) / DRAWS);
    const got = (drawn[boost] || 0) / DRAWS;
    assert.ok(Math.abs(got - share) < tolerance, 'windfall +' + boost + ': ' + got.toFixed(4) + ' against ' + share);
}

// ---- Template dispatch: through the tables; no missions yet ----
assert.deepEqual(Object.keys(MISSION_DEFS), [], 'the templates are separate tasks: no mission defs yet');
assert.deepEqual(Object.keys(MISSION_TEMPLATES), [], 'no templates yet');
assert.throws(() => missionTemplate('clean'), /unknown mission: clean/);
const probe = { identify() {}, setup() {}, goalMet() {} };
MISSION_DEFS.probe = { id: 'probe', template: 'probing' };
assert.throws(() => missionTemplate('probe'), /unknown mission template: probing/);
MISSION_TEMPLATES.probing = probe;
assert.equal(missionTemplate('probe'), probe);
delete MISSION_DEFS.probe;
delete MISSION_TEMPLATES.probing;

// ---- toJSON / fromJSON round trip (through JSON text, as a save does) ----
missions.addReputation(50);
missions.active = { missionId: 'clean', level: 2, rewardLevel: 4, anchor: { q: 3, r: 4 }, anchorPoiId: bases[0].id,
    needsSetup: false, sourcePoiId: bases[0].id, acceptedTurn: 7, timeoutTurn: 60 };
allSlots()[1].state = SLOT_STATE.OFFER;
allSlots()[1].offer = { missionId: 'relieve', level: 1, rewardLevel: 1, anchor: { q: 1, r: 2 }, anchorPoiId: bases[0].id, needsSetup: true };
const saved = JSON.stringify(missions.toJSON());
const restored = Missions.fromJSON(JSON.parse(saved), ctx);
assert.ok(restored instanceof Missions);
assert.equal(restored.reputation, 50);
assert.equal(restored.reputationLevel(), missions.reputationLevel());
assert.deepEqual(restored.active, plain(missions.active));
assert.equal(restored.slots.size, missions.slots.size);
for (const poi of bases) assert.deepEqual(plain(restored.slotsAt(poi)), plain(missions.slotsAt(poi)), 'slots of poi ' + poi.id);
assert.equal(JSON.stringify(restored.toJSON()), saved, 'saving the loaded missions writes the same record');
// The restored instance works on: its slots still expire.
ctx.turn = Math.max(...[...restored.slots.values()].flat().map(s => s.expiresTurn));
restored.expireSlots();
for (const slot of [...restored.slots.values()].flat()) assert.ok(slot.expiresTurn > ctx.turn, 'a restored slot did not expire');

console.log('missions ok: ' + bases.length + ' bases, ' + allSlots().length + ' slots');
