const $ = (x) => document.querySelector(x),
  selected = () => friends().find((u) => u.id === sel) || friends()[0];
let order = "normal",
  audio,
  volume;
function tone(freq, duration, level) {
  if (!audio) return;
  let osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.frequency.value = freq;
  osc.frequency.exponentialRampToValueAtTime(
    freq * 0.3,
    audio.currentTime + duration,
  );
  gain.gain.value = level;
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  osc.connect(gain).connect(volume);
  osc.start();
  osc.stop(audio.currentTime + duration);
}
$("#audio").onclick = () => {
  if (!audio) {
    audio = new AudioContext();
    volume = audio.createGain();
    volume.connect(audio.destination);
    let buffer = audio.createBuffer(1, audio.sampleRate * 5, audio.sampleRate);
    let data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] =
        (Math.random() - 0.5) *
        0.14 *
        (1 + 0.4 * Math.sin((2 * Math.PI * i) / data.length));
    let wind = audio.createBufferSource(),
      filter = audio.createBiquadFilter();
    filter.frequency.value = 460;
    wind.buffer = buffer;
    wind.loop = true;
    wind.connect(filter).connect(volume);
    wind.start();
  } else volume.gain.value = 1 - volume.gain.value;
  $("#audio").textContent = volume.gain.value ? "♫ ON" : "♫ OFF";
  tone(420, 0.18, 0.05);
};
function effect(p, close) {
  tone(close ? 150 : 360, 0.26, 0.18);
  let flash = document.createElement("div"),
    [x, y] = xy(p);
  flash.style.cssText =
    "position:absolute;width:80px;height:80px;border-radius:50%;background:radial-gradient(white,#ff8b23,transparent 70%);pointer-events:none;left:" +
    ((x - camera.x) * camera.k + frame.clientWidth / 2 - 40) +
    "px;top:" +
    ((y - camera.y) * camera.k + frame.clientHeight / 2 - 40) +
    "px";
  frame.append(flash);
  flash
    .animate([{ opacity: 1 }, { opacity: 0, transform: "scale(1.6)" }], 350)
    .finished.then(() => flash.remove());
}
const btn = (name, cmd) => button(name, cmd, "", false);
const primary = (name, cmd) => button(name, cmd, "primary", false);
const button = (name, cmd, cls, disabled) =>
  `<button class="${cls}" data-cmd="${cmd}" ${disabled || busy ? "disabled" : ""}>${name}</button>`;
function contract(j, i) {
  return `<div class="card"><label>${missions[j.kind].name} &nbsp; / &nbsp; ${dist(s.pos, j.site)} days</label><h3>${sites[j.site]}</h3><p>${missions[j.kind].goal}${missions[j.kind].hold ? " • Hold for " + HOLD_ROUNDS + " rounds" : ""}.<br><b>+${j.pay} cr</b></p>${i == null ? btn("Locate", "locate") + " " + btn("Abandon", "abandon") : primary("Accept contract", "take " + i)}</div>`;
}
const orderHints = {
  normal:
    "Gold shows movement. Shoot a red-ringed hostile. Click a stack to cycle. Stack via Company.",
  smoke: "Choose a hex within 3.",
  stack: "Click a friendly hex to join it.",
  group: "Shoot with all ready counters here.",
};
function objectivePanel(b) {
  if (b.secured)
    return `<p><b>Objective secured</b> • Keep fighting or report success.</p>${primary("Radio in victory", "radio")}`;
  const goal = b.rescue
    ? "Return unit " +
      b.rescue +
      " to the western staging area (first five columns)"
    : mission().goal;
  const hold = mission().hold
    ? `<label>Hold • ${b.held} / ${HOLD_ROUNDS} rounds</label>Keep an unbroken unit on the objective through enemy fire.`
    : "";
  return `<p>${goal}. ${btn("◎", "locate")}</p>${hold}`;
}
function unitStatus(u) {
  if (u.broken) return "Broken • awaiting rally";
  if (u.jam) return "Weapon jammed";
  if (u.fired) return "Fired • holding";
  return u.moved ? "Advancing • half fire" : "Ready to fire or move";
}
function command() {
  const u = selected(),
    b = s.b;
  const { name, range, morale } = types[u.t];
  const action = (title, id) =>
    button(title, id, order === id ? "on" : "", u.fired || u.broken);
  return `<label>Round ${b.round} / ${busy ? "Hostile activity" : "Your orders"}</label>
 <h2>${mission().name}</h2>${objectivePanel(b)}
 <div class="card"><label>Unit ${u.id + 1} / ${u.mp} MP</label><h3>${name} ${u.half ? "½" : ""}</h3>
 <p>${power(u)} fire • ${range} range • ${morale} morale<br>${unitStatus(u)}</p>
 ${btn("Next", "next")} ${action("Group", "group")} ${action("Smoke", "smoke")}
 </div><p>${orderHints[order]}</p>
 ${button("End round", "end", b.secured ? "" : "primary", false)}${btn("Withdraw −" + WITHDRAWAL_COST, "retreat")}`;
}
function triagePanel() {
  const r = s.triage;
  if (!r) return "";
  return `<div class="card"><label>Last battle • triage</label>${r.returned} returned • ${r.wounded} incapacitated<br>${r.lost} permanently lost • ${r.escaped} escaped</div>`;
}
function rosterRow(u, i) {
  const { name, fire, range, morale } = types[u.t];
  let status = [fire, range, morale].join(" / ");
  if (u.readyDay)
    status = "Incapacitated • " + (u.readyDay - s.day) + " days left";
  if (u.broken) status = "Broken";
  let action = "";
  if (s.b) action = btn("Select", "select " + u.id);
  else if (towns[s.pos] && u.half && !u.readyDay)
    action = button(
      "+ " + REPLACEMENT_COST + " cr",
      "replace " + i,
      "",
      s.cash < REPLACEMENT_COST,
    );
  return `<div class="row"><div><strong>${(u.id ?? i) + 1}. ${name} ${u.half ? "½" : ""}</strong><small>${u.xp} XP • ${status}</small></div>${action}</div>`;
}
function recruitRow({ name, fire, range, morale, mp, cost, rep, id }) {
  const locked = rep > s.rep;
  const action = button(
    locked ? "Rep " + rep : cost + " cr",
    "hire " + id,
    "",
    !canHire(id),
  );
  return `<div class="row"><div>${name}<small>${fire} / ${range} / ${morale} • ${mp} MP</small></div>${action}</div>`;
}
function rosterPanel() {
  const team = s.b ? friends() : s.team;
  const roster =
    `<label>Ready • ${s.b ? team.length : available().length} / ${s.team.length}</label><h2>Company</h2>` +
    team.map(rosterRow).join("");
  if (s.b) return roster + primary("Stack selected unit", "stack");
  if (!towns[s.pos])
    return roster + "<p>Recruit and reinforce in a settlement.</p>";
  return (
    roster +
    "<hr><label>Recruit • fire / range / morale</label>" +
    recruits.map(recruitRow).join("")
  );
}
function panel() {
  const home = towns[s.pos];
  if (tab === 2)
    return "<h2>Field log</h2>" + s.log.map((m) => "<p>" + m + "</p>").join("");
  if (tab === 1) return rosterPanel();
  if (s.b) return command();
  return `<label>${home ? "Settlement • friendly" : "Field position"}</label><h2>${home || sites[s.pos] || "Open wastes"}</h2>
 <p>${home ? "Recruit and reinforce in Company." : "Reach a flagged town for work and replacements."} Travel costs ${DAILY_COST} cr per hex.</p>
 ${triagePanel()}
 ${available().length ? "" : "<p>No units fit for duty. Recruit or wait for recovery.</p>" + primary("Wait one day −" + DAILY_COST + " cr", "wait")}
 <hr><label>${s.job ? "Active contract" : home ? "Contract board" : "No active contract"}</label>
 ${s.job ? contract(s.job, null) : home ? offers().map(contract).join("") : ""}
 <hr><label>Vault intelligence • ${s.intel} / 3</label><p>${s.intel === 3 ? "Vault 07 located. Claim the expedition at any town." : "Complete three contracts to triangulate a pre-collapse arsenal."}</p>`;
}
function showDebrief() {
  const modal = $("#debrief"),
    b = s.b,
    d = b.debrief;
  const win = d.outcome === "Victory";
  modal.innerHTML = `
  <label>Debrief • Day ${s.day} / Round ${b.round}</label>
  <h2 id="outcome">${d.outcome}</h2>
  <strong>${mission().name} • ${d.location}</strong>
  <div class="card">
    <label>Net credits</label>
    <h3>${d.credits > 0 ? "+" : ""}${d.credits} cr</h3>
    ${win ? (mission().ambush ? "Ambush cleared" : "+1 reputation • " + s.intel + "/3 vault intel") + " • +1 XP per survivor on the field" : "Regrouped at " + towns[s.home] + " (−" + WITHDRAWAL_COST + " cr)"}
    ${d.emergency ? "<br>Emergency rifles hired (−" + types[RIFLES].cost + " cr)" : ""}
  </div>
  <label>Company • ${available().length} ready / ${s.team.length} on roster</label>
  <p>${s.triage.returned} returned • ${s.triage.wounded} incapacitated • ${s.triage.lost} lost • ${s.triage.escaped} escaped</p>
  ${d.details.map(([name, status]) => `<div class="row"><span>${name}</span><strong>${status}</strong></div>`).join("")}
  ${primary("Return to strategic map", "return")}`;
  modal.oncancel = (e) => e.preventDefault();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
const SAVE_KEY = "hardCompany1";
let saveProtected = false;
function validCampaign(data) {
  if (
    !data ||
    !Array.isArray(data.log) ||
    !Array.isArray(data.team) ||
    !data.team.length
  )
    return false;
  if (
    ![data.day, data.cash, data.rep, data.intel, data.pos, data.home].every(
      Number.isInteger,
    )
  )
    return false;
  if (
    !data.team.every(
      (u) => Number.isFinite(types[u?.t]?.cost) && Number.isInteger(u.xp),
    )
  )
    return false;
  if (data.job && (!missions[data.job.kind] || !Number.isFinite(data.job.pay)))
    return false;
  return !data.b || validBattle(data);
}
function validBattle(data) {
  const b = data.b;
  if (
    !Number.isInteger(b.kind) ||
    !missions[b.kind] ||
    !Number.isInteger(b.round) ||
    !Number.isInteger(b.goal) ||
    !Array.isArray(b.ground) ||
    b.ground.length !== 600 ||
    !b.smoke ||
    !Array.isArray(b.units)
  )
    return false;
  if (
    !b.units.every(
      (u) =>
        Number.isInteger(u?.t) &&
        types[u.t] &&
        Number.isInteger(u.id) &&
        Number.isInteger(u.p),
    )
  )
    return false;
  if (b.debrief) return !!data.triage && Array.isArray(b.debrief.details);
  return (
    b.units.some((u) => !u.foe) &&
    (missions[b.kind].ambush || data.job?.kind === b.kind)
  );
}
function loadCampaign() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw === null) return;
    const data = JSON.parse(raw);
    if (!validCampaign(data)) throw new Error("Invalid campaign");
    s = data;
  } catch {
    saveProtected = true;
  }
}
function saveCampaign() {
  if (saveProtected)
    return "Save protected • could not load. New progress is temporary until you reset in Guide.";
  if (busy) return "";
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    return "";
  } catch {
    return "Autosave unavailable • progress may be lost on reload.";
  }
}
function draw() {
  const warning = saveCampaign();
  if (s.b && selected()) sel = selected().id;
  $("#stats").innerHTML = [
    ["Day", String(s.day).padStart(3, "0")],
    ["Treasury", s.cash + " cr"],
    ["Reputation", "★ " + s.rep],
    [
      "Ready",
      (s.b && !s.b.debrief ? friends() : available()).length +
        " / " +
        s.team.length,
    ],
  ]
    .map(([l, v]) => `<div><small>${l}</small>${v}</div>`)
    .join("");
  $("#bar").innerHTML = s.b
    ? "<b>Combat • " +
      (s.b.debrief?.location || sites[s.pos] || "Wastes") +
      "</b><span>" +
      enemies().length +
      " hostiles</span>"
    : "<b>Sector 01 &nbsp; / &nbsp; The Ash Basin</b><span>1 HEX = 1 DAY</span>";
  $("#status").innerHTML =
    "<b>▸ " +
    (warning || s.log[0]) +
    "</b><span>" +
    (s.b ? "Drag to pan • scroll to zoom" : "Click a lit hex to travel") +
    "</span>";
  $("nav").innerHTML = [s.b ? "Orders" : "Operations", "Company", "Log"]
    .map((n, i) => button(n, "tab " + i, i === tab ? "on" : "", false))
    .join("");
  $("article").innerHTML = s.b?.debrief ? "<h2>Engagement ended</h2>" : panel();
  if (s.b?.debrief) showDebrief();
  paint();
}
// Derive the command phase from the live game so a reload cannot restore
// an input mode that contradicts the board.
function commandPhase() {
  if (busy) return "enemy";
  if (s.b?.debrief) return "debrief";
  return s.b ? "orders" : "travel";
}
function focusCell(i) {
  [camera.x, camera.y] = xy(i);
  view();
}
function selectUnit(id) {
  const unit = friends().find((u) => u.id === id);
  if (!unit) return;
  sel = id;
  tab = 0;
  focusCell(unit.p);
}
function armOrder(name) {
  order = name;
  tab = 0;
}
function takeContract(index) {
  if (s.job || !towns[s.pos]) return;
  const offer = offers()[index];
  if (!offer) return;
  s.job = offer;
  note("Contract signed • " + sites[offer.site]);
}
function resetGame() {
  if (!confirm("Erase this campaign and start again?")) return;
  saveProtected = false;
  s = fresh();
  tab = 0;
  $("dialog").close();
  center();
}
function withdraw() {
  const prompt = `Withdraw for ${WITHDRAWAL_COST} credits? All deployed units except those who escaped during rout face triage, including survivors.`;
  if (confirm(prompt)) finish("Withdrawal");
}
const sharedCommands = {
  tab: (index) => {
    tab = index;
  },
  close: () => $("dialog").close(),
  reset: resetGame,
};
const commands = {
  travel: {
    ...sharedCommands,
    wait: () => {
      if (!available().length) advanceDay();
    },
    take: takeContract,
    hire,
    replace: reinforce,
    abandon: () => {
      if (confirm("Abandon this contract?")) s.job = null;
    },
    locate: () => {
      if (s.job) focusCell(s.job.site);
    },
  },
  orders: {
    ...sharedCommands,
    locate: () => focusCell(mission().target?.()?.p ?? s.b.goal),
    select: selectUnit,
    next: () => {
      const squad = friends();
      selectUnit(squad[(squad.indexOf(selected()) + 1) % squad.length].id);
    },
    group: () => armOrder("group"),
    smoke: () => armOrder("smoke"),
    stack: () => armOrder("stack"),
    radio: radioVictory,
    end: enemyTurn,
    retreat: withdraw,
  },
  enemy: {},
  debrief: {
    return: () => {
      $("#debrief").close();
      returnToMap();
    },
  },
};
function clickCell(i) {
  const phase = commandPhase();
  if (phase === "travel") {
    travel(i);
    tone(230, 0.1, 0.05);
  } else if (phase === "orders") issueOrder(selected(), i, order);
  else return;
  order = "normal";
  draw();
}
document.body.addEventListener("click", (e) => {
  const value = e.target.dataset.cmd;
  if (!value) return;
  const [cmd, argument] = value.split(" ");
  const actions = commands[commandPhase()];
  if (!Object.hasOwn(actions, cmd)) return;
  const action = actions[cmd];
  order = "normal";
  tone(550, 0.07, 0.05);
  if (argument === undefined) action();
  else action(Number(argument));
  if (busy) return;
  draw();
  if (cmd === "tab") $("article").scrollTop = 0;
});
$("#guide").onclick = () => {
  if (busy) return;
  $("dialog").innerHTML =
    `<h2>Field manual</h2><p>Choose a contract, then click adjacent gold hexes to travel. The chevrons are your company. Flags mark towns. Beyond three hexes from town, expect ambushes. Debt prevents purchases. The game saves locally.</p>
 <p>For hold missions, keep at least one unbroken unit on the marker through three consecutive enemy phases. Leaving it undefended resets progress. Once secured, use Radio in victory to collect payment. You can keep fighting, but casualties still count.</p>
 <p>Drag and scroll to navigate. ◎ fits the map. In combat select a green counter and click a destination. Movement stops at your allowance. Scrub and buildings cost 2 MP and protect defenders. Buildings block sight.</p>
 <p>Fire before moving to use full power, or after for half. Click an orange counter to shoot. Adjacent attacks gain +4. Units automatically fire once at moving targets. Leaders aid adjacent troops. Low rolls favor the shooter. Smoke blocks sight. Broken units rout and attempt to rally each round.</p>
 <p>Broken units that rout off the west edge escape safely. After victory, eliminated counters face triage. On defeat or withdrawal, every deployed counter that did not escape faces triage. Half return immediately, 25% recover after 5–10 strategic days and 25% are lost permanently.</p>
 <p>To stack up to three counters, select a unit, open Company, choose Stack and click a friendly hex. Group combines their fire. Every two wins adds one firepower up to +3. Losing the entire roster hires emergency rifles on credit.</p>${btn("Close", "close")} ${btn("New campaign", "reset")}`;
  $("dialog").showModal();
};
loadCampaign();
draw();
