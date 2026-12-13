// The lake map: a day's branching chart of the lake, from the ramp out across 5 rows.
// Three routes fan out from the ramp. Solid lines go forward one row (no doubling back).
// Dashed creek cuts (tributaries) cross to the next route in the same row, once per row, for more time.

export const ROWS = 5;
export const MAP_TIME = { RAMP: 10, HOP: 15, TRIB: 25, TROLL_CUT: 5, PROP: 5 };
export const LANES = ["Mill Creek Arm", "Main Lake", "Dam End"];
export const runHome = (row) => (row ? 10 + 5 * (row - 1) : 0);

const ROW_Y = [790, 680, 550, 420, 290, 160]; // index 0 = the ramp
const LANE_X = [70, 180, 290];
const SPOT_ICON = { shallowCover: "🌿", openWater: "🪨", deepHoles: "🌀" };
const SPOT_SHORT = { shallowCover: "Shallow Cover", openWater: "Open Water", deepHoles: "Deep Hole" };
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const nid = (r, l) => `${r}-${l}`;

function pickSpot(mix) {
  let r = Math.random();
  for (const [k, v] of Object.entries(mix)) { r -= v; if (r <= 0) return k; }
  return Object.keys(mix)[0];
}

// kind: "spot" | "honey" | "marina". q: 1 to 3 stars (honey 4, marina 0). event: id or null.
export function makeLake(mode) {
  const nodes = {}, edges = [];
  for (let r = 1; r <= ROWS; r++) {
    for (let l = 0; l < 3; l++) {
      let q = 1 + Math.floor(Math.random() * 3);
      if (Math.random() < r * 0.08) q = Math.min(3, q + 1);
      nodes[nid(r, l)] = {
        id: nid(r, l), row: r, lane: l, kind: "spot", spot: pickSpot(mode.spotMix), q, event: null,
        x: LANE_X[l] + (Math.random() - 0.5) * 24, y: ROW_Y[r] + (Math.random() - 0.5) * 20,
      };
    }
  }
  const m = nodes[nid(rnd([2, 3]), rnd([0, 1, 2]))];
  m.kind = "marina"; m.q = 0;
  for (const r of Math.random() < 0.3 ? [4, 5] : [rnd([4, 5])]) {
    const h = nodes[nid(r, rnd([0, 1, 2]))];
    if (h.kind === "spot") { h.kind = "honey"; h.q = 4; }
  }
  const pool = shuffle(["boat", "storm", "stump", "local", mode.tempo === "fast" ? "busting" : "barge"]);
  const regular = shuffle(Object.values(nodes).filter((n) => n.row >= 2 && n.kind === "spot"));
  const count = 2 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < count; i++) regular[i].event = pool[i];

  for (let r = 1; r < ROWS; r++) {
    for (let l = 0; l < 3; l++) {
      edges.push({ a: nid(r, l), b: nid(r + 1, l), kind: "fwd" });
      for (const d of [-1, 1]) {
        const l2 = l + d;
        if (l2 < 0 || l2 > 2) continue;
        const crosses = edges.some((e) => e.kind === "fwd" && e.a === nid(r, l2) && e.b === nid(r + 1, l));
        if (!crosses && Math.random() < 0.28) edges.push({ a: nid(r, l), b: nid(r + 1, l2), kind: "fwd" });
      }
    }
  }
  for (let r = 1; r <= ROWS; r++) {
    let made = 0;
    for (const l of [0, 1]) if (Math.random() < 0.6) { edges.push({ a: nid(r, l), b: nid(r, l + 1), kind: "trib" }); made++; }
    if (!made) { const l = rnd([0, 1]); edges.push({ a: nid(r, l), b: nid(r, l + 1), kind: "trib" }); }
  }
  return { nodes, edges };
}

export function nodeName(n, known = true) {
  if (!known) return "Something's up";
  if (n.kind === "marina") return "Marina";
  if (n.kind === "honey") return "Honey Hole";
  return SPOT_SHORT[n.spot];
}

// Where you can go from here. trip = { pos, visited:Set, latUsed:Set, prop, trolling }
export function mapOptions(lake, trip) {
  if (!trip.pos) return [0, 1, 2].map((l) => ({ to: nid(1, l), kind: "ramp", min: MAP_TIME.RAMP }));
  const here = lake.nodes[trip.pos], out = [];
  const extra = (trip.prop ? MAP_TIME.PROP : 0) - (trip.trolling ? MAP_TIME.TROLL_CUT : 0);
  for (const e of lake.edges) {
    let to = null;
    if (e.a === trip.pos) to = e.b; else if (e.kind === "trib" && e.b === trip.pos) to = e.a;
    if (!to || trip.visited.has(to)) continue;
    if (e.kind === "trib" && trip.latUsed.has(here.row)) continue;
    out.push({ to, kind: e.kind, min: (e.kind === "trib" ? MAP_TIME.TRIB : MAP_TIME.HOP) + extra });
  }
  return out;
}

export function revealAhead(lake, trip, fromRow, n = 2) {
  for (const k in lake.nodes) { const x = lake.nodes[k]; if (x.row > fromRow && x.row <= fromRow + n) trip.revealed.add(x.id); }
}

// Draw the lake into an <svg viewBox="0 0 360 840">. onTap(nodeId) when a spot is tapped.
export function drawLake(svg, lake, trip, onTap, selected = null) {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  const node = (k) => lake.nodes[k];
  svg.innerHTML = "";
  const water = el("g", {}, svg);
  for (const w of [{ c: "#0e4a5c", s: 104 }, { c: "#13607a", s: 70 }]) {
    for (let l = 0; l < 3; l++) {
      const pts = [`M180 ${ROW_Y[0] + 30}`];
      for (let r = 1; r <= ROWS; r++) { const n = node(nid(r, l)); pts.push(`${r === 1 ? `Q${(LANE_X[l] + 180) / 2} ${ROW_Y[0] - 20} ` : "L"}${n.x} ${n.y}`); }
      pts.push(`L${LANE_X[l] + (l - 1) * 14} 40`);
      el("path", { d: pts.join(" "), stroke: w.c, "stroke-width": w.s, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }, water);
    }
    el("ellipse", { cx: 180, cy: 470, rx: 150, ry: 260, fill: w.c }, water);
  }
  for (let l = 0; l < 3; l++) el("text", { x: LANE_X[l], y: 34, "text-anchor": "middle", fill: "#cbd5e1", "font-size": 12, "font-weight": 700 }, svg).textContent = LANES[l];

  const opts = mapOptions(lake, trip);
  const optFor = (to) => opts.find((o) => o.to === to);
  const walked = (a, b) => trip.path.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
  const lines = el("g", {}, svg);
  const line = (A, B, done, live, dashed) => el("line", {
    x1: A.x, y1: A.y, x2: B.x, y2: B.y, "stroke-linecap": "round",
    stroke: done ? "#5eead4" : live ? "#fbbf24" : "rgba(226,232,240,0.35)", "stroke-width": done || live ? 4 : 2.5, "stroke-dasharray": dashed ? "7 6" : "",
  }, lines);
  for (const e of lake.edges) {
    const A = node(e.a), B = node(e.b);
    const live = (e.a === trip.pos && optFor(e.b)) || (e.kind === "trib" && e.b === trip.pos && optFor(e.a));
    line(A, B, walked(e.a, e.b), live, e.kind === "trib");
    if (e.kind === "trib") {
      el("text", { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 - 10, "text-anchor": "middle", fill: live ? "#fbbf24" : "#94a3b8", "font-size": 11 }, lines).textContent = `creek +${MAP_TIME.TRIB}`;
    }
  }
  const R = { x: 180, y: ROW_Y[0] };
  for (let l = 0; l < 3; l++) { const n = node(nid(1, l)); line(R, n, walked("ramp", n.id), !trip.pos, false); }
  el("rect", { x: R.x - 62, y: R.y - 14, width: 124, height: 28, rx: 8, fill: "#0a2a33", stroke: "#5eead4", "stroke-width": 2 }, svg);
  el("text", { x: R.x, y: R.y + 5, "text-anchor": "middle", fill: "#e2e8f0", "font-size": 12, "font-weight": 700 }, svg).textContent = "Ramp + weigh-in";

  for (const k in lake.nodes) {
    const n = lake.nodes[k];
    const seen = trip.visited.has(n.id), known = seen || !n.event;
    const here = trip.pos === n.id, can = !!optFor(n.id), sel = selected === n.id;
    const g = el("g", { class: "node" + (can ? " pick" : ""), "data-id": n.id, opacity: can || here || seen ? 1 : 0.62 }, svg);
    el("circle", {
      cx: n.x, cy: n.y, r: 21, class: "ring", "stroke-width": sel ? 5 : 3,
      fill: here ? "#5eead4" : seen ? "#164e5e" : "#0a2a33", stroke: sel ? "#ffffff" : here ? "#e2e8f0" : can ? "#fbbf24" : "rgba(94,234,212,0.5)",
    }, g);
    const icon = !known ? "❗" : n.kind === "marina" ? "⚓" : n.kind === "honey" ? "⭐" : SPOT_ICON[n.spot];
    el("text", { x: n.x, y: n.y + 7, "text-anchor": "middle", "font-size": 19 }, g).textContent = icon;
    el("text", { x: n.x, y: n.y + 36, "text-anchor": "middle", fill: "#e2e8f0", "font-size": 11, "font-weight": 600 }, g).textContent = nodeName(n, known);
    if ((trip.revealed.has(n.id) || seen) && known && n.q > 0) {
      el("text", { x: n.x, y: n.y - 27, "text-anchor": "middle", fill: "#fbbf24", "font-size": 12 }, g).textContent = "★".repeat(n.q);
    }
    g.addEventListener("click", () => onTap(n.id));
  }
}
