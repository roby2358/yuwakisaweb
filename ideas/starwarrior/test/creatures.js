// test/creatures.js — every fauna tier gets a pointblank creature and a longrange
// counterpart; longrange ones are marked by enemyIsLongrange, reach 2/3/4 by tier
// band, and hold well under half the spawn weight at any peak tier. Every
// longrange def (fauna and ENEMY_DEFS) carries a numeric longrangeAttack.
'use strict';

const assert = require('assert');
const { load } = require('./load');

const { EnemyManager, enemyIsLongrange, spawnTierWeights, NUM_CREATURE_TIERS, ENEMY_DEFS } = load(
    ['rando.js', 'colortheory.js', 'config.js', 'hex.js', 'enemies.js'],
    ['EnemyManager', 'enemyIsLongrange', 'spawnTierWeights', 'NUM_CREATURE_TIERS', 'ENEMY_DEFS']);

const em = new EnemyManager();
em.generateCreatureTypes();
const defs = em.creatureDefs;

for (let i = 0; i < NUM_CREATURE_TIERS; i++) {
    const pointblank = defs['creature_' + i];
    const longrange = defs['longrange_creature_' + i];
    assert.ok(!enemyIsLongrange(pointblank), 'pointblank tier ' + i + ' is not longrange');
    assert.ok(enemyIsLongrange(longrange), 'longrange tier ' + i + ' is longrange');
    assert.strictEqual(longrange.range, [2, 3, 4][Math.floor(i / 4)], 'range by band, tier ' + i);
    assert.ok(longrange.attack < pointblank.attack || pointblank.attack <= 2, 'longrange hits softer, tier ' + i);
    assert.strictEqual(longrange.behavior, pointblank.behavior, 'shared behavior, tier ' + i);
}
// Every longrange def, fauna or chaos, carries its shot strength explicitly.
for (const def of [...Object.values(defs), ...Object.values(ENEMY_DEFS)].filter(enemyIsLongrange)) {
    assert.strictEqual(typeof def.longrangeAttack, 'number', def.name + ' carries a numeric longrangeAttack');
}
assert.strictEqual(new Set(Object.values(defs).map(d => d.name)).size, 2 * NUM_CREATURE_TIERS, 'unique names');

for (let peak = 0; peak < NUM_CREATURE_TIERS; peak++) {
    const weights = spawnTierWeights(defs, peak);
    const total = weights.reduce((s, w) => s + w.weight, 0);
    const longrangeShare = weights.filter(w => enemyIsLongrange(defs[w.item])).reduce((s, w) => s + w.weight, 0) / total;
    assert.ok(longrangeShare > 0.15 && longrangeShare < 0.3, 'longrange share ' + longrangeShare.toFixed(2) + ' at peak ' + peak);
}

console.log('creatures ok');
