// test/weaponmp.js — what a rolled magic weapon costs in MP (MagicItems.rollMelee and
// rollRanged in magic_items.js, weaponMpCost in actions.js): no weapon costs 0 MP unless
// it carries the free_action effect, and that effect is rolled on melee weapons only;
// a melee roll costs 1 MP, or all MP when heavy; a strong melee roll is not heavy and
// hits for more than a normal one could; a ranged roll costs 1, 2 or all MP.
// Run: node test/weaponmp.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { MagicItems, weaponMpCost, MAGIC_DAMAGE, MELEE_STRONG_BONUS, RANGED_EFFECTS } = load(
    scripts.slice(0, scripts.indexOf('actions.js') + 1),
    ['MagicItems', 'weaponMpCost', 'MAGIC_DAMAGE', 'MELEE_STRONG_BONUS', 'RANGED_EFFECTS']);

assert.ok(!RANGED_EFFECTS.some(e => e.special === 'free_action'), 'no ranged free_action effect');

const ROLLS = 3000;
const melee = [], ranged = [];
for (let i = 0; i < ROLLS; i++) {
    melee.push(MagicItems.rollCategory('melee'));
    ranged.push(MagicItems.rollCategory('ranged'));
}
for (const w of [...melee, ...ranged]) {
    if (w.special === 'free_action') assert.equal(weaponMpCost(w), 0, 'free_action costs 0 MP');
    else assert.ok(weaponMpCost(w) === 'all' || weaponMpCost(w) >= 1, w.name + ' costs ' + weaponMpCost(w));
}
for (const w of melee) assert.ok(w.special === 'free_action' || w.mpCost === undefined || w.mpCost === 'all', 'melee mpCost: ' + w.mpCost);
for (const w of ranged) assert.ok([1, 2, 'all'].includes(w.mpCost), 'ranged mpCost: ' + w.mpCost);
assert.ok(melee.some(w => w.special === 'free_action'), 'melee still rolls free_action');
assert.ok(melee.some(w => w.damage > MAGIC_DAMAGE[1] && w.mpCost !== 'all'), 'a strong melee roll can exceed the normal maximum');
assert.ok(melee.every(w => w.mpCost === 'all' || w.damage <= MAGIC_DAMAGE[1] + MELEE_STRONG_BONUS), 'strong melee stays within the bonus');

console.log('weaponmp ok: ' + ROLLS + ' melee and ' + ROLLS + ' ranged rolls');
