// PROTOTYPE: the catfish rod spread. A standalone test page, separate from the real game and its saves.
// Bait up to 3 rods, watch the tips, set the hook at the right moment.
import { CARDS } from "../../js/data/cards.js";
import { catfishMode } from "../../js/modes/catfish.js";
import { rollFish, freshBoosts } from "../../js/engine/fishing.js";
import { startFight } from "../../js/engine/fight.js";
import { Clock } from "../../js/engine/clock.js";
import { sound } from "../../js/engine/audio.js";

const $ = (s) => document.querySelector(s);

// ---------- Baits ----------
// Real game cards plus the two chicken cards from the design doc, defined here for the test.
const doctoredLoves = Math.random() < 0.5; // some days they love it, some days they don't
const LOCAL = {
  chicken: { name: "Chicken Breast", kind: "bait", uses: 8, minutes: 8, bite: 1.0, size: 0.75, hookup: 0.9, washOff: 0.05, spots: ["deepHoles", "openWater"], good: [], bad: [], targets: { channelCat: 5 }, text: "Cheap, tough, stays on the hook." },
  doctored: { name: "Doctored Chicken", kind: "bait", uses: 6, minutes: 8, bite: doctoredLoves ? 1.9 : 0.35, size: 0.8, hookup: 0.85, washOff: 0.1, spots: ["deepHoles", "openWater"], good: [], bad: [], targets: { channelCat: 5 }, text: "Grandpa's secret recipe: grape Kool-Aid and garlic. Results may vary." },
};
const BAITS = ["livers", "hotdogs", "chicken", "doctored", "crawlers", "cutShad", "cutSkipjack", "shinersCat", "bluegill"];
const card = (id) => LOCAL[id] || CARDS[id];
const SMALL_BAIT = ["livers", "hotdogs", "chicken", "doctored", "crawlers"];

// ---------- Tuning ----------
const START = 6 * 60, END = 12 * 60;
const SPEED = 2;        // game minutes per real second while watching
const FF_SPEED = 6;     // fast forward
const TENSE_SPEED = 0.5; // the clock slows down while a rod is tapping or loading
const BITE_SCALE = 0.45; // overall bite rate for a 6 hour morning
const LOAD_WINDOW = { J: 1.1, circle: 1.8 }; // seconds you have to react once the rod loads
const FIGHT_MINUTES = 8;

// ---------- State ----------
let clock, rods, supply, catches, stats, ff, raf, last, fighting, over;

function reset() {
  clock = START;
  ff = false;
  fighting = false;
  over = false;
  catches = [];
  stats = { early: 0, late: 0, thieves: 0, missed: 0, snapped: 0, spooled: 0, washed: 0 };
  supply = {};
  for (const id of BAITS) supply[id] = card(id).uses;
  rods = [0, 1, 2].map((i) => ({ i, bait: null, hook: "J", phase: "empty", t: 0, bend: 0, jitter: 0, nextTap: 0, thief: false, msg: "" }));
}

// ---------- Screens ----------
function show(id) {
  for (const s of ["intro", "spread", "summary"]) $(`#${s}`).hidden = s !== id;
  window.scrollTo(0, 0);
}

$("#btn-start").addEventListener("click", () => {
  sound.unlock();
  sound.calm();
  reset();
  show("spread");
  renderRods();
  log("Bait your rods. Each one fishes on its own once it's baited.");
  start();
});
$("#btn-again").addEventListener("click", () => { reset(); show("spread"); renderRods(); log("New morning. Bait up."); start(); });
$("#btn-ff").addEventListener("click", () => { ff = !ff; $("#btn-ff").textContent = ff ? "Normal speed" : "Fast forward"; });
$("#btn-reelup").addEventListener("click", () => { if (!fighting) finish("You reeled up."); });

// Sound controls
const vol = $("#vol");
const paintSound = () => { vol.value = Math.round(sound.volume * 100); $("#btn-sound").textContent = sound.enabled && sound.volume > 0 ? "Sound" : "Muted"; };
paintSound();
$("#btn-sound").addEventListener("click", () => { sound.unlock(); sound.toggle(); sound.calm(); paintSound(); });
vol.addEventListener("input", () => { sound.unlock(); sound.setVolume(vol.value / 100); paintSound(); });
for (const ev of ["touchend", "click"]) document.addEventListener(ev, () => sound.unlock(), { passive: true });

// ---------- Bait picker ----------
let pickingRod = null;
function openPicker(rod) {
  pickingRod = rod;
  $("#bait-title").textContent = `Bait rod ${rod.i + 1}`;
  const list = $("#bait-list");
  list.innerHTML = "";
  for (const id of BAITS) {
    const c = card(id);
    const b = document.createElement("button");
    b.className = "ghost bait-row";
    b.innerHTML = `<span><strong>${c.name}</strong><em>${c.text}</em></span><span>${supply[id]} left</span>`;
    b.disabled = supply[id] <= 0;
    b.addEventListener("click", () => {
      if (rod.bait) supply[rod.bait]++; // swapping baits puts the old one back
      supply[id]--;
      rod.bait = id;
      rod.msg = "";
      rod.phase = "idle";
      rod.t = 0;
      clock += 1;
      $("#bait-pick").hidden = true;
      sound.cast();
      log(`Rod ${rod.i + 1}: ${c.name} on the bottom.`);
      renderRods();
    });
    list.appendChild(b);
  }
  $("#bait-pick").hidden = false;
}
$("#bait-cancel").addEventListener("click", () => { $("#bait-pick").hidden = true; });

// ---------- Rod cards (the tap targets) ----------
function renderRods() {
  const wrap = $("#rods");
  wrap.innerHTML = "";
  for (const r of rods) {
    const c = r.bait ? card(r.bait) : null;
    const el = document.createElement("div");
    el.className = `rod-card ${r.phase}`;
    const action = {
      empty: "Bait it",
      idle: "Fishing...",
      taps: r.hook === "circle" ? "Wait for it..." : "Wait for it...",
      load: r.hook === "circle" ? "REEL!" : "SET THE HOOK!",
      fight: "Fish on",
      cooldown: "...",
    }[r.phase];
    el.innerHTML = `
      <div class="rod-top"><strong>Rod ${r.i + 1}</strong><button class="hook-toggle" data-i="${r.i}">${r.hook === "circle" ? "Circle" : "J hook"}</button></div>
      <span class="rod-bait">${c ? c.name : "No bait"}</span>
      <button class="rod-action" data-i="${r.i}">${action}</button>
      ${r.phase === "idle" ? `<button class="rod-swap ghost" data-i="${r.i}">Change bait</button>` : ""}
      <span class="rod-msg">${r.msg}</span>`;
    wrap.appendChild(el);
  }
  for (const b of wrap.querySelectorAll(".rod-action")) {
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); rodTap(rods[+b.dataset.i]); });
  }
  for (const b of wrap.querySelectorAll(".rod-swap")) b.addEventListener("click", () => openPicker(rods[+b.dataset.i]));
  for (const b of wrap.querySelectorAll(".hook-toggle")) {
    b.addEventListener("click", () => {
      const r = rods[+b.dataset.i];
      if (r.phase === "taps" || r.phase === "load" || r.phase === "fight") return;
      r.hook = r.hook === "J" ? "circle" : "J";
      renderRods();
    });
  }
}

function rodTap(r) {
  if (fighting || over) return;
  if (r.phase === "empty") return openPicker(r);
  if (r.phase === "taps") {
    stats.early++;
    sound.miss();
    r.msg = "Too early! You pulled it away.";
    log(`Rod ${r.i + 1}: too early. You pulled the bait away from him.`);
    if (Math.random() < 0.3) emptyRod(r, "and the bait came off");
    else cooldown(r);
    return renderRods();
  }
  if (r.phase === "load") {
    const c = card(r.bait);
    const hookup = Math.min(0.97, (c.hookup || 0.85) + (r.hook === "circle" ? 0.1 : 0));
    if (Math.random() > hookup) {
      stats.missed++;
      sound.miss();
      r.msg = "Swung and missed.";
      log(`Rod ${r.i + 1}: the rod loaded, but he wasn't hooked.`);
      emptyRod(r, "and he took the bait");
      return renderRods();
    }
    return fishOn(r);
  }
}

function emptyRod(r, why) {
  r.phase = "empty";
  r.bait = null;
  r.bend = 0;
  r.msg = `Rod's empty${why ? `: ${why}` : ""}. Rebait it.`;
}

function cooldown(r) {
  r.phase = "cooldown";
  r.t = 1.2;
}

// ---------- The watch loop ----------
function start() {
  cancelAnimationFrame(raf);
  last = performance.now();
  raf = requestAnimationFrame(tick);
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!fighting && !over && $("#bait-pick").hidden) update(dt);
  draw(dt);
  if (!fighting && !over) raf = requestAnimationFrame(tick);
}

function update(dt) {
  const tense = rods.some((r) => r.phase === "taps" || r.phase === "load");
  if (tense && ff) { ff = false; $("#btn-ff").textContent = "Fast forward"; }
  const speed = tense ? TENSE_SPEED : ff ? FF_SPEED : SPEED;
  const mins = dt * speed;
  clock += mins;
  if (clock >= END) return finish("Noon. Time to reel up.");

  let changed = false;
  for (const r of rods) {
    r.bend *= Math.pow(0.02, dt); // tip settles back
    r.jitter *= Math.pow(0.05, dt);
    const c = r.bait ? card(r.bait) : null;

    if (r.phase === "idle") {
      // Bait slowly washes off.
      if (Math.random() < (c.washOff || 0) / c.minutes * 0.15 * mins) {
        stats.washed++;
        emptyRod(r, "the bait washed off");
        log(`Rod ${r.i + 1}: reeled in to check it. Bait's gone.`);
        changed = true;
        continue;
      }
      // A bite starts.
      const fit = c.spots.includes("deepHoles") ? 1 : 0.6;
      const p = Math.min(0.95, 0.3 * c.bite * fit);
      const hazard = (-Math.log(1 - p) / c.minutes) * BITE_SCALE;
      if (Math.random() < hazard * mins) {
        r.phase = "taps";
        r.t = 1.5 + Math.random() * 3;
        r.nextTap = 0.2;
        r.thief = Math.random() < (SMALL_BAIT.includes(r.bait) ? 0.3 : c.live ? 0.08 : 0.15);
        r.msg = "";
        changed = true;
      }
    } else if (r.phase === "taps") {
      r.t -= dt;
      r.nextTap -= dt;
      if (r.nextTap <= 0) {
        r.bend = 0.18 + Math.random() * 0.14;
        r.jitter = 1;
        r.nextTap = 0.35 + Math.random() * 0.75;
        sound.bell(r.i);
      }
      if (r.t <= 0) {
        if (r.thief) {
          stats.thieves++;
          if (Math.random() < 0.6) { emptyRod(r, "a bait thief cleaned the hook"); log(`Rod ${r.i + 1}: the taps stopped. Bait thieves.`); }
          else { r.phase = "idle"; r.msg = "The taps stopped. Probably a little one."; }
        } else {
          r.phase = "load";
          r.t = LOAD_WINDOW[r.hook];
          sound.load();
          r.msg = "";
        }
        changed = true;
      }
    } else if (r.phase === "load") {
      r.bend = 0.85 + Math.sin(performance.now() / 60) * 0.05;
      r.t -= dt;
      if (r.t <= 0) {
        stats.late++;
        sound.miss();
        log(`Rod ${r.i + 1}: too late. He dropped it.`);
        if (Math.random() < 0.5) emptyRod(r, "he dropped it and took the bait");
        else { r.phase = "idle"; r.msg = "Too late. He dropped it."; }
        changed = true;
      }
    } else if (r.phase === "cooldown") {
      r.t -= dt;
      if (r.t <= 0) { r.phase = "idle"; changed = true; }
    }
  }
  paintBar();
  if (changed) renderRods();
}

// ---------- Fish on ----------
function fishOn(r) {
  const c = card(r.bait);
  fighting = true;
  r.phase = "fight";
  sound.bite();
  sound.fight();
  const fish = rollFish(catfishMode, c, freshBoosts());
  log(`Rod ${r.i + 1}: FISH ON! Press and hold the water to reel.`);
  renderRods();
  $("#banner").hidden = true;
  startFight($("#scene"), {
    fish,
    fight: fish.fight,
    onTick: (s, dt) => sound.fightTick(s, dt),
    onEnd: (result) => {
      sound.calm();
      clock += FIGHT_MINUTES;
      if (result === "landed") {
        sound.landed();
        catches.push(fish);
        log(`Rod ${r.i + 1}: landed a ${fish.weightLb} lb ${fish.name}!`);
        showBanner(`${fish.weightLb} lb ${fish.name}`);
      } else if (result === "snapped") {
        sound.snap(); stats.snapped++;
        log(`Rod ${r.i + 1}: the line snapped.`);
      } else {
        sound.spooled(); stats.spooled++;
        log(`Rod ${r.i + 1}: it ran and spooled you.`);
      }
      emptyRod(r, result === "landed" ? "" : "the fish took your rig");
      fighting = false;
      renderRods();
      paintBar();
      setTimeout(start, 600);
    },
  });
}

function showBanner(text) {
  const b = $("#banner");
  b.textContent = text;
  b.hidden = false;
  setTimeout(() => { b.hidden = true; }, 2600);
}

// ---------- HUD ----------
const bag = () => Math.round([...catches].sort((a, b) => b.weightLb - a.weightLb).slice(0, 3).reduce((a, f) => a + f.weightLb, 0) * 100) / 100;
function paintBar() {
  $("#clock").textContent = Clock.format(Math.floor(clock));
  const tense = rods.some((r) => r.phase === "taps" || r.phase === "load");
  $("#clock-sub").textContent = tense ? "Something's on..." : ff ? "Fast forward" : "Fishing until noon";
  $("#bag").textContent = `${bag()} lb · ${catches.length} fish`;
}
function log(t) { $("#log").textContent = t; }

// ---------- Drawing the rods ----------
function draw() {
  if (fighting) return; // the fight draws on this canvas
  const canvas = $("#scene");
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const t = performance.now() / 1000;

  // Sky fades from dawn to day; water below.
  const day = Math.min(1, (clock - START) / 120);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42);
  sky.addColorStop(0, `rgb(${Math.round(20 + 40 * day)}, ${Math.round(32 + 70 * day)}, ${Math.round(58 + 90 * day)})`);
  sky.addColorStop(1, `rgb(${Math.round(70 + 60 * day)}, ${Math.round(60 + 70 * day)}, ${Math.round(70 + 60 * day)})`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.42);
  ctx.fillStyle = "#06222b";
  ctx.fillRect(0, h * 0.42, w, h);
  // far shoreline
  ctx.fillStyle = "#0b2b22";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.42);
  for (let x = 0; x <= w; x += 20) ctx.lineTo(x, h * 0.42 - 10 - 8 * Math.sin(x / 70) - 5 * Math.sin(x / 23));
  ctx.lineTo(w, h * 0.42);
  ctx.fill();
  // gentle ripples
  ctx.strokeStyle = "rgba(94, 234, 212, 0.08)";
  for (let k = 0; k < 6; k++) {
    const y = h * 0.48 + k * h * 0.08;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 10) ctx.lineTo(x, y + Math.sin(x / 40 + t * 0.8 + k) * 2);
    ctx.stroke();
  }

  // Rods: butts at the bottom in holders, tips reaching out over the water.
  for (const r of rods) {
    const bx = w * (0.2 + r.i * 0.3), by = h + 4;
    const tipX = bx - w * 0.06, tipY0 = h * 0.3;
    const jit = Math.sin(t * 40) * 3 * r.jitter;
    const tipY = tipY0 + r.bend * h * 0.22 + jit;
    const midX = bx - w * 0.02, midY = (by + tipY0) / 2 + r.bend * h * 0.05;
    const loaded = r.phase === "load";
    // line from the tip down into the water
    ctx.strokeStyle = loaded ? "rgba(248, 113, 113, 0.9)" : "rgba(226, 232, 240, 0.5)";
    ctx.lineWidth = loaded ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(tipX + jit, tipY);
    ctx.quadraticCurveTo(tipX - w * 0.05, (tipY + h * 0.55) / 2 + (loaded ? 0 : 18), tipX - w * 0.08, h * 0.55);
    ctx.stroke();
    // the rod
    ctx.strokeStyle = r.phase === "empty" ? "#475569" : loaded ? "#fbbf24" : "#cbd5e1";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(midX, midY, tipX + jit, tipY);
    ctx.stroke();
    // holder
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(bx - 10, h - 26, 20, 26);
    // label
    ctx.fillStyle = r.phase === "load" ? "#fbbf24" : "#94a3b8";
    ctx.font = "600 13px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${r.i + 1}`, bx, h - 32);
  }
  ctx.textAlign = "left";
}

// ---------- End of the morning ----------
function finish(why) {
  over = true;
  cancelAnimationFrame(raf);
  sound.calm();
  const sorted = [...catches].sort((a, b) => b.weightLb - a.weightLb);
  $("#sum-title").textContent = catches.length ? `${bag()} lb bag` : "Skunked";
  const lines = [
    why,
    `Fish landed: ${catches.length}. Your best 3 weigh ${bag()} lb.`,
    `Set too early: ${stats.early}. Too late: ${stats.late}. Swung and missed: ${stats.missed}.`,
    `Bait thieves: ${stats.thieves}. Bait washed off: ${stats.washed}. Lost in fights: ${stats.snapped + stats.spooled}.`,
    `Today the fish ${doctoredLoves ? "LOVED" : "wanted nothing to do with"} the Doctored Chicken.`,
  ];
  $("#sum-body").innerHTML = lines.map((l) => `<p>${l}</p>`).join("");
  $("#sum-fish").innerHTML = sorted.map((f, i) => `<li class="${i >= 3 ? "tossed" : ""}"><span>${f.name} <em>${f.lengthIn} in</em></span><span>${f.weightLb} lb</span></li>`).join("");
  show("summary");
}
