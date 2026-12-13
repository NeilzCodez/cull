// Cull prototype: the lake map. Standalone test page, not wired into the real game.
// Three routes fan out from the ramp. Solid lines go forward a row. Dashed tributaries cut across
// to the next route in the same row, once per row, for more time.

const $ = (id) => document.getElementById(id);
const SVGNS = "http://www.w3.org/2000/svg";

const START = 6 * 60, WEIGH_IN = 15 * 60;
const HOP = 15, TRIB = 25, RAMP_HOP = 10, CAST = 20;
const ROWS = 5;
const ROW_Y = [790, 680, 550, 420, 290, 160]; // index 0 = ramp
const LANE_X = [70, 180, 290];
const LANES = ["Mill Creek Arm", "Main Lake", "Dam End"];

const TYPES = {
  shallow: { name: "Shallow Cover", icon: "🌿" },
  points: { name: "Point", icon: "🪨" },
  deep: { name: "Deep Hole", icon: "🌀" },
  honey: { name: "Honey Hole", icon: "⭐" },
  marina: { name: "Marina", icon: "⚓" },
};

let lake, st;

const runHome = (row) => (row ? 10 + 5 * (row - 1) : 0);
const fmt = (m) => { const h = Math.floor(m / 60), mm = String(Math.floor(m % 60)).padStart(2, "0"); return `${((h + 11) % 12) + 1}:${mm} ${h >= 12 ? "PM" : "AM"}`; };
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const node = (id) => lake.nodes[id];
const id = (r, l) => `${r}-${l}`;

// ---------- lake generation ----------
function makeLake() {
  const nodes = {}, edges = [];
  for (let r = 1; r <= ROWS; r++) {
    for (let l = 0; l < 3; l++) {
      const jx = (Math.random() - 0.5) * 24, jy = (Math.random() - 0.5) * 20;
      let q = 1 + Math.floor(Math.random() * 3);
      if (Math.random() < r * 0.08) q = Math.min(3, q + 1);
      nodes[id(r, l)] = { id: id(r, l), row: r, lane: l, x: LANE_X[l] + jx, y: ROW_Y[r] + jy, type: rnd(["shallow", "points", "deep"]), q, event: null };
    }
  }
  // Special spots
  const marinaRow = rnd([2, 3]);
  const m = nodes[id(marinaRow, rnd([0, 1, 2]))]; m.type = "marina"; m.q = 0;
  const honeyRows = Math.random() < 0.3 ? [4, 5] : [rnd([4, 5])];
  for (const r of honeyRows) { const h = nodes[id(r, rnd([0, 1, 2]))]; if (h.type !== "marina") { h.type = "honey"; h.q = 4; } }
  const evPool = ["boat", "storm", "stump", "local", "busting"].sort(() => Math.random() - 0.5);
  const regular = Object.values(nodes).filter((n) => n.row >= 2 && ["shallow", "points", "deep"].includes(n.type)).sort(() => Math.random() - 0.5);
  const evCount = 2 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < evCount && i < regular.length; i++) regular[i].event = evPool[i];

  // Forward lines: straight up each route, plus some forks to the next route over.
  for (let r = 1; r < ROWS; r++) {
    for (let l = 0; l < 3; l++) {
      edges.push({ a: id(r, l), b: id(r + 1, l), kind: "fwd" });
      for (const d of [-1, 1]) {
        const l2 = l + d;
        if (l2 < 0 || l2 > 2) continue;
        if (Math.random() < 0.28 && !edges.some((e) => e.kind === "fwd" && e.a === id(r, l2) && e.b === id(r + 1, l))) edges.push({ a: id(r, l), b: id(r + 1, l2), kind: "fwd" });
      }
    }
  }
  // Tributaries: creek cuts across to the next route in the same row.
  for (let r = 1; r <= ROWS; r++) {
    let made = 0;
    for (const l of [0, 1]) if (Math.random() < 0.6) { edges.push({ a: id(r, l), b: id(r, l + 1), kind: "trib" }); made++; }
    if (!made) { const l = rnd([0, 1]); edges.push({ a: id(r, l), b: id(r, l + 1), kind: "trib" }); }
  }
  return { nodes, edges };
}

// ---------- state ----------
function newRun() {
  lake = makeLake();
  st = {
    clock: START, pos: null, visited: new Set(), path: [], latUsed: new Set(), bag: [],
    sel: null, casts: 0, spook: 0.035, qNow: 0, storm: false, prop: false, busting: 0,
    revealed: new Set(), sonar: $("opt-sonar").checked, done: false, dried: false,
  };
  if (st.sonar) revealAhead(0, 2);
}

function revealAhead(fromRow, n) {
  for (const k in lake.nodes) { const x = lake.nodes[k]; if (x.row > fromRow && x.row <= fromRow + n) st.revealed.add(x.id); }
}

function options() {
  if (st.done) return [];
  if (!st.pos) return [0, 1, 2].map((l) => ({ to: id(1, l), kind: "ramp", min: RAMP_HOP }));
  const here = node(st.pos), out = [];
  for (const e of lake.edges) {
    let to = null;
    if (e.a === st.pos) to = e.b; else if (e.kind === "trib" && e.b === st.pos) to = e.a;
    if (!to || st.visited.has(to)) continue;
    if (e.kind === "trib" && st.latUsed.has(here.row)) continue;
    out.push({ to, kind: e.kind, min: (e.kind === "trib" ? TRIB : HOP) + (st.prop ? 5 : 0) });
  }
  return out;
}

// ---------- map drawing ----------
function el(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

function drawMap() {
  const svg = $("map");
  svg.innerHTML = "";
  // Water: a wide lake body with three arms reaching out from the ramp.
  const water = el("g", {}, svg);
  for (const w of [{ c: "#0e4a5c", s: 104 }, { c: "#13607a", s: 70 }]) {
    for (let l = 0; l < 3; l++) {
      const pts = [`M180 ${ROW_Y[0] + 30}`];
      for (let r = 1; r <= ROWS; r++) { const n = node(id(r, l)); pts.push(`${r === 1 ? "Q" + (LANE_X[l] + 180) / 2 + " " + (ROW_Y[0] - 20) + " " : "L"}${n.x} ${n.y}`); }
      pts.push(`L${LANE_X[l] + (l - 1) * 14} 40`);
      el("path", { d: pts.join(" "), stroke: w.c, "stroke-width": w.s, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }, water);
    }
    el("ellipse", { cx: 180, cy: 470, rx: 150, ry: 260, fill: w.c }, water);
  }
  for (let l = 0; l < 3; l++) el("text", { x: LANE_X[l], y: 34, "text-anchor": "middle", fill: "#cbd5e1", "font-size": 12, "font-weight": 700 }, svg).textContent = LANES[l];

  const opts = options();
  const optFor = (to) => opts.find((o) => o.to === to);
  const lines = el("g", {}, svg);
  const walked = (a, b) => st.path.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
  for (const e of lake.edges) {
    const A = node(e.a), B = node(e.b);
    const live = (e.a === st.pos && optFor(e.b)) || (e.kind === "trib" && e.b === st.pos && optFor(e.a));
    const done = walked(e.a, e.b);
    const color = done ? "#5eead4" : live ? "#fbbf24" : "rgba(226,232,240,0.35)";
    el("line", { x1: A.x, y1: A.y, x2: B.x, y2: B.y, stroke: color, "stroke-width": done || live ? 4 : 2.5, "stroke-dasharray": e.kind === "trib" ? "7 6" : "", "stroke-linecap": "round" }, lines);
    if (e.kind === "trib") {
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 - 10;
      el("text", { x: mx, y: my, "text-anchor": "middle", fill: live ? "#fbbf24" : "#94a3b8", "font-size": 11 }, lines).textContent = `creek +${TRIB}`;
    }
  }
  // Ramp to row 1
  const R = { x: 180, y: ROW_Y[0] };
  for (let l = 0; l < 3; l++) {
    const n = node(id(1, l)), done = walked("ramp", n.id), live = !st.pos && !st.done;
    el("line", { x1: R.x, y1: R.y, x2: n.x, y2: n.y, stroke: done ? "#5eead4" : live ? "#fbbf24" : "rgba(226,232,240,0.35)", "stroke-width": done || live ? 4 : 2.5, "stroke-linecap": "round" }, lines);
  }
  const ramp = el("g", {}, svg);
  el("rect", { x: R.x - 62, y: R.y - 14, width: 124, height: 28, rx: 8, fill: "#0a2a33", stroke: "#5eead4", "stroke-width": 2 }, ramp);
  el("text", { x: R.x, y: R.y + 5, "text-anchor": "middle", fill: "#e2e8f0", "font-size": 12, "font-weight": 700 }, ramp).textContent = "Ramp + weigh-in";

  // Nodes
  for (const k in lake.nodes) {
    const n = lake.nodes[k];
    const known = st.visited.has(n.id) || !n.event;
    const isHere = st.pos === n.id, can = !!optFor(n.id), seen = st.visited.has(n.id);
    const g = el("g", { class: "node" + (can ? " pick" : ""), "data-id": n.id, opacity: can || isHere || seen ? 1 : 0.62 }, svg);
    el("circle", { cx: n.x, cy: n.y, r: 21, fill: isHere ? "#5eead4" : seen ? "#164e5e" : "#0a2a33", stroke: isHere ? "#e2e8f0" : can ? "#fbbf24" : "rgba(94,234,212,0.5)", "stroke-width": 3, class: "ring" }, g);
    el("text", { x: n.x, y: n.y + 7, "text-anchor": "middle", "font-size": 19 }, g).textContent = known ? TYPES[n.type].icon : "❗";
    el("text", { x: n.x, y: n.y + 36, "text-anchor": "middle", fill: "#e2e8f0", "font-size": 11, "font-weight": 600 }, g).textContent = known ? TYPES[n.type].name : "Something's up";
    if ((st.revealed.has(n.id) || seen) && n.q > 0 && known) {
      el("text", { x: n.x, y: n.y - 27, "text-anchor": "middle", fill: "#fbbf24", "font-size": 12 }, g).textContent = "★".repeat(Math.min(n.q, 4));
    }
    g.addEventListener("click", () => select(n.id));
  }
}

// ---------- panel ----------
function setPanel(where, msg, buttons) {
  $("where").textContent = where;
  $("msg").textContent = msg;
  const box = $("actions");
  box.innerHTML = "";
  for (const b of buttons) {
    const btn = document.createElement("button");
    btn.textContent = b.label;
    btn.className = b.primary ? "primary" : b.danger ? "ghost danger" : "ghost";
    if (b.disabled) btn.disabled = true;
    btn.addEventListener("click", b.go);
    box.appendChild(btn);
  }
}

function hereButtons() {
  const n = st.pos && node(st.pos);
  const b = [];
  if (n && n.type !== "marina") b.push({ label: `Make a cast (${CAST} min)`, primary: true, go: cast });
  if (n && n.type === "marina") {
    if (st.prop) b.push({ label: "Fix the prop (10 min)", primary: true, go: () => { spend(10); st.prop = false; idle("Prop's fixed. Hops are back to normal."); } });
    b.push({ label: "Ask around (10 min)", go: () => { spend(10); revealAhead(n.row, 2); idle("The bait shop guy marks a few spots on your map."); } });
  }
  if (n && options().length) b.push({ label: "Pick next stop", go: () => scrollToMap() });
  if (n) b.push({ label: `Head in (${runHome(n.row)} min run)`, danger: true, go: headIn });
  return b;
}

function idle(msg) {
  const n = st.pos && node(st.pos);
  const where = n ? `${TYPES[n.type].name} · ${LANES[n.lane]} · row ${n.row}` : "Launch ramp";
  setPanel(where, msg, hereButtons());
  render();
}

function select(nid) {
  if (st.done) return;
  const n = node(nid), o = options().find((x) => x.to === nid);
  const known = st.visited.has(nid) || !n.event;
  const name = known ? TYPES[n.type].name : "Something's up out there";
  const stars = (st.revealed.has(nid) || st.visited.has(nid)) && known && n.q ? ` Sonar: ${"★".repeat(Math.min(n.q, 4))}.` : "";
  if (!o) {
    setPanel(`${name} · ${LANES[n.lane]} · row ${n.row}`, st.visited.has(nid) ? "You've already fished this one. No doubling back." : `You can't get there from here.${stars}`, hereButtons());
    st.sel = null; render(); return;
  }
  st.sel = nid;
  const arrive = st.clock + o.min, back = runHome(n.row);
  const tight = arrive + back > WEIGH_IN - 20;
  const how = o.kind === "trib" ? "Creek cut to the next route" : o.kind === "ramp" ? "First stop. This picks your route" : "Forward";
  setPanel(`${name} · ${LANES[n.lane]} · row ${n.row}`,
    `${how}: ${o.min} min, you'd get there at ${fmt(arrive)}. Run home from there: ${back} min.${stars}${tight ? " That's cutting it close." : ""}`,
    [{ label: `Run there (${o.min} min)`, primary: true, go: () => moveTo(o) }, { label: "Cancel", go: () => { st.sel = null; idle(stayMsg()); } }]);
  render();
}

function stayMsg() { return st.pos ? (st.dried ? "Bites have dried up here. Time to move?" : "Keep fishing, or pick your next stop.") : "Pick your first stop. That's your route for the morning."; }

// ---------- actions ----------
function spend(m) { st.clock += m; }

function moveTo(o) {
  const from = st.pos || "ramp";
  const n = node(o.to);
  if (o.kind === "trib") st.latUsed.add(n.row);
  spend(o.min);
  st.path.push([from, o.to]);
  st.pos = o.to; st.visited.add(o.to); st.sel = null;
  st.casts = 0; st.dried = false; st.busting = 0;
  st.qNow = n.q; st.spook = n.type === "honey" ? 0.07 : 0.035;
  if (st.sonar) revealAhead(n.row, 2);
  if (checkTime()) return;
  if (n.event) return runEvent(n);
  if (n.type === "honey" && Math.random() < 0.3) return runEvent(n, "boat");
  arrive(n);
}

function arrive(n, extra = "") {
  const t = n.type === "marina" ? "Bait, gas and a tackle shop. No fish here." : n.type === "honey" ? "The Honey Hole. Big fish live here, and they spook fast." : "";
  idle(`${extra}${t || "Boat's in position."}`);
  scrollToNode(n.id);
}

function cast() {
  const n = node(st.pos);
  spend(CAST);
  st.casts++;
  let p = 0.26 + 0.09 * st.qNow + 0.02 * n.row - st.spook * st.casts + (st.busting > 0 ? 0.3 : 0);
  if (st.storm) p *= 0.88;
  if (st.busting > 0) st.busting--;
  p = Math.max(0.04, Math.min(0.85, p));
  st.dried = p < 0.13;
  let msg;
  if (Math.random() < p) {
    if (Math.random() < 0.82) {
      const median = n.type === "honey" ? 4.2 : 1.4 + 0.35 * st.qNow + 0.12 * n.row;
      const g = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
      const w = Math.round(Math.min(10.5, Math.max(1, median * Math.exp(0.33 * g))) * 100) / 100;
      st.bag.push(w); st.bag.sort((a, b) => b - a);
      const culled = st.bag.length > 5 ? st.bag.pop() : null;
      msg = culled === w ? `Caught a ${w} lb bass. Too small to help your bag, back it goes.` : `Caught a ${w} lb bass!${culled ? ` Culled a ${culled}.` : ""}`;
    } else msg = "Fish on... and it came unbuttoned.";
  } else msg = st.dried ? "Nothing. Bites have dried up here. Time to move?" : "No takers on that one.";
  if (checkTime()) return;
  idle(msg);
}

function headIn() {
  const n = node(st.pos);
  spend(runHome(n.row));
  finish();
}

function checkTime() {
  if (st.clock >= WEIGH_IN) { finish(); return true; }
  return false;
}

function finish() {
  st.done = true;
  const late = st.clock > WEIGH_IN;
  const total = st.bag.reduce((a, b) => a + b, 0);
  $("lake").hidden = true; $("summary").hidden = false;
  $("sum-title").textContent = late ? "Late to weigh-in" : "Weigh-in";
  const route = st.path.map((p) => p[1]).map((k) => { const n = node(k); return `${TYPES[n.type].name} (row ${n.row})`; });
  const tribs = st.latUsed.size;
  $("sum-body").innerHTML = `<p>${late ? `You checked in at ${fmt(st.clock)}. Your bag doesn't count.` : `Checked in at ${fmt(st.clock)}.`}</p>
    <p><strong>${late ? "0" : total.toFixed(2)} lb</strong> with ${st.bag.length} fish.</p>
    <p class="sub">Route: ${route.join(" → ") || "never left the ramp"}${tribs ? ` · took ${tribs} creek cut${tribs > 1 ? "s" : ""}` : ""}</p>`;
  $("sum-fish").innerHTML = st.bag.map((w) => `<li>${w.toFixed(2)} lb</li>`).join("");
  window.scrollTo(0, 0);
}

// ---------- events ----------
const EVENTS = {
  boat: { title: "Boat on your spot", text: "Somebody's already sitting on it, trolling motor on high.",
    choices: [
      { label: "Fish around them", note: "Worse odds here", go: (n) => { st.qNow = Math.max(1, st.qNow - 1); arrive(n, "You work the edges they're not hitting. "); } },
      { label: "Leave it to them", note: "Pick another stop", go: (n) => { st.qNow = Math.max(1, st.qNow - 1); arrive(n, "Not worth the fight. "); setTimeout(scrollToMap, 50); } },
    ] },
  storm: { title: "Storm rolls in", text: "Wind's up and the sky's gone green.",
    choices: [
      { label: "Wait it out", note: "Lose 30 minutes", go: (n) => { spend(30); if (!checkTime()) arrive(n, "It blows through. "); } },
      { label: "Fish through it", note: "Slower bites the rest of the day", go: (n) => { st.storm = true; arrive(n, "Rain gear on. "); } },
    ] },
  stump: { title: "Hit a stump", text: "BANG. You find a stump just under the surface. The prop is dinged.",
    choices: [{ label: "Limp on", note: "Lose 15 minutes. Every hop costs 5 more until the Marina fixes it.", go: (n) => { spend(15); st.prop = true; if (!checkTime()) arrive(n); } }] },
  local: { title: "Local at the gas dock", text: "An old-timer leans over: \"You fishing out past here? Let me show you something.\"",
    choices: [{ label: "Listen", note: "Shows how good the next 2 rows are", go: (n) => { revealAhead(n.row, 2); arrive(n, "He marks your map. "); } }] },
  busting: { title: "Fish busting on top", text: "Shad are flipping everywhere and bass are crashing them.",
    choices: [{ label: "Get on them", note: "Big bite boost for your next 2 casts, then they're gone", go: (n) => { st.busting = 2; arrive(n, "Hurry! "); } }] },
};

function runEvent(n, forced) {
  const ev = EVENTS[forced || n.event];
  render();
  scrollToNode(n.id);
  $("ev-title").textContent = ev.title;
  $("ev-text").textContent = ev.text;
  const box = $("ev-choices");
  box.innerHTML = "";
  for (const c of ev.choices) {
    const b = document.createElement("button");
    b.className = "ghost";
    b.innerHTML = `${c.label}<em>${c.note}</em>`;
    b.addEventListener("click", () => { $("event").hidden = true; c.go(n); });
    box.appendChild(b);
  }
  $("event").hidden = false;
}

// ---------- render ----------
function render() {
  drawMap();
  $("clock").textContent = fmt(st.clock);
  const total = st.bag.reduce((a, b) => a + b, 0);
  $("bag").textContent = `${total.toFixed(2)} lb · ${st.bag.length}/5`;
  const back = st.pos ? runHome(node(st.pos).row) : 0;
  $("home").textContent = `Home ${back}m · leave ${fmt(WEIGH_IN - back)}`;
  const bar = document.querySelector(".proto-bar");
  bar.classList.toggle("late", st.clock + back > WEIGH_IN);
  bar.classList.toggle("warn", st.clock + back > WEIGH_IN - 45 && st.clock + back <= WEIGH_IN);
  $("well").innerHTML = st.bag.map((w, i) => `<li class="${i === 0 ? "big" : ""}">${w.toFixed(2)}</li>`).join("");
}

function scrollToNode(nid) {
  const g = document.querySelector(`.node[data-id="${nid}"]`);
  if (!g) return;
  const r = g.getBoundingClientRect();
  window.scrollBy({ top: r.top - window.innerHeight * 0.3, behavior: "smooth" });
}
function scrollToMap() {
  const g = document.querySelector(".node.pick");
  if (g) { const r = g.getBoundingClientRect(); window.scrollBy({ top: r.top - window.innerHeight * 0.3, behavior: "smooth" }); }
}

$("btn-start").addEventListener("click", () => {
  newRun();
  $("intro").hidden = true; $("summary").hidden = true; $("lake").hidden = false;
  idle("Pick your first stop. That's your route for the morning.");
  window.scrollTo(0, document.body.scrollHeight);
});
$("btn-again").addEventListener("click", () => { $("summary").hidden = true; $("intro").hidden = false; window.scrollTo(0, 0); });
