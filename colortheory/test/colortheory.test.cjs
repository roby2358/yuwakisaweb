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

// Independent forward transform to check the displayed colors in OKLab.
function lab(rgb) {
    const [r,g,b] = rgb.map(v => v <= 0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4);
    const l = Math.cbrt(0.41222147*r + 0.53633254*g + 0.05144599*b);
    const m = Math.cbrt(0.2119035*r + 0.68069955*g + 0.10739696*b);
    const s = Math.cbrt(0.08830246*r + 0.28171884*g + 0.6299787*b);
    return [
        0.21045426*l + 0.79361779*m - 0.00407205*s,
        1.9779985*l - 2.4285922*m + 0.4505937*s,
        0.02590404*l + 0.78277177*m - 0.80867577*s
    ];
}

test('square uses four OKLCH hues spaced by 90 degrees', () => {
    const colors = ColorTheory.square({ a: 0, r: 0.4 }, () => 0.5);
    const hues = colors.map(rgb => {
        const [,a,b] = lab(rgb);
        return (Math.round(Math.atan2(b,a)*180/Math.PI) + 360) % 360;
    });
    assert.deepEqual(hues.sort((a,b) => a-b), [0, 0, 90, 180, 270]);
});

test('gamut mapping wraps hue and preserves lightness while reducing chroma', () => {
    const rgb = ColorTheory.oklchToRgb(0.65, 0.4, -2.75);
    assert.deepEqual(rgb, ColorTheory.oklchToRgb(0.65, 0.4, 3.25));
    const [L,a,b] = lab(rgb);
    assert.ok(Math.abs(L - 0.65) < 1e-6 && Math.abs(a) < 1e-6);
    assert.ok(b > 0.1 && b < 0.4);
    assert.ok(Math.min(...rgb) < 0.001);
});

test('sRGB luminance and channel bounds', () => {
    assert.ok(Math.abs(ColorTheory.rgbLuminance([0.5,0.5,0.5]) - 0.21404114) < 1e-7);
    assert.deepEqual(ColorTheory.oklchToRgb(-1, 0.2, 0), [0,0,0]);
    assert.deepEqual(ColorTheory.oklchToRgb(2, 0.2, 0), [1,1,1]);
    assert.equal(ColorTheory.rgbToHex(-1, 0.5, 2), '#0080ff');
});

test('every scheme produces repeatable, separated tones after hex rounding', () => {
    function sample(generate, seed) {
        const random = () => ((seed = (1664525*seed + 1013904223) >>> 0) / 2**32);
        return generate({ a: random(), r: ColorTheory.randomR(random) }, random);
    }
    for (const generate of Object.values(ColorTheory.SchemeGenerators)) {
        for (let i = 0; i < 1000; i++) {
            const seed = i * 7919;
            const colors = sample(generate, seed);
            assert.deepEqual(colors, sample(generate, seed));
            assert.equal(colors.length, 5);
            const display = colors.map(rgb => {
                assert.equal(rgb.length, 3);
                assert.ok(rgb.every(v => v >= 0 && v <= 1));
                return rgb.map(v => Math.round(v*255)/255);
            });
            const tones = display.map(rgb => lab(rgb)[0]);
            assert.ok(tones[4] - tones[0] > 0.54);
            for (let j = 1; j < 5; j++) {
                assert.ok(tones[j] - tones[j-1] > 0.085);
                assert.ok(ColorTheory.rgbLuminance(display[j]) > ColorTheory.rgbLuminance(display[j-1]));
            }
        }
    }
});

test('CSS palettes support every scheme and random selection without a DOM', () => {
    for (const scheme of ['', ...Object.keys(ColorTheory.SchemeGenerators)]) {
        const colors = ColorTheory.hexPalette(scheme, () => 0.5);
        assert.equal(new Set(colors).size, 5);
        for (const color of colors) assert.match(color, /^#[0-9a-f]{6}$/);
    }
});

test('band indices clamp to the first and last colors', () => {
    const indices = [-1, 0, 0.25, 0.5, 0.99, 1, 2].map(t => ColorTheory.bandIndex(t, 4));
    assert.deepEqual(indices, [0, 0, 1, 2, 3, 3, 3]);
});

test('hex palettes require explicit scheme and randomness', () => {
    assert.throws(() => ColorTheory.hexPalette(undefined, Math.random), TypeError);
    assert.throws(() => ColorTheory.hexPalette('triad'), TypeError);
    assert.throws(() => ColorTheory.hexPalette('unknown', Math.random), RangeError);
});

test('palette generation leaves shared spoke definitions intact', () => {
    const offsets = Object.freeze([0, 0, 4, 4, -4]);
    const colors = ColorTheory.paletteFromSpokes({ a: 0.2, r: 0.4 }, () => 0.3, offsets);
    assert.deepEqual(colors, ColorTheory.triad({ a: 0.2, r: 0.4 }, () => 0.3));
});
