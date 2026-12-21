const $ = (x) => document.querySelector(x),
  selected = () => friends().find((u) => u.id === sel) || friends()[0];
let order = "",
  audio,
  volume;
function tone(freq, duration, level = 0.05) {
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
  tone(420, 0.18);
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
const btn = (name, cmd, cls = "", disabled = false) =>
  `<button class="${cls}" data-cmd="${cmd}" ${disabled || busy ? "disabled" : ""}>${name}</button>`;
function contract(j, i) {
  return `<div class="card"><label>${jobs[j.kind]} &nbsp; / &nbsp; ${dist(s.pos, j.site)} days</label><h3>${sites[j.site]}</h3><p>${goals[j.kind]}${requiresHold(j.kind) ? " • Hold for 3 rounds" : ""}.<br><b>+${j.pay} cr</b></p>${i == null ? btn("Locate", "locate") + " " + btn("Abandon", "abandon") : btn("Accept contract", "take " + i, "primary")}</div>`;
}
function command() {
  let u = selected(),
    b = s.b;
  return `<label>Round ${b.round} / ${busy ? "Hostile activity" : "Your orders"}</label><h2>${jobs[b.kind]}</h2>${b.secured ? `<p><b>Objective secured</b> • Keep fighting or report success.</p>${btn("Radio in victory", "radio", "primary")}` : `<p>${b.rescue ? "Return unit " + b.rescue + " to the western staging area (first five columns)" : goals[b.kind]}. ${btn("◎", "locate")}</p>${requiresHold(b.kind) ? `<label>Hold • ${b.held || 0} / ${HOLD_ROUNDS} rounds</label>Keep an unbroken unit on the objective through enemy fire.` : ""}`}
 <div class="card"><label>Unit ${u.id + 1} / ${u.mp} MP</label><h3>${types[u.t][0]} ${u.half ? "½" : ""}</h3><p>${power(u)} fire • ${types[u.t][2]} range • ${types[u.t][3]} morale<br>${u.broken ? "Broken • awaiting rally" : u.jam ? "Weapon jammed" : u.fired ? "Fired • holding" : u.moved ? "Advancing • half fire" : "Ready to fire or move"}</p>
 ${btn("Next", "next")} ${btn("Group", "group", order === "group" ? "on" : "", u.fired || u.broken)} ${btn("Smoke", "smoke", order === "smoke" ? "on" : "", u.fired || u.broken)}
 </div><p>${order === "smoke" ? "Choose a hex within 3." : order === "stack" ? "Click a friendly hex to join it." : order === "group" ? "Shoot with all ready counters here." : "Gold shows movement. Shoot a red-ringed hostile. Click a stack to cycle. Stack via Company."}</p>
 ${btn("End round", "end", b.secured ? "" : "primary")}${btn("Withdraw −150", "retreat")}`;
}
function triagePanel() {
  const r = s.triage;
  if (!r) return "";
  return `<div class="card"><label>Last battle • triage</label>${r.returned} returned • ${r.wounded} incapacitated<br>${r.lost} permanently lost • ${r.escaped} escaped</div>`;
}
function panel() {
  let home = towns[s.pos],
    team = s.b ? friends() : s.team;
  if (tab === 2)
    return "<h2>Field log</h2>" + s.log.map((m) => "<p>" + m + "</p>").join("");
  if (tab === 1)
    return (
      `<label>Ready • ${s.b ? team.length : available().length} / ${s.team.length}</label><h2>Company</h2>` +
      team
        .map(
          (u, i) =>
            `<div class="row"><div><strong>${(u.id ?? i) + 1}. ${types[u.t][0]} ${u.half ? "½" : ""}</strong><small>${u.xp} XP • ${u.readyDay ? "Incapacitated • " + (u.readyDay - s.day) + " days left" : u.broken ? "Broken" : types[u.t].slice(1, 4).join(" / ")}</small></div>${s.b ? btn("Select", "select " + u.id) : home && u.half && !u.readyDay ? btn("+ 90 cr", "replace " + i, "", s.cash < 90) : ""}</div>`,
        )
        .join("") +
      (s.b
        ? btn("Stack selected unit", "stack", "primary")
        : home
          ? "<hr><label>Recruit • fire / range / morale</label>" +
            types
              .slice(0, 6)
              .map(
                ([name, f, r, m, mp, c, rep], i) =>
                  `<div class="row"><div>${name}<small>${f} / ${r} / ${m} • ${mp} MP</small></div>${btn(rep > s.rep ? "Rep " + rep : c + " cr", "hire " + i, "", rep > s.rep || s.cash < c || team.length >= 16)}</div>`,
              )
              .join("")
          : "<p>Recruit and reinforce in a settlement.</p>")
    );
  if (s.b) return command();
  return `<label>${home ? "Settlement • friendly" : "Field position"}</label><h2>${home || sites[s.pos] || "Open wastes"}</h2>
 <p>${home ? "Recruit and reinforce in Company." : "Reach a flagged town for work and replacements."} Travel costs 35 cr per hex.</p>
 ${triagePanel()}
 ${available().length ? "" : "<p>No units fit for duty. Recruit or wait for recovery.</p>" + btn("Wait one day −35 cr", "wait", "primary")}
 <hr><label>${s.job ? "Active contract" : home ? "Contract board" : "No active contract"}</label>
 ${s.job ? contract(s.job) : home ? offers().map(contract).join("") : ""}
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
  <strong>${jobs[b.kind]} • ${d.location}</strong>
  <div class="card">
    <label>Net credits</label>
    <h3>${d.credits > 0 ? "+" : ""}${d.credits} cr</h3>
    ${win ? (b.kind === 9 ? "Ambush cleared" : "+1 reputation • " + s.intel + "/3 vault intel") + " • +1 XP per survivor on the field" : "Regrouped at " + towns[s.home] + " (−150 cr)"}
    ${d.emergency ? "<br>Emergency rifles hired (−210 cr)" : ""}
  </div>
  <label>Company • ${available().length} ready / ${s.team.length} on roster</label>
  <p>${s.triage.returned} returned • ${s.triage.wounded} incapacitated • ${s.triage.lost} lost • ${s.triage.escaped} escaped</p>
  ${d.details.map(([name, status]) => `<div class="row"><span>${name}</span><strong>${status}</strong></div>`).join("")}
  ${btn("Return to strategic map", "return", "primary")}`;
  modal.oncancel = (e) => e.preventDefault();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function draw() {
  if (!busy)
    try {
      localStorage.hardCompany1 = JSON.stringify(s);
    } catch {}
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
    s.log[0] +
    "</b><span>" +
    (s.b ? "Drag to pan • scroll to zoom" : "Click a lit hex to travel") +
    "</span>";
  $("nav").innerHTML = [s.b ? "Orders" : "Operations", "Company", "Log"]
    .map((n, i) => btn(n, "tab " + i, i === tab ? "on" : ""))
    .join("");
  $("article").innerHTML = s.b?.debrief ? "<h2>Engagement ended</h2>" : panel();
  if (s.b?.debrief) showDebrief();
  paint();
}
function clickCell(i) {
  if (s.b?.debrief) return;
  if (!s.b) {
    travel(i);
    tone(230, 0.1);
  } else {
    let u = selected(),
      stack = friends().filter((v) => v.p === i),
      v = enemies().find((v) => v.p === i);
    if (order === "smoke" && dist(i, u.p) <= 3 && !u.fired && !u.broken) {
      s.b.smoke[i] = true;
      u.fired = true;
      note("Smoke laid until next round.");
    } else if (v) {
      if (canFire(u, v)) fire(u, v, order === "group");
      else note("Cannot fire. Check range, buildings, smoke and unit status.");
    } else if (stack.length && order !== "stack") {
      sel = stack[(stack.indexOf(u) + 1) % stack.length].id;
      tab = 0;
    } else if (!u.fired && !u.broken) move(u, i);
    else note("Unit cannot move this round.");
    check();
  }
  order = "";
  draw();
}
function focusCell(i) {
  [camera.x, camera.y] = xy(i);
  view();
}
document.body.addEventListener("click", (e) => {
  if (!e.target.dataset.cmd || busy) return;
  let [cmd, n] = e.target.dataset.cmd.split(" ");
  if (s.b?.debrief && cmd !== "return") return;
  n = Number(n);
  order = "";
  tone(550, 0.07);
  switch (cmd) {
    case "tab":
      tab = n;
      break;
    case "wait":
      if (!s.b && !available().length) advanceDay();
      break;
    case "take":
      s.job = offers()[n];
      note("Contract signed • " + sites[s.job.site]);
      break;
    case "hire":
      hire(n);
      break;
    case "replace":
      hire(0, s.team[n]);
      break;
    case "abandon":
      if (confirm("Abandon this contract?")) s.job = null;
      break;
    case "locate":
      focusCell(
        s.b
          ? s.b.kind === 0
            ? enemies().find((u) => u.id === 20).p
            : s.b.goal
          : s.job.site,
      );
      return;
    case "select":
      sel = n;
      tab = 0;
      focusCell(selected().p);
      break;
    case "next":
      sel =
        friends()[(friends().indexOf(selected()) + 1) % friends().length].id;
      focusCell(selected().p);
      break;
    case "group":
    case "smoke":
    case "stack":
      order = cmd;
      tab = 0;
      break;
    case "return":
      $("#debrief").close();
      returnToMap();
      break;
    case "radio":
      radioVictory();
      break;
    case "end":
      return enemyTurn();
    case "retreat":
      if (
        confirm(
          "Withdraw for 150 credits? All deployed units except those who escaped during rout face triage, including survivors.",
        )
      )
        finish(false, true);
      break;
    case "close":
      $("dialog").close();
      return;
    case "reset":
      if (confirm("Erase this campaign and start again?")) {
        s = fresh();
        tab = 0;
        center();
        $("dialog").close();
      }
      break;
  }
  draw();
  if (cmd === "tab") $("article").scrollTop = 0;
});
$("#guide").onclick = () => {
  $("dialog").innerHTML =
    `<h2>Field manual</h2><p>Choose a contract, then click adjacent gold hexes to travel. The chevrons are your company. Flags mark towns. Beyond three hexes from town, expect ambushes. Debt prevents purchases. The game saves locally.</p>
 <p>For hold missions, keep at least one unbroken unit on the marker through three consecutive enemy phases. Leaving it undefended resets progress. Once secured, use Radio in victory to collect payment. You can keep fighting, but casualties still count.</p>
 <p>Drag and scroll to navigate. ◎ fits the map. In combat select a green counter and click a destination. Movement stops at your allowance. Scrub and buildings cost 2 MP and protect defenders. Buildings block sight.</p>
 <p>Fire before moving to use full power, or after for half. Click an orange counter to shoot. Adjacent attacks gain +4. Units automatically fire once at moving targets. Leaders aid adjacent troops. Low rolls favor the shooter. Smoke blocks sight. Broken units rout and attempt to rally each round.</p>
 <p>Broken units that rout off the west edge escape safely. After victory, eliminated counters face triage. On defeat or withdrawal, every deployed counter that did not escape faces triage. Half return immediately, 25% recover after 5–10 strategic days and 25% are lost permanently.</p>
 <p>To stack up to three counters, select a unit, open Company, choose Stack and click a friendly hex. Group combines their fire. Every two wins adds one firepower up to +3. Losing the entire roster hires emergency rifles on credit.</p>${btn("Close", "close")} ${btn("New campaign", "reset")}`;
  $("dialog").showModal();
};
draw();
