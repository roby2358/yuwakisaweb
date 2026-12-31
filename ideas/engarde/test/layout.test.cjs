const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

async function checkLayout(page, selector, name) {
  const fits = await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth);
  assert.ok(fits, name);
  if (process.env.SNAPSHOT_DIR) {
    await page.screenshot({ path: path.join(process.env.SNAPSHOT_DIR, name + '.png') });
  }
}

for (const viewport of [{width:1366, height:768}, {width:390, height:844}, {width:320, height:568}]) {
  test('create a gentleman and play a month at width ' + viewport.width, async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error));
    await page.addInitScript(() => {
      let seed = 42;
      Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2**32);
    });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await checkLayout(page, '#chargen-overlay', 'arrival-' + viewport.width);
    await page.click('#chargen-reroll');
    await page.fill('#chargen-name', 'Henri de Paris');
    await page.click('#chargen-begin');
    assert.match(await page.textContent('#sheet-name'), /Henri de Paris/);
    await checkLayout(page, 'body', 'planner-' + viewport.width);
    const date = await page.textContent('#date-line');
    await page.click('#live-month');
    assert.notEqual(await page.textContent('#date-line'), date);
    await page.reload();
    assert.match(await page.textContent('#sheet-name'), /Henri de Paris/);
    assert.deepEqual(errors, []);
  });
}

test('each time of day loads one shared backdrop for arrival and play', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  t.after(() => browser.close());
  const scenes = ['dawn', 'noon', 'paris', 'twilight', 'midnight'];
  for (const [index, scene] of scenes.entries()) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 768 } });
    const images = [];
    page.on('request', request => {
      if (request.url().endsWith('.png')) images.push(path.basename(request.url()));
    });
    await page.addInitScript(value => {
      const random = Math.random;
      Math.random = () => {
        Math.random = random;
        return value;
      };
    }, (index + 0.5) / scenes.length);
    await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await checkLayout(page, '#chargen-overlay', scene);
    for (const selector of ['#chargen-overlay', 'body']) {
      const background = await page.locator(selector).evaluate(el => getComputedStyle(el).backgroundImage);
      assert.ok(background.includes('/' + scene + '.png'));
      if (selector === '#chargen-overlay') await page.click('#chargen-begin');
    }
    assert.deepEqual(images, [scene + '.png']);
    await page.close();
  }
});
