const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInThisContext } = require('node:vm');

const source = readFileSync(join(__dirname, '../colortheory.js'), 'utf8');
const ColorTheory = runInThisContext(`(() => { ${source}\nreturn ColorTheory; })()`);

test('gradient spans the full range and clamps at both ends', () => {
    const black = [0, 0, 0], white = [1, 1, 1];
    const map = new ColorTheory(4, [black, white]);
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
        assert.deepEqual(map.apply(v), { r: v, g: v, b: v });
    }
    const gradient = ColorTheory.gradient([black, white, black]);
    assert.equal(gradient(-1).r, 0);
    assert.equal(gradient(0.5).r, 1);
    assert.equal(gradient(2).r, 0);
    assert.equal(ColorTheory.gradient([white])(0.5).r, 1);
});

test('square uses four hues spaced by 90 degrees', () => {
    const colors = ColorTheory.square({ a: 0, r: 0.4 }, () => 0.5);
    const hues = colors.map(rgb => Math.round(ColorTheory.rgbToHsl(...rgb)[0] * 360));
    assert.deepEqual(hues.sort((a, b) => a - b), [0, 0, 90, 180, 270]);
});

test('hues wrap across multiple turns', () => {
    assert.equal(ColorTheory.mod1(1), 0);
    for (const hue of [-2.75, 3.25]) {
        assert.deepEqual(ColorTheory.hslToRgb(hue, 1, 0.5), [0.5, 1, 0]);
    }
});

test('complementary radius adjustments stop at white and black', () => {
    const palette = r => ColorTheory.complementary({ a: 0, r }, () => 0.5);
    assert.deepEqual(palette(0.05).at(-1), [1, 1, 1]);
    assert.deepEqual(palette(0.95)[0], [0, 0, 0]);
});

test('saturation, lightness and hex channels clamp to the unit interval', () => {
    assert.deepEqual(ColorTheory.hslToRgb(0, 2, 0.5), [1, 0, 0]);
    assert.deepEqual(ColorTheory.hslToRgb(0, 1, 2), [1, 1, 1]);
    assert.equal(ColorTheory.rgbToHex(-1, 0.5, 2), '#0080ff');
});
