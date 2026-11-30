// Checks glyphs.js without a canvas: every enemy has a glyph, glyphs stay in
// their unit square, fauna glyphs are stable and distinct per tier with the
// long-range creature related to its point-blank kin, and terrain marks cover
// every terrain, stay inside their hex and never change between redraws.
// Run: node test/glyphs.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const FILES = ['rando.js', 'colortheory.js', 'config.js', 'hex.js', 'enemies.js', 'glyphs.js'];
const NAMES = ['TERRAIN', 'ENEMY_TYPE', 'HEX_SIZE', 'NUM_CREATURE_TIERS', 'EnemyManager', 'PLAYER_GLYPH', 'CHAOS_GLYPHS',
    'SHIFTER_FORMS', 'TERRAIN_MARKS', 'enemyGlyph', 'drawGlyph', 'drawTerrainMarks'];
const g = load(FILES, NAMES);

const src = fs.readFileSync(path.join(__dirname, '..', 'glyphs.js'), 'utf8');
assert.ok(!/Math\.random|Rando\.|document\.|window\./.test(src), 'glyphs.js must be DOM-free and draw nothing at random');

// A canvas context that records every call, so two draws can be compared.
function recordingCtx() {
    const calls = [];
    const ctx = new Proxy({}, {
        get: (target, name) => (...args) => { calls.push([name, ...args]); },
        set: (target, name, value) => { calls.push(['set ' + name, value]); return true; }
    });
    return { ctx, calls };
}
const PATH_CALLS = new Set(['moveTo', 'lineTo', 'arc', 'fillRect']);

function assertInUnitSquare(glyph, what) {
    assert.ok(glyph.length > 0, what + ' is empty');
    for (const part of glyph) {
        for (const [x, y] of part.pts) {
            assert.ok(Math.abs(x) <= 1.0001 && Math.abs(y) <= 1.0001, what + ' leaves its unit square: ' + x + ',' + y);
        }
    }
}

// ---- Counter glyphs ----
assertInUnitSquare(g.PLAYER_GLYPH, 'player');
const fixed = [];
for (const type of Object.values(g.ENEMY_TYPE)) {
    const forms = g.SHIFTER_FORMS[type] || [g.CHAOS_GLYPHS[type]];
    assert.ok(forms.every(Boolean), type + ' has no glyph');
    forms.forEach((form, i) => { assertInUnitSquare(form, type + '#' + i); fixed.push(JSON.stringify(form)); });
}
assert.equal(new Set(fixed).size, fixed.length, 'two chaos glyphs or shifter forms are identical');
for (const forms of Object.values(g.SHIFTER_FORMS)) assert.ok(forms.length >= 3, 'a shifter needs a handful of forms');

// Fauna: generated defs, as a run makes them.
const em = new g.EnemyManager();
em.generateCreatureTypes();
const fauna = {};
for (const [type, def] of Object.entries(em.creatureDefs)) {
    fauna[type] = g.enemyGlyph(type, def);
    assertInUnitSquare(fauna[type], type);
}
assert.equal(Object.keys(fauna).length, g.NUM_CREATURE_TIERS * 2);
const faunaShapes = Object.values(fauna).map(f => JSON.stringify(f));
assert.equal(new Set(faunaShapes).size, faunaShapes.length, 'two fauna defs share a glyph');
// Stable across save and load: the defs' JSON round trip, in a fresh context.
const fresh = load(FILES, NAMES);
const saved = JSON.parse(JSON.stringify(em.creatureDefs));
for (const [type, def] of Object.entries(saved)) {
    assert.equal(JSON.stringify(fresh.enemyGlyph(type, def)), JSON.stringify(fauna[type]), type + ' changed after a reload');
}
// Kin: the long-range creature keeps its tier's limbs (the parts drawn before the body).
const limbsOf = glyph => JSON.stringify(glyph.slice(0, glyph.findIndex(p => p.pts.length > 20)));
for (let tier = 0; tier < g.NUM_CREATURE_TIERS; tier++) {
    assert.equal(limbsOf(fauna['creature_' + tier]), limbsOf(fauna['longrange_creature_' + tier]), 'tier ' + tier + ' kin differ in limbs');
}

// drawGlyph stays within radius of its centre.
for (const glyph of [g.PLAYER_GLYPH, ...Object.values(fauna), ...Object.values(g.CHAOS_GLYPHS)]) {
    const { ctx, calls } = recordingCtx();
    g.drawGlyph(ctx, glyph, 100, 200, 9, '#fff', '#000');
    for (const [name, x, y] of calls.filter(c => PATH_CALLS.has(c[0]))) {
        assert.ok(Math.abs(x - 100) <= 9.01 && Math.abs(y - 200) <= 9.01, name + ' outside the glyph radius');
    }
}

// ---- Terrain marks ----
for (const [name, terrain] of Object.entries(g.TERRAIN)) {
    assert.ok(Array.isArray(g.TERRAIN_MARKS[terrain]), 'no marks for terrain ' + name);
    const draw = () => {
        const { ctx, calls } = recordingCtx();
        for (let q = -15; q < 15; q++) for (let r = -15; r < 15; r++) g.drawTerrainMarks(ctx, terrain, 500, 500, g.HEX_SIZE, q, r);
        return calls;
    };
    const calls = draw();
    assert.deepEqual(draw(), calls, name + ' marks differ between redraws');
    // inside the hex: its inscribed circle is 0.866 * size (a fillRect dot may add 2px);
    // a parallax star (a fillRect dot) may sit anywhere in the hex, out to a corner
    const inscribed = g.HEX_SIZE * 0.866 + 2, corner = g.HEX_SIZE + 2;
    for (const [call, x, y, radius] of calls.filter(c => PATH_CALLS.has(c[0]))) {
        assert.ok(Number.isFinite(x) && Number.isFinite(y), name + ' drew at a non-number');
        const extent = Math.hypot(x - 500, y - 500) + (call === 'arc' ? radius : 0);
        const reach = call === 'fillRect' ? corner : inscribed;
        assert.ok(extent <= reach, name + ' ' + call + ' reaches ' + extent.toFixed(1) + ' px from the hex centre');
    }
}

console.log('glyphs ok: ' + fixed.length + ' chaos forms, ' + faunaShapes.length + ' fauna, ' + Object.keys(g.TERRAIN).length + ' terrains');
