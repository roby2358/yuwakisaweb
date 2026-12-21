const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = ["hex.js", "campaign.js"]
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n");
function engagement(kind) {
  const context = vm.createContext({
    kind,
    assert,
    effect() {},
    draw() {},
    setTimeout(resolve) {
      resolve();
    },
  });
  vm.runInContext(
    source +
      "\nMath.random=()=>.8; s.job={kind,pay:500}; deploy(kind); s.b.ground.fill(0)",
    context,
  );
  return (code) => vm.runInContext(code, context);
}
test("Defense attackers enter an empty post and trigger defeat", async () => {
  const run = engagement(5);
  run(
    "const raider=enemies()[0]; s.b.units=[...friends(),raider]; raider.p=s.b.goal+1; for(const unit of friends()) unit.fired=true",
  );
  await run("enemyTurn()");
  assert.equal(run("s.b.debrief?.outcome"), "Defeat");
});
test("Out-of-range smoke cannot cause movement or firing", () => {
  const run = engagement(1);
  run(
    "const squad=friends()[1];squad.p=300;const enemy=enemies()[0]; enemy.p=304",
  );
  for (const target of [304, 305]) {
    run("issueOrder(squad," + target + ",'smoke')");
    assert.equal(run("squad.p"), 300);
    assert.equal(run("squad.fired"), false);
  }
  run("issueOrder(squad,303,'smoke')");
  assert.equal(run("s.b.smoke[303]"), true);
});
test("Group and stack orders do not fall through to unrelated actions", () => {
  const run = engagement(1);
  run(
    "const squad=friends()[1];squad.p=300;enemies()[0].p=304;issueOrder(squad,301,'group');issueOrder(squad,304,'stack')",
  );
  assert.equal(run("squad.p"), 300);
  assert.equal(run("squad.fired"), false);
});
test("An occupied defense post blocks attackers", async () => {
  const run = engagement(5);
  run(
    "const raider=enemies()[0]; s.b.units=[...friends(),raider]; raider.t=6; raider.p=s.b.goal+1; friends()[0].p=s.b.goal; Math.random=()=>.99",
  );
  await run("enemyTurn()");
  assert.equal(run("s.b.held"), 1);
  assert.equal(run("s.b.debrief"), undefined);
});
test("Escort and rescue keep distinct completion rules", () => {
  const escort = engagement(3);
  escort(
    "s.b.units=friends();s.b.convoy=s.b.goal-1;const u=friends()[0];u.p=s.b.convoy;issueOrder(u,s.b.goal,'normal')",
  );
  assert.equal(escort("s.b.secured"), true);
  const rescue = engagement(4);
  rescue(
    "s.b.units=friends();const u=friends()[0];u.p=s.b.goal-1;issueOrder(u,s.b.goal,'normal')",
  );
  assert.equal(rescue("s.b.secured"), false);
  rescue("u.p=304;check()");
  assert.equal(rescue("s.b.secured"), true);
});
test("Reinforcing only charges once and cannot hire a new squad", () => {
  const run = engagement(9);
  run("s=fresh();s.team[1].half=true;reinforce(1);reinforce(1);reinforce(16)");
  assert.equal(run("s.cash"), 760);
  assert.equal(run("s.team.length"), 4);
});
test("Unknown or enemy types cannot be bought or corrupt the treasury", () => {
  const run = engagement(1);
  run("s=fresh();hire(6);hire(99)");
  assert.equal(run("s.cash"), 850);
  assert.equal(run("s.team.length"), 4);
});
