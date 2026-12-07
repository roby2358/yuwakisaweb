// test/firestorm.js — Firestorm (executeFirestorm in actions.js), run through
// SkillAction.execute with a stub gctx: every enemy within the blast radius of the
// picked hex gets burnDamage = the skill's formula amount (stacking on burn it
// already has), none beyond it, no enemy takes damage before tickBurns, the player
// is untouched and the cast spends its aether and MP. Run: node test/firestorm.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { Player, SkillAction, SKILLS, SKILL_FORMULAS, effectiveSkill, hexDistance, PLAYER_MP } = load(
    scripts.slice(0, scripts.indexOf('actions.js') + 1),
    ['Player', 'SkillAction', 'SKILLS', 'SKILL_FORMULAS', 'effectiveSkill', 'hexDistance', 'PLAYER_MP']);

// Casts Firestorm at `rank` on (0, 0) with a stub enemy on every hex within 5 of it
// (the stub enemy at (0, 0) already burning for 2); returns the player, its starting
// aether and the enemies.
function cast(rank) {
    const player = new Player(9, 9);
    player.skillRanks.firestorm = rank;
    player.aether = 10;
    const enemies = [];
    for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) {
        if (hexDistance(0, 0, q, r) <= 5) enemies.push({ q, r, hp: 50, type: 'stub' });
    }
    enemies.find(e => e.q === 0 && e.r === 0).burnDamage = 2;
    const gctx = {
        player,
        world: { pois: [] },
        em: { enemyAt: (q, r) => enemies.find(e => e.q === q && e.r === r), enemies, getDef: () => ({ name: 'Stub' }) },
        logCombat: () => {},
        setCombatAlerted: () => {},
        dealDamageToEnemy: () => { throw new Error('Firestorm deals no immediate damage'); },
    };
    new SkillAction(gctx, 'firestorm', 0, 0).execute();
    return { player, enemies };
}

const ranks = SKILLS.firestorm.tiers.length;
for (let rank = 1; rank <= ranks; rank++) {
    const skill = effectiveSkill(SKILLS.firestorm, rank);
    const burn = SKILL_FORMULAS.firestorm(skill, new Player(9, 9).stats);
    const { player, enemies } = cast(rank);
    const at = 'rank ' + rank + ': ';
    for (const e of enemies) {
        const inBlast = hexDistance(0, 0, e.q, e.r) <= skill.effectStrength;
        const had = e.q === 0 && e.r === 0 ? 2 : 0;
        assert.equal(e.burnDamage || 0, inBlast ? had + burn : had, at + 'burn at distance ' + hexDistance(0, 0, e.q, e.r));
        assert.equal(e.hp, 50, at + 'no damage before the tick');
    }
    assert.equal(player.aether, 10 - skill.cost, at + 'aether spent');
    assert.equal(player.mp, PLAYER_MP - SKILLS.firestorm.mpCost, at + 'MP spent');
}
assert.equal(SKILLS.firestorm.tiers.map(t => t[2]).join(), '1,2,2,3,3', 'blast radii');

console.log('firestorm ok: ' + ranks + ' ranks');
