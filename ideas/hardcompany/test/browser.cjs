const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
for (const file of ["index.html", "Hard-Company.html"]) {
  test(
    file + " campaigns persist through orders, triage and debrief",
    async (t) => {
      const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH,
      });
      t.after(() => browser.close());
      const page = await browser.newPage({
        viewport: { width: 1360, height: 850 },
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.setDefaultTimeout(4000);
      await page.goto(pathToFileURL(file).href);
      const click = (cmd) => page.click('[data-cmd="' + cmd + '"]');
      await page.evaluate(() => (Math.random = () => 0.8));
      assert.equal(await page.evaluate(() => commandPhase()), "travel");
      await click("tab 1");
      await click("hire 0");
      await click("tab 0");
      await click("take 0");
      for (const i of [93, 94, 95, 78])
        await page.click('[data-i="' + i + '"] polygon');
      await page.reload();
      assert.equal(await page.evaluate(() => s.b.kind), 0);
      assert.equal(await page.evaluate(() => commandPhase()), "orders");
      await click("smoke");
      await page.click('[data-i="309"] polygon');
      assert.equal(await page.evaluate(() => selected().p), 244);
      await click("end");
      await page.waitForFunction(() => !busy);
      await page.evaluate(() => {
        Math.random = () => 0;
        const target = bountyTarget();
        friends()[1].p = target.p - 1;
        friends()[2].p = target.p - 2;
        sel = 1;
        draw();
        clickCell(target.p);
        sel = 2;
        clickCell(target.p);
      });
      await click("radio");
      for (const outcome of ["Victory", "Withdrawal", "Defeat"]) {
        if (outcome === "Withdrawal") {
          page.once("dialog", (dialog) => dialog.accept());
          await page.evaluate(() => {
            deploy(9);
            draw();
          });
          await click("retreat");
        }
        if (outcome === "Defeat") {
          await page.evaluate(() => {
            deploy(9);
            s.b.units = enemies();
            Math.random = () => 0.9;
            check();
            draw();
          });
        }
        await page.keyboard.press("Escape");
        assert.equal(await page.textContent("#outcome"), outcome);
        assert.equal(await page.evaluate(() => commandPhase()), "debrief");
        const snapshot = await page.evaluate(() => JSON.stringify(s));
        await page.evaluate(() => clickCell(301));
        assert.equal(await page.evaluate(() => JSON.stringify(s)), snapshot);
        await page.reload();
        assert.equal(await page.evaluate(() => JSON.stringify(s)), snapshot);
        await click("return");
        assert.equal(await page.evaluate(() => !!s.b), false);
      }
      assert.deepEqual(errors, []);
    },
  );
}
test("Unreadable saves survive startup, redraw and a cancelled reset", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(pathToFileURL("index.html").href);
  for (const raw of ["{broken", "{}", '{"team":[],"log":[],"b":{}}']) {
    await page.evaluate((value) => (localStorage.hardCompany1 = value), raw);
    await page.reload();
    await page.click('[data-cmd="tab 1"]');
    await page.click("#guide");
    page.once("dialog", (d) => d.dismiss());
    await page.click('[data-cmd="reset"]');
    assert.equal(await page.evaluate(() => localStorage.hardCompany1), raw);
    assert.match(await page.textContent("#status"), /save protected/i);
  }
  page.once("dialog", (d) => d.accept());
  await page.click('[data-cmd="reset"]');
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.hardCompany1).day),
    1,
  );
});
