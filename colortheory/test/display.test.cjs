// Browser tests: npm install --no-save --no-package-lock playwright-core @sparticuz/chromium
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');

let skip = false;
try {
    require.resolve('playwright-core');
    require.resolve('@sparticuz/chromium');
} catch {
    skip = 'Install the browser test dependencies listed in test/display.test.cjs';
}

test('local page packs circles and respects every fill and background', { skip }, async t => {
    const chromium = require('playwright-core').chromium;
    const executablePath = await require('@sparticuz/chromium').default.executablePath();
    const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
    await page.addInitScript(() => {
        let seed = 123;
        Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
    });
    await page.goto(pathToFileURL(join(__dirname, '../index.html')).href);
    await page.waitForFunction(() => circles.length > 0);
    const initial = await page.evaluate(() => ({ colors, circles, background: background.value }));
    assert.equal(initial.background, 'dark');
    assert.deepEqual(initial.colors, ['#1c1169', '#005832', '#6467ff', '#ff8562', '#93ffbf']);
    assert.ok(initial.circles.length > 100);
    for (const [i, a] of initial.circles.entries()) {
        assert.ok(a.r >= 20 && a.r <= 40);
        for (const b of initial.circles.slice(0, i)) {
            assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r + 2.999);
        }
    }
    await page.evaluate(() => {
        const fillCircle = ctx.fill.bind(ctx);
        window.painted = [];
        ctx.fill = () => {
            painted.push(ctx.fillStyle);
            fillCircle();
        };
    });
    for (const mode of ['random', 'up', 'radial']) {
        await page.check(`input[name="fill"][value="${mode}"]`);
        for (const bg of ['white', 'black', 'dark', 'light']) {
            await page.evaluate(() => { painted.length = 0; });
            await page.check(`input[name="background"][value="${bg}"]`);
            const result = await page.evaluate(() => ({
                painted, bg: canvas.style.backgroundColor, width, height
            }));
            const { width, height } = result;
            const reserved = { dark: initial.colors[0], light: initial.colors[4] }[bg];
            const expectedBg = reserved ? 'rgb(' + reserved.slice(1).match(/../g).map(h => parseInt(h, 16)).join(', ') + ')' : bg;
            assert.equal(result.bg, expectedBg);
            const palette = initial.colors.filter(c => c !== reserved);
            const expected = initial.circles.map(({ x, y, sample }) => {
                const position = {
                    random: sample,
                    up: 1 - y / height,
                    radial: Math.hypot(2 * x - width, 2 * y - height) / Math.hypot(width, height)
                }[mode];
                const i = Math.floor(position * palette.length);
                return palette[Math.max(0, Math.min(i, palette.length - 1))];
            });
            assert.deepEqual(result.painted, expected);
        }
    }
    assert.equal(await page.locator('input[name="palette"]').count(), 9);
    await page.check('input[value="triad"]');
    const triad = await page.evaluate(() => colors);
    assert.notDeepEqual(triad, initial.colors);
    await page.click('button');
    assert.notDeepEqual(await page.evaluate(() => colors), triad);
    for (const viewport of [{ width: 960, height: 720 }, { width: 375, height: 600 }]) {
        await page.setViewportSize(viewport);
        const sidebar = page.locator('aside');
        const panel = await sidebar.boundingBox();
        const canvas = await page.locator('canvas').boundingBox();
        assert.equal(panel.x, 0);
        assert.equal(canvas.x, panel.width);
        assert.ok(canvas.width > viewport.width / 2);
        assert.ok(await sidebar.evaluate(el => el.scrollWidth <= el.clientWidth));
        await page.check('input[value="dark"]');
        await page.check('input[value="light"]');
    }
});
