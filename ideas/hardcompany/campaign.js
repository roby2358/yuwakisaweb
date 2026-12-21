const towns = {
    92: "Dusthaven",
    47: "Switchback",
    201: "The Kilns",
    155: "Mercy",
  },
  sites = {
    78: "Radio Hill",
    171: "Glass Flats",
    116: "Red Quarry",
    34: "Old Pump",
    211: "Silo Nine",
    62: "Deadfall",
    146: "Scrap Yard",
    196: "The Cut",
    103: "Vault 07",
  };
const types = [
  // name, fire, range, morale, speed, price, reputation
  ["Rifles", 5, 5, 7, 4, 210, 0],
  ["Leader", 2, 4, 9, 5, 280, 0],
  ["Machine gun", 8, 8, 7, 3, 390, 1],
  ["Motorcycles", 3, 4, 6, 8, 290, 0],
  ["Technical", 9, 7, 8, 7, 670, 2],
  ["Veterans", 7, 6, 9, 5, 540, 3],
  ["Raider", 3, 4, 6, 4],
  ["Burrower", 6, 1, 7, 6],
  ["Mutant", 5, 2, 7, 5],
  ["Sentry bot", 6, 6, 9, 3],
  ["Rival", 5, 5, 7, 4],
];
// Positions are the mission IDs stored in campaign saves.
const HOLD_ROUNDS = 3;
const bountyTarget = () => enemies().find((u) => u.id === 20);
const missions = [
  {
    name: "Bounty",
    goal: "Kill the marked outlaw",
    site: 78,
    species: 6,
    target: bountyTarget,
    won: () => !bountyTarget(),
  },
  { name: "Salvage", goal: "Secure the crate", site: 171, hold: true },
  {
    name: "Extermination",
    goal: "Destroy the nest at close range",
    site: 116,
    hold: true,
    species: 7,
  },
  {
    name: "Escort",
    goal: "Lead the convoy to the marker",
    site: 34,
    convoy: true,
    step(b, u) {
      if (dist(b.convoy, u.p) <= 1) b.convoy = u.p;
    },
    won: (b) => b.convoy === b.goal,
  },
  {
    name: "Rescue",
    goal: "Reach the captives and return west",
    site: 211,
    step(b, u) {
      if (u.p === b.goal && !b.rescue) b.rescue = u.id + 1;
    },
    won: (b) =>
      friends().some(
        (u) => u.id + 1 === b.rescue && !u.broken && u.p % 30 <= 4,
      ),
  },
  {
    name: "Defense",
    goal: "Secure the post",
    site: 62,
    hold: true,
    defend: true,
  },
  {
    name: "Raid",
    goal: "Demolish the relay at close range",
    site: 146,
    hold: true,
  },
  { name: "Recon", goal: "Reach the lookout", site: 196, hold: true },
  {
    name: "Treasure hunt",
    goal: "Recover the vault core",
    site: 103,
    hold: true,
    vault: true,
    species: 9,
    count: 8,
  },
  {
    name: "Ambush",
    goal: "Eliminate the attackers",
    ambush: true,
    count: 3,
    won: () => !enemies().length,
  },
];
const mission = () => missions[s.b.kind];
const hasMarker = (rule) => !rule.target && !rule.ambush;
const fresh = () => ({
  day: 1,
  cash: 850,
  rep: 0,
  intel: 0,
  pos: 92,
  home: 92,
  team: [1, 0, 0, 3].map((t) => ({ t, xp: 0 })),
  log: ["Company formed at Dusthaven."],
});
let s = fresh(),
  tab = 0,
  sel = 0,
  busy = false;
try {
  s = JSON.parse(localStorage.hardCompany1) || s;
} catch {}
const battle = () => s.b,
  units = () => s.b?.units || [],
  friends = () => units().filter((u) => !u.foe),
  enemies = () => units().filter((u) => u.foe);
const width = () => (battle() ? 30 : 18),
  hex = (i) =>
    new Hex(
      (i % width()) - Math.floor(i / width() / 2),
      Math.floor(i / width()),
    ),
  idx = (h) => h.q + Math.floor(h.r / 2) + width() * h.r;
const dist = (a, b) => hex(a).distance(hex(b)),
  near = (i) =>
    hex(i)
      .neighbors()
      .map(idx)
      .filter((j) => j >= 0 && j < (battle() ? 600 : 234) && dist(i, j) == 1);
const pick = (a) => a[Math.floor(Math.random() * a.length)],
  dice = () => 1 + Math.floor(Math.random() * 6),
  roll = () => dice() + dice();
function note(msg) {
  s.log.unshift(msg);
  s.log.length = Math.min(45, s.log.length);
}
function offers() {
  let n = Object.keys(towns).indexOf(String(s.pos)),
    offset = ((n + 3) * 2 + s.rep) % 8;
  return [0, 1, ...(s.rep >= 2 ? [2] : []), ...(s.intel >= 3 ? [8] : [])].map(
    (k) => {
      let kind = k === 8 ? 8 : (offset + k) % 8;
      // First job is just a few days east of home
      const site = missions[kind].site;
      return {
        kind,
        site,
        pay:
          k === 8 ? 3200 : 500 + 45 * dist(s.pos, site) + s.rep * 35 + k * 90,
      };
    },
  );
}
function hire(t) {
  const price = types[t][5];
  if (
    s.b ||
    !towns[s.pos] ||
    s.cash < price ||
    s.team.length >= 16 ||
    s.rep < types[t][6]
  )
    return;
  s.cash -= price;
  s.team.push({ t, xp: t === 5 ? 3 : 0 });
  note(types[t][0] + " joined the company.");
}
const REPLACEMENT_COST = 90;
function reinforce(index) {
  const u = s.team[index];
  if (
    s.b ||
    !towns[s.pos] ||
    !u?.half ||
    u.readyDay ||
    s.cash < REPLACEMENT_COST
  )
    return;
  s.cash -= REPLACEMENT_COST;
  u.half = false;
  note("Squad reinforced.");
}
const available = () => s.team.filter((u) => !u.readyDay);
function advanceDay() {
  s.day++;
  s.cash -= 35;
  for (const u of s.team)
    if (u.readyDay <= s.day) {
      delete u.readyDay;
      note(types[u.t][0] + " returned to service.");
    }
}
function travel(i) {
  if (s.b || !available().length) return;
  if (dist(s.pos, i) !== 1) return;
  s.pos = i;
  advanceDay();
  if (towns[i]) s.home = i;
  note(
    "Day " +
      s.day +
      " • " +
      (towns[i] || sites[i] || "On the road") +
      "  /  −35 cr",
  );
  if (s.job?.site === i) deploy(s.job.kind);
  else if (
    Math.min(...Object.keys(towns).map((j) => dist(+j, i))) > 3 &&
    Math.random() < 0.14
  )
    deploy(9);
}
function deploy(kind) {
  const rule = missions[kind];
  const goal = rule.defend ? 305 : 317;
  let ground = Array.from({ length: 600 }, (_, i) =>
    Math.random() < (s.pos % 2 ? 0.23 : 0.13) ? 1 : 0,
  );
  for (let c of [190, 405, 233, 471])
    for (let d of [0, 1, 2, 30, 32, 60, 61]) ground[c + d] = 2;
  ground[goal] = 0;
  s.b = {
    kind,
    goal,
    ground,
    round: 1,
    held: 0,
    secured: false,
    smoke: {},
    fled: [],
    units: s.team
      .map((u, id) => ({
        ...u,
        id,
        p: 30 * (8 + (id % 5)) + 4 - Math.floor(id / 5),
      }))
      .filter((u) => !u.readyDay),
    convoy: 304,
  };
  const t = rule.species ?? pick([6, 6, 7, 8, 10]);
  const count = rule.count ?? 4 + Math.min(3, Math.floor(s.rep / 3));
  for (let k = 0; k < count; k++) {
    units().push({
      id: 20 + k,
      t,
      foe: true,
      p: rule.ambush
        ? 310 + 30 * k
        : goal + (rule.defend ? 9 : 1) + [0, -31, 31, -59, 61, -89, 92, 3][k],
      hidden: k > 0,
    });
  }
  sel = 0;
  tab = 0;
  resetRound();
  note(rule.goal + ". Select a counter to begin.");
}
function resetRound() {
  for (let u of units()) {
    u.mp = u.broken ? 0 : types[u.t][4];
    u.moved = u.fired = false;
    if (u.jam && dice() > 2) u.jam = false;
  }
}
function leader(u) {
  return units().some(
    (v) =>
      v !== u &&
      v.foe === u.foe &&
      !v.broken &&
      v.t === 1 &&
      dist(u.p, v.p) <= 1,
  )
    ? 1
    : 0;
}
function clear(a, b) {
  let A = hex(a),
    B = hex(b),
    n = dist(a, b);
  for (let j = 1; j < n; j++) {
    let i = idx(
      Hex.round(A.q + ((B.q - A.q) * j) / n, A.r + ((B.r - A.r) * j) / n),
    );
    if (s.b.ground[i] === 2 || s.b.smoke[i]) return false;
  }
  return true;
}
function canFire(u, v) {
  return (
    u &&
    !u.fired &&
    !u.broken &&
    !u.jam &&
    dist(u.p, v.p) <= types[u.t][2] &&
    clear(u.p, v.p)
  );
}
const power = (u) =>
  Math.ceil(
    (types[u.t][1] + Math.min(3, Math.floor((u.xp || 0) / 2))) /
      (u.half ? 2 : 1) /
      (u.moved ? 2 : 1),
  );
function hit(v) {
  if (!v.half && [0, 5, 6, 10].includes(v.t)) {
    v.half = true;
    v.broken = true;
    note(types[v.t][0] + " reduced to half strength.");
  } else {
    s.b.units = units().filter((x) => x !== v);
    note(types[v.t][0] + (v.foe ? " eliminated." : " down • awaiting triage."));
  }
}
function fire(u, v, group) {
  let team = group
    ? units().filter((w) => w.foe === u.foe && w.p === u.p && canFire(w, v))
    : [u];
  let r = roll(),
    melee = dist(u.p, v.p) <= 1;
  let score =
    team.reduce((n, w) => n + power(w), 0) +
    leader(u) +
    (melee ? 4 : 0) -
    r -
    (melee
      ? 0
      : s.b.ground[v.p] + (s.b.smoke[v.p] ? 3 : 0) + (v.hidden ? 2 : 0));
  for (let w of team) {
    w.fired = true;
    w.hidden = false;
    if (r === 12 && [2, 4, 9].includes(w.t)) w.jam = true;
  }
  v.hidden = false;
  note(
    types[u.t][0] +
      " → " +
      types[v.t][0] +
      " • rolled " +
      r +
      (score < -3 ? " • miss" : " • under fire"),
  );
  if (
    score >= 3 ||
    (score >= -3 && roll() > types[v.t][3] + leader(v) - Math.max(0, score))
  ) {
    if (score >= 3 || v.broken || melee) hit(v);
    else {
      v.broken = true;
      v.mp = 0;
      note(types[v.t][0] + " broke morale.");
    }
  }
  effect(v.p, melee);
}
function passable(u, i) {
  const at = units().filter((v) => v.p === i);
  return at.length < 3 && !at.some((v) => v.foe !== u.foe);
}
function reachable(u) {
  let budget = new Map([[u.p, u.mp]]),
    queue = [u.p];
  for (let p of queue)
    for (let i of near(p)) {
      let left = budget.get(p) - 1 - Number(!!s.b.ground[i]);
      if (left > (budget.get(i) ?? -1) && passable(u, i)) {
        budget.set(i, left);
        queue.push(i);
      }
    }
  budget.delete(u.p);
  return budget.keys();
}
function route(u, i) {
  return (
    findPath(
      hex(u.p),
      hex(i),
      (q, r) => {
        let x = q + Math.floor(r / 2);
        return x >= 0 && x < 30 && r >= 0 && r < 20 && passable(u, r * 30 + x);
      },
      (q, r) => 1 + Number(!!s.b.ground[idx({ q, r })]),
      999,
    )
      ?.slice(1)
      .map(idx) || []
  );
}
// An armed order consumes one click. Invalid targets cancel it without
// spending a shot or movement points.
const orderActions = {
  select({ u, stack }) {
    sel = stack[(stack.indexOf(u) + 1) % stack.length].id;
    tab = 0;
  },
  smoke({ u, i }) {
    if (dist(i, u.p) > 3) return note("Smoke must land within three hexes.");
    s.b.smoke[i] = true;
    u.fired = true;
    note("Smoke laid until next round.");
  },
  stack({ u, i, stack }) {
    if (stack.includes(u) || stack.length >= 3)
      return note("Choose another friendly stack with room.");
    move(u, i);
  },
  move({ u, i }) {
    move(u, i);
  },
  shoot({ u, target, order }) {
    if (!canFire(u, target))
      return note("Choose a hostile in range and line of sight.");
    fire(u, target, order === "group");
  },
};
const orderTransitions = {
  normal: { friendly: "select", hostile: "shoot", terrain: "move" },
  group: { hostile: "shoot" },
  stack: { friendly: "stack" },
  smoke: { friendly: "smoke", hostile: "smoke", terrain: "smoke" },
};
function issueOrder(u, i, order) {
  if (busy || !s.b || s.b.debrief || !friends().includes(u)) return;
  const stack = friends().filter((v) => v.p === i);
  const target = enemies().find((v) => v.p === i);
  const event = target ? "hostile" : stack.length ? "friendly" : "terrain";
  const action = orderTransitions[order]?.[event];
  if (!action) return note("Invalid target • order cancelled.");
  if (action !== "select" && (u.fired || u.broken))
    return note("Unit cannot act this round.");
  orderActions[action]({ u, i, stack, target, order });
  check();
}
function move(u, i) {
  for (let p of route(u, i)) {
    let cost = 1 + Number(!!s.b.ground[p]);
    if (cost > u.mp || u.broken || !units().includes(u)) break;
    u.mp -= cost;
    u.p = p;
    u.moved = true;
    u.hidden = false;
    let opp = u.foe ? friends() : enemies();
    for (let v of opp)
      if (canFire(v, u) && units().includes(u) && !u.broken) fire(v, u, false);
    if (!u.foe && units().includes(u) && !u.broken) {
      let b = s.b;
      const rule = mission();
      rule.step?.(b, u);
      if (p === b.goal && hasMarker(rule) && !rule.defend) break;
    }
  }
}
const holding = () => friends().some((u) => u.p === s.b.goal && !u.broken);

// Only defeat interrupts the current action. Victory waits for the radio order.
function check() {
  const b = s.b;
  if (!friends().length) return finish("Defeat");
  if (b.secured) return;
  if (mission().defend && enemies().some((v) => !v.broken && v.p === b.goal))
    return finish("Defeat");
  if (b.rescue && !friends().some((u) => u.id + 1 === b.rescue)) b.rescue = 0;
  if (mission().hold) {
    if (!holding() && b.held) {
      b.held = 0;
      note("Objective lost • hold reset");
    }
    if (b.held !== HOLD_ROUNDS) return;
  } else if (!mission().won(b)) return;
  b.secured = true;
  note("Objective secured • Radio in victory when ready.");
}

// Count once after hostile fire, before a broken defender can rally.
function countHold() {
  const b = s.b;
  if (b.secured || !mission().hold) return;
  if (holding()) b.held = (b.held || 0) + 1;
  check();
}
function radioVictory() {
  if (!busy && s.b?.secured) return finish("Victory");
}
function returnToMap() {
  if (!s.b?.debrief) return;
  delete s.b;
  tab = 0;
}
function finish(outcome) {
  if (!s.b || s.b.debrief) return;
  const cashBefore = s.cash;
  const result = {
    outcome,
    location: sites[s.pos] || towns[s.pos] || "Open wastes",
    details: [],
  };
  const win = outcome === "Victory";
  resolveTriage(win, result);
  applyOutcome(win, result);
  result.credits = s.cash - cashBefore;
  s.b.debrief = result;
  tab = 0;
  return true;
}
function resolveTriage(win, result) {
  const report = {
    returned: 0,
    wounded: 0,
    lost: 0,
    escaped: s.b.fled?.length || 0,
  };
  // The pre-battle roster includes the counters removed from the map.
  s.team = s.team.flatMap((original, id) => {
    if (original.readyDay) return [original];
    const escaped = s.b.fled?.find((u) => u.id === id);
    const survivor = friends().find((u) => u.id === id);
    const { t, xp, half } = escaped || survivor || original;
    if (escaped || (win && survivor))
      return [{ t, xp: xp + (win && !escaped ? 1 : 0), half }];
    const unit = { t, xp, half };
    const roll = Math.random();
    const name = id + 1 + ". " + types[t][0];
    if (roll < 0.5) {
      report.returned++;
      result.details.push([name, "Back in service"]);
    } else if (roll < 0.75) {
      unit.readyDay = s.day + 4 + dice();
      report.wounded++;
      result.details.push([name, "Returns day " + unit.readyDay]);
      note(types[t][0] + " • incapacitated until day " + unit.readyDay);
    } else {
      report.lost++;
      result.details.push([name, "Permanently lost"]);
      note(types[t][0] + " • permanently lost");
      return [];
    }
    return [unit];
  });
  s.triage = report;
  note(
    "Triage • " +
      report.returned +
      " returned, " +
      report.wounded +
      " incapacitated, " +
      report.lost +
      " lost, " +
      report.escaped +
      " escaped.",
  );
}
function applyOutcome(win, result) {
  const rule = mission();
  const pay = win ? (rule.ambush ? 100 : s.job.pay) : 0;
  if (win) {
    s.cash += pay;
    if (!rule.ambush) {
      s.rep++;
      s.intel = rule.vault ? 0 : Math.min(3, s.intel + 1);
      s.job = null;
    }
  } else {
    s.cash -= 150;
    s.pos = s.home;
    if (!rule.ambush) s.job = null;
  }
  if (!s.team.length) {
    s.team = [{ t: 0, xp: 0 }];
    result.emergency = true;
    s.cash -= 210;
    note("Emergency rifles hired • −210 cr");
  }
  note(
    win
      ? "Success • +" + pay + " cr"
      : "Regrouped at " + towns[s.home] + " • −150 cr",
  );
}
function flee(u) {
  if (u.foe || !u.broken || u.p % 30 !== 0) return false;
  (s.b.fled ??= []).push(u);
  s.b.units = units().filter((v) => v !== u);
  note(types[u.t][0] + " escaped west during rout.");
  return true;
}
async function enemyTurn() {
  if (!s.b || s.b.debrief || busy) return;
  busy = true;
  try {
    draw();
    for (let v of enemies()) {
      if (v.broken || v.fired) continue;
      actEnemy(v);
      if (s.b.debrief) break;
      draw();
      await new Promise((r) => setTimeout(r, 300));
    }
    if (!s.b.debrief) endRound();
  } finally {
    busy = false;
    draw();
  }
}

function actEnemy(v) {
  const closest = () =>
    friends().sort((a, b) => dist(v.p, a.p) - dist(v.p, b.p))[0];
  const target = closest();
  const objective = mission().defend && !s.b.secured;
  if (objective && passable(v, s.b.goal)) {
    move(v, s.b.goal);
  } else if (!canFire(v, target)) {
    const approach = near(target.p)
      .filter((i) => passable(v, i))
      .sort((a, b) => dist(v.p, a) - dist(v.p, b))[0];
    if (approach != null && !(v.t === 7 && dist(v.p, target.p) > 15))
      move(v, approach);
  }
  if (check()) return;
  const victim = closest();
  if (units().includes(v) && canFire(v, victim)) fire(v, victim, false);
  check();
}
function endRound() {
  countHold();
  for (let u of units().filter((u) => u.broken)) {
    if (flee(u)) continue;
    let foes = u.foe ? friends() : enemies();
    let safety = (p) =>
      Math.min(40, ...foes.map((v) => dist(p, v.p))) +
      s.b.ground[p] -
      (u.foe ? 0 : (p % 30) * 1.1);
    let escape = near(u.p)
      .filter((i) => !units().some((v) => v.p === i))
      .sort((a, b) => safety(b) - safety(a))[0];
    if (escape != null && safety(escape) > safety(u.p)) u.p = escape;
    if (flee(u)) continue;
    if (roll() <= types[u.t][3] + leader(u)) u.broken = false;
  }
  if (!friends().length) return check();
  s.b.round++;
  s.b.smoke = {};
  resetRound();
  check();
}
