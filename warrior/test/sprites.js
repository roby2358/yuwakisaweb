// Checks Sprites: the player and every enemy type get a cell (player rows 0-1,
// enemies rows 2 up), the save shape round-trips, and a shape-shifter keeps its
// face until it acts. Run: node test/sprites.js
'use strict';

const assert = require('node:assert/strict');
const { load } = require('./load.js');

const { Sprites, Sprite, ENEMY_TYPE, SPRITE_COLS, SPRITE_ROWS, GSPRITE_COLS, SHIFTER_ROW } = load(
    ['rando.js', 'config.js', 'sprite.js'],
    ['Sprites', 'Sprite', 'ENEMY_TYPE', 'SPRITE_COLS', 'SPRITE_ROWS', 'GSPRITE_COLS', 'SHIFTER_ROW']);

const mainSheet = { isReady: () => true, draw() {} };
const guardianSheet = { isReady: () => true, draw() {} };
const types = [...Object.values(ENEMY_TYPE), 'wolf_1', 'wolf_2'];

for (let run = 0; run < 20; run++) {
    const sprites = new Sprites(mainSheet, guardianSheet);
    sprites.assign(types);
    const p = sprites.forPlayer();
    assert.ok(p.row <= 1 && p.col < SPRITE_COLS, 'player cell');
    for (const type of types) {
        const s = sprites.forEnemy({ type });
        if (sprites.isShifter(type)) {
            assert.equal(s.sheet, guardianSheet);
            assert.equal(s.row, SHIFTER_ROW[type]);
            assert.ok(s.col < GSPRITE_COLS);
        } else {
            assert.equal(s.sheet, mainSheet);
            assert.ok(s.row >= 2 && s.row < SPRITE_ROWS && s.col < SPRITE_COLS, type + ' cell');
        }
    }
}

// Save round trip: the same shape the save carried before Sprites existed.
const sprites = new Sprites(mainSheet, guardianSheet);
sprites.assign(types);
const saved = JSON.parse(JSON.stringify(sprites.toJSON()));
assert.deepEqual(Object.keys(saved).sort(), ['enemySprites', 'playerSprite']);
const back = Sprites.fromJSON(saved, mainSheet, guardianSheet);
assert.deepEqual(back.toJSON(), sprites.toJSON());
assert.ok(back.forPlayer() instanceof Sprite);

// A shifter's face holds until dropFace.
const shifter = { type: ENEMY_TYPE.BREACH_GUARDIAN };
const face = sprites.forEnemy(shifter).col;
for (let i = 0; i < 20; i++) assert.equal(sprites.forEnemy(shifter).col, face, 'face changed before the shifter acted');
let changed = false;
for (let i = 0; i < 200 && !changed; i++) {
    sprites.dropFace(shifter);
    changed = sprites.forEnemy(shifter).col !== face;
}
assert.ok(changed, 'dropFace never gave a new face');

console.log('sprites ok: player and enemy cells, the save round trip, shifter faces');
