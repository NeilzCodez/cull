// Cull prototype: Find the Pattern. Standalone test page, not wired into the real game.
// Each day the bass follow a hidden pattern: where (spot type), depth and forage.
// You read it from how the fish act, what they spit up, and clues on the lake, then lock it in.

const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const START = 6 * 60, WEIGH_IN = 15 * 60, SHIFT_AT = 12 * 60;
const HOP = 15, TRIB = 25, RAMP_HOP = 10, ROWS = 5;
const ROW_Y = [790, 680, 550, 420, 290, 160];
const LANE_X = [70, 180, 290];
const LANES = ["Mill Creek Arm", "Main Lake", "Dam End"];

const WHERE = {
  points: { name: "Point", icon: "🪨" },
  flats: { name: "Flat", icon: "🌾" },
  cover: { name: "Cover", icon: "🌿" },
  bluffs: { name: "Bluff Wall", icon: "🧱" },
};
const DEPTH = { shallow: "Shallow", mid: "Mid", deep: "Deep" };
const FORAGE = { shad: "Shad", crawfish: "Crawfish", bluegill: "Bluegill" };
const LURES = {
  squarebill: { name: "Squarebill", depth: "shallow", search: true },
  swimjig: { name: "Swim Jig", depth: "shallow" },
  spinnerbait: { name: "Spinnerbait", depth: "mid", search: true },
  texas: { name: "Texas Rig", depth: "mid" },
  deepcrank: { name: "Deep Crank", depth: "deep", search: true },
  football: { name: "Football Jig", depth: "deep" },
};
const COLORS = { shad: "Shad color", crawfish: "Craw color", bluegill: "Bluegill color" };
const PIECES = [["where", "Where", WHERE], ["depth", "Depth", DEPTH], ["forage", "Eating", FORAGE]];

const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const keys = (o) => Object.keys(o);
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const fmt = (m) => { const h = Math.floor(m / 60), mm = String(Math.floor(m % 60)).padStart(2, "0"); return `${((h + 11) % 12) + 1}:${mm} ${h >= 12 ? "PM" : "AM"}`; };
const runHome = (row) => (row ? 10 + 5 * (row - 1) : 0);
const nid = (r, l) => `${r}-${l}`;
const optName = (piece, v) => (piece === "where" ? WHERE[v].name : piece === "depth" ? DEPTH[v] : FORAGE[v]);

let lake, st, arch = "regular";

// ---------- the day ----------
function makeDay() {
  const pattern = { where: rnd(keys(WHERE)), depth: rnd(keys(DEPTH)), forage: rnd(keys(FORAGE)) };
  const nodes = {}, edges = [];
  for (let r = 1; r <= ROWS; r++) for (let l = 0; l < 3; l++) {
    nodes[nid(r, l)] = { id: nid(r, l), row: r, lane: l, where: rnd(keys(WHERE)), clue: null,
      x: LANE_X[l] + (Math.random() - 0.5) * 24, y: ROW_Y[r] + (Math.random() - 0.5) * 20 };
  }
  // Make sure the pattern's spot type turns up on every route somewhere.
  for (let l = 0; l < 3; l++) nodes[nid(1 + Math.floor(Math.random() * ROWS), l)].where = pattern.where;
  for (let r = 1; r < ROWS; r++) for (let l = 0; l < 3; l++) {
    edges.push({ a: nid(r, l), b: nid(r + 1, l), kind: "fwd" });
    for (const d of [-1, 1]) {
      const l2 = l + d;
      if (l2 < 0 || l2 > 2) continue;
      const crosses = edges.some((e) => e.kind === "fwd" && e.a === nid(r, l2) && e.b === nid(r + 1, l));
      if (!crosses && Math.random() < 0.28) edges.push({ a: nid(r, l), b: nid(r + 1, l2), kind: "fwd" });
    }
  }
  for (let r = 1; r <= ROWS; r++) {
    let made = 0;
    for (const l of [0, 1]) if (Math.random() < 0.6) { edges.push({ a: nid(r, l), b: nid(r, l + 1), kind: "trib" }); made++; }
    if (!made) { const l = rnd([0, 1]); edges.push({ a: nid(r, l), b: nid(r, l + 1), kind: "trib" }); }
  }
  lake = { nodes, edges };
  placeClues(pattern);
  return pattern;
}

// Clues: 4 true, 2 red herrings, spread over the lake.
function clueFor(kind, v, truth) {
  const T = {
    forage: {
      shad: [["Gulls are diving and screaming over the water here.", "Gulls mean shad, son. They're eating shad."], ["Shad are flicking on the surface like rain.", "Shad up top. Bass are eating shad."]],
      crawfish: [["Crawfish shells are scattered all over the bank rocks.", "That's craw shells. They're eating crawfish."], ["A raccoon's been picking crawfish off these rocks.", "Coon tracks and craw parts. Crawfish is what they're after."]],
      bluegill: [["Bream beds are dimpling the shallows like a honeycomb.", "Bream on the beds. The bass are eating bluegill."], ["Little bluegill are flitting around the bank, nervous.", "Them bream are spooked for a reason. Bass are on 'em."]],
    },
    depth: {
      shallow: [["Something's pushing wakes along the bank.", "Wakes on the bank mean they're shallow. Don't fish over their heads."]],
      mid: [["Your graph lights up with fish hanging about 10 feet down.", "Fish at 10 feet. Middle of the water column today."]],
      deep: [["Your graph shows bait balls hanging off the bottom at 20 feet.", "Bait's deep, so the fish are deep. Get it on the bottom."]],
    },
    where: (w) => { const on = { points: "on a point", flats: "up on a flat", cover: "back in some brush", bluffs: "along a bluff wall" }[w]; return [`Across the cove, a boat sets the hook ${on}. Rod bent double.`, `He caught that one ${on}. That's where they're living.`]; },
  };
  if (kind === "where") { const [text, read] = T.where(v); return { kind, v, truth, text, read }; }
  const [text, read] = rnd(T[kind][v]);
  return { kind, v, truth, text, read };
}
function placeClues(pattern) {
  const spots = shuffle(Object.values(lake.nodes));
  const list = [];
  const kinds = shuffle(["forage", "forage", "depth", "where"]);
  for (const k of kinds) list.push(clueFor(k, pattern[k], true));
  for (let i = 0; i < 2; i++) {
    const k = rnd(["forage", "depth", "where"]);
    const wrong = rnd(keys(k === "where" ? WHERE : k === "depth" ? DEPTH : FORAGE).filter((x) => x !== pattern[k]));
    list.push(clueFor(k, wrong, false));
  }
  list.push({ kind: "none", truth: false, text: "A boat's been anchored here all morning. Nobody's netted a fish.", read: "Don't read anything into that fella. He's just sitting." });
  list.forEach((c, i) => { spots[i].clue = c; });
}

function newRun() {
  const pattern = makeDay();
  st = {
    clock: START, pos: null, visited: new Set(), path: [], latUsed: new Set(), bag: [],
    pattern, morning: { ...pattern }, shifted: false, shiftNoticed: false,
    lure: null, color: null, casts: 0, locks: {}, tally: {}, clues: [], dinks: 0, done: false,
  };
  for (const [p, , opts] of PIECES) for (const v of keys(opts)) st.tally[`${p}:${v}`] = { casts: 0, fish: 0 };
}

// ---------- map ----------
function options() {
  if (st.done) return [];
  if (!st.pos) return [0, 1, 2].map((l) => ({ to: nid(1, l), kind: "ramp", min: RAMP_HOP }));
  const here = lake.nodes[st.pos], out = [];
  for (const e of lake.edges) {
    let to = null;
    if (e.a === st.pos) to = e.b; else if (e.kind === "trib" && e.b === st.pos) to = e.a;
    if (!to || st.visited.has(to)) continue;
    if (e.kind === "trib" && st.latUsed.has(here.row)) continue;
    out.push({ to, kind: e.kind, min: e.kind === "trib" ? TRIB : HOP });
  }
  return out;
}

function drawMap(selected) {
  const svg = $("map");
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  svg.innerHTML = "";
  for (const w of [{ c: "#0e4a5c", s: 104 }, { c: "#13607a", s: 70 }]) {
    for (let l = 0; l < 3; l++) {
      const pts = [`M180 ${ROW_Y[0] + 30}`];
      for (let r = 1; r <= ROWS; r++) { const n = lake.nodes[nid(r, l)]; pts.push(`${r === 1 ? `Q${(LANE_X[l] + 180) / 2} ${ROW_Y[0] - 20} ` : "L"}${n.x} ${n.y}`); }
      pts.push(`L${LANE_X[l] + (l - 1) * 14} 40`);
      el("path", { d: pts.join(" "), stroke: w.c, "stroke-width": w.s, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }, svg);
    }
    el("ellipse", { cx: 180, cy: 470, rx: 150, ry: 260, fill: w.c }, svg);
  }
  for (let l = 0; l < 3; l++) el("text", { x: LANE_X[l], y: 34, "text-anchor": "middle", fill: "#cbd5e1", "font-size": 12, "font-weight": 700 }, svg).textContent = LANES[l];
  const opts = options(), optFor = (to) => opts.find((o) => o.to === to);
  const walked = (a, b) => st.path.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
  const line = (A, B, done, live, dashed) => el("line", { x1: A.x, y1: A.y, x2: B.x, y2: B.y, "stroke-linecap": "round",
    stroke: done ? "#5eead4" : live ? "#fbbf24" : "rgba(226,232,240,0.35)", "stroke-width": done || live ? 4 : 2.5, "stroke-dasharray": dashed ? "7 6" : "" }, svg);
  for (const e of lake.edges) {
    const A = lake.nodes[e.a], B = lake.nodes[e.b];
    const live = (e.a === st.pos && optFor(e.b)) || (e.kind === "trib" && e.b === st.pos && optFor(e.a));
    line(A, B, walked(e.a, e.b), live, e.kind === "trib");
    if (e.kind === "trib") el("text", { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 - 10, "text-anchor": "middle", fill: live ? "#fbbf24" : "#94a3b8", "font-size": 11 }, svg).textContent = `creek +${TRIB}`;
  }
  const R = { x: 180, y: ROW_Y[0] };
  for (let l = 0; l < 3; l++) { const n = lake.nodes[nid(1, l)]; line(R, n, walked("ramp", n.id), !st.pos && !st.done, false); }
  el("rect", { x: R.x - 62, y: R.y - 14, width: 124, height: 28, rx: 8, fill: "#0a2a33", stroke: "#5eead4", "stroke-width": 2 }, svg);
  el("text", { x: R.x, y: R.y + 5, "text-anchor": "middle", fill: "#e2e8f0", "font-size": 12, "font-weight": 700 }, svg).textContent = "Ramp + weigh-in";
  for (const k in lake.nodes) {
    const n = lake.nodes[k];
    const here = st.pos === n.id, can = !!optFor(n.id), seen = st.visited.has(n.id), sel = selected === n.id;
    const g = el("g", { class: "node" + (can ? " pick" : ""), "data-id": n.id, opacity: can || here || seen ? 1 : 0.62 }, svg);
    el("circle", { cx: n.x, cy: n.y, r: 21, class: "ring", "stroke-width": sel ? 5 : 3,
      fill: here ? "#5eead4" : seen ? "#164e5e" : "#0a2a33", stroke: sel ? "#fff" : here ? "#e2e8f0" : can ? "#fbbf24" : "rgba(94,234,212,0.5)" }, g);
    el("text", { x: n.x, y: n.y + 7, "text-anchor": "middle", "font-size": 19 }, g).textContent = WHERE[n.where].icon;
    el("text", { x: n.x, y: n.y + 36, "text-anchor": "middle", fill: "#e2e8f0", "font-size": 11, "font-weight": 600 }, g).textContent = WHERE[n.where].name;
    if (n.clue) el("text", { x: n.x + 20, y: n.y - 14, "text-anchor": "middle", "font-size": 14 }, g).textContent = "👁";
    g.addEventListener("click", () => select(n.id));
  }
}

// ---------- panel ----------
function buttons(list) {
  const box = $("actions");
  box.innerHTML = "";
  for (const b of list) {
    const btn = document.createElement("button");
    btn.textContent = b.label;
    btn.className = b.primary ? "primary" : b.danger ? "ghost danger" : "ghost";
    if (b.disabled) btn.disabled = true;
    btn.addEventListener("click", b.go);
    box.appendChild(btn);
  }
}
function tackle() {
  const lb = $("lures"), cb = $("colors");
  lb.innerHTML = ""; cb.innerHTML = "";
  for (const [id, l] of Object.entries(LURES)) {
    const b = document.createElement("button");
    b.className = "ghost lure" + (st.lure === id ? " on" : "");
    b.innerHTML = `${l.search ? "🔍 " : ""}${l.name}<em>${DEPTH[l.depth]}</em>`;
    b.addEventListener("click", () => { st.lure = id; idle(); });
    lb.appendChild(b);
  }
  for (const [id, name] of Object.entries(COLORS)) {
    const b = document.createElement("button");
    b.className = "ghost" + (st.color === id ? " on" : "");
    b.textContent = name;
    b.addEventListener("click", () => { st.color = id; idle(); });
    cb.appendChild(b);
  }
}
function castMin() { return st.lure && LURES[st.lure].search ? 15 : 20; }
function idle(msg) {
  const n = st.pos && lake.nodes[st.pos];
  $("where").textContent = n ? `${WHERE[n.where].name} · ${LANES[n.lane]} · row ${n.row}` : "Launch ramp";
  if (msg) $("msg").textContent = msg;
  $("tackle").hidden = !n;
  if (n) tackle();
  const list = [];
  if (n) list.push({ label: st.lure && st.color ? `Cast (${castMin()} min)` : "Pick a lure and a color", primary: true, disabled: !(st.lure && st.color), go: cast });
  if (n && options().length) list.push({ label: "Move", go: () => { $("msg").textContent = "Tap a lit-up spot on the map."; scrollToPick(); } });
  if (n) list.push({ label: `Head in (${runHome(n.row)} min)`, danger: true, go: headIn });
  buttons(list);
  render();
}
function select(id) {
  if (st.done) return;
  const n = lake.nodes[id], o = options().find((x) => x.to === id);
  const near = !st.pos ? n.row === 1 : Math.abs(n.row - lake.nodes[st.pos].row) <= 1;
  const clue = n.clue ? (near ? ` You can see from here: ${n.clue.text}` : " Something's going on out there, but it's too far to make out.") : "";
  if (n.clue && near) note(n.clue);
  if (!o) { $("msg").textContent = `${WHERE[n.where].name}: ${st.visited.has(id) ? "already fished it." : "can't get there from here."}${clue}`; return render(); }
  $("msg").textContent = `${WHERE[n.where].name}, ${LANES[n.lane]}. ${o.kind === "trib" ? "Creek cut" : "Run"}: ${o.min} min, there by ${fmt(st.clock + o.min)}. Home from there: ${runHome(n.row)} min.${clue}`;
  buttons([{ label: `Run there (${o.min} min)`, primary: true, go: () => moveTo(o) }, { label: "Cancel", go: () => idle(st.pos ? "Keep fishing, or pick another stop." : "Pick your first stop.") }]);
  drawMap(id);
}

// Log a clue in the notebook once.
function note(c) {
  if (st.clues.includes(c)) return;
  st.clues.push(c);
  $("btn-notebook").classList.add("flash");
}

function moveTo(o) {
  const n = lake.nodes[o.to];
  if (o.kind === "trib") st.latUsed.add(n.row);
  st.path.push([st.pos || "ramp", o.to]);
  st.clock += o.min;
  st.pos = o.to; st.visited.add(o.to); st.casts = 0;
  shiftCheck();
  if (st.clock >= WEIGH_IN) return finish();
  let msg = `Ran ${o.min} minutes to the ${WHERE[n.where].name.toLowerCase()}.`;
  if (n.clue) { note(n.clue); msg += ` ${n.clue.text}`; if (arch === "oldtimer") msg += ` Old Timer: "${oldRead(n.clue)}"`; }
  idle(msg);
  scrollToNode(n.id);
}

// The Old Timer sees through most red herrings, and says the same thing every time you ask.
function oldRead(c) { return (c.oldSaid ??= !c.truth && c.kind !== "none" && Math.random() < 0.6 ? "Eh, I wouldn't read much into that." : c.read); }

// ---------- fishing ----------
function shiftCheck() {
  if (st.shifted || st.clock < SHIFT_AT) return;
  st.shifted = true;
  if (Math.random() < 0.6 && st.pattern.depth !== "deep") {
    st.pattern.depth = st.pattern.depth === "shallow" ? "mid" : "deep";
    st.depthMoved = true;
    showEvent("High noon", arch === "oldtimer" ? "The sun's straight overhead. Old Timer squints: \"They'll slide deeper now. Follow 'em down.\"" : "The sun's straight overhead now, and the water's gone glassy.");
  }
}

function cast() {
  const n = lake.nodes[st.pos], lure = LURES[st.lure], P = st.pattern;
  st.clock += castMin();
  st.casts++;
  shiftCheck();
  const hit = { where: n.where === P.where, depth: lure.depth === P.depth, forage: st.color === P.forage };
  const m = hit.where + hit.depth + hit.forage;
  const used = { where: n.where, depth: lure.depth, forage: st.color };
  // Correct locks you're actually fishing give a bonus.
  let lockOn = 0;
  for (const k in st.locks) if (st.locks[k] === used[k] && st.locks[k] === P[k]) lockOn++;
  let p = 0.08 + 0.13 * m + 0.05 * lockOn + 0.01 * n.row - 0.03 * (st.casts - 1);
  if (lure.search) p *= 0.8;
  p = Math.max(0.03, Math.min(0.8, p));
  for (const k of ["where", "depth", "forage"]) st.tally[`${k}:${used[k]}`].casts++;
  const lines = [];
  if (Math.random() < p) {
    const median = m === 3 ? 3.3 : m === 2 ? 2.2 : 1.25;
    const fish = () => { const g = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); return Math.round(Math.min(9, Math.max(0.8, median * (1 + 0.06 * lockOn) * Math.exp(0.25 * g))) * 100) / 100; };
    if (m <= 1 && Math.random() < 0.45) {
      lines.push(rnd(["Something nipped at it and let go.", "Tick... tick... nothing.", "A little bump, then gone."]));
    } else {
      const caught = [fish()];
      if (Math.random() < (m === 3 ? 0.35 : m === 2 ? 0.12 : 0)) caught.push(fish());
      for (const w of caught) keep(w);
      for (const k of ["where", "depth", "forage"]) st.tally[`${k}:${used[k]}`].fish += caught.length;
      const feel = m === 3 ? "He inhaled it!" : m === 2 ? "Solid thump." : "A little one grabbed it.";
      lines.push(caught.length > 1 ? `${feel} And another one right behind it! ${caught.join(" lb and ")} lb.` : `${feel} ${caught[0]} lb.`);
      if (m <= 1) st.dinks++; else st.dinks = 0;
      // What it spits up in the livewell is always the truth.
      if (Math.random() < (lure.search ? 0.7 : 0.3)) {
        const c = { kind: "forage", truth: true, text: `It spit up a ${P.forage === "shad" ? "half-digested shad" : P.forage === "crawfish" ? "crawfish claw" : "little bluegill"} in the livewell.`, read: `They're eating ${FORAGE[P.forage].toLowerCase()}.` };
        note(c); lines.push(c.text);
      }
      if (lure.search && Math.random() < 0.5) {
        const d = P.depth === "shallow" ? "It smoked it right as it came off the bank." : P.depth === "mid" ? "It hit halfway back, about 10 feet down." : "It hit the second the bait dug into the bottom.";
        note({ kind: "depth", truth: true, text: d, read: `They're ${DEPTH[P.depth].toLowerCase()}.` }); lines.push(d);
      }
      if (arch === "oldtimer" && st.dinks >= 2) { lines.push("Old Timer: \"These are dinks. Fish aren't here, son.\""); st.dinks = 0; }
    }
  } else lines.push(st.casts >= 4 ? "Nothing. This spot's getting tired." : rnd(["No takers.", "Nothing on that one.", "Quiet."]));
  if (st.clock >= WEIGH_IN) return finish();
  idle(lines.join(" "));
}

function keep(w) {
  st.bag.push(w);
  st.bag.sort((a, b) => b - a);
  if (st.bag.length > 5) st.bag.pop();
}

function headIn() {
  st.clock += runHome(lake.nodes[st.pos].row);
  finish();
}

function finish() {
  st.done = true;
  const late = st.clock > WEIGH_IN, total = st.bag.reduce((a, b) => a + b, 0);
  $("lake").hidden = true; $("summary").hidden = false;
  $("sum-title").textContent = late ? "Late to weigh-in" : "Weigh-in";
  const row = (k, label, opts) => {
    const truth = st.morning[k] === st.pattern[k] ? optName(k, st.pattern[k]) : `${optName(k, st.morning[k])}, then ${optName(k, st.pattern[k])} after noon`;
    const mine = st.locks[k] ? optName(k, st.locks[k]) : "not locked";
    const ok = st.locks[k] === st.pattern[k];
    return `<tr><th>${label}</th><td>${truth}</td><td class="${ok ? "ok" : "bad"}">${mine} ${ok ? "✓" : "✗"}</td></tr>`;
  };
  $("sum-body").innerHTML = `<p>${late ? `Checked in at ${fmt(st.clock)}. Too late, your bag doesn't count.` : `Checked in at ${fmt(st.clock)}.`}</p>
    <p><strong>${late ? 0 : total.toFixed(2)} lb</strong> with ${st.bag.length} fish: ${st.bag.map((w) => w.toFixed(2)).join(", ") || "none"}</p>
    <h3>Today's pattern</h3>
    <table class="reveal"><tr><th></th><th>The truth</th><th>Your lock</th></tr>${PIECES.map(([k, label, o]) => row(k, label, o)).join("")}</table>
    <p class="sub">Clues you noticed: ${st.clues.length}. ${st.clues.filter((c) => !c.truth).length} of them were red herrings.</p>`;
  window.scrollTo(0, 0);
}

// ---------- notebook ----------
function openNotebook() {
  $("btn-notebook").classList.remove("flash");
  const board = $("nb-board");
  board.innerHTML = "";
  for (const [k, label, opts] of PIECES) {
    const wrap = document.createElement("div");
    wrap.className = "nb-piece";
    wrap.innerHTML = `<p class="label">${label}</p><div class="nb-opts"></div>`;
    for (const v of keys(opts)) {
      const t = st.tally[`${k}:${v}`];
      const b = document.createElement("button");
      b.className = "ghost" + (st.locks[k] === v ? " locked" : "");
      b.innerHTML = `${st.locks[k] === v ? "🔒 " : ""}${optName(k, v)}<small>${t.fish} / ${t.casts}</small>`;
      b.addEventListener("click", () => lock(k, v));
      wrap.querySelector(".nb-opts").appendChild(b);
    }
    board.appendChild(wrap);
  }
  $("nb-clues").innerHTML = st.clues.length
    ? st.clues.map((c) => `<li>${c.text}${arch === "oldtimer" ? ` <span class="read">${oldRead(c)}</span>` : ""}</li>`).join("")
    : "<li>Nothing yet. Keep your eyes open.</li>";
  $("notebook").hidden = false;
}
function lock(k, v) {
  if (st.locks[k] === v) { delete st.locks[k]; st.clock += 10; }
  else { if (st.locks[k]) st.clock += 10; st.locks[k] = v; }
  shiftCheck();
  render();
  openNotebook();
}

function showEvent(t, text) { $("ev-title").textContent = t; $("ev-text").textContent = text; $("event").hidden = false; }

// ---------- render ----------
function render() {
  drawMap();
  $("clock").textContent = fmt(st.clock);
  $("bag").textContent = `${st.bag.reduce((a, b) => a + b, 0).toFixed(2)} lb · ${st.bag.length}/5`;
  const back = st.pos ? runHome(lake.nodes[st.pos].row) : 0;
  $("home").textContent = `Leave by ${fmt(WEIGH_IN - back)}`;
  const bar = document.querySelector(".proto-bar");
  bar.classList.toggle("late", st.clock + back > WEIGH_IN);
  bar.classList.toggle("warn", st.clock + back > WEIGH_IN - 45 && st.clock + back <= WEIGH_IN);
  $("lock-count").textContent = `${Object.keys(st.locks).length}/3`;
  $("well").innerHTML = st.bag.map((w, i) => `<li class="${i === 0 ? "big" : ""}">${w.toFixed(2)}</li>`).join("");
}
function scrollToNode(id) { const g = document.querySelector(`.node[data-id="${id}"]`); if (g) window.scrollBy({ top: g.getBoundingClientRect().top - window.innerHeight * 0.3, behavior: "smooth" }); }
function scrollToPick() { const g = document.querySelector(".node.pick"); if (g) window.scrollBy({ top: g.getBoundingClientRect().top - window.innerHeight * 0.3, behavior: "smooth" }); }

const SAYINGS = {
  where: { points: "Wind blowing on a point? That's where I'd be.", flats: "Warm mornings like this, they slide up on the flats to sun themselves.", cover: "Bright sky, fish hide. Find the wood.", bluffs: "When it gets tough, try the bluff." },
  forage: { shad: "Match the hatch, son. It's a shad kind of day.", crawfish: "Water's warming on the rocks. Craw is king.", bluegill: "Bream on the beds, bass on their heads." },
  depth: { shallow: "They're up shallow today. Don't fish over their heads.", mid: "Not too high, not too low. Middle of the water.", deep: "Front blew through last night. They'll be hugging bottom." },
};

document.querySelectorAll(".arch").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".arch").forEach((x) => x.classList.toggle("on", x === b));
  arch = b.dataset.arch;
}));
$("btn-start").addEventListener("click", () => {
  newRun();
  $("intro").hidden = true; $("summary").hidden = true; $("lake").hidden = false;
  idle("Pick your first stop. That's your route for the morning.");
  window.scrollTo(0, document.body.scrollHeight);
  if (arch === "oldtimer") {
    const k = rnd(["where", "forage", "depth"]);
    const c = { kind: k, truth: true, text: `Old Timer's saying: "${SAYINGS[k][st.pattern[k]]}"`, read: "(Sage wisdom)" };
    note(c);
    showEvent("Morning at the ramp", c.text.replace("Old Timer's saying: ", "The Old Timer sips his coffee: "));
  }
});
$("btn-again").addEventListener("click", () => { $("summary").hidden = true; $("intro").hidden = false; window.scrollTo(0, 0); });
$("btn-notebook").addEventListener("click", openNotebook);
$("btn-nb-close").addEventListener("click", () => { $("notebook").hidden = true; });
$("btn-ev-ok").addEventListener("click", () => { $("event").hidden = true; });
