// test/stealth.js — the threat shroud (stealth armor and devices) against enemy
// aggro range, run through the AI classes in enemy_ai.js with a stub ctx: a
// tier-6 shroud brings a detect-range-6 enemy to aggro 0, and such an enemy
// neither moves on nor fires at an adjacent ship; armor and device shrouds do
// not stack (the larger applies); star glare adds on top, down to 0; a Phase
// Wraith still finds the ship through the deepest shroud; and a ship that opened
// fire this turn is plain to every enemy within ALERT_RADIUS. The shroud and the
// glare hide only the ship: a monster still heads for a settlement, and a warden
// back to its derelict, from its unreduced hunt radius. Run: node test/stealth.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { Player, ALL_EQUIPMENT, EQUIP_SLOT, ENEMY_DEFS, ENEMY_TYPE, THREAT_SHROUD_EFFECTS, ARMOR_EFFECTS, PASSIVE_EFFECTS,
    STAR_STEALTH, ALERT_RADIUS, CREATURE_DETECT_MAX, SETTLEMENT_HUNT_FACTOR, POI, aiFor, itemSpecialText, rollXenotechItem } = load(
    scripts.slice(0, scripts.indexOf('enemy_ai.js') + 1),
    ['Player', 'ALL_EQUIPMENT', 'EQUIP_SLOT', 'ENEMY_DEFS', 'ENEMY_TYPE', 'THREAT_SHROUD_EFFECTS', 'ARMOR_EFFECTS', 'PASSIVE_EFFECTS',
        'STAR_STEALTH', 'ALERT_RADIUS', 'CREATURE_DETECT_MAX', 'SETTLEMENT_HUNT_FACTOR', 'POI', 'aiFor', 'itemSpecialText', 'rollXenotechItem']);

// Array.from: arrays made inside the vm context have another realm's prototype.
const TIERS = Array.from(THREAT_SHROUD_EFFECTS, e => e.shroudReduction);
const DEEPEST = Math.max(...TIERS);
assert.deepEqual(TIERS, [4, 5, 6], 'shroud tiers');
const values = Array.from(THREAT_SHROUD_EFFECTS, e => e.value);
assert.deepEqual(values, [...values].sort((a, b) => a - b), 'value rises with the tier');
assert.equal(new Set(values).size, values.length, 'value rises with the tier');
for (const pool of [ARMOR_EFFECTS, PASSIVE_EFFECTS]) {
    assert.deepEqual(Array.from(pool.filter(e => e.special === 'threat_shroud'), e => e.shroudReduction), TIERS, 'every tier in both pools');
}

// A player wearing a shroud of the given reduction in each named slot.
function shrouded(bySlot) {
    const player = new Player(0, 0);
    for (const [slot, shroudReduction] of Object.entries(bySlot)) {
        const id = 'test_shroud_' + slot;
        ALL_EQUIPMENT[id] = { id, name: id, slot, special: 'threat_shroud', shroudReduction };
        player.equipment[slot] = id;
    }
    return player;
}

// A stub ctx around one enemy. `out.hits` collects damage dealt to the player,
// `out.headedFor` the hex a fauna-style step was aimed at.
function stubCtx(player, enemy, def, flags) {
    const out = { hits: [] };
    const em = {
        enemies: [enemy],
        getDef: () => def,
        moveEnemyToward: () => { out.moved = true; },
        moveEnemyAway: () => { out.moved = true; },
        moveFaunaToward: (e, q, r) => { out.moved = true; out.headedFor = { q, r }; },
        getNextStepToward: () => null,
        wanderEnemy: () => {},
        wanderFauna: () => {},
    };
    out.ctx = {
        player, em,
        world: { visible: new Set(), getHex: () => null, hasLOS: () => true, pois: [] },
        combatAlerted: () => flags.alerted,
        playerInStar: () => flags.inStar,
        onScreen: () => false,
        enemyEffectiveMaxHp: e => e.hp,
        enemyOnCorruptedTerrain: () => false,
        enemyPointblankAttack: () => 1,
        enemyLongrangeAttack: () => 1,
        dealDamageToPlayer: dmg => out.hits.push(dmg),
        animDelay: async () => {},
        render: () => {},
    };
    return out;
}

const QUIET = { alerted: false, inStar: false };
function aggroOf(player, type, dist, flags) {
    const def = ENEMY_DEFS[type];
    const enemy = { q: dist, r: 0, hp: def.hp, type };
    const ai = aiFor(def.behavior);
    const { ctx } = stubCtx(player, enemy, def, flags);
    return ai.starModifiedAggro(enemy, def, ai.baseAggro(enemy, def, ctx), ctx);
}

(async () => {
    // (a) A tier-6 shroud brings a detect-range-6 enemy's aggro range to 0.
    const guardian = ENEMY_DEFS[ENEMY_TYPE.RIFT_GUARDIAN];
    assert.equal(guardian.detectRange, 6);
    assert.equal(aggroOf(new Player(0, 0), ENEMY_TYPE.RIFT_GUARDIAN, 1, QUIET), 6, 'no shroud');
    assert.equal(aggroOf(shrouded({ device: 6 }), ENEMY_TYPE.RIFT_GUARDIAN, 1, QUIET), 0, 'tier 6 on a device');
    assert.equal(aggroOf(shrouded({ armor: 6 }), ENEMY_TYPE.RIFT_GUARDIAN, 1, QUIET), 0, 'tier 6 on armor');
    assert.equal(aggroOf(shrouded({ device: 4 }), ENEMY_TYPE.RIFT_GUARDIAN, 1, QUIET), 2, 'tier 4');
    // Never below 0, whatever the enemy's range.
    assert.equal(aggroOf(shrouded({ device: 6 }), ENEMY_TYPE.DRUDGE, 1, QUIET), 0, 'floor 0');

    // (b) Armor 4 plus device 6 gives 6, not 10; and the other way round.
    assert.equal(shrouded({ armor: 4, device: 6 }).threatShroud(), 6);
    assert.equal(shrouded({ armor: 6, device: 4 }).threatShroud(), 6);
    assert.equal(new Player(0, 0).threatShroud(), 0);
    const wraithRange = ENEMY_DEFS[ENEMY_TYPE.PHASE_WRAITH].aggroRange;
    assert.equal(aggroOf(shrouded({ armor: 4, device: 6 }), ENEMY_TYPE.PHASE_WRAITH, 1, QUIET), wraithRange - 6, 'larger applies');

    // Star glare adds on top of the shroud, and the two together reach 0.
    assert.equal(aggroOf(shrouded({ device: 4 }), ENEMY_TYPE.RIFT_GUARDIAN, 1, { alerted: false, inStar: true }), 6 - 4 - STAR_STEALTH);
    assert.equal(aggroOf(shrouded({ device: 4 }), ENEMY_TYPE.FLUX_LANCER, 1, { alerted: false, inStar: true }), 0, 'glare and shroud reach 0');
    assert.equal(aggroOf(new Player(0, 0), ENEMY_TYPE.DRUDGE, 1, { alerted: false, inStar: true }), ENEMY_DEFS[ENEMY_TYPE.DRUDGE].detectRange - STAR_STEALTH);

    // An enemy at aggro 0 does nothing about an adjacent ship: no move, no shot.
    async function turn(type, dist, player, flags) {
        const def = ENEMY_DEFS[type];
        const enemy = { q: dist, r: 0, hp: def.hp, type, homeQ: dist, homeR: 0, targetQ: null, targetR: null };
        const out = stubCtx(player, enemy, def, flags);
        await aiFor(def.behavior).takeTurn(enemy, def, new Set(), out.ctx);
        return { ...out, enemy };
    }
    for (const type of [ENEMY_TYPE.DRUDGE, ENEMY_TYPE.BRUTE, ENEMY_TYPE.RIFT_GUARDIAN, ENEMY_TYPE.UNRAVELER]) {
        const hidden = await turn(type, 1, shrouded({ device: DEEPEST }), QUIET);
        assert.deepEqual(hidden.hits, [], type + ': no attack on an unnoticed adjacent ship');
        assert.equal(hidden.enemy.targetQ, null, type + ': no alarm');
        const seen = await turn(type, 1, new Player(0, 0), QUIET);
        assert.equal(seen.hits.length, 1, type + ': attacks an unshrouded adjacent ship');
        // Opening fire: every enemy within ALERT_RADIUS responds as if there were no shroud.
        const alerted = await turn(type, 1, shrouded({ device: DEEPEST }), { alerted: true, inStar: false });
        assert.equal(alerted.hits.length, 1, type + ': answers a ship that opened fire');
        assert.equal(alerted.enemy.targetQ, 0, type + ': raises the alarm');
    }
    assert.equal(aggroOf(shrouded({ device: DEEPEST }), ENEMY_TYPE.RIFT_GUARDIAN, ALERT_RADIUS, { alerted: true, inStar: true }), 6, 'alerted, in reach: full range');
    assert.equal(aggroOf(shrouded({ device: DEEPEST }), ENEMY_TYPE.RIFT_GUARDIAN, ALERT_RADIUS + 1, { alerted: true, inStar: false }), 0, 'alerted, out of reach: still hidden');

    // The fauna path (tryAggroChase) is gated the same way.
    const faunaDef = { name: 'Stub', behavior: 'fauna', detectRange: CREATURE_DETECT_MAX, aggroRange: 6, hp: 5, attack: 1 };
    async function faunaTurn(player, flags) {
        const enemy = { q: 1, r: 0, hp: 5, type: 'stub', targetQ: null, targetR: null };
        const out = stubCtx(player, enemy, faunaDef, flags);
        await aiFor('fauna').takeTurn(enemy, faunaDef, new Set(), out.ctx);
        return out;
    }
    assert.deepEqual((await faunaTurn(shrouded({ armor: 6 }), QUIET)).hits, [], 'fauna: unnoticed');
    assert.equal((await faunaTurn(shrouded({ armor: 5 }), QUIET)).hits.length, 1, 'fauna: tier 5 leaves aggro 1');
    assert.equal((await faunaTurn(shrouded({ armor: 6 }), { alerted: true, inStar: false })).hits.length, 1, 'fauna: answers fire');

    // The shroud and the glare hide the ship, not the map: a monster heads for a
    // settlement, and a warden back to its derelict, from the full hunt radius of
    // its own range, wherever the ship is and whatever it wears.
    const HOME_RANGE = 6;
    const HUNT_RADIUS = HOME_RANGE * SETTLEMENT_HUNT_FACTOR;
    const ENEMY_Q = 40;     // far outside any range of the ship at (0, 0)
    async function homingTurn(behavior, poiType, poiDist, player, flags) {
        const def = { name: 'Stub', behavior, detectRange: HOME_RANGE, aggroRange: HOME_RANGE, hp: 5, attack: 1 };
        const enemy = { q: ENEMY_Q, r: 0, hp: 5, type: 'stub', targetQ: null, targetR: null };
        const out = stubCtx(player, enemy, def, flags);
        out.ctx.world.pois = [{ type: poiType, q: ENEMY_Q + poiDist, r: 0 }];
        await aiFor(behavior).takeTurn(enemy, def, new Set(), out.ctx);
        return out;
    }
    const HIDDEN_SHIPS = [
        ['no stealth', () => new Player(0, 0), QUIET],
        ['tier ' + DEEPEST + ' shroud', () => shrouded({ device: DEEPEST }), QUIET],
        ['in a star', () => new Player(0, 0), { alerted: false, inStar: true }],
        ['shroud and star', () => shrouded({ armor: DEEPEST }), { alerted: false, inStar: true }],
    ];
    const HOMING = [['monster', POI.STARBASE], ['monster', POI.OUTPOST], ['derelict-warden', POI.DERELICT]];
    for (const [behavior, poiType] of HOMING) {
        assert.notEqual(aiFor(behavior), aiFor('chase'), behavior + ' has its own AI');
        for (const [label, makePlayer, flags] of HIDDEN_SHIPS) {
            const what = behavior + ' / ' + poiType + ', ' + label;
            const inside = await homingTurn(behavior, poiType, HUNT_RADIUS, makePlayer(), flags);
            assert.deepEqual(inside.headedFor, { q: ENEMY_Q + HUNT_RADIUS, r: 0 }, what + ': heads for it at the hunt radius');
            const outside = await homingTurn(behavior, poiType, HUNT_RADIUS + 1, makePlayer(), flags);
            assert.equal(outside.headedFor, undefined, what + ': not from beyond the hunt radius');
        }
    }

    // (c) A Phase Wraith still aggroes through the deepest shroud, from farther off
    // than any other enemy notices an unshrouded ship.
    const wraithAggro = aggroOf(shrouded({ armor: DEEPEST, device: DEEPEST }), ENEMY_TYPE.PHASE_WRAITH, 1, QUIET);
    const widestOther = Math.max(CREATURE_DETECT_MAX, ...Object.values(ENEMY_DEFS)
        .filter(d => d.behavior !== 'teleport').map(d => d.aggroRange || d.detectRange));
    assert.ok(wraithAggro > widestOther, 'wraith aggro ' + wraithAggro + ' through a tier-' + DEEPEST + ' shroud');
    const hunted = await turn(ENEMY_TYPE.PHASE_WRAITH, wraithAggro, shrouded({ device: DEEPEST }), QUIET);
    assert.equal(hunted.enemy.targetQ, 0, 'the wraith raises the alarm at range');
    assert.ok(hunted.moved || hunted.enemy.q !== wraithAggro, 'the wraith closes in');
    const struck = await turn(ENEMY_TYPE.PHASE_WRAITH, 1, shrouded({ device: DEEPEST }), QUIET);
    assert.equal(struck.hits.length, 1, 'an adjacent wraith strikes a shrouded ship');

    // The stat line names the item's own number.
    for (const tier of TIERS) {
        assert.ok(itemSpecialText({ special: 'threat_shroud', shroudReduction: tier }).includes('-' + tier + ' '), 'stat line, tier ' + tier);
    }
    // The roller puts the field on armor and on devices.
    for (const category of ['armor', 'device']) {
        const seen = new Set();
        for (let i = 0; i < 5000 && seen.size < TIERS.length; i++) {
            const item = rollXenotechItem(category);
            if (item.special === 'threat_shroud') seen.add(item.shroudReduction);
        }
        assert.deepEqual([...seen].sort(), TIERS, category + ' rolls every shroud tier');
    }

    console.log('stealth ok: tiers ' + TIERS.join('/') + ', wraith aggro ' + wraithAggro + ' through the deepest');
})().catch(e => { console.error(e); process.exit(1); });
