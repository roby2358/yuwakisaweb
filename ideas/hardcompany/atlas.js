const atlas = document.querySelector("#atlas"),
  frame = document.querySelector("#map");
let camera,
  scale = 1,
  mode,
  drag,
  terrain = "",
  key = "";
const xy = (i) => [
  ((i % width()) + 0.5 + (Math.floor(i / width()) % 2) * 0.5) * 60,
  Math.floor(i / width()) * 52 + 35,
];
const at = (i, svg) =>
  `<g transform="translate(${xy(i).join(" ")})">${svg}</g>`;
const points = "0,-34.64 30,-17.32 30,17.32 0,34.64 -30,17.32 -30,-17.32";
const labelAt = (str, y = 30, c = "#fff4cb") =>
  `<text y="${y}" text-anchor="middle" font-family="monospace" font-weight="bold" font-size="13" fill="${c}" stroke="#302c21" stroke-width="5" paint-order="stroke" stroke-linejoin="round">${str}</text>`;
function background() {
  let seed = 842,
    random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let art = `<defs>
 <filter id="paper"><feTurbulence baseFrequency=".55" numOctaves="3" stitchTiles="stitch"/></filter>
 <g id="ridge"><path fill="#92734d" stroke="#59462e" stroke-width="1.3" d="M-30 12L-17 -6 -12 -3 -3 -21 3 -17 13 0 18 -7 31 12Z"/><path fill="#e1c28c" d="M-29 11L-17 -5 -20 4 -12 -2 -3 -20 -6 -5 -3 -9 -8 6 -1 1 2 10 18 -6 14 5 18 2 17 11Z"/><path stroke="#60482e" fill="none" d="M-2 -15L6 0M-2 -10L3 1M-16 13L-5 13M-23 16L4 16M7 14L21 14"/></g>
 <g id="bush"><path stroke="#504f32" d="M0 6V-3M0 3L-6 -2M1 3L6 -5"/><path fill="#777541" d="M-9 -4Q-8 -9 -3 -5Q0 -13 4 -6Q12 -8 8 -1L2 1 -7 0Z"/></g>
 <g id="town"><path stroke="#302e23" stroke-width="3" fill="#ead5a3" d="M-22 13V-3H-14V-15H-6V-6H2V-10H16V-2H22V13Z"/><path fill="#403a27" d="M-6 14V3H5V14M8 -7H13V-2H8M-18 1H-12V6H-18"/><path stroke="#302e23" stroke-width="2" fill="#a44428" d="M-10 -15V-28L5 -24 -10 -20"/></g></defs>
 <rect width="2000" height="1200" fill="#c7aa73"/>`;
  let objects = "";
  for (let i = 0; i < (s.b ? 600 : 234); i++) {
    let [x, y] = xy(i),
      mountain =
        Math.abs(x - 540 - 170 * Math.cos(y / 114)) < 68 ||
        x + y < 230 ||
        x - y > 840,
      green = Math.abs(x - 390 + 130 * Math.sin(y / 124)) < 90;
    let t = s.b ? s.b.ground[i] : mountain ? 3 : green ? 1 : 0;
    art += at(
      i,
      `<polygon points="${points}" fill="${t === 1 ? "#969059" : t === 3 ? "#9a7950" : "#f4d298"}" opacity="${0.23 + random() * 0.29}"/>`,
    );
    for (let j = 0; j < 7; j++)
      objects += at(
        i,
        `<path d="M${random() * 49 - 25} ${random() * 42 - 20}l${random() * 6} -1" stroke="#785b39" opacity=".45"/>`,
      );
    if (!s.b && (towns[i] || sites[i])) continue;
    if (t === 3) objects += at(i, '<use href="#ridge"/>');
    if (t === 1)
      for (let j = 0; j < 5; j++)
        objects += at(
          i,
          `<use href="#bush" x="${random() * 40 - 20}" y="${random() * 32 - 16}"/>`,
        );
    if (t === 2)
      objects += at(
        i,
        '<path fill="#77543f" stroke="#403326" stroke-width="2" d="M-22 -21H22V20H-22Z"/><path fill="#aa8562" d="M-20 -19H20L11 -5H-11L-20 18Z"/>',
      );
  }
  if (!s.b) {
    let river = "M392 -10Q238 150 299 224T510 506Q562 600 431 720";
    for (let [stroke, w] of [
      ["#927755", 24],
      ["#68827a", 19],
      ["#a1b2a0", 2],
    ])
      art += `<path d="${river}" stroke="${stroke}" stroke-width="${w}" fill="none"/>`;
    for (let road of [
      [92, 78, 116, 47, 34],
      [92, 146, 201, 171, 155, 103, 34],
      [201, 211, 196],
      [47, 62, 78],
      [116, 171],
    ])
      for (let w of [7, 2])
        art += `<polyline fill="none" stroke="${w === 7 ? "#e3c490" : "#806441"}" stroke-width="${w}" stroke-dasharray="${w === 7 ? "none" : "6 3"}" points="${road.map((i) => xy(i).join(",")).join(" ")}"/>`;
  }
  art +=
    objects +
    '<rect width="1900" height="1100" filter="url(#paper)" opacity=".26" style="mix-blend-mode:multiply"/>';
  for (let i = 0; i < (s.b ? 600 : 234); i++)
    art += at(
      i,
      `<polygon points="${points}" fill="none" stroke="#50391c" stroke-opacity=".32"/>`,
    );
  return art;
}
function view() {
  let w = frame.clientWidth,
    h = frame.clientHeight,
    k = Math.min(w / (width() * 60 + 30), h / (s.b ? 1058 : 694)) * scale;
  camera.k = k;
  atlas.setAttribute(
    "viewBox",
    [camera.x - w / k / 2, camera.y - h / k / 2, w / k, h / k].join(" "),
  );
}
function center() {
  scale = s.b ? 1.55 : 1;
  camera = { x: s.b ? 660 : 555, y: s.b ? 540 : 347 };
  view();
}
function token(u) {
  let active = u.id === sel && !u.foe,
    c = u.foe ? "#c26a48" : "#bdd0a8",
    t = types[u.t];
  return at(
    u.p,
    `<rect x="-21" y="-20" width="46" height="46" rx="3" fill="#30271f"/><rect x="-23" y="-23" width="46" height="46" rx="3" stroke="${active ? "#fff383" : "#24251c"}" stroke-width="${active ? 4 : 2}" fill="${u.broken ? "#aaa" : c}"/><text text-anchor="middle" font-family="monospace" font-size="11" font-weight="bold" y="-10">${u.hidden ? "?" : u.broken ? "BRK" : u.jam ? "JAM" : t[0].slice(0, 3).toUpperCase()}</text><path stroke="#24261f" stroke-width="2" fill="none" d="M-12 -6H12V6H-12Z M-12 -6L12 6M12 -6L-12 6"/><text text-anchor="middle" font-size="11" font-weight="bold" y="19">${u.hidden ? "?" : power(u) + "·" + t[2] + "·" + t[3]}</text>${u.fired ? '<circle cx="18" cy="-17" r="4" fill="#933"/>' : ""}`,
  );
}
function paint() {
  if (mode !== !!s.b) {
    mode = !!s.b;
    center();
  }
  if (key !== (s.b || "world")) {
    key = s.b || "world";
    terrain = background();
  }
  let overlay = "",
    focus = selected();
  if (!s.b) {
    for (let i of near(s.pos))
      overlay += at(
        i,
        `<polygon points="${points}" fill="#fff6a344" stroke="#fff1a4" stroke-width="3"/>`,
      );
    for (let [i, name] of Object.entries({ ...sites, ...towns })) {
      if (+i === s.pos) continue;
      if (i == 103 && s.intel < 3) continue;
      overlay += at(
        +i,
        (towns[i]
          ? '<use href="#town"/>'
          : '<path fill="#675439" stroke="#ffe2a4" stroke-width="2" d="M0 -10L10 0 0 10 -10 0Z"/>') +
          labelAt(name.toUpperCase(), towns[i] ? 29 : 23),
      );
    }
    if (s.job)
      overlay += at(
        s.job.site,
        '<circle r="31" fill="none" stroke="#a5361f" stroke-width="5" stroke-dasharray="10 4"/>' +
          labelAt("▼ TARGET", -37),
      );
    overlay += at(
      s.pos,
      '<circle r="31" stroke="#fff1ac" stroke-width="4" fill="#28372d"/><path fill="#ffca58" d="M-19 -14L0 -4 19 -14V-4L0 6 -19 -4ZM-19 2L0 12 19 2V11L0 22 -19 11Z"/>' +
        labelAt("HARD CO.", -39) +
        labelAt((towns[s.pos] || sites[s.pos] || "").toUpperCase(), 46),
    );
  } else {
    if (focus) {
      if (!focus.fired && !focus.broken)
        for (let i of reachable(focus))
          overlay += at(
            i,
            `<polygon points="${points}" fill="#fff89556" stroke="#fff4aa" stroke-width="1"/>`,
          );
      for (let enemy of enemies())
        if (canFire(focus, enemy))
          overlay += at(
            enemy.p,
            '<circle r="29" fill="none" stroke="#a62916" stroke-width="3"/>',
          );
    }
    if (![0, 9].includes(s.b.kind))
      overlay += at(
        s.b.goal,
        '<circle r="27" fill="#d6802a" stroke="#ffffac" stroke-width="4"/>' +
          labelAt(
            s.b.secured
              ? "SECURED"
              : requiresHold(s.b.kind)
                ? `HOLD ${s.b.held || 0}/${HOLD_ROUNDS}`
                : "OBJECTIVE",
            -32,
          ),
      );
    if (s.b.kind === 3) overlay += at(s.b.convoy, labelAt("CONVOY", 32));
    for (let i of Object.keys(s.b.smoke))
      overlay += at(+i, '<circle r="30" fill="#ddd" opacity=".85"/>');
    for (let u of [...units()].sort(
      (a, b) => Number(a === focus) - Number(b === focus),
    ))
      overlay += token(u);
    if (s.b.kind === 0 && enemies().some((u) => u.id === 20))
      overlay += at(
        enemies().find((u) => u.id === 20).p,
        labelAt("★ BOUNTY", -26),
      );
    for (let i of new Set(units().map((u) => u.p))) {
      let n = units().filter((u) => u.p === i).length;
      if (n > 1) overlay += at(i, labelAt("×" + n, 31));
    }
  }
  let cells = "";
  for (let i = 0; i < (s.b ? 600 : 234); i++)
    cells += `<g data-i="${i}" transform="translate(${xy(i).join(" ")})"><polygon points="${points}" fill="transparent"><title>${s.b ? ["Open", "Scrub +1", "Building +2"][s.b.ground[i]] : towns[i] || sites[i] || "Wastes"}</title></polygon></g>`;
  if (atlas.terrain !== terrain) {
    atlas.innerHTML = terrain + '<g id="pieces"></g>' + cells;
    atlas.terrain = terrain;
  }
  document.querySelector("#pieces").innerHTML = overlay;
}
function zoom(f) {
  scale = Math.max(0.8, Math.min(4, scale * f));
  view();
}
document.querySelector("#plus").onclick = () => zoom(1.25);
document.querySelector("#minus").onclick = () => zoom(0.8);
document.querySelector("#fit").onclick = () => {
  center();
  if (s.b) {
    scale = 1;
    camera.x = 915;
    view();
  }
};
atlas.onwheel = (e) => {
  e.preventDefault();
  zoom(e.deltaY > 0 ? 0.9 : 1.1);
};
atlas.onpointerdown = (e) => {
  drag = {
    x: e.clientX,
    y: e.clientY,
    ...{ cx: camera.x, cy: camera.y },
    i: e.target.closest("[data-i]")?.dataset.i,
  };
  atlas.setPointerCapture(e.pointerId);
};
atlas.onpointermove = (e) => {
  if (!drag) return;
  let dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) {
    drag.pan = true;
    camera.x = drag.cx - dx / camera.k;
    camera.y = drag.cy - dy / camera.k;
    view();
  }
};
atlas.onpointerup = () => {
  if (drag && !drag.pan && drag.i != null && !busy) clickCell(+drag.i);
  drag = null;
};
atlas.onpointercancel = () => (drag = null);
window.onresize = view;
