const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
vm.runInNewContext(
  ["hex.js", "campaign.js"]
    .map((file) => fs.readFileSync(file, "utf8"))
    .join("\n") +
    "\n(" +
    campaignChecks.toString() +
    ")()",
  { assert, effect() {} },
);
console.log("Campaign checks passed");

function campaignChecks() {
  Math.random = () => 0.8;
  travel(78);
  assert.equal(s.day, 1);
  hire(2);
  assert.equal(s.team.length, 4);
  hire(0);
  assert.equal(s.cash, 640);
  s.job = offers()[0];
  for (let i of [93, 94, 95, 78]) travel(i);
  assert.equal(s.cash, 500);
  assert.equal(s.b.kind, 0);
  assert.equal(route(friends()[0], 317).at(-1), 317);
  assert(!clear(189, 193));
  assert(clear(242, 245));
  let rifle = friends()[1];
  hit(rifle);
  assert(rifle.half);
  assert.equal(power(rifle), 3);
  let chief = enemies()[0],
    gun = friends()[2];
  gun.p = chief.p - 1;
  Math.random = () => 0;
  fire(gun, chief, false);
  assert(chief.half);
  friends()[4].p = chief.p - 1;
  fire(friends()[4], chief, false);
  check();
  assert(s.b.secured);
  assert.equal(s.cash, 500);
  assert(radioVictory());
  assert.equal(s.b.debrief.outcome, "Victory");
  s = JSON.parse(JSON.stringify(s));
  assert(!radioVictory());
  assert.equal(s.b.debrief.credits, 680);
  returnToMap();
  assert(!s.b);
  assert.equal(s.cash, 1180);
  assert.equal(s.rep, 1);
  assert.equal(s.team[1].xp, 1);
  for (let k of [1, 2]) {
    s.job = { kind: k, pay: 100 };
    deploy(k);
    const defender = friends()[0];
    defender.p = s.b.goal;
    check();
    check();
    assert.equal(s.b.held, 0);
    countHold();
    countHold();
    assert.equal(s.b.held, 2);
    assert(!radioVictory());
    defender.broken = true;
    check();
    assert.equal(s.b.held, 0);
    defender.broken = false;
    countHold();
    defender.p--;
    check();
    assert.equal(s.b.held, 0);
    defender.p = s.b.goal;
    countHold();
    countHold();
    countHold();
    defender.p--;
    check();
    assert(s.b.secured);
    assert(radioVictory());
    assert(!radioVictory());
    returnToMap();
  }
  assert.equal(s.intel, 3);
  s.pos = 92;
  s.job = offers().find((o) => o.kind === 8);
  deploy(8);
  let before = s.cash;
  friends()[0].p = s.b.goal;
  countHold();
  countHold();
  countHold();
  radioVictory();
  assert.equal(s.cash, before + 3200);
  assert.equal(s.intel, 0);
  returnToMap();
  deploy(9);
  finish("Withdrawal");
  assert.equal(s.b.debrief.outcome, "Withdrawal");
  returnToMap();
  assert.equal(s.pos, 92);
  for (let i = 0; i < 20; i++) hire(0);
  assert.equal(s.team.length, 16);

  // Roll exactly once per exposed counter, including living defenders on loss.
  s = fresh();
  deploy(9);
  const escaped = friends()[0];
  escaped.broken = true;
  escaped.p = 300;
  assert(flee(escaped));
  hit(friends()[2]);
  let rolls = [0.499, 0.5, 0, 0.75];
  Math.random = () => rolls.shift();
  finish("Defeat");
  assert.equal(rolls.length, 0);
  assert.equal(s.b.debrief.outcome, "Defeat");
  assert.equal(s.b.debrief.details.length, 3);
  returnToMap();
  assert.deepEqual(s.triage, { returned: 1, wounded: 1, lost: 1, escaped: 1 });
  assert.equal(s.team[0].t, 1);
  assert.equal(s.team[2].readyDay, 6);
  Math.random = () => 0.65;
  deploy(9);
  assert.equal(friends().length, 2);
  hit(friends()[0]);
  s = JSON.parse(JSON.stringify(s));
  rolls = [0.7499, 0.999];
  Math.random = () => rolls.shift();
  finish("Victory");
  returnToMap();
  assert.equal(s.team[0].readyDay, 11);
  assert.equal(s.team[1].xp, 1);
  assert.equal(s.team[2].readyDay, 6);
  for (let i = 0; i < 4; i++) advanceDay();
  assert.equal(available().length, 1);
  advanceDay();
  assert.equal(available().length, 2);
  for (let i = 0; i < 5; i++) advanceDay();
  assert.equal(available().length, 3);
}
