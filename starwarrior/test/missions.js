// test/missions.js — the mission system's core (missions/missions.js): slots
// dealt at new game, rolled and expired; offerLevels and which levels can be
// accepted; reputationLevel against the thresholds and the floor; every row of
// the curve table in missions/ONTOLOGY.md; the windfall distribution; the
// template dispatch; a toJSON/fromJSON round trip (an offer's and the active
// mission's wording included). Then the Clear template
// (Clean, Relieve, Cull) against a generated world: identify finding a target
// that is already there, falling back to a setup plan and finding nothing where
// there is no room; setup's hex count and threat sum; goalMet once the area is
// emptied by restoring, by killing and by moving the enemies out. Then the Haul
// template (Deliver, Courier): identify picking another base within reach and
// nothing at levels 0 and 1, goalMet on the dropoff hex alone, and the timeout
// of a normal and a tight mission over routes of known cost. Then the lifecycle
// on the Missions class: a base's 'random' slots resolved to offers (each with
// an integer wording of its own, carried onto the accepted mission), the accept
// rules (not docked, already active, a level above the ship's, a withdrawn
// offer), a completed mission paying the table's rewards at its reward level,
// and an abandon and a timeout costing the reputation of the mission's real
// level, never past the floor, with the map left as it was.
// Run: node test/missions.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

// index.html's scripts in order, up to actions.js (for the game's own restore
// routine); missions/missions.js itself needs nothing after enemies.js.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const at = scripts.indexOf('missions/missions.js');
assert.ok(at > scripts.indexOf('enemies.js') && at < scripts.indexOf('index.js'),
    'missions/missions.js must be listed after enemies.js and before index.js');
assert.ok(scripts.indexOf('actions.js') > at);
const g = load(scripts.slice(0, scripts.indexOf('actions.js') + 1), ['say', 'sayVariant', 'WORDING_RANGE', 'missionRefusalText', 'Player', 'ALL_EQUIPMENT', 'OFFER_TURNS', 'EnemyManager', 'SkillAction', 'TERRAIN', 'ENEMY_TYPE',
    'CHAOS_SPAWN_POOL', 'SHATTER_RADIUS', 'UNSHATTERED_VERSION', 'UNDISTRESSED_VERSION', 'DISTRESSED_VERSION',
    'CLEAN_RADIUS', 'RELIEVE_RADIUS', 'CULL_RADIUS', 'CLEAN_CHAOS_SHARE', 'hexesInRange', 'hexDistance', 'hexKey',
    'missionTimeout', 'bfsHexes', 'MOVEMENT_COST', 'PLAYER_MP', 'hexNeighbors',
    'Missions', 'MISSION_CURVES', 'MISSION_DEFS', 'MISSION_TEMPLATES', 'missionTemplate',
    'offerLevels', 'offerAcceptable', 'windfallBoost', 'WINDFALL_BOOSTS', 'MISSION_LEVEL_MAX', 'REPUTATION_FLOOR',
    'SLOTS_BY_POI', 'SLOT_STATE', 'SLOT_RANDOM_CHANCE', 'RANDOM_TURNS', 'NONE_TURNS', 'GameWorld', 'POI', 'NUM_CREATURE_TIERS']);
const { Missions, MISSION_CURVES, MISSION_DEFS, MISSION_TEMPLATES, missionTemplate, offerLevels, offerAcceptable,
    windfallBoost, WINDFALL_BOOSTS, MISSION_LEVEL_MAX, REPUTATION_FLOOR, SLOTS_BY_POI, SLOT_STATE, SLOT_RANDOM_CHANCE,
    RANDOM_TURNS, NONE_TURNS, GameWorld, POI, NUM_CREATURE_TIERS, EnemyManager, SkillAction, TERRAIN, ENEMY_TYPE,
    CHAOS_SPAWN_POOL, SHATTER_RADIUS, UNSHATTERED_VERSION, UNDISTRESSED_VERSION, DISTRESSED_VERSION,
    CLEAN_RADIUS, RELIEVE_RADIUS, CULL_RADIUS, CLEAN_CHAOS_SHARE, hexesInRange, hexDistance, hexKey,
    missionTimeout, bfsHexes, MOVEMENT_COST, PLAYER_MP, hexNeighbors, Player, ALL_EQUIPMENT, OFFER_TURNS, say, sayVariant, WORDING_RANGE, missionRefusalText } = g;

// Arrays made inside the vm context have another realm's prototype; copy them
// before a strict deepEqual.
const plain = value => JSON.parse(JSON.stringify(value));

const world = new GameWorld();
world.generate();
const ctx = { world, turn: 1 };
const bases = world.pois.filter(p => p.type === POI.STARBASE || p.type === POI.OUTPOST);

// ---- New game: 3 slots per starbase, 2 per outpost, each a placeholder ----
const TURN_RANGE = { [SLOT_STATE.RANDOM]: RANDOM_TURNS, [SLOT_STATE.NONE]: NONE_TURNS, [SLOT_STATE.OFFER]: OFFER_TURNS };
function assertExpiryInRange(slot, turn, what) {
    const [min, max] = TURN_RANGE[slot.state];
    const left = slot.expiresTurn - turn;
    assert.ok(Number.isInteger(left) && left >= min && left <= max, what + ': a ' + slot.state + ' slot expires in ' + left + ' turns');
}
function assertFreshlyRolled(slot, turn, what) {
    assert.ok(slot.state === SLOT_STATE.RANDOM || slot.state === SLOT_STATE.NONE, what + ': state ' + slot.state);
    assertExpiryInRange(slot, turn, what);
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

// ---- Template dispatch: through the tables ----
for (const id of ['clean', 'relieve', 'cull']) {
    assert.equal(MISSION_DEFS[id].id, id);
    assert.equal(missionTemplate(id), MISSION_TEMPLATES.clear, id + ' is a clear mission');
}
assert.throws(() => missionTemplate('nosuch'), /unknown mission: nosuch/);
const probe = { identify() {}, setup() {}, goalMet() {} };
MISSION_DEFS.probe = { id: 'probe', template: 'probing' };
assert.throws(() => missionTemplate('probe'), /unknown mission template: probing/);
MISSION_TEMPLATES.probing = probe;
assert.equal(missionTemplate('probe'), probe);
delete MISSION_DEFS.probe;
delete MISSION_TEMPLATES.probing;

// ---- toJSON / fromJSON round trip (through JSON text, as a save does) ----
missions.addReputation(50);
missions.active = { missionId: 'clean', level: 2, rewardLevel: 4, wording: 613, xenotech: true, anchor: { q: 3, r: 4 }, anchorPoiId: bases[0].id,
    needsSetup: false, sourcePoiId: bases[0].id, timeoutTurn: 60 };
allSlots()[1].state = SLOT_STATE.OFFER;
allSlots()[1].offer = { missionId: 'relieve', level: 1, rewardLevel: 1, wording: 47, xenotech: false, anchor: { q: 1, r: 2 }, anchorPoiId: bases[0].id, needsSetup: true };
const saved = JSON.stringify(missions.toJSON());
const restored = Missions.fromJSON(JSON.parse(saved), ctx);
assert.ok(restored instanceof Missions);
assert.equal(restored.reputation, 50);
assert.equal(restored.reputationLevel(), missions.reputationLevel());
assert.deepEqual(restored.active, plain(missions.active));
assert.equal(restored.active.wording, 613, 'the active mission lost its wording in the save');
assert.equal(restored.slotsAt(bases[0])[1].offer.wording, 47, 'an offer lost its wording in the save');
assert.equal(restored.slots.size, missions.slots.size);
for (const poi of bases) assert.deepEqual(plain(restored.slotsAt(poi)), plain(missions.slotsAt(poi)), 'slots of poi ' + poi.id);
assert.equal(JSON.stringify(restored.toJSON()), saved, 'saving the loaded missions writes the same record');
// The restored instance works on: its slots still expire.
ctx.turn = Math.max(...[...restored.slots.values()].flat().map(s => s.expiresTurn));
restored.expireSlots();
for (const slot of [...restored.slots.values()].flat()) assert.ok(slot.expiresTurn > ctx.turn, 'a restored slot did not expire');

// ================================================================
// The Clear template: Clean, Relieve, Cull
// ================================================================
const clear = MISSION_TEMPLATES.clear;
const { clean, relieve, cull } = MISSION_DEFS;
assert.deepEqual([clean.params.radius, relieve.params.radius, cull.params.radius], [3, 3, 5]);
assert.deepEqual([CLEAN_RADIUS, RELIEVE_RADIUS, CULL_RADIUS], [3, 3, 5]);
assert.deepEqual(plain(clean.sources), [POI.STARBASE, POI.OUTPOST]);
assert.deepEqual(plain(relieve.sources), [POI.STARBASE, POI.OUTPOST]);
assert.deepEqual(plain(cull.sources), [POI.OUTPOST], 'Cull is offered by outposts only');
assert.deepEqual(plain(cull.params.anchors), [POI.OUTPOST], 'Cull is anchored on outposts only');

// A game with no enemy on the map, the ship docked at a starbase.
const em = new EnemyManager();
em.generateCreatureTypes();
// The starbase and the outpost with the most open space around them, so a
// top-level setup is not cut short by the Sector Edge.
const openSpace = poi => hexesInRange(poi.q, poi.r, CULL_RADIUS).filter(c => world.isPassable(world.getHex(c.q, c.r))).length;
const mostOpen = type => bases.filter(p => p.type === type).sort((a, b) => openSpace(b) - openSpace(a))[0];
const starbase = mostOpen(POI.STARBASE);
const outpost = mostOpen(POI.OUTPOST);
const player = { q: starbase.q, r: starbase.r };
const game = { world, em, player, turn: 1 };

const isShattered = hex => UNSHATTERED_VERSION[hex.terrain] !== undefined;
const isFauna = e => !em.getDef(e.type).chaosSpawned;
const tierOf = e => em.getDef(e.type).tier;
const attackSum = enemies => enemies.reduce((sum, e) => sum + em.getDef(e.type).attack, 0);
const around = (base, radius) => hexesInRange(base.q, base.r, radius).map(c => world.getHex(c.q, c.r)).filter(Boolean);
const enemiesNear = (base, radius) => em.enemies.filter(e => hexDistance(e.q, e.r, base.q, base.r) <= radius);
const freeNear = (base, radius) => around(base, radius).filter(h =>
    world.isPassable(h) && !em.enemyAt(h.q, h.r) && !(h.q === player.q && h.r === player.r));
// What a mission could change on the map: terrain, shatter counts, POIs, enemies.
const mapState = () => [...world.hexes.values()].map(h => h.terrain + ':' + h.shatteredCount).join(' ')
    + JSON.stringify([world.pois, em.enemies]);
const missionAt = (def, base, level) =>
    ({ missionId: def.id, level, rewardLevel: level, wording: 7, xenotech: false, anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup: true });
const assertFound = (found, base, needsSetup, what) =>
    assert.deepEqual(plain(found), { anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup }, what);
// identify, with the check that it changed nothing on the map.
function identify(def, poi, level) {
    const before = mapState();
    const found = missionTemplate(def.id).identify(game, def, poi, level);
    assert.equal(mapState(), before, def.id + ': identify changed the map');
    return found;
}
// Every hex's shatteredCount is the number of shattered hexes within
// SHATTER_RADIUS (0 on a base hex), a hex with a count is distressed if its
// terrain can be, and no base hex is shattered or distressed.
function assertShatterBookkeeping(what) {
    const baseKeys = new Set(bases.map(p => hexKey(p.q, p.r)));
    for (const hex of world.hexes.values()) {
        const isBase = baseKeys.has(hexKey(hex.q, hex.r));
        const near = isBase ? 0 : around(hex, SHATTER_RADIUS).filter(isShattered).length;
        assert.equal(hex.shatteredCount, near, what + ': shatteredCount at ' + hex.q + ',' + hex.r);
        assert.ok(!(isBase && (isShattered(hex) || UNDISTRESSED_VERSION[hex.terrain] !== undefined)), what + ': a base hex took damage');
        assert.ok(!(near > 0 && DISTRESSED_VERSION[hex.terrain] !== undefined), what + ': an undistressed hex beside a shatter');
        assert.ok(!(near === 0 && UNDISTRESSED_VERSION[hex.terrain] !== undefined), what + ': a distressed hex with no shatter near');
    }
}
// The game's own restore routine (Restore, Salvage), on these hexes.
const restore = hexes => SkillAction.prototype.restoreShatteredHexes.call({ ctx: game }, hexes);
// Runs fn with every hex around the base, but the one under the ship, turned to
// Sector Edge: nothing there can shatter and nothing can be spawned there. (A
// base's own hex is passable, so with the ship elsewhere it is room for a spawn.)
function walledOff(base, radius, fn) {
    const hexes = around(base, radius).filter(h => !(h.q === player.q && h.r === player.r));
    const was = hexes.map(h => ({ terrain: h.terrain, isEdge: h.isEdge }));
    hexes.forEach(h => Object.assign(h, { terrain: TERRAIN.EDGE, isEdge: true }));
    fn();
    hexes.forEach((h, i) => Object.assign(h, was[i]));
}

assert.equal(em.enemies.length, 0);
assertShatterBookkeeping('new world');
for (const base of bases) assert.equal(around(base, CULL_RADIUS).filter(isShattered).length, 0, 'a new world has a shattered hex by a base');
const LEVELS = Array.from({ length: MISSION_LEVEL_MAX + 1 }, (_, level) => level);
const TRIES = 40;   // identify draws at random among equal candidates

// ---- identify: nothing on the map, so a setup plan ----
// Levels 0 and 1 reach no further than the source itself.
for (const level of [0, 1]) {
    assertFound(identify(clean, starbase, level), starbase, true, 'clean plan at a starbase');
    assertFound(identify(relieve, starbase, level), starbase, true, 'relieve plan at a starbase');
    assertFound(identify(relieve, outpost, level), outpost, true, 'relieve plan at an outpost');
    assertFound(identify(cull, outpost, level), outpost, true, 'cull plan at an outpost');
}
// From level 9 the whole map is in reach: any base of an allowed type.
const plannedAt = { clean: new Set(), cull: new Set() };
for (let i = 0; i < TRIES * 5; i++) {
    for (const def of [clean, cull]) {
        const found = identify(def, outpost, 9);
        assert.equal(found.needsSetup, true);
        const base = bases.find(p => p.id === found.anchorPoiId);
        assert.ok(def.params.anchors.includes(base.type), def.id + ' anchored on a ' + base.type);
        assert.deepEqual(plain(found.anchor), { q: base.q, r: base.r });
        plannedAt[def.id].add(base.id);
    }
}
assert.ok(plannedAt.clean.size > 1 && plannedAt.cull.size > 1, 'a whole-map plan always lands on the same base');
// In between, only bases within reach(level) of the source.
for (let i = 0; i < TRIES; i++) {
    const found = identify(relieve, starbase, 2);
    assert.ok(hexDistance(found.anchor.q, found.anchor.r, starbase.q, starbase.r) <= MISSION_CURVES.reach(2), 'an anchor out of reach');
}

// ---- identify: a target already on the map is preferred ----
const peak0 = MISSION_CURVES.peakTier(0);
const faunaOfTier = tier => 'creature_' + tier;
assert.equal(em.getDef(faunaOfTier(peak0)).tier, peak0);
const spawnNear = (type, base, radius) => {
    const spot = freeNear(base, radius).find(h => hexDistance(h.q, h.r, base.q, base.r) === radius);
    const enemy = em.spawn(type, spot.q, spot.r, spot.q, spot.r);
    assert.ok(enemy, 'no enemy type ' + type);
    return enemy;
};
// Relieve: any enemy within its radius, and not one a hex further out.
const lurker = spawnNear(ENEMY_TYPE.DRUDGE, starbase, RELIEVE_RADIUS + 1);
assertFound(identify(relieve, starbase, 0), starbase, true, 'an enemy outside the radius is no target');
em.remove(lurker);
const raider = spawnNear(ENEMY_TYPE.DRUDGE, starbase, RELIEVE_RADIUS);
assertFound(identify(relieve, starbase, 0), starbase, false, 'relieve target at the source');
for (let i = 0; i < TRIES; i++) assertFound(identify(relieve, outpost, 9), starbase, false, 'relieve prefers the base with enemies');
assert.equal(clear.goalMet(game, missionAt(relieve, starbase, 0)), false);
// Cull: chaos and fauna below the peak tier are not its targets.
const chaosByOutpost = spawnNear(ENEMY_TYPE.DRUDGE, outpost, CULL_RADIUS);
const smallFry = spawnNear(faunaOfTier(peak0 - 1), outpost, CULL_RADIUS);
assertFound(identify(cull, outpost, 0), outpost, true, 'chaos and low fauna are no cull target');
const bigGame = spawnNear(faunaOfTier(peak0), outpost, CULL_RADIUS);
assertFound(identify(cull, outpost, 0), outpost, false, 'cull target at the source');
for (let i = 0; i < TRIES; i++) assert.equal(identify(cull, outpost, 9).needsSetup, true, 'tier ' + peak0 + ' is no target at level 9');
[raider, chaosByOutpost, smallFry, bigGame].forEach(e => em.remove(e));
// Clean: a shattered hex within its radius.
const crack = around(outpost, CLEAN_RADIUS).find(h => world.canShatter(h));
assert.equal(world.shatterHex(crack), true);
assertFound(identify(clean, outpost, 0), outpost, false, 'clean target at the source');
for (let i = 0; i < TRIES; i++) assertFound(identify(clean, starbase, 9), outpost, false, 'clean prefers the base with shattered hexes');
restore([crack]);
assertShatterBookkeeping('after one shatter and its restore');
assertFound(identify(clean, outpost, 0), outpost, true, 'restored: a plan again');

// ---- identify: nothing where setup has no room ----
walledOff(starbase, CLEAN_RADIUS, () => {
    assert.equal(identify(clean, starbase, 0), null, 'clean with nothing to shatter');
    assert.equal(identify(relieve, starbase, 0), null, 'relieve with no free hex');
    for (let i = 0; i < TRIES; i++) assert.notEqual(identify(clean, starbase, 9).anchorPoiId, starbase.id, 'a plan at a base with no room');
});
walledOff(outpost, CULL_RADIUS, () => assert.equal(identify(cull, outpost, 0), null, 'cull with no free hex'));
// A base hex cannot shatter, and the ship's own hex is not free.
assert.equal(world.canShatter(world.getHex(starbase.q, starbase.r)), false);
assert.equal(world.shatterHex(world.getHex(starbase.q, starbase.r)), false);
assert.ok(freeNear(starbase, 0).length === 0);
// Cull has no room either when every hex is taken, even by things it does not count.
for (const spot of freeNear(outpost, CULL_RADIUS)) em.spawn(ENEMY_TYPE.DRUDGE, spot.q, spot.r, spot.q, spot.r);
assert.equal(identify(cull, outpost, 0), null, 'cull with every hex taken by chaos');
em.enemies.length = 0;

// ---- setup, clean: cleanHexes(level) hexes shattered, chaos to half the threat budget ----
for (const level of LEVELS) {
    const mission = missionAt(clean, starbase, level);
    assert.equal(clear.goalMet(game, mission), true, 'nothing shattered yet');
    clear.setup(game, mission);
    const shattered = [...world.hexes.values()].filter(isShattered);
    assert.equal(shattered.length, MISSION_CURVES.cleanHexes(level), 'clean hexes at level ' + level);
    assert.ok(shattered.every(h => hexDistance(h.q, h.r, starbase.q, starbase.r) <= CLEAN_RADIUS), 'a hex shattered outside the radius');
    assertShatterBookkeeping('clean setup at level ' + level);
    const chaos = em.enemies;
    const target = MISSION_CURVES.threatBudget(level) * CLEAN_CHAOS_SHARE;
    assert.ok(chaos.length >= 1, 'clean spawned no chaos');
    assert.ok(chaos.every(e => CHAOS_SPAWN_POOL.includes(e.type)), 'clean spawned something outside CHAOS_SPAWN_POOL');
    assert.ok(chaos.every(e => hexDistance(e.q, e.r, starbase.q, starbase.r) <= CLEAN_RADIUS), 'chaos spawned outside the radius');
    assert.ok(attackSum(chaos) >= target, 'chaos threat ' + attackSum(chaos) + ' under ' + target + ' at level ' + level);
    assert.ok(attackSum(chaos.slice(0, -1)) < target, 'clean went on spawning past its budget');
    // The goal is the hexes alone: restoring them meets it with the chaos still there.
    assert.equal(clear.goalMet(game, mission), false);
    restore(shattered.slice(1));
    assert.equal(clear.goalMet(game, mission), false, 'one shattered hex left');
    restore(shattered.slice(0, 1));
    assert.equal(clear.goalMet(game, mission), true, 'clean: restored');
    assertShatterBookkeeping('after restoring at level ' + level);
    em.enemies.length = 0;
}

// ---- setup, relieve and cull: fauna until the summed attack reaches the threat budget ----
function assertFaunaSetup(def, base, level) {
    const mission = missionAt(def, base, level);
    const radius = def.params.radius;
    assert.equal(clear.goalMet(game, mission), true, def.id + ': nothing there yet');
    clear.setup(game, mission);
    const spawned = em.enemies.slice();
    const budget = MISSION_CURVES.threatBudget(level);
    const what = def.id + ' at level ' + level;
    assert.ok(spawned.length >= 1, what + ': nothing spawned');
    assert.ok(spawned.every(isFauna), what + ': spawned chaos');
    assert.ok(spawned.every(e => hexDistance(e.q, e.r, base.q, base.r) <= radius), what + ': spawned outside the radius');
    assert.ok(spawned.every(e => world.isPassable(world.getHex(e.q, e.r))), what + ': spawned on an impassable hex');
    assert.ok(!spawned.some(e => e.q === player.q && e.r === player.r), what + ': spawned under the ship');
    assert.equal(new Set(spawned.map(e => hexKey(e.q, e.r))).size, spawned.length, what + ': two on one hex');
    assert.ok(attackSum(spawned) >= budget, what + ': threat ' + attackSum(spawned) + ' under ' + budget);
    assert.ok(attackSum(spawned.slice(0, -1)) < budget, what + ': went on spawning past the budget');
    assert.equal(clear.goalMet(game, mission), false, what + ': goal met with the spawn standing');
    return { mission, spawned };
}
const tiersSpawned = { relieve: [], cull: [] };
const TIER_LEVEL = 4;   // peak tier 5, with room either side
for (const level of LEVELS) {
    for (const [def, base] of [[relieve, starbase], [cull, outpost]]) {
        // Emptied by killing, one at a time.
        const killed = assertFaunaSetup(def, base, level);
        for (const enemy of killed.spawned) {
            assert.equal(clear.goalMet(game, killed.mission), false, def.id + ': met with an enemy left');
            em.remove(enemy);
        }
        assert.equal(clear.goalMet(game, killed.mission), true, def.id + ': all killed');
        // Emptied by the enemies leaving: nobody is hurt.
        const lured = assertFaunaSetup(def, base, level);
        const outside = hexesInRange(base.q, base.r, def.params.radius + 1)
            .filter(h => hexDistance(h.q, h.r, base.q, base.r) === def.params.radius + 1);
        const homes = lured.spawned.map(e => ({ q: e.q, r: e.r }));
        lured.spawned.forEach((e, i) => Object.assign(e, outside[i % outside.length]));
        assert.equal(clear.goalMet(game, lured.mission), true, def.id + ': all lured out');
        // Live: one that comes back counts again.
        Object.assign(lured.spawned[0], homes[0]);
        assert.equal(clear.goalMet(game, lured.mission), false, def.id + ': one came back');
        if (level === TIER_LEVEL) tiersSpawned[def.id].push(...lured.spawned.map(tierOf));
        em.enemies.length = 0;
    }
}
// Cull spawns only tiers at or above the peak, and counts only those.
for (const level of LEVELS) {
    const { mission, spawned } = assertFaunaSetup(cull, outpost, level);
    const peak = MISSION_CURVES.peakTier(level);
    assert.ok(spawned.every(e => tierOf(e) >= peak), 'cull spawned below tier ' + peak);
    em.enemies.length = 0;
    spawnNear(faunaOfTier(peak - 1), outpost, 1);
    spawnNear(ENEMY_TYPE.BRUTE, outpost, 1);
    assert.equal(clear.goalMet(game, mission), true, 'cull counts fauna below the peak, or chaos');
    assert.equal(clear.goalMet(game, missionAt(relieve, outpost, level)), false, 'relieve counts every enemy');
    em.enemies.length = 0;
}
// Relieve spawns around the peak tier, both sides of it.
for (let i = 0; i < 60; i++) {
    tiersSpawned.relieve.push(...assertFaunaSetup(relieve, starbase, TIER_LEVEL).spawned.map(tierOf));
    em.enemies.length = 0;
}
const peakTier = MISSION_CURVES.peakTier(TIER_LEVEL);
const meanTier = tiersSpawned.relieve.reduce((a, b) => a + b, 0) / tiersSpawned.relieve.length;
assert.ok(Math.abs(meanTier - peakTier) < 1, 'relieve tiers centre on ' + meanTier.toFixed(2) + ', not ' + peakTier);
assert.ok(tiersSpawned.relieve.some(t => t < peakTier) && tiersSpawned.relieve.some(t => t > peakTier), 'relieve spawned one side of the peak only');
assert.ok(tiersSpawned.cull.every(t => t >= peakTier));

// ---- setup where room is short: it fills what there is and stops ----
walledOff(starbase, RELIEVE_RADIUS, () => {
    const gap = world.getHex(starbase.q + 1, starbase.r);
    Object.assign(gap, { terrain: TERRAIN.SPACE, isEdge: false });
    clear.setup(game, missionAt(relieve, starbase, MISSION_LEVEL_MAX));
    assert.equal(em.enemies.length, 1, 'one free hex, one enemy');
    assert.ok(em.enemyAt(gap.q, gap.r));
    em.enemies.length = 0;
    clear.setup(game, missionAt(clean, starbase, MISSION_LEVEL_MAX));
    assert.deepEqual([...world.hexes.values()].filter(isShattered), [gap], 'one hex that can shatter, one shattered');
    restore([gap]);
    em.enemies.length = 0;
});
assertShatterBookkeeping('at the end');

// ================================================================
// The Haul template: Deliver, Courier
// ================================================================
const haul = MISSION_TEMPLATES.haul;
const { deliver, courier } = MISSION_DEFS;
const hauls = [deliver, courier];
for (const def of hauls) {
    assert.equal(missionTemplate(def.id), haul);
    assert.deepEqual(plain(def.sources), [POI.STARBASE, POI.OUTPOST]);
}
assert.deepEqual(plain([deliver.timeout, deliver.creditsFactor, deliver.tagKey]), [{ travelFactor: 10, base: 50 }, 1, null], 'Deliver has the normal timeout, pay and no tag');
assert.deepEqual(plain([courier.timeout, courier.creditsFactor, courier.tagKey]), [{ travelFactor: 2, base: 5 }, 1.5, 'mission_card_tight'], 'Courier is the tight one');
for (const def of [clean, relieve, cull]) assert.deepEqual(plain([def.timeout, def.creditsFactor, def.tagKey]), plain([deliver.timeout, deliver.creditsFactor, deliver.tagKey]), def.id + ' is not tight');
assert.deepEqual(plain({ ...courier, id: deliver.id, nameKey: deliver.nameKey, briefKey: deliver.briefKey, timeout: deliver.timeout, creditsFactor: deliver.creditsFactor, tagKey: deliver.tagKey }), plain(deliver), 'Courier is Deliver but for its name, brief, timeout, credits factor and tag');

// ---- identify: another base within reach, never the source; nothing at levels 0 and 1 ----
const dropoffsFrom = (source, level) => bases.filter(base =>
    base.id !== source.id && hexDistance(base.q, base.r, source.q, source.r) <= MISSION_CURVES.reach(level));
let offeredAtLevel2 = 0;
let outOfReach = 0;   // draws where some other base lay beyond reach, so the limit was put to the test
for (const def of hauls) {
    for (const source of bases) {
        for (const level of [0, 1]) assert.equal(identify(def, source, level), null, def.id + ' offered at level ' + level);
        for (const level of LEVELS.slice(2)) {
            const dropoffs = dropoffsFrom(source, level);
            if (dropoffs.length === 0) {
                assert.equal(identify(def, source, level), null, def.id + ' with no base in reach');
                continue;
            }
            if (level === 2) offeredAtLevel2++;
            if (dropoffs.length < bases.length - 1) outOfReach++;
            for (let i = 0; i < 5; i++) {
                const found = identify(def, source, level);
                const base = dropoffs.find(p => p.id === found.anchorPoiId);
                assert.ok(base, def.id + ' at level ' + level + ': the dropoff is the source, out of reach or no base');
                assertFound(found, base, false, def.id + ' dropoff');
            }
        }
    }
}
assert.ok(offeredAtLevel2 > 0, 'no base of the generated world offers a haul at level 2');
assert.ok(outOfReach > 0, 'every base is in reach of every other: the reach limit went unchecked');
// Any base in reach may be drawn, not always the same one.
const dropoffsDrawn = new Set();
for (let i = 0; i < TRIES * 5; i++) dropoffsDrawn.add(identify(deliver, starbase, 9).anchorPoiId);
assert.ok(bases.length > 2, 'the generated world has too few bases to tell a random dropoff');
assert.ok(dropoffsDrawn.size > 1 && !dropoffsDrawn.has(starbase.id), 'a whole-map haul always lands on the same base');

// ---- setup does nothing; goalMet only with the ship on the anchor hex ----
for (const def of hauls) {
    const mission = { ...missionAt(def, outpost, 2), needsSetup: false };
    const before = mapState();
    haul.setup(game, mission);
    assert.equal(mapState(), before, def.id + ': setup changed the map');
    Object.assign(player, { q: starbase.q, r: starbase.r });
    assert.equal(haul.goalMet(game, mission), false, def.id + ': met at the source');
    for (const beside of hexNeighbors(outpost.q, outpost.r)) {
        Object.assign(player, { q: beside.q, r: beside.r });
        assert.equal(haul.goalMet(game, mission), false, def.id + ': met a hex short of the dropoff');
    }
    Object.assign(player, { q: outpost.q, r: outpost.r });
    assert.equal(haul.goalMet(game, mission), true, def.id + ': not met on the dropoff');
    Object.assign(player, { q: starbase.q, r: starbase.r });
    assert.equal(haul.goalMet(game, mission), false, def.id + ': still met after leaving');
}

// ---- timeout: 10 x travel + 50, or tight 2 x travel + 5; travel = ceil(path cost / PLAYER_MP) ----
assert.equal(PLAYER_MP, 4);
// The path cost index.js gives missionCtx, with the terrain's own movement costs.
const routes = { ...game, pathCost: (from, to) => bfsHexes(from, world.hexes, hex => MOVEMENT_COST[hex.terrain], Infinity).get(hexKey(to.q, to.r)) };
// A known route: a straight lane of open space out of the starbase. No step
// costs under 1, so the hex n steps along it is exactly n away.
const LANE = 9;
const laneOut = hexNeighbors(0, 0)
    .map(dir => Array.from({ length: LANE }, (_, i) => world.getHex(starbase.q + dir.q * (i + 1), starbase.r + dir.r * (i + 1))))
    .find(hexes => hexes.every(Boolean));
assert.ok(laneOut, 'no straight line of ' + LANE + ' hexes out of the starbase');
const laneWas = laneOut.map(h => ({ terrain: h.terrain, isEdge: h.isEdge }));
laneOut.forEach(h => Object.assign(h, { terrain: TERRAIN.SPACE, isEdge: false }));
const haulTo = (def, anchor) => ({ ...missionAt(def, starbase, 2), anchor: { q: anchor.q, r: anchor.r } });
// [path cost, travel, normal timeout, tight timeout]
const TIMEOUTS = [[0, 0, 50, 5], [1, 1, 60, 7], [4, 1, 60, 7], [5, 2, 70, 9], [8, 2, 70, 9], [9, 3, 80, 11]];
for (const [cost, travel, normal, tight] of TIMEOUTS) {
    const anchor = cost === 0 ? starbase : laneOut[cost - 1];
    assert.equal(routes.pathCost(starbase, anchor), cost, 'the lane is not the known route');
    assert.equal(Math.ceil(cost / PLAYER_MP), travel);
    assert.equal(missionTimeout(routes, haulTo(deliver, anchor), starbase), normal, 'deliver timeout over a path of ' + cost);
    assert.equal(missionTimeout(routes, haulTo(courier, anchor), starbase), tight, 'courier timeout over a path of ' + cost);
    // Every mission has a timeout, the normal one unless it is tight.
    for (const def of [clean, relieve, cull]) assert.equal(missionTimeout(routes, haulTo(def, anchor), starbase), normal, def.id + ' timeout');
}
// Costlier terrain on the route lengthens it: the detour or the crossing, whichever is cheaper.
laneOut[0].terrain = TERRAIN.NEBULA;
assert.equal(MOVEMENT_COST[TERRAIN.NEBULA], 2);
assert.equal(routes.pathCost(starbase, laneOut[0]), 2);
assert.equal(missionTimeout(routes, haulTo(courier, laneOut[0]), starbase), 7);
// An anchor no route reaches is an error, not a number.
walledOff(outpost, 1, () => assert.throws(() => missionTimeout(routes, haulTo(deliver, outpost), starbase), /no route/));
laneOut.forEach((h, i) => Object.assign(h, laneWas[i]));

// ================================================================
// The lifecycle: offers, accept, complete, abandon, timeout
// ================================================================
assert.equal(em.enemies.length, 0);
const ship = new Player(starbase.q, starbase.r);
const logged = [];
const life = { world, em, player: ship, victory: { creditsCollected: 0 }, turn: 100,
    pathCost: routes.pathCost, logCombat: msg => logged.push(msg) };
const dock = base => Object.assign(ship, { q: base.q, r: base.r });
const baseById = id => bases.find(p => p.id === id);
const offerKey = offer => offer.missionId + '@' + offer.anchorPoiId;
// A Missions with every slot empty, so each test puts in the offers it means to.
function freshMissions() {
    const fresh = new Missions(life);
    fresh.dealSlots();
    for (const slot of [...fresh.slots.values()].flat()) Object.assign(slot, { state: SLOT_STATE.NONE, expiresTurn: life.turn + 1000 });
    return fresh;
}
// Puts a hand-made offer in a slot of the base and returns the slot.
function standingOffer(m, base, slotIndex, def, anchorBase, level, rewardLevel, needsSetup) {
    const slot = m.slotsAt(base)[slotIndex];
    return Object.assign(slot, { state: SLOT_STATE.OFFER, expiresTurn: life.turn + 50,
        offer: { ...missionAt(def, anchorBase, level), rewardLevel, needsSetup } });
}
const makeRandom = slots => slots.forEach(slot => { slot.state = SLOT_STATE.RANDOM; delete slot.offer; });

// Every mission has a name in the text table.
for (const def of Object.values(MISSION_DEFS)) assert.ok(say(def.nameKey, {}), def.id + ' has no name');
// A def's tag key is not a literal say() key test/text.js can find: say() throws on a missing one.
for (const def of Object.values(MISSION_DEFS).filter(d => d.tagKey !== null)) assert.equal(say(def.tagKey, {}), 'tight', def.id + ' tag');

// ---- Resolving a base's slots ----
// A new ship (reputation level 0) is offered levels 0 and 1, which reach no
// further than the base itself: each mission the base may offer, once.
const OFFERED_AT_START = { [POI.STARBASE]: ['clean', 'relieve'], [POI.OUTPOST]: ['clean', 'cull', 'relieve'] };
for (const base of [starbase, outpost]) {
    const m = freshMissions();
    dock(base);
    const slots = m.slotsAt(base);
    const drawn = new Set();
    const briefs = new Map();       // mission, level and anchor -> the briefs its offers read as
    for (let i = 0; i < TRIES; i++) {
        makeRandom(slots);
        const before = mapState();
        const offers = m.offersAt(base);
        assert.equal(mapState(), before, 'working out offers changed the map');
        assert.equal(m.active, null);
        assert.ok(slots.every(s => s.state !== SLOT_STATE.RANDOM), 'a random slot was left unresolved');
        assert.deepEqual(offers, slots.filter(s => s.state === SLOT_STATE.OFFER));
        const possible = OFFERED_AT_START[base.type];
        assert.equal(offers.length, Math.min(slots.length, possible.length), base.type + ' offer count');
        assert.equal(new Set(offers.map(s => offerKey(s.offer))).size, offers.length, 'two offers share a mission and an anchor');
        for (const slot of slots) {
            assertExpiryInRange(slot, life.turn, 'resolved');
            assert.equal('offer' in slot, slot.state === SLOT_STATE.OFFER, 'only an offer slot holds an offer');
        }
        for (const { offer } of offers) {
            assert.ok(possible.includes(offer.missionId), base.type + ' offered ' + offer.missionId);
            assert.ok(offer.level === 0 || offer.level === 1, 'level ' + offer.level + ' offered at reputation level 0');
            assert.ok(offer.rewardLevel >= offer.level && offer.rewardLevel <= offer.level + 5, 'reward level ' + offer.rewardLevel);
            assert.ok(Number.isInteger(offer.wording) && offer.wording >= 0 && offer.wording < WORDING_RANGE, 'wording ' + offer.wording);
            assert.equal(typeof offer.xenotech, 'boolean', 'xenotech ' + offer.xenotech);
            assert.deepEqual(plain(offer), { missionId: offer.missionId, level: offer.level, rewardLevel: offer.rewardLevel, wording: offer.wording, xenotech: offer.xenotech,
                anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup: true });
            drawn.add(offer.missionId);
            const same = offerKey(offer) + ':' + offer.level;
            const brief = sayVariant(MISSION_DEFS[offer.missionId].briefKey, offer.wording, { anchor: 'this base' });
            briefs.set(same, [...(briefs.get(same) || []), brief]);
        }
        // A slot in state offer keeps its offer when the offers are asked for again.
        const kept = JSON.stringify(slots);
        m.offersAt(base);
        assert.equal(JSON.stringify(slots), kept, 'asking again changed a standing offer');
    }
    assert.deepEqual([...drawn].sort(), OFFERED_AT_START[base.type], 'missions drawn at a ' + base.type);
    // Offers of one mission, level and anchor do not all read the same.
    const repeated = [...briefs].filter(([, read]) => read.length >= 10);
    assert.ok(repeated.length > 0, 'no mission was offered often enough to compare wordings');
    for (const [same, read] of repeated) assert.ok(new Set(read).size > 1, read.length + ' offers of ' + same + ' all read the same');
    // Slots that are not random are left alone; other bases' slots too.
    const elsewhere = bases.find(p => p !== base);
    makeRandom(m.slotsAt(elsewhere));
    slots.forEach(slot => { slot.state = SLOT_STATE.NONE; delete slot.offer; });
    assert.equal(m.offersAt(base).length, 0, 'a none slot produced an offer');
    assert.ok(m.slotsAt(elsewhere).every(s => s.state === SLOT_STATE.RANDOM), 'another base had its slots resolved');
    assert.throws(() => m.offersAt(elsewhere), /docked/);
}
// Further up, the level is drawn from the three on offer, hauls appear, anchors
// spread to other bases and a windfall lifts some reward levels.
{
    const m = freshMissions();
    m.reputation = MISSION_CURVES.REPUTATION_FOR_LEVEL(5);
    dock(starbase);
    const seen = { levels: new Set(), missions: new Set(), anchors: new Set(), boosts: new Set() };
    const xeno = { count: 0, expected: 0, variance: 0 };   // offers with an item, against each offer's own chance
    for (let i = 0; i < TRIES * 5; i++) {
        makeRandom(m.slotsAt(starbase));
        const offers = m.offersAt(starbase).map(s => s.offer);
        assert.equal(new Set(offers.map(offerKey)).size, offers.length, 'two offers share a mission and an anchor');
        for (const offer of offers) {
            const anchorBase = baseById(offer.anchorPoiId);
            assert.ok(hexDistance(anchorBase.q, anchorBase.r, starbase.q, starbase.r) <= MISSION_CURVES.reach(offer.level), 'an anchor out of reach');
            assert.ok(MISSION_DEFS[offer.missionId].sources.includes(POI.STARBASE), 'a starbase offered ' + offer.missionId);
            seen.levels.add(offer.level);
            seen.missions.add(offer.missionId);
            seen.anchors.add(offer.anchorPoiId);
            seen.boosts.add(offer.rewardLevel - offer.level);
            const chance = Math.min(1, MISSION_CURVES.rewardXenotechChance(offer.rewardLevel));
            xeno.count += offer.xenotech ? 1 : 0;
            xeno.expected += chance;
            xeno.variance += chance * (1 - chance);
        }
    }
    assert.deepEqual([...seen.levels].sort(), [4, 5, 6], 'levels offered at reputation level 5');
    assert.deepEqual([...seen.missions].sort(), ['clean', 'courier', 'deliver', 'relieve'], 'missions a starbase offers');
    assert.ok(seen.anchors.size > 1, 'every offer is anchored on the same base');
    assert.ok(seen.boosts.has(0) && seen.boosts.size > 1, 'no windfall in ' + TRIES * 15 + ' offers');
    // The xenotech item is rolled with the offer, at its reward level's chance.
    assert.ok(xeno.count > 0 && Math.abs(xeno.count - xeno.expected) < 6 * Math.sqrt(xeno.variance), xeno.count + ' offers carry an item against ' + xeno.expected + ' expected');
    assert.equal(em.enemies.length, 0);
}

// ---- Accept: the rules ----
{
    const m = freshMissions();
    dock(starbase);
    const slot = standingOffer(m, starbase, 0, clean, starbase, 0, 0, true);
    const locked = standingOffer(m, starbase, 1, relieve, starbase, 1, 1, true);
    const refused = (s, why, what) => {
        const before = mapState() + JSON.stringify(m.toJSON());
        assert.deepEqual(plain(m.accept(starbase, s)), { accepted: false, why }, what);
        assert.ok(missionRefusalText(why, s.offer), what + ': the reason is a text key');
        assert.equal(mapState() + JSON.stringify(m.toJSON()), before, what + ': a refused accept changed something');
    };
    // Not docked at the source.
    dock(hexNeighbors(starbase.q, starbase.r)[0]);
    refused(slot, 'why_mission_not_docked', 'not docked');
    dock(outpost);
    refused(slot, 'why_mission_not_docked', 'docked at another base');
    dock(starbase);
    // A mission is already active.
    m.active = { ...missionAt(deliver, outpost, 2), sourcePoiId: starbase.id, timeoutTurn: 100000 };
    refused(slot, 'why_mission_active', 'already active');
    m.active = null;
    // A level above the ship's: locked until reputation rises.
    refused(locked, 'why_mission_locked', 'level 1 at reputation level 0');
    m.reputation = MISSION_CURVES.REPUTATION_FOR_LEVEL(1) - 1;
    refused(locked, 'why_mission_locked', 'a point short of level 1');
    assert.throws(() => m.accept(outpost, slot), /not one of base/);
    assert.throws(() => m.accept(starbase, m.slotsAt(starbase)[2]), /state none/);
    assert.equal(logged.length, 0, 'a refused accept logged something');

    // Accepted: setup runs, the mission is active with its timeout, the slot is rolled.
    const offer = { ...slot.offer };
    const accepted = m.accept(starbase, slot);
    assert.equal(accepted.accepted, true);
    assert.equal(m.active, accepted.mission);
    assert.equal(m.active.wording, offer.wording, 'the accepted mission lost the offer\'s wording');
    assert.deepEqual(plain(m.active), plain({ ...offer, sourcePoiId: starbase.id, timeoutTurn: life.turn + 50 }));
    assert.equal(around(starbase, CLEAN_RADIUS).filter(isShattered).length, MISSION_CURVES.cleanHexes(0), 'clean setup on accept');
    assert.ok(em.enemies.length >= 1, 'clean setup left no chaos');
    assertFreshlyRolled(slot, life.turn, 'an accepted slot');
    assert.equal(logged.length, 1);
    assert.match(logged[0], /^Mission accepted: Clean, level 0\. 50 turns\.$/);
    // With the reputation, the locked offer opens.
    m.active = null;
    m.reputation = MISSION_CURVES.REPUTATION_FOR_LEVEL(1);
    // The target is identified again: enemies are there now, so relieve needs no setup.
    const enemiesBefore = em.enemies.length;
    const relieved = m.accept(starbase, locked).mission;
    assert.equal(relieved.needsSetup, false, 'accept kept a setup plan with the target already there');
    assert.equal(em.enemies.length, enemiesBefore, 'setup ran with the target already there');
    assert.equal(relieved.level, 1);
    // The other way: the offer found a target that has since gone, so accept sets one up.
    m.active = null;
    em.enemies.length = 0;
    const gone = standingOffer(m, starbase, 0, relieve, starbase, 0, 0, false);
    const setUp = m.accept(starbase, gone).mission;
    assert.equal(setUp.needsSetup, true);
    assert.ok(attackSum(em.enemies) >= MISSION_CURVES.threatBudget(0), 'accept did not set the gone target up again');
    // A haul's timeout is from the source to the dropoff.
    m.active = null;
    m.reputation = MISSION_CURVES.REPUTATION_FOR_LEVEL(9);
    for (const [def, expected] of [[deliver, 10 * Math.ceil(life.pathCost(starbase, outpost) / PLAYER_MP) + 50],
        [courier, 2 * Math.ceil(life.pathCost(starbase, outpost) / PLAYER_MP) + 5]]) {
        const hauled = m.accept(starbase, standingOffer(m, starbase, 0, def, outpost, 9, 9, false)).mission;
        assert.equal(hauled.timeoutTurn - life.turn, expected, def.id + ' timeout on accept');
        assert.equal(hauled.sourcePoiId, starbase.id);
        m.active = null;
    }

    // Withdrawn: the target is gone and setup has no room. The slot is rolled, nothing else changes.
    restore(around(starbase, CLEAN_RADIUS).filter(isShattered));
    em.enemies.length = 0;
    m.reputation = 0;
    for (const [def, needsSetup] of [[relieve, false], [clean, false], [relieve, true]]) {
        const withdrawn = standingOffer(m, starbase, 0, def, starbase, 0, 0, needsSetup);
        logged.length = 0;
        walledOff(starbase, CLEAN_RADIUS, () => {
            const before = mapState();
            assert.deepEqual(plain(m.accept(starbase, withdrawn)), { accepted: false, why: 'why_mission_withdrawn' });
            assert.deepEqual(logged, [say('why_mission_withdrawn', {})], 'a withdrawn offer says so');
            assert.equal(mapState(), before, 'a withdrawn offer changed the map');
        });
        assert.equal(m.active, null);
        assertFreshlyRolled(withdrawn, life.turn, 'a withdrawn slot');
    }
    assert.equal(m.reputation, 0, 'a withdrawn offer cost reputation');
    assertShatterBookkeeping('after the accept rules');
}

// ---- Complete: the table's rewards at the mission's reward level ----
const TIGHT_CREDITS = 1.5;
{
    const m = freshMissions();
    dock(starbase);
    const paid = fn => {
        const before = { credits: ship.credits, sp: ship.sp, reputation: m.reputation, collected: life.victory.creditsCollected, items: ship.inventory.length };
        const reward = fn();
        return { reward, credits: ship.credits - before.credits, sp: ship.sp - before.sp, reputation: m.reputation - before.reputation,
            collected: life.victory.creditsCollected - before.collected, items: ship.inventory.length - before.items };
    };
    const activeHaul = (def, level, rewardLevel, xenotech = false) => {
        m.active = { ...missionAt(def, outpost, level), rewardLevel, xenotech, needsSetup: false, sourcePoiId: starbase.id, timeoutTurn: life.turn + 1000 };
        return m.active;
    };
    // Every row of the table, a real level of 2 throughout: the reward level alone sets the pay.
    for (const [rewardLevel, , , , , , credits, reputation, sp] of CURVE_TABLE) {
        for (const [def, factor] of [[deliver, 1], [courier, TIGHT_CREDITS]]) {
            const mission = activeHaul(def, 2, rewardLevel);
            dock(starbase);
            const unmet = paid(() => m.checkMission());
            assert.deepEqual([unmet.reward, unmet.credits, unmet.sp, unmet.reputation, m.active], [null, 0, 0, 0, mission], 'paid with the goal unmet');
            dock(outpost);   // paid where the goal is met: no trip back
            logged.length = 0;
            const got = paid(() => m.checkMission());
            const what = def.id + ' at reward level ' + rewardLevel;
            assert.equal(got.credits, Math.round(credits * factor), what + ': credits');
            assert.equal(got.collected, got.credits, what + ': credits collected');
            assert.equal(got.reputation, reputation, what + ': reputation');
            assert.equal(got.sp, sp, what + ': skill points');
            assert.equal(m.active, null, what + ': still active');
            assert.equal(got.reward.mission, mission);
            assert.deepEqual([got.reward.credits, got.reward.reputation, got.reward.sp], [got.credits, got.reputation, got.sp]);
            assert.equal(got.items, got.reward.item ? 1 : 0, what + ': inventory');
            assert.match(logged[0], new RegExp('^Mission complete: ' + (def === deliver ? 'Deliver' : 'Courier') + '\\. \\+' + got.credits + 'cr, \\+' + reputation + ' reputation, \\+' + sp + ' SP\\.$'));
            assert.equal(logged.length, got.reward.item ? 2 : 1);
            assert.equal(m.checkMission(), null, 'a completed mission paid twice');
        }
    }
    // A windfall may carry the reward level past the top: the curves go on.
    activeHaul(deliver, MISSION_LEVEL_MAX, MISSION_LEVEL_MAX + 5);
    const windfall = paid(() => m.checkMission());
    assert.deepEqual([windfall.credits, windfall.reputation, windfall.sp], [640, 256, 4]);
    // The xenotech item: one, straight into the inventory, exactly when the mission carries one.
    activeHaul(deliver, 0, 0, true);
    const sure = paid(() => m.checkMission());
    assert.equal(sure.items, 1);
    assert.equal(ship.inventory.at(-1), sure.reward.item.id);
    assert.equal(ALL_EQUIPMENT[sure.reward.item.id].xenotech, true);
    ship.inventory.length = 0;
    activeHaul(deliver, 0, 30);   // however high the reward level, no item without the offer's roll
    const none = paid(() => m.checkMission());
    assert.deepEqual([none.items, none.reward.item], [0, null]);

    // A clear mission through accept: paid on the action that empties the area.
    m.reputation = 0;
    dock(starbase);
    const cleanSlot = standingOffer(m, starbase, 0, clean, starbase, 0, 3, true);
    m.accept(starbase, cleanSlot);
    assert.equal(m.checkMission(), null, 'clean paid with the hexes still shattered');
    restore(around(starbase, CLEAN_RADIUS).filter(isShattered));
    const cleaned = paid(() => m.checkMission());
    assert.deepEqual([cleaned.credits, cleaned.reputation, cleaned.sp], [80, 16, 2], 'a level 0 clean with a +3 windfall pays as level 3');
    assert.equal(m.active, null);
    em.enemies.length = 0;
}

// ---- Abandon and timeout: the reputation of the real level, the map as it was ----
{
    const m = freshMissions();
    dock(starbase);
    m.reputation = 10;
    // Accepts a level 1 relieve with a +3 windfall at the starbase: enemies on the map.
    const acceptRelieve = () => {
        const { mission } = m.accept(starbase, standingOffer(m, starbase, 0, relieve, starbase, 1, 4, true));
        assert.ok(em.enemies.length > 0);
        return mission;
    };
    const paidNothing = fn => {
        const before = JSON.stringify([ship.credits, ship.sp, ship.inventory, life.victory.creditsCollected, [...m.slots]]);
        const map = mapState();
        const result = fn();
        assert.equal(mapState(), map, 'the map changed');
        assert.equal(JSON.stringify([ship.credits, ship.sp, ship.inventory, life.victory.creditsCollected, [...m.slots]]), before, 'something was paid or a slot changed');
        return result;
    };
    // Abandon.
    assert.throws(() => m.abandon(), /no active mission/);
    const abandoned = acceptRelieve();
    logged.length = 0;
    const gaveUp = paidNothing(() => m.abandon());
    assert.equal(gaveUp.mission, abandoned);
    assert.equal(gaveUp.reputationLost, 4);
    assert.equal(m.reputation, 6, 'abandon costs the reward reputation of level 1, not of reward level 4');
    assert.equal(m.active, null);
    assert.deepEqual(logged, ['Mission abandoned: Relieve. -4 reputation.']);
    em.enemies.length = 0;
    // Timeout: on the turn timeoutTurn comes, not before.
    const lapsing = acceptRelieve();
    const startTurn = life.turn;
    assert.equal(lapsing.timeoutTurn, startTurn + 50);
    logged.length = 0;
    for (life.turn = startTurn + 1; life.turn < lapsing.timeoutTurn; life.turn++) {
        assert.equal(paidNothing(() => m.checkTimeout()), null, 'lapsed early');
        assert.equal(m.active, lapsing);
    }
    const lapsed = paidNothing(() => m.checkTimeout());
    assert.equal(lapsed.mission, lapsing);
    assert.equal(lapsed.reputationLost, 4);
    assert.equal(m.reputation, 2);
    assert.equal(m.active, null);
    assert.deepEqual(logged, ['Mission lapsed: Relieve. -4 reputation.']);
    assert.equal(m.checkTimeout(), null, 'a lapsed mission lapsed again');
    // On turn advance the goal is checked first: a mission met on its last turn is paid.
    m.reputation = 10;
    const justInTime = acceptRelieve();
    life.turn = justInTime.timeoutTurn;
    em.enemies.length = 0;
    assert.ok(m.checkMission(), 'met on the last turn');
    assert.equal(m.checkTimeout(), null);
    assert.equal(m.reputation, 10 + 25);

    // The floor: reputation never passes below -1, by abandon or by timeout.
    acceptRelieve();
    m.reputation = 2;
    assert.equal(m.abandon().reputationLost, 3, 'the loss reported is the loss taken');
    assert.equal(m.reputation, REPUTATION_FLOOR);
    assert.equal(m.reputationLevel(), -1);
    em.enemies.length = 0;
    for (const end of [() => m.abandon(), () => { life.turn = m.active.timeoutTurn; return m.checkTimeout(); }]) {
        m.active = { ...missionAt(relieve, starbase, MISSION_LEVEL_MAX), sourcePoiId: starbase.id, timeoutTurn: life.turn + 5 };
        assert.equal(end().reputationLost, 0);
        assert.equal(m.reputation, -1, 'reputation passed below the floor');
        assert.equal(m.active, null);
    }
    // In disgrace the ship still takes level 0 work, and completing it lifts it out.
    const wayBack = m.accept(starbase, standingOffer(m, starbase, 0, relieve, starbase, 0, 0, true));
    assert.equal(wayBack.accepted, true);
    em.enemies.length = 0;
    m.checkMission();
    assert.equal(m.reputation, 0);
    assert.equal(m.reputationLevel(), 0);
}
assertShatterBookkeeping('after the lifecycle');

console.log('missions ok: ' + bases.length + ' bases, ' + allSlots().length + ' slots; clean, relieve and cull identified, set up and cleared at levels 0-' + MISSION_LEVEL_MAX
    + '; deliver and courier identified (' + offeredAtLevel2 / hauls.length + ' bases offer one at level 2), delivered and timed'
    + '; offers resolved, accepted, completed, abandoned and lapsed');
