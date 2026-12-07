// test/strike.js — a weapon's ignore_defense affix reaches dealDamageToEnemy as opts.ignoreDefense for a melee
// strike and a ranged one alike, only when the held weapon matches the strike's class, and a skill's
// bypassDefense does the same for either. Run: node test/strike.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { Player, WeaponStrike, RangedStrike, RangedAction, Action, TERRAIN } = load(
    scripts.slice(0, scripts.indexOf('actions.js') + 1),
    ['Player', 'WeaponStrike', 'RangedStrike', 'RangedAction', 'Action', 'TERRAIN']);

const melee = special => ({ id: 'm', name: 'M', type: 'melee', damage: 3, range: 0, special, magical: true });
const ranged = special => ({ id: 'r', name: 'R', type: 'ranged', damage: 3, range: 3, special, magical: true });

// Runs one strike of `Strike` holding `weapon` and returns the opts handed to dealDamageToEnemy.
function optsOf(Strike, weapon, options) {
    const player = new Player(0, 0);
    player.weapon = () => weapon;
    const enemy = { q: 1, r: 0, hp: 1000, type: 'stub' };
    let seen = null;
    const gctx = {
        player,
        world: { pois: [] },
        playerTerrain: () => TERRAIN.PLAINS,
        em: { enemyAt: () => enemy, enemies: [enemy], getDef: () => ({ name: 'Stub' }) },
        logCombat: () => {},
        dealDamageToEnemy: (target, dmg, label, opts) => { seen = opts; return { dealt: dmg, killed: false, stunned: false }; },
    };
    new Strike(new Action(gctx), 3, 'Test', 'primary', options).apply(enemy);
    return seen;
}

assert.equal(optsOf(WeaponStrike, melee('ignore_defense')).ignoreDefense, true, 'a melee weapon with the affix ignores defense');
assert.equal(optsOf(RangedStrike, ranged('ignore_defense')).ignoreDefense, true, 'and so does a ranged one');
assert.equal(optsOf(WeaponStrike, melee('burn')).ignoreDefense, undefined, 'another affix does not');
assert.equal(optsOf(WeaponStrike, melee(null)).ignoreDefense, undefined, 'nor a plain weapon');
assert.equal(optsOf(WeaponStrike, ranged('ignore_defense')).ignoreDefense, undefined, 'a ranged weapon\'s affix does not follow a melee strike');
assert.equal(optsOf(RangedStrike, melee('ignore_defense')).ignoreDefense, undefined, 'nor a melee weapon\'s a ranged one');
assert.equal(optsOf(RangedStrike, ranged(null), { bypassDefense: true }).ignoreDefense, true, 'a skill can bypass defense by itself');
assert.equal(optsOf(WeaponStrike, melee(null), { bypassDefense: true }).ignoreDefense, true, 'melee or ranged');

// A magical bow's shot costs aether (2 if heavy), except a siphon bow's, which only gains its +AE per hit.
{
    const shoot = (bow, aether) => { // starts below the cap so a gain isn't clamped
        const player = new Player(0, 0);
        player.aether = aether;
        player.weapon = () => bow;
        player.rangedDamage = () => 3;
        const enemy = { q: 2, r: 0, hp: 1, type: 'stub' };
        const gctx = {
            player, world: { pois: [] }, playerTerrain: () => TERRAIN.PLAINS,
            em: { enemies: [enemy], getDef: () => ({ name: 'Stub' }) },
            logCombat: () => {}, setCombatAlerted: () => {}, refreshSelectionAfterAction: () => {},
            dealDamageToEnemy: (t, dmg) => { t.hp -= dmg; return { dealt: dmg, killed: t.hp <= 0, stunned: false }; },
        };
        const action = new RangedAction(gctx, 2, 0);
        action.spendWeaponMP = () => {};
        action.execute();
        return player.aether;
    };
    const bow = extra => ({ id: 'b', name: 'B', type: 'ranged', damage: 3, range: 3, magical: true, ...extra });
    assert.equal(shoot(bow({}), 5), 4, 'a magical bow costs 1 aether');
    assert.equal(shoot(bow({ aetherCost: 2 }), 5), 3, 'a heavy one costs 2');
    assert.equal(shoot(bow({ special: 'aether_siphon', siphonAmount: 1 }), 5), 6, 'a siphon bow gains its aether and pays no shot cost');
    assert.equal(shoot(bow({ special: 'aether_siphon', siphonAmount: 1, aetherCost: 2 }), 5), 6, 'even a heavy one');
    assert.equal(shoot(bow({ special: 'free_ranged' }), 5), 5, 'free ranged costs nothing');
}

assert.equal(optsOf(RangedStrike, ranged(null), { ignorePercent: 50 }).ignorePercent, 50, 'a skill\'s partial ignore reaches the damage call');
assert.equal(optsOf(RangedStrike, ranged(null)).ignorePercent, undefined, 'and a plain shot has none');

console.log('strike ok: ignore_defense for melee and ranged strikes, matched to the held weapon, and a skill\'s bypass');
