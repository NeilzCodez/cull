import { VERSION } from "./version.js";
import { MODES } from "./modes/index.js";
import { CARDS, POOLS, SPOT_NAMES } from "./data/cards.js";
import { Clock } from "./engine/clock.js";
import { Livewell } from "./engine/livewell.js";
import { TackleBox, shuffle } from "./engine/deck.js";
import { rollConditions, conditionTags, describeConditions } from "./engine/conditions.js";
import { biteChance, BASE_BITE, playCard, hookset, rollFish, freshBoosts, applyBoost, baitUsed, catchBait, CATCH_BAIT_MINUTES, WEIGH_MINUTES, rollWildcards } from "./engine/fishing.js";
import { startFight } from "./engine/fight.js";
import { createSpread } from "./engine/spread.js";
import { makeLake, mapOptions, revealAhead, drawLake, nodeName, runHome, LANES } from "./engine/lakemap.js";
import { loadSave, writeSave } from "./engine/save.js";
import { sound } from "./engine/audio.js";
import { STAGES, PLAYER, DOCK_TALK_TIMES, newSeason, simulateField, dockTalk, finishDay, advance, morningRestock, saveSeason, loadSeason, clearSeason, anglerById, styleLabel } from "./engine/season.js";
import { sizeProblem, overLimit, judgeBag } from "./engine/rules.js";
import { seasonRule } from "./engine/season.js";
import { UPGRADES, TRAVEL_WITH_TROLLING, cardPrice, BAIT_RESTOCK, REMOVE_BASE, REMOVE_STEP } from "./data/upgrades.js";

const $ = (sel) => document.querySelector(sel);
const SCREENS = ["title", "modes", "loadout", "day", "results", "dock"];
const START = 6 * 60, WEIGH_IN = 15 * 60;
const PICKS = 5;

function show(id) {
  for (const s of SCREENS) $(`#screen-${s}`).hidden = s !== id;
  window.scrollTo(0, 0);
}

// ---------- Title ----------
$("#version").textContent = `v${VERSION}`;
$("#version-badge").textContent = `v${VERSION}`;
$("#btn-play").addEventListener("click", () => { sound.unlock(); sound.calm(); renderModes(); show("modes"); });
function paintContinue() {
  const saved = loadSeason();
  const btn = $("#btn-continue");
  btn.hidden = !saved;
  if (saved) {
    const m = MODES.find((x) => x.id === saved.modeId);
    btn.textContent = `Continue season: ${m.name}, ${STAGES[saved.stage].name}`;
  }
}
paintContinue();
$("#btn-continue").addEventListener("click", () => {
  sound.unlock(); sound.calm();
  const saved = loadSeason();
  if (!saved) return paintContinue();
  season = saved;
  mode = MODES.find((x) => x.id === season.modeId);
  openBriefing();
});

// Sound toggle (bottom right). iPad needs a tap before any audio can start, so any first tap unlocks it.
const soundBtn = $("#btn-sound");
const volSlider = $("#vol");
const paintSound = () => {
  const on = sound.enabled && sound.volume > 0;
  soundBtn.textContent = on ? "Sound" : "Muted";
  soundBtn.classList.toggle("off", !on);
  volSlider.value = Math.round(sound.volume * 100);
  $("#vol-label").textContent = `${Math.round(sound.volume * 100)}%`;
};
paintSound();
soundBtn.addEventListener("click", () => { sound.unlock(); sound.toggle(); sound.calm(); paintSound(); });
volSlider.addEventListener("input", () => { sound.unlock(); sound.setVolume(volSlider.value / 100); paintSound(); });
// iPhone Safari only lets audio start inside a finished tap (touchend or click), not pointerdown.
for (const ev of ["touchend", "click", "keydown"]) document.addEventListener(ev, () => sound.unlock(), { passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { sound.suspend(); autoPause(); } else sound.resume();
});

// ---------- Mode select ----------
function renderModes() {
  const list = $("#mode-list");
  list.innerHTML = "";
  for (const m of MODES) {
    const b = document.createElement("button");
    b.className = "mode-card";
    b.disabled = !m.available;
    b.innerHTML = `<strong>${m.name}</strong><span>${m.tagline}</span>${m.available ? "" : "<em>Coming soon</em>"}`;
    if (m.available) b.addEventListener("click", () => startSeason(m));
    list.appendChild(b);
  }
}
$("#btn-back-title").addEventListener("click", () => show("title"));

// ---------- Loadout: read the conditions, pick 5 cards ----------
let mode, cond, picked, season;

function startSeason(m) {
  mode = m;
  season = newSeason(m);
  saveSeason(season);
  openBriefing();
}

const stage = () => STAGES[season.stage];
const has = (u) => !!season?.upgrades?.includes(u);
// The run home grows the farther out on the lake you are (10 min from row 1, up to 30 from row 5).
const travelMin = () => (trip?.pos ? runHome(lake.nodes[trip.pos].row) : 0);
const weighMin = () => (has("scale") ? 0 : WEIGH_MINUTES);
const money = (n) => `$${Math.round(n).toLocaleString()}`;
const dayLabel = () => `${stage().name} · Day ${season.day + 1} of ${stage().days}`;

// Morning briefing: the stage, today's conditions, and your tackle box (or picking it, on day one).
function openBriefing() {
  cond = rollConditions(mode.id);
  picked = new Set(season.box ? season.box.box : []);
  const st = stage();
  $("#loadout-mode").textContent = `${mode.name}: ${dayLabel()}`;
  renderChips($("#loadout-conditions"), cond);
  const cutText = st.cut === 1 ? "Win it to take the season." : `Top ${st.cut} make the cut.`;
  $("#loadout-rule").textContent = rule() ? `Tournament rules: ${rule().name}.` : "";
  $("#loadout-quota").textContent = `${mode.bagSize}-fish bag. ${st.field} anglers. ${cutText}${st.days > 1 ? " Weights add up across days." : ""} Weigh-in at ${Clock.format(WEIGH_IN)}.`;
  const lines = [];
  if (season.stage === 0 && season.day === 0) lines.push(`Your rival this season: ${season.rival.name}. They'll follow you up the trail.`);
  if (season.day > 0 && season.lastStandings) {
    const r = season.lastStandings;
    lines.push(`You're ${ordinal(r.place)} of ${r.rows.length} with ${season.totals[PLAYER]} lb. ${st.cut > 1 ? `Cut line is ${r.rows[st.cut - 1].total} lb.` : `Leader has ${r.rows[0].total} lb.`}`);
  }
  if (season.box) lines.push("Bait shop: your baits are restocked for the day.");
  $("#loadout-standings").textContent = lines.join(" ");
  $("#loadout-standings").hidden = !lines.length;
  $("#loadout-lead").textContent = season.box
    ? "Your tackle box carries through the season. At every spot you draw 3."
    : "Read the lake, then pick 5 cards for your tackle box. It carries through the whole season. At every spot you draw 3.";
  renderLoadout();
  resetEndButtons();
  $("#btn-brief-end").hidden = !season.box; // nothing to end before you've picked your box
  show("loadout");
  if (!season.box) showTip("pick");
  if (rule()) showTip("rules");
}

const ordinal = (n) => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");

function renderChips(el, c) {
  el.innerHTML = describeConditions(c).map((t) => `<span class="chip${t === "Artificial only" || t === "Cold front" ? " warn" : ""}">${t}</span>`).join("");
}

function renderLoadout() {
  const grid = $("#loadout-grid");
  grid.innerHTML = "";
  if (season.box) {
    for (const id of season.box.box) {
      const c = CARDS[id];
      const banned = cond.artificialOnly && c.live;
      const el = cardEl(c, { selected: true, banned, footer: c.uses ? `<span class="card-uses">${Math.max(season.box.uses[id] || 0, c.uses)} on hand</span>` : "" });
      el.disabled = true;
      el.classList.add("static");
      grid.appendChild(el);
    }
    $("#loadout-count").textContent = `${season.box.box.length} cards in your box`;
    $("#btn-start-day").disabled = false;
    return;
  }
  for (const id of POOLS[mode.id]) {
    const c = CARDS[id];
    const banned = cond.artificialOnly && c.live;
    const el = cardEl(c, { selected: picked.has(id), banned });
    el.disabled = banned;
    el.addEventListener("click", () => {
      if (picked.has(id)) picked.delete(id);
      else if (picked.size < PICKS) picked.add(id);
      renderLoadout();
    });
    grid.appendChild(el);
  }
  $("#loadout-count").textContent = `${picked.size} of ${PICKS} picked`;
  $("#btn-start-day").disabled = picked.size !== PICKS;
}

function cardEl(c, { selected = false, banned = false, footer = "" } = {}) {
  const b = document.createElement("button");
  b.className = `card kind-${c.kind}${selected ? " selected" : ""}`;
  const uses = c.uses ? ` · ${c.uses} uses` : "";
  b.innerHTML = `
    <div class="card-top"><span class="card-kind">${c.kind === "boost" ? "rig" : c.kind}</span><span class="card-time">${c.minutes} min</span></div>
    <strong>${c.name}</strong>
    <span class="card-where">${c.where}${uses}</span>
    <span class="card-text">${banned ? "Not allowed today: artificial only." : c.text}</span>
    ${footer}`;
  return b;
}

$("#btn-back-modes-1").addEventListener("click", () => { paintContinue(); show("title"); });
$("#btn-start-day").addEventListener("click", startDay);

// ---------- Tournament day ----------
let clock, livewell, box, spot, hand, boosts, caughtHere, pending, fight, busy, offer, culling;
let field, talkIdx, talkFeed, talkEst;
let spread = null;
let lastCastOff = false; // a bait flew off on the last cast
let lake, trip, dayMods, atMarina = false; // the day's lake map and your route on it
let stats; // what happened today, for the coaching recap at weigh-in

function startDay() {
  clock = new Clock({ start: START, weighIn: WEIGH_IN });
  livewell = new Livewell(mode.bagSize);
  if (!season.box) season.box = { box: [...picked], uses: {} };
  morningRestock(season);
  box = new TackleBox(season.box.box, CARDS);
  box.uses = season.box.uses; // shared: the season keeps what you use and add
  box.box = season.box.box;
  saveSeason(season);
  rollWildcards(CARDS); // today the fish either love the Doctored Chicken or ignore it (rivals too)
  field = simulateField(season, mode, cond);
  spread?.stop();
  spread = mode.spread ? makeSpread() : null;
  $("#spread-wrap").hidden = !spread;
  if (!spread) $("#fight-wrap").before($("#hand")); // bass: the hand lives in its usual place
  talkIdx = 0;
  talkFeed = [];
  talkEst = { leader: null, cut: null };
  warned = {};
  $("#day-mode").textContent = dayLabel();
  renderChips($("#day-conditions"), cond);
  if (rule()) $("#day-conditions").insertAdjacentHTML("beforeend", `<span class="chip rule">${rule().name}</span>`);
  $("#dock-talk").hidden = true;
  $("#dock-talk").innerHTML = "";
  lake = makeLake(mode);
  trip = { pos: null, visited: new Set(), latUsed: new Set(), path: [], revealed: new Set(), prop: false, trolling: has("trolling") };
  dayMods = { storm: false };
  stats = { log: [], reads: { Strong: 0, Fair: 0, Poor: 0 }, runMin: 0, weighMin: 0, fishMin: 0, lost: 0, missed: 0, early: 0, late: 0, thieves: 0, moves: 0, rows: new Set() };
  if (has("sonar")) revealAhead(lake, trip, 0, 2);
  atMarina = false;
  spot = null; hand = []; boosts = freshBoosts(); caughtHere = 0; pending = null; offer = null; busy = false; culling = false;
  show("day");
  render();
  openMap();
  showTip("map");
}

// ---------- Catfish: the rod spread ----------
function makeSpread() {
  return createSpread({
    canvas: $("#spread-canvas"),
    rodCount: has("rods") ? 4 : 3,
    hooks: {
      sound,
      cardOf: (id) => CARDS[id],
      circle: () => boosts.hookup > 0, // Circle Hooks rigged at this spot
      biteChance: (id) => biteChance({ card: CARDS[id], mode, spot, tags: conditionTags(cond, clock.period), boosts, caughtHere }),
      daylight: () => Math.min(1, (clock.now - START) / 120),
      minute: () => {
        clock.spend(1);
        stats.fishMin++;
        paintClockBar(livewell.estimatedBag(), livewell.allWeighed);
        checkDockTalk();
        return $("#headin").hidden; // the head-in prompt stops the clock
      },
      changed: renderRods,
      event: (text, kind) => {
        if (kind === "early") stats.early++;
        else if (kind === "late") stats.late++;
        else if (kind === "missed") stats.missed++;
        else if (kind === "thief") stats.thieves++;
        setMsg(text);
      },
      fishOn: (rod) => hookedOnRod(rod),
    },
  });
}

function renderRods() {
  if (!spread) return;
  const wrap = $("#rods");
  wrap.innerHTML = "";
  const circle = boosts.hookup > 0;
  for (const r of spread.rods) {
    const c = r.bait ? CARDS[r.bait] : null;
    const el = document.createElement("div");
    const isTarget = spread.target === r.i && (r.phase === "empty" || r.phase === "idle");
    el.className = `rod-card ${r.phase}${isTarget ? " target" : ""}`;
    const action = {
      empty: isTarget ? "Pick a bait below" : "Bait it",
      idle: "Fishing...",
      taps: "Wait for it...",
      load: circle ? "REEL!" : "SET THE HOOK!",
      fight: "Fish on",
      cooldown: "...",
    }[r.phase];
    el.innerHTML = `
      <div class="rod-top"><strong>Rod ${r.i + 1}</strong><span class="hook-tag">${circle ? "Circle" : "J hook"}</span></div>
      <span class="rod-bait">${c ? c.name : "No bait"}</span>
      <button class="rod-action" data-i="${r.i}">${action}</button>
      ${r.phase === "idle" ? `<button class="rod-swap ghost" data-i="${r.i}">Rebait</button>` : ""}
      <span class="rod-msg">${r.msg}</span>`;
    wrap.appendChild(el);
  }
  for (const b of wrap.querySelectorAll(".rod-action")) {
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const r = spread.rods[+b.dataset.i];
      if (busy || pending || offer || paused) return;
      if (r.phase === "empty") {
        if (spread.choosing && spread.target === r.i) { spread.setChoosing(false); setMsg("Okay, clock's running."); return; }
        spread.setTarget(r.i); spread.setChoosing(true);
        setMsg(`Rod ${r.i + 1}: tap a bait below. The clock waits while you pick (tap the rod again to cancel).`);
        return;
      }
      spread.tap(r.i);
    });
  }
  for (const b of wrap.querySelectorAll(".rod-swap")) {
    b.addEventListener("click", () => {
      const i = +b.dataset.i;
      if (spread.choosing && spread.target === i) { spread.setChoosing(false); setMsg("Okay, clock's running."); return; }
      spread.setTarget(i); spread.setChoosing(true);
      setMsg(`Rod ${i + 1}: tap a bait below to swap it. The clock waits while you pick (tap Rebait again to cancel).`);
    });
  }
  for (const b of document.querySelectorAll("#pace button")) {
    b.classList.toggle("on", b.dataset.pace === spread.pace);
    b.disabled = !spread.anyBaited();
  }
  $("#spread-status").textContent = spread.choosing ? `Clock paused: pick a bait for rod ${spread.target + 1}.`
    : spread.tense() ? "Something's on..."
    : spread.anyBaited() ? ({ slow: "Rods are fishing. Slow pace.", normal: "Rods are fishing. The clock is running.", fast: "Fast forward" })[spread.pace]
    : "Bait a rod to start fishing. The clock waits until you do.";
}

// Put a bait card on a rod: the picked rod, else the first empty one.
function baitRod(id) {
  const c = CARDS[id];
  let i = spread.target;
  const r = spread.rods[i];
  if (!r || !(r.phase === "empty" || r.phase === "idle")) i = spread.rods.findIndex((x) => x.phase === "empty");
  if (i < 0) { setMsg("All your rods are fishing. Tap Rebait on a rod to swap its bait."); return; }
  if (box.usesLeft(id) <= 0) return;
  spread.setChoosing(false);
  logPlay(c, id);
  box.spend(id);
  const old = spread.rods[i].bait;
  clock.spend(1);
  sound.cast();
  // Soft baits sometimes fly off on the cast. Never twice in a row, so it stings without piling up.
  if (!lastCastOff && Math.random() < (c.castOff || 0)) {
    lastCastOff = true;
    sound.miss();
    setMsg(`Rod ${i + 1}: the ${c.name.toLowerCase()} went flying on the cast. That one's gone.${old ? " Your old bait is still on." : " Bait it again."}`);
    render();
    resumeSpread();
    return;
  }
  lastCastOff = false;
  spread.bait(i, id);
  if (old) box.uses[old] = (box.uses[old] || 0) + 1; // the bait you took off goes back in the bucket
  setMsg(`Rod ${i + 1}: ${c.name} on the bottom.${c.wildcard ? " Let's see if they're in the mood." : ""}`);
  const next = spread.rods.findIndex((x) => x.phase === "empty");
  spread.setTarget(next >= 0 ? next : i);
  render();
  resumeSpread();
}

function hookedOnRod(rod) {
  const c = CARDS[rod.bait];
  const fish = rollFish(mode, c, boosts);
  if (has("drag")) fish.fight.tension *= 0.8;
  busy = true;
  spread.stop();
  sound.bite();
  sound.fight();
  setMsg(`Rod ${rod.i + 1}: fish on!${c.wildcard ? " The Kool-Aid chicken strikes again." : ""}`);
  render();
  showTip("bite", () => beginFight(fish, rod));
}

function resumeSpread() {
  if (!spread || $("#screen-day").hidden) return;
  if (busy || pending || paused || !$("#headin").hidden || !$("#pause").hidden) return;
  spread.start();
}
for (const b of document.querySelectorAll("#pace button")) b.addEventListener("click", () => spread?.setPace(b.dataset.pace));

function spotFor() {
  let r = Math.random();
  for (const [k, v] of Object.entries(mode.spotMix)) { r -= v; if (r <= 0) return k; }
  return "deepHoles";
}

function newSpot(first, n, o) {
  if (spread) reelUp();
  clock.spend(o.min);
  stats.runMin += o.min;
  stats.moves++;
  stats.rows.add(n.row);
  if (!first) sound.motor();
  spot = n.spot;
  atMarina = n.kind === "marina";
  hand = box.draw(has("bag") ? 4 : 3);
  $("#sonar").hidden = true;
  boosts = freshBoosts();
  // Better water farther out: star rating and row both raise the bite. Honey Holes grow bigger fish.
  boosts.bite *= 0.8 + 0.1 * Math.min(n.q, 4) + 0.03 * n.row;
  if (n.kind === "honey") boosts.size *= 1.25;
  if (dayMods.storm) boosts.bite *= 0.88;
  caughtHere = 0;
  pending = null;
  culling = false;
  busy = false;
  offer = first || atMarina ? null : buildOffer();
  hideFight();
  const name = nodeName(n);
  const arrive = first ? `Boats away. First stop: ${name}, ${LANES[n.lane]}.` : `Ran ${o.min} minutes to ${name}${o.kind === "trib" ? " through the creek" : ""}.`;
  setMsg(offer ? `${arrive} Pick a card for your tackle box, or skip.` : arrive);
  if (offer) { setTimeout(() => sound.offer(), 900); showTip("offer"); }
  window.scrollTo({ top: 0, behavior: "smooth" }); // new spot: back to the top so the offer and hand are in view
  if (spread) spread.setTarget(0);
  render();
  if (first) { if (spread) showTip("spread"); else showTip("hand"); if (mode.canCatchBait) showTip("catch"); }
  if (atMarina) return openMarina();
  if (n.event) return mapEvent(n, n.event);
  if (n.kind === "honey" && Math.random() < 0.3) return mapEvent(n, "boat");
}

// Reel in the spread: baits still on the hook go back in the bucket.
function reelUp() {
  spread.stop();
  spread.setChoosing(false);
  for (const id of spread.clear()) box.uses[id] = (box.uses[id] || 0) + 1;
}

// Every move offers 2 choices: a new card from your mode's pool, or a refill for a bait you're low on.
function buildOffer() {
  const options = [];
  for (const id of POOLS[mode.id]) {
    const c = CARDS[id];
    if (cond.artificialOnly && c.live) continue;
    if (!box.box.includes(id)) options.push({ type: "card", id });
    else if (c.uses && box.usesLeft(id) < c.uses) options.push({ type: "refill", id, n: 3 });
  }
  const picks = shuffle(options).slice(0, 2);
  return picks.length ? picks : null;
}

function takeOffer(o) {
  const c = CARDS[o.id];
  if (o.type === "card") {
    sound.card();
    box.addCard(o.id);
    if (!hand.includes(o.id)) hand.push(o.id); // new cards go straight into your hand here
    setMsg(`${c.name} added to your tackle box.`);
  } else {
    sound.card();
    box.addBait(o.id, o.n);
    setMsg(`Restocked: +${o.n} ${c.name}.`);
  }
  offer = null;
  render();
}

function skipOffer() {
  offer = null;
  setMsg("Skipped. Keep the box lean.");
  render();
}

// How well a card fits right now, and why. Used for the card's Read line and the day recap.
const TAG_WORDS = { windy: "wind", calm: "calm water", clear: "clear water", stained: "stained water", cold: "cold water", warm: "warm water", front: "the front", lowLight: "low light" };
function readOf(c) {
  const tags = conditionTags(cond, clock.period);
  const p = biteChance({ card: c, mode, spot, tags, boosts, caughtHere }) / BASE_BITE[mode.tempo];
  const label = p >= 1.2 ? "Strong" : p >= 0.75 ? "Fair" : "Poor";
  const why = [];
  why.push(c.spots?.includes(spot) ? "fits this spot" : "wrong spot");
  for (const t of c.good || []) if (tags.has(t)) why.push(`${TAG_WORDS[t] || t} helps`);
  for (const t of c.bad || []) if (tags.has(t)) why.push(`${TAG_WORDS[t] || t} hurts`);
  if (mode.tempo === "fast" && caughtHere >= 2) why.push("fish here are spooked");
  const here = trip?.pos ? lake.nodes[trip.pos] : null;
  if (here?.q === 1) why.push("weak water (1-star spot)");
  else if (here?.q >= 3) why.push("good water");
  if (c.bite < 0.85) why.push("a slow-biting bait (bigger fish)");
  return { label, p, cls: { Strong: "good", Fair: "fair", Poor: "poor" }[label], why };
}

// Remember each play for the recap: what you threw, where, how it read, and whether your hand had something better.
function logPlay(c, cid) {
  const r = readOf(c);
  const why = r.why.map((w) => (w === "wrong spot" ? `wrong spot (it fits ${c.spots.map((s) => SPOT_NAMES[s]).join(" or ")})` : w));
  let better = null;
  for (const id of hand) {
    const o = CARDS[id];
    if (id === cid || o.kind === "boost" || !box.box.includes(id) || box.usesLeft(id) <= 0) continue;
    if (spread && o.kind !== "bait") continue;
    if (cond.artificialOnly && o.live) continue;
    const ro = readOf(o);
    const rank = { Poor: 0, Fair: 1, Strong: 2 };
    if (rank[ro.label] > rank[r.label] && (!better || ro.p > better.p)) better = { name: o.name, label: ro.label, p: ro.p };
  }
  stats.reads[r.label]++;
  stats.log.push({ time: Clock.format(clock.now), card: c.name, spot: SPOT_NAMES[spot], label: r.label, why, better, caught: false });
}

function render() {
  const tags = conditionTags(cond, clock.period);
  $("#hud-time").textContent = Clock.format(clock.now);
  const left = clock.remaining;
  const hudLeft = $("#hud-left");
  hudLeft.textContent = left >= 0 ? `${Math.floor(left / 60)}h ${left % 60}m to weigh-in` : `${-left} min late`;
  hudLeft.classList.toggle("late", left < travelMin());
  const bag = livewell.estimatedBag();
  const exact = livewell.allWeighed;
  $("#hud-bag").textContent = `${exact ? "" : "~"}${bag} lb`;
  const multi = season.day > 0;
  const mine = multi ? ` · total ${Math.round((season.totals[PLAYER] + bag) * 100) / 100}` : "";
  const est = stage().cut > 1
    ? (talkEst.cut ? `Cut ~${talkEst.cut}` : "Cut: no word yet")
    : (talkEst.leader ? `Leader ~${talkEst.leader}` : "Leader: no word yet");
  $("#hud-quota").textContent = `${est}${mine}${exact ? "" : " · ~ = guess"}`;
  paintClockBar(bag, exact);
  checkDockTalk();

  const slots = $("#livewell");
  slots.innerHTML = "";
  for (let i = 0; i < livewell.bagSize; i++) {
    const f = livewell.fish[i];
    const d = document.createElement("button");
    const canCull = culling && f && (!cullOnly || cullOnly.includes(f));
    d.className = "slot" + (f ? " filled" : "") + (f?.weighed ? " weighed" : "") + (canCull ? " cullable" : "");
    d.innerHTML = f ? `<span>${f.weighed ? f.weightLb : `~${f.estLb}`}</span><small>${f.weighed ? f.lengthIn : `~${f.estLen}`}"</small>` : "";
    d.title = f ? f.name : "Empty";
    d.disabled = !f || busy || (culling ? !canCull : (f.weighed || !!pending || !!offer));
    if (f) d.addEventListener("click", () => slotTap(i));
    slots.appendChild(d);
  }

  const offerEl = $("#offer");
  offerEl.hidden = !offer;
  const offerCards = $("#offer-cards");
  offerCards.innerHTML = "";
  for (const o of offer || []) {
    const c = CARDS[o.id];
    const footer = o.type === "refill"
      ? `<span class="card-read good">Refill: +${o.n} (you have ${box.usesLeft(o.id)})</span>`
      : `<span class="card-read good">New card</span>`;
    const el = cardEl(c, { footer });
    el.addEventListener("click", () => takeOffer(o));
    offerCards.appendChild(el);
  }

  const here = trip?.pos ? lake.nodes[trip.pos] : null;
  $("#spot-name").textContent = !here ? "Launch ramp" : here.kind === "spot" ? SPOT_NAMES[spot] : `${nodeName(here)} (${SPOT_NAMES[spot]})`;
  if (here?.kind === "marina") $("#spot-name").textContent = "Marina";
  $("#spot-info").textContent = `${clock.period[0].toUpperCase() + clock.period.slice(1)} · caught here: ${caughtHere}${boosts.bite > 1 || boosts.hookup > 0 ? " · rig set" : ""}`;

  const handEl = $("#hand");
  handEl.innerHTML = "";
  for (const id of hand) {
    const c = CARDS[id];
    const lost = !box.box.includes(id);
    const empty = box.usesLeft(id) <= 0;
    const banned = cond.artificialOnly && c.live;
    const used = c.kind === "boost" && boosts.used?.includes(id);
    let footer = "";
    if (c.kind !== "boost" && !lost && !empty && !banned) {
      const r = readOf(c);
      footer = `<span class="card-read ${r.cls}">Read: ${r.label}<small>${r.why.join(" · ")}</small></span>`;
    }
    if (c.uses) footer += `<span class="card-uses">${box.usesLeft(id)} left</span>`;
    const el = cardEl(c, { banned, footer });
    const off = lost || empty || banned || used || busy || pending || offer;
    el.disabled = !!off;
    if (lost) el.querySelector(".card-text").textContent = "Lost to a snag.";
    else if (empty) el.querySelector(".card-text").textContent = "Out of bait for today.";
    else if (used) el.querySelector(".card-text").textContent = "Rigged up for this spot.";
    el.addEventListener("click", () => play(id));
    handEl.appendChild(el);
  }
  if (spread) {
    // Catfish: the hand sits under the rods; tapping a bait puts it on a rod.
    $("#spread-hand").appendChild(handEl);
    handEl.hidden = false;
    renderRods();
  }

  const catchBtn = $("#btn-catch-bait");
  catchBtn.hidden = !mode.canCatchBait;
  catchBtn.disabled = !!(busy || pending || offer);
  catchBtn.textContent = `Catch bait (${CATCH_BAIT_MINUTES} min)`;
  const anyBait = box.box.some((id) => CARDS[id].kind !== "bait" || box.usesLeft(id) > 0);
  const outMsg = mode.canCatchBait ? "Out of bait. Catch more with the cast net." : "Out of bait.";
  const msgEl = $("#day-msg");
  if (!anyBait && !busy && !pending && !msgEl.textContent.includes(outMsg)) msgEl.textContent += ` ${outMsg}`;

  $("#btn-move").disabled = !!(busy || pending || offer);
  $("#btn-weigh").disabled = !!(busy || pending || offer);
  $("#btn-keep").hidden = culling || !!(pending?.weighed && sizeProblem(rule(), pending));
  $("#btn-scale").hidden = !pending || pending.weighed;
  $("#btn-scale").textContent = weighMin() ? `Weigh and measure (${weighMin()} min)` : "Weigh and measure";
}

// Tapping a livewell fish: cull it (when choosing what to cull) or put it on the scale.
function slotTap(i) {
  const f = livewell.fish[i];
  if (culling) {
    if (cullOnly && !cullOnly.includes(f)) return;
    sound.cull();
    cullOnly = null;
    const culled = livewell.cullAt(i, pending);
    caughtHere++;
    setMsg(`Culled the ${shown(culled)} lb ${culled.name}. ${pending.name} goes in the livewell.${culled.weighed ? "" : ` (It actually weighed ${culled.weightLb} lb.)`}`);
    pending = null;
    culling = false;
    hideFight();
    return render();
  }
  sound.weigh();
  clock.spend(weighMin());
  stats.weighMin += weighMin();
  f.weighed = true;
  const prob = sizeProblem(rule(), f);
  if (prob) {
    livewell.fish.splice(i, 1);
    sound.release();
    setMsg(`On the board: ${f.name}, ${f.lengthIn} in. It's ${prob}, so it goes back. Better now than a penalty at weigh-in.`);
    return render();
  }
  const o = overLimit(rule(), f);
  const twins = o ? livewell.fish.filter((x) => x.weighed && overLimit(rule(), x)?.key === o.key) : [];
  const warn = o && twins.length > o.max ? ` That's ${twins.length} over ${o.len} inches. Only ${o.max} will count, so cull the extra.` : "";
  setMsg(`On the scale: ${f.name}, ${f.weightLb} lb and ${f.lengthIn} in. You guessed ${f.estLb} lb and ${f.estLen} in.${warn}`);
  render();
}

const later = (fn) => setTimeout(fn, 1200);
const shown = (f) => (f.weighed ? f.weightLb : `~${f.estLb}`);
const shownLen = (f) => (f.weighed ? `${f.lengthIn} in` : `~${f.estLen} in`);
const rule = () => (season ? seasonRule(season) : null);

// Measured fish that already use up a "one over" allowance this new fish would also need.
function overConflicts(fish) {
  const o = overLimit(rule(), fish);
  if (!o || !fish.weighed) return null;
  const same = livewell.fish.filter((f) => f.weighed && overLimit(rule(), f)?.key === o.key);
  return same.length >= o.max ? { o, same } : null;
}
let cullOnly = null; // when set, only these fish can be culled (a "one over" swap)

function play(id) {
  const c = CARDS[id];
  if (!trip.pos || atMarina) { setMsg(atMarina ? "No fishing at the marina. Move spots when you're ready." : "Pick your first stop on the map."); return; }
  if (spread && c.kind === "bait") return baitRod(id);
  if (c.kind === "boost") {
    sound.card();
    clock.spend(c.minutes);
    applyBoost(boosts, c.boost);
    boosts.used = [...(boosts.used || []), id];
    setMsg(`${c.name} set. ${c.text}`);
    return render();
  }

  sound.cast();
  logPlay(c, id);
  const tags = conditionTags(cond, clock.period);
  const r = playCard({ card: c, mode, spot, tags, boosts, caughtHere });
  clock.spend(r.minutes);
  stats.fishMin += r.minutes;
  const used = baitUsed(c, r, mode.castsPerPlay);
  if (used) box.spend(id);
  const baitNote = used && !r.bite ? ` Your ${c.name.toLowerCase()} washed off.` : "";

  if (!r.bite) {
    if (c.kind === "lure" && Math.random() < c.snag) {
      box.lose(id);
      setMsg(`${r.minutes} minutes and nothing, then the ${c.name} snagged and broke off. It's gone.`);
    } else {
      setMsg((mode.tempo === "slow" ? `Waited ${r.minutes} minutes. Not a tap.` : `${r.minutes} minutes of casting. Nothing.`) + baitNote);
    }
    return render();
  }

  if (!hookset(c, boosts)) {
    stats.missed++;
    sound.miss();
    setMsg(mode.tempo === "slow" ? "The rod loaded up, then went slack. Missed it." : "Blowup! Swung and missed.");
    return render();
  }

  const fish = rollFish(mode, c, boosts);
  if (has("drag")) fish.fight.tension *= 0.8;
  busy = true;
  sound.bite();
  sound.fight();
  setMsg(mode.tempo === "slow" ? `Rod tip loads up after ${r.minutes} minutes. Fish on!` : `Fish on after ${r.minutes} minutes!`);
  render();
  showTip("bite", () => beginFight(fish));
}

function beginFight(fish, rod = null) {
  showFight();
  fight = startFight($("#fight-canvas"), {
    fish,
    fight: fish.fight,
    onTick: (s, dt) => sound.fightTick(s, dt),
    onEnd: (result) => {
      sound.calm();
      if (result === "landed") sound.landed();
      else if (result === "snapped") sound.snap();
      else sound.spooled();
      clock.spend(mode.tempo === "slow" ? 8 : 2);
      busy = false;
      if (rod) spread.empty(rod, result === "landed" ? "" : "the fish took your rig");
      if (result !== "landed") stats.lost++;
      if (result === "landed") {
        pending = fish;
        setMsg(`Landed a ${fish.name}. Looks like about ${fish.estLb} lb and ${fish.estLen} in.${lengthHint(fish)} Keep it, weigh it, or release it?`);
        $("#keep-row").hidden = false;
        showTip("landed");
      } else {
        setMsg(result === "snapped" ? "Too much pressure. The line snapped." : "It ran and spooled you.");
        setTimeout(hideFight, 900);
      }
      render();
    },
  });
}

// A nudge when the eyeball guess is close to a length line.
function lengthHint(f) {
  const r = rule();
  if (!r) return "";
  const now = sizeProblem(r, f, f.estLen);
  if (now) return ` By eye it looks ${now}.`;
  const close = sizeProblem(r, f, f.estLen - 1) || sizeProblem(r, f, f.estLen + 1);
  if (close) return ` It could be ${close}. Measure it to be sure.`;
  const o = overLimit(r, f, f.estLen + 1);
  if (o) return ` It might be over ${o.len} inches.`;
  return "";
}

function decide(keep) {
  if (keep && pending.weighed) {
    // Known over a "one over" limit: swap it for one of the others, or let it go.
    const clash = overConflicts(pending);
    if (clash) {
      culling = true;
      cullOnly = clash.same;
      setMsg(`You already have your ${clash.o.max === 1 ? "one" : clash.o.max} over ${clash.o.len} inches. Tap that fish to cull it for this one, or release this one.`);
      showTip("cull");
      return render();
    }
  }
  if (keep && !livewell.full) {
    sound.keep();
    livewell.place(pending);
    caughtHere++;
    setMsg(`Into the livewell: ${shown(pending)} lb.`);
  } else if (keep) {
    // Livewell is full: the player chooses what to cull.
    culling = true;
    setMsg(`Livewell's full. Tap the fish you want to cull for this ${shown(pending)} lb ${pending.name}, or release it.`);
    showTip("cull");
    return render();
  } else {
    sound.release();
    setMsg(culling ? `Released the ${shown(pending)} lb ${pending.name}. The livewell stays the same.` : "Released.");
  }
  pending = null;
  culling = false;
  cullOnly = null;
  $("#keep-row").hidden = true;
  hideFight();
  render();
}

function weighPending() {
  sound.weigh();
  clock.spend(weighMin());
  stats.weighMin += weighMin();
  pending.weighed = true;
  const prob = sizeProblem(rule(), pending);
  if (prob) {
    setMsg(`On the board: ${pending.lengthIn} in, ${pending.weightLb} lb. It's ${prob}, so it has to go back.`);
    return render();
  }
  const clash = overConflicts(pending);
  setMsg(`On the scale: ${pending.weightLb} lb and ${pending.lengthIn} in. You guessed ${pending.estLb} lb and ${pending.estLen} in.${clash ? ` You already have your ${clash.o.max === 1 ? "one" : clash.o.max} over ${clash.o.len}.` : ""} Keep it or release it?`);
  render();
}

function showFight() {
  spread?.stop();
  $("#fight-wrap").hidden = false;
  $("#hand").hidden = true;
  if (spread) $("#spread-wrap").hidden = true;
}
function hideFight() {
  fight?.stop();
  $("#fight-wrap").hidden = true;
  $("#keep-row").hidden = true;
  $("#hand").hidden = false;
  if (spread) { $("#spread-wrap").hidden = false; renderRods(); setTimeout(resumeSpread, 50); }
}
function setMsg(t) { $("#day-msg").textContent = t; }

// ---------- Check-in clock: always on screen, with warnings ----------
// "Head in by" = the last moment you can leave and still make weigh-in on time.
let warned = {};
const headInBy = () => WEIGH_IN - travelMin();
function paintClockBar(bag, exact) {
  const bar = $("#clockbar");
  const left = headInBy() - clock.now;
  $("#cb-time").textContent = Clock.format(clock.now);
  let text, level;
  if (left > 45) { text = `Head in by ${Clock.format(headInBy())} · ${Math.floor(left / 60)}h ${left % 60}m left`; level = "ok"; }
  else if (left > 20) { text = `Head in by ${Clock.format(headInBy())} · ${left} min left`; level = "warn"; }
  else if (left > 0) { text = `Head in by ${Clock.format(headInBy())} · only ${left} min left!`; level = "urgent"; }
  else {
    const lateBy = clock.now + travelMin() - WEIGH_IN;
    text = lateBy > 15 ? `Too late: you'll be ${lateBy} min late (DQ for the day)` : lateBy > 0 ? `Head in NOW: ${lateBy} min late = -${lateBy} lb` : "Head in NOW";
    level = "late";
  }
  $("#cb-left").textContent = text;
  $("#cb-bag").textContent = `${exact ? "" : "~"}${bag} lb`;
  bar.className = `clockbar ${level}`;
  const head = $("#cb-head");
  head.hidden = level === "ok";
  head.disabled = !!(busy || pending || offer);

  // One-time warnings as the deadline gets close.
  if (busy) return;
  if (left <= 45 && !warned.w45) { warned.w45 = true; toast(`45 minutes until you need to head in (by ${Clock.format(headInBy())}).`); }
  if (left <= 20 && !warned.w20) { warned.w20 = true; toast(`20 minutes left before you have to head in!`, true); }
  if (left <= 0 && !warned.now && !pending) { warned.now = true; openHeadIn(); }
}

let toastTimer;
function toast(text, strong = false) {
  const t = $("#toast");
  t.textContent = text;
  t.className = `toast${strong ? " strong" : ""}`;
  t.hidden = false;
  strong ? sound.miss() : sound.card();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4500);
}

function openHeadIn() {
  const lateBy = clock.now + travelMin() - WEIGH_IN;
  $("#headin-text").textContent = `It's ${Clock.format(clock.now)}. The run back takes ${travelMin()} minutes and weigh-in is at ${Clock.format(WEIGH_IN)}.`
    + (lateBy > 0 ? ` Leaving now, you'll be ${lateBy} minutes late (minus ${lateBy} lb${lateBy > 15 ? ", and past 15 minutes today's catch won't count" : ""}).` : " Leave now and you'll make it on time.");
  $("#headin").hidden = false;
  fight?.pause();
  spread?.stop();
}
$("#btn-headin-go").addEventListener("click", () => { $("#headin").hidden = true; weighIn(); });
$("#btn-headin-stay").addEventListener("click", () => { $("#headin").hidden = true; fight?.resume(); resumeSpread(); });
$("#cb-head").addEventListener("click", () => { if (!busy && !pending && !offer) weighIn(); });

// Rumors from the field arrive as your clock passes each check-in time.
function checkDockTalk() {
  let fresh = false;
  while (talkIdx < DOCK_TALK_TIMES.length && clock.now >= DOCK_TALK_TIMES[talkIdx]) {
    const from = talkIdx === 0 ? START : DOCK_TALK_TIMES[talkIdx - 1];
    const to = DOCK_TALK_TIMES[talkIdx];
    const t = dockTalk(season, field, from, to, mode.bagSize);
    talkEst.leader = t.leaderEst;
    if (t.cutEst) talkEst.cut = t.cutEst;
    for (const m of t.msgs) talkFeed.unshift({ time: Clock.format(to), text: m });
    talkIdx++;
    fresh = true;
  }
  if (fresh) {
    sound.card();
    const el = $("#dock-talk");
    el.hidden = false;
    showTip("talk");
    el.innerHTML = `<p class="label">Dock talk</p>` + talkFeed.slice(0, 3).map((m) => `<p><span class="talk-time">${m.time}</span> ${m.text}</p>`).join("");
    render();
  }
}

$("#btn-keep").addEventListener("click", () => decide(true));
$("#btn-release").addEventListener("click", () => decide(false));
$("#btn-scale").addEventListener("click", weighPending);
$("#btn-skip-offer").addEventListener("click", skipOffer);
$("#btn-move").addEventListener("click", () => openMap());

// ---------- The lake map ----------
let mapSel = null;
function mapOpen() { return !$("#lakemap").hidden; }
function openMap() {
  spread?.stop();
  mapSel = null;
  $("#lakemap").hidden = false;
  paintMap(trip.pos ? "Pick your next stop. Solid lines go forward; dashed creek cuts cross to the next route." : "Pick your first stop. That's your route for the morning.");
  const g = document.querySelector("#lake-svg .node.pick") || document.querySelector("#lake-svg .node");
  setTimeout(() => g?.scrollIntoView({ block: "center" }), 30);
}
function closeMap() { $("#lakemap").hidden = true; }
function paintMap(msg) {
  drawLake($("#lake-svg"), lake, trip, selectNode, mapSel);
  const here = trip.pos ? lake.nodes[trip.pos] : null;
  $("#map-where").textContent = here ? `You're at ${nodeName(here)} · ${LANES[here.lane]} · row ${here.row}` : "Launch ramp";
  $("#map-sub").textContent = `${Clock.format(clock.now)} · home ${travelMin()} min`;
  const opts = mapOptions(lake, trip);
  $("#map-msg").textContent = msg ?? (opts.length ? "Tap a lit-up spot." : "End of the line out here. Fish it out or head in.");
  mapButtons(here && !atMarina ? [{ label: "Stay here", go: () => { closeMap(); resumeSpread(); } }] : []);
}
function mapButtons(list) {
  const box = $("#map-actions");
  box.innerHTML = "";
  if (trip.pos) list = [...list, { label: `Head to weigh-in (${travelMin()} min)`, danger: true, go: () => { closeMap(); weighIn(); } }];
  for (const b of list) {
    const btn = document.createElement("button");
    btn.textContent = b.label;
    btn.className = b.primary ? "primary" : b.danger ? "ghost danger" : "ghost";
    btn.addEventListener("click", b.go);
    box.appendChild(btn);
  }
}
function selectNode(id) {
  const n = lake.nodes[id];
  const o = mapOptions(lake, trip).find((x) => x.to === id);
  const seen = trip.visited.has(id), known = seen || !n.event;
  const stars = (trip.revealed.has(id) || seen) && known && n.q ? ` Sonar: ${"★".repeat(n.q)}.` : "";
  mapSel = o ? id : null;
  if (!o) return paintMap(seen ? "You've already fished that one. No doubling back." : `${nodeName(n, known)}: you can't get there from here.${stars}`);
  const arrive = clock.now + o.min, back = runHome(n.row);
  const tight = arrive + back > WEIGH_IN - 20;
  const how = o.kind === "trib" ? "Creek cut to the next route" : o.kind === "ramp" ? "First stop, this picks your route" : "Forward";
  drawLake($("#lake-svg"), lake, trip, selectNode, mapSel);
  $("#map-msg").textContent = `${nodeName(n, known)}, ${LANES[n.lane]}. ${how}: ${o.min} min, there by ${Clock.format(arrive)}. Run home from there: ${back} min.${stars}${tight ? " That's cutting it close." : ""}`;
  mapButtons([{ label: `Run there (${o.min} min)`, primary: true, go: () => goTo(o) }, { label: "Cancel", go: () => { mapSel = null; paintMap(); } }]);
}
function goTo(o) {
  const n = lake.nodes[o.to];
  const first = !trip.pos;
  if (o.kind === "trib") trip.latUsed.add(n.row);
  trip.path.push([trip.pos || "ramp", o.to]);
  trip.pos = o.to;
  trip.visited.add(o.to);
  if (has("sonar")) revealAhead(lake, trip, n.row, 2);
  closeMap();
  newSpot(first, n, o);
}

// Events and the marina use one small choice card.
function choiceCard(title, text, choices) {
  spread?.stop();
  $("#mev-title").textContent = title;
  $("#mev-text").textContent = text;
  const box = $("#mev-choices");
  box.innerHTML = "";
  for (const c of choices) {
    const b = document.createElement("button");
    b.className = c.primary ? "primary" : "ghost";
    b.innerHTML = `${c.label}${c.note ? `<em>${c.note}</em>` : ""}`;
    b.addEventListener("click", () => { $("#mapevent").hidden = true; c.go(); render(); });
    box.appendChild(b);
  }
  $("#mapevent").hidden = false;
}
const after = (msg) => { setMsg(msg); render(); resumeSpread(); };
function mapEvent(n, id) {
  const E = {
    boat: ["Boat on your spot", "Somebody's already sitting on it, trolling motor on high.", [
      { label: "Fish around them", note: "Worse odds here", go: () => { boosts.bite *= 0.8; after("You work the edges they aren't hitting."); } },
      { label: "Leave it to them", note: "Pick another stop", go: () => { boosts.bite *= 0.8; openMap(); } }]],
    storm: ["Storm rolls in", "Wind's up and the sky's gone green.", [
      { label: "Wait it out", note: "Lose 30 minutes", go: () => { clock.spend(30); after("It blows through. Back at it."); } },
      { label: "Fish through it", note: "Slower bites the rest of the day", go: () => { dayMods.storm = true; boosts.bite *= 0.88; after("Rain gear on."); } }]],
    stump: ["Hit a stump", "BANG. A stump just under the surface. The prop is dinged.", [
      { label: "Limp on", note: "Lose 15 minutes. Every run costs 5 more until the Marina fixes it.", go: () => { clock.spend(15); trip.prop = true; after("Prop's dinged, but you're fishing."); } }]],
    local: ["Local at the gas dock", "An old-timer leans over: \"Fishing out past here? Let me show you something.\"", [
      { label: "Listen", note: "Shows how good the next 2 rows are", go: () => { revealAhead(lake, trip, n.row, 2); after("He marks a few spots on your map."); } }]],
    busting: ["Fish busting on top", "Shad are flipping everywhere and bass are crashing them.", [
      { label: "Get on them", note: "Big bite boost while you're here", go: () => { boosts.bite *= 1.6; after("Hurry, they won't stay up long!"); } }]],
    barge: ["Barge coming through", "A tow pushes up the channel and churns the bottom.", [
      { label: "Wait for it to pass", note: "Lose 20 minutes, then better bites here", go: () => { clock.spend(20); boosts.bite *= 1.3; after("Stirred-up water. Cats will be feeding."); } },
      { label: "Move now", note: "Pick another stop", go: () => openMap() }]],
  }[id];
  choiceCard(E[0], E[1], E[2]);
}
function openMarina() {
  const list = [], here = lake.nodes[trip.pos];
  here.done ||= {};
  if (trip.prop) list.push({ label: "Fix the prop", note: "10 minutes. Runs are back to normal.", go: () => { clock.spend(10); trip.prop = false; setMsg("Prop's fixed."); openMarina(); } });
  if (!here.done.ask) list.push({ label: "Ask around", note: "10 minutes. See how good the next 2 rows are.", go: () => { here.done.ask = true; clock.spend(10); revealAhead(lake, trip, here.row, 2); setMsg("The bait shop guy marks a few spots on your map."); openMarina(); } });
  if (!here.done.shop) list.push({ label: "Tackle shop", note: "10 minutes. Pick a card for your box.", go: () => { here.done.shop = true; clock.spend(10); offer = buildOffer(); setMsg("Pick a card for your tackle box, then tap Move spots."); render(); } });
  list.push({ label: "Back on the water", primary: true, go: () => openMap() });
  choiceCard("Marina", "Gas, bait and a little tackle shop at lake prices. No fish here.", list);
}
$("#btn-catch-bait").addEventListener("click", () => {
  if (!trip.pos || atMarina) return setMsg("No fishing at the marina. Move spots when you're ready.");
  spread?.stop();
  clock.spend(CATCH_BAIT_MINUTES);
  const res = catchBait(spot);
  for (const [id, n] of res.gains) {
    box.addBait(id, n);
    if (!hand.includes(id)) hand.push(id); // fresh bait goes straight into your hand here
  }
  const got = res.gains.map(([id, n]) => `+${n} ${CARDS[id].name}`).join(", ");
  setMsg(got ? `${res.text} ${got}.` : res.text);
  render();
  resumeSpread();
});
$("#btn-weigh").addEventListener("click", weighIn);

// ---------- Weigh-in ----------
function weighIn() {
  if (spread) reelUp();
  stats.runMin += travelMin();
  clock.spend(travelMin());
  const late = clock.lateResult();
  const raw = livewell.bagWeight();
  const judged = judgeBag(rule(), livewell.fish);
  const final = late.disqualified ? 0 : Math.max(0, Math.round((judged.weight - judged.penalty - late.penaltyLb) * 100) / 100);
  const st = stage();
  const biggest = late.disqualified ? 0 : Math.max(0, ...judged.counted.map((f) => f.weightLb));
  const res = finishDay(season, field, mode.bagSize, final, biggest);

  const save = loadSave();
  save.best = save.best || {};
  const isBest = final > (save.best[mode.id] || 0);
  if (isBest) { save.best[mode.id] = final; writeSave(save); }

  const titles = {
    nextDay: `Day ${season.day + 1} in the books`,
    madeCut: "Made the cut!",
    missedCut: "Missed the cut",
    champion: "Season champion!",
  };
  later(res.outcome === "missedCut" ? () => sound.missedQuota() : () => sound.madeIt());
  $("#results-title").textContent = late.disqualified
    ? (res.outcome === "nextDay" ? "Disqualified for the day" : res.outcome === "missedCut" ? "Disqualified, and missed the cut" : titles[res.outcome])
    : titles[res.outcome];
  const lines = [`${st.name}, day ${season.day + 1} of ${st.days}. Checked in at ${Clock.format(clock.now)}.`];
  lines.push(`Your bag: ${livewell.fish.length} fish, ${raw} lb on the official scale${livewell.allWeighed ? "" : ` (your eyeball total was ${livewell.estimatedBag()} lb)`}.`);
  for (const t of judged.tossed) lines.push(`The ${t.fish.weightLb} lb ${t.fish.name.toLowerCase()} (${t.fish.lengthIn} in) didn't count: ${t.why}. Minus 1 lb.`);
  if (late.late) lines.push(late.disqualified
    ? `${late.late} minutes late. Past the 15 minute cutoff, so today's catch doesn't count.${res.outcome === "nextDay" ? " You're still in the tournament, but you'll need a big day tomorrow." : ""}`
    : `${late.late} minutes late: minus ${late.penaltyLb} lb.`);
  lines.push(`You're ${ordinal(res.place)} of ${res.rows.length}.${res.outcome === "nextDay" ? (st.cut > 1 ? ` The cut line is ${res.rows[st.cut - 1].total} lb so far.` : "") : ""}`);
  if (res.outcome === "madeCut") lines.push(`On to the ${STAGES[season.stage + 1].name}.`);
  if (res.outcome === "missedCut") lines.push(`The cut was ${res.rows[st.cut - 1].total} lb. Your season ends here.`);
  if (res.outcome === "champion") lines.push(`You beat the whole trail${res.rows.some((r) => r.id === season.rival.id) ? `, ${season.rival.name} included` : ""}.`);
  if (isBest && final > 0) lines.push("New personal best bag for this mode.");
  $("#results-body").innerHTML = lines.map((l) => `<p>${l}</p>`).join("")
    + `<div class="payday"><p class="label">Payday</p>${res.pay.map((p) => `<p><span>${p.label}</span><span>${money(p.amount)}</span></p>`).join("")}<p class="pay-total"><span>Cash on hand</span><span>${money(season.cash)}</span></p></div>`;
  $("#results-fish").innerHTML = [...livewell.fish].sort((a, b) => b.weightLb - a.weightLb)
    .map((f) => `<li class="${judged.tossed.some((t) => t.fish === f) ? "tossed" : ""}"><span>${f.name} <em>${f.lengthIn} in</em></span><span>${f.weightLb} lb${f.weighed ? "" : ` <em>(guessed ${f.estLb})</em>`}</span></li>`).join("");
  renderLeaderboard(res, st);
  $("#results-recap").innerHTML = recap(res);

  advance(season);
  if (season.over) clearSeason(); else saveSeason(season);
  paintContinue();
  $("#btn-again").textContent = season.over ? "New season" : "Head to the dock";
  $("#btn-results-end").hidden = season.over;
  resetEndButtons();
  show("results");
  showTip("board");
}

// Coaching recap: what went right and wrong today, and what the winner did.
function recap(res) {
  const out = [];
  const R = stats.reads, plays = R.Strong + R.Fair + R.Poor;
  if (plays) {
    const pct = Math.round((100 * R.Strong) / plays);
    out.push(`<p><strong>Card choice:</strong> ${pct >= 50 ? "Nice, you fished your best cards." : R.Poor > R.Strong ? "Too many Poor reads. A Strong card gets about twice the bites of a Poor one." : "Look for more Strong reads: move to spots your cards fit."} Tap a group to see each ${spread ? "bait" : "play"}.</p>`);
    for (const label of ["Poor", "Fair", "Strong"]) {
      const all = stats.log.filter((e) => e.label === label);
      if (!all.length) continue;
      // Fold repeats of the same card at the same spot into one line.
      const list = [];
      for (const e of all) {
        const prev = list[list.length - 1];
        if (prev && prev.card === e.card && prev.spot === e.spot && prev.why.join() === e.why.join()) prev.n++;
        else list.push({ ...e, n: 1 });
      }
      const items = list.map((e) => `<li><strong>${e.time}</strong> ${e.card} on ${e.spot}${e.n > 1 ? ` (${e.n} times)` : ""}: ${e.why.join(", ")}.${e.better ? ` <span class="better">Better in your hand: ${e.better.name} (${e.better.label}).</span>` : label === "Poor" ? ` <span class="better">Nothing in your hand fit. Moving was the better play.</span>` : ""}</li>`).join("");
      out.push(`<details class="recap-group ${label.toLowerCase()}"><summary>${all.length} ${label} ${spread ? (all.length === 1 ? "bait" : "baits") : all.length === 1 ? "play" : "plays"}</summary><ul>${items}</ul></details>`);
    }
  }
  const day = clock.now - START;
  out.push(`<p><strong>Your time:</strong> ${stats.fishMin} min fishing, ${stats.runMin} min running the boat (${stats.moves} moves${stats.weighMin ? `, ${stats.weighMin} min weighing` : ""}).${stats.runMin > day * 0.3 ? " That's a lot of driving. Fish a good spot longer." : ""}</p>`);
  const far = Math.max(0, ...stats.rows);
  if (far && far <= 2) out.push(`<p><strong>Where:</strong> you stayed close to the ramp (row ${far}). Better water is farther out; run out early and work back toward the ramp.</p>`);
  const bits = [];
  if (stats.lost) bits.push(`${stats.lost} lost in the fight`);
  if (stats.missed) bits.push(`${stats.missed} missed on the hookset`);
  if (stats.early) bits.push(`${stats.early} set too early`);
  if (stats.late) bits.push(`${stats.late} set too late`);
  if (bits.length) out.push(`<p><strong>The ones that got away:</strong> ${bits.join(", ")}.${stats.early + stats.late >= 2 ? " Wait for the rod to load up, then set the hook right away." : stats.lost >= 2 ? " In the fight, let off when the meter climbs into the red." : ""}</p>`);
  // What the best rival did today.
  const top = [...res.rows].filter((r) => r.id !== PLAYER).sort((a, b) => (b.today ?? 0) - (a.today ?? 0))[0];
  if (top && field[top.id]?.length) {
    const fish = field[top.id];
    const most = (k) => { const m = {}; for (const f of fish) m[f[k]] = (m[f[k]] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0]; };
    const sp = most("spot"), card = most("card");
    const a = anglerById(top.id, season);
    if (a && SPOT_NAMES[sp] && CARDS[card]) out.push(`<p><strong>Best rival bag today:</strong> ${a.name} caught most of the fish on ${SPOT_NAMES[sp]} with ${CARDS[card].name}.</p>`);
  }
  return `<p class="label">Day recap</p>${out.join("")}`;
}

function renderLeaderboard(res, st) {
  const multi = st.days > 1;
  const final = res.outcome !== "nextDay";
  let html = `<table class="board"><thead><tr><th>#</th><th>Angler</th><th>Today</th>${multi ? "<th>Total</th>" : ""}</tr></thead><tbody>`;
  res.rows.forEach((r, i) => {
    const a = r.id === PLAYER ? { name: "You" } : anglerById(r.id, season);
    const tag = r.id === PLAYER ? "" : `<span class="style-tag${r.id === season.rival.id ? " rival" : ""}">${r.id === season.rival.id ? "Rival" : styleLabel(a)}</span>`;
    const cls = r.id === PLAYER ? "me" : "";
    html += `<tr class="${cls}"><td>${i + 1}</td><td>${a.name} ${tag}</td><td>${r.today.toFixed(2)}</td>${multi ? `<td>${r.total.toFixed(2)}</td>` : ""}</tr>`;
    if (st.cut > 1 && i === st.cut - 1 && i < res.rows.length - 1) {
      html += `<tr class="cut-row"><td colspan="${multi ? 4 : 3}">${final ? "The cut" : "Projected cut"}</td></tr>`;
    }
  });
  html += "</tbody></table>";
  $("#results-board").innerHTML = html;
}

$("#btn-again").addEventListener("click", () => {
  if (season.over) return startSeason(mode);
  openDock();
});

// ---------- The dock: spend winnings between days ----------
function openDock() {
  if (!season.stock) {
    const pool = POOLS[mode.id].filter((id) => !season.box.box.includes(id));
    season.stock = shuffle(pool).slice(0, 3).map((id) => ({ id, sold: false }));
    saveSeason(season);
  }
  renderDock();
  resetEndButtons();
  show("dock");
  showTip("dock");
}

function buy(price, fn) {
  if (season.cash < price) return;
  season.cash -= price;
  fn();
  sound.card();
  saveSeason(season);
  renderDock();
}

function renderDock() {
  $("#dock-cash").textContent = money(season.cash);
  $("#dock-next").textContent = `Next up: ${dayLabel()}.`;

  const up = $("#dock-upgrades");
  up.innerHTML = "";
  for (const [id, u] of Object.entries(UPGRADES)) {
    if (u.modes && !u.modes.includes(mode.id)) continue;
    const owned = has(id);
    const b = document.createElement("button");
    b.className = "card shop-card" + (owned ? " selected" : "");
    b.innerHTML = `<div class="card-top"><span class="card-kind">boat</span><span class="card-time">${owned ? "Owned" : money(u.price)}</span></div><strong>${u.name}</strong><span class="card-text">${u.text}</span>`;
    b.disabled = owned || season.cash < u.price;
    b.addEventListener("click", () => buy(u.price, () => season.upgrades.push(id)));
    up.appendChild(b);
  }

  const shop = $("#dock-cards");
  shop.innerHTML = "";
  for (const item of season.stock) {
    const c = CARDS[item.id];
    const price = cardPrice(c);
    const el = cardEl(c, { selected: item.sold, footer: `<span class="card-read ${item.sold ? "good" : "fair"}">${item.sold ? "Added to your box" : money(price)}</span>` });
    el.disabled = item.sold || season.cash < price;
    el.addEventListener("click", () => buy(price, () => {
      item.sold = true;
      if (!season.box.box.includes(item.id)) season.box.box.push(item.id);
      if (c.uses) season.box.uses[item.id] = (season.box.uses[item.id] || 0) + c.uses;
    }));
    shop.appendChild(el);
  }
  if (!season.stock.length) shop.innerHTML = `<p class="sub">You own every card in the pool.</p>`;

  const bait = $("#dock-bait");
  bait.innerHTML = "";
  const baits = season.box.box.filter((id) => CARDS[id].kind === "bait");
  for (const id of baits) {
    const c = CARDS[id];
    const onHand = Math.max(season.box.uses[id] || 0, c.uses);
    const b = document.createElement("button");
    b.className = "ghost shop-row";
    b.innerHTML = `<span>+${BAIT_RESTOCK.n} ${c.name} <em>(${onHand} for tomorrow)</em></span><span>${money(BAIT_RESTOCK.price)}</span>`;
    b.disabled = season.cash < BAIT_RESTOCK.price;
    b.addEventListener("click", () => buy(BAIT_RESTOCK.price, () => { season.box.uses[id] = onHand + BAIT_RESTOCK.n; }));
    bait.appendChild(b);
  }
  $("#dock-bait-wrap").hidden = !baits.length;

  const rm = $("#dock-remove");
  rm.innerHTML = "";
  const price = REMOVE_BASE + REMOVE_STEP * (season.removals || 0);
  const minBox = has("bag") ? 4 : 3;
  for (const id of season.box.box) {
    const b = document.createElement("button");
    b.className = "ghost shop-row";
    b.innerHTML = `<span>Remove ${CARDS[id].name}</span><span>${money(price)}</span>`;
    b.disabled = season.cash < price || season.box.box.length <= minBox;
    b.addEventListener("click", () => buy(price, () => {
      season.box.box.splice(season.box.box.indexOf(id), 1);
      delete season.box.uses[id];
      season.removals = (season.removals || 0) + 1;
    }));
    rm.appendChild(b);
  }
  $("#dock-remove-note").textContent = season.box.box.length <= minBox
    ? `Your box needs at least ${minBox} cards.`
    : `A leaner box draws your best cards more often. Each removal costs ${money(REMOVE_STEP)} more than the last.`;
}
$("#btn-dock-done").addEventListener("click", () => openBriefing());
$("#btn-results-modes").addEventListener("click", () => { renderModes(); show("modes"); });

// ---------- Tutorial tips ----------
// Short tips the first time each thing happens. Seen tips are remembered; "Skip tutorial" turns them off.
const TIPS = {
  pick: ["Build your tackle box", "The chips up top are today's conditions. Each card says where it fishes best, and conditions make cards stronger or weaker. Pick 5. They're your tackle box for the whole season."],
  hand: ["Fishing a spot", "You draw 3 cards at each spot. Tap a card to fish it. Every card costs clock time, and weigh-in is at 3:00. The Read on each card (Strong, Fair, Poor) tells you how well it fits this spot right now."],
  spread: ["The rod spread", "Catfish anglers fish several rods at once. Tap a rod, then a bait card to put it on that rod. The clock only runs once a rod is baited. When a rod starts tapping (listen for the bell), wait. When it loads up, hit SET THE HOOK fast. Too early pulls the bait away, too late and he drops it."],
  catch: ["Bait runs out", "Catfish bait gets used up when a fish takes it or it washes off. Use Catch bait to throw a cast net, or a sabiki rig over deep holes."],
  bite: ["Fish on!", "Press and hold on the water to reel. Watch the tension meter on the left. If it hits the red, the line snaps. Let go to ease off, but the fish takes line back while you do."],
  landed: ["Keep, weigh or release", "Weights are your guess (the ~ number) until you weigh the fish. Weighing costs a minute. Your livewell holds 5 bass, or 3 catfish, like real catfish tournaments."],
  cull: ["Culling", "The livewell is full, so something has to go. Tap the fish you want to cull, or release the new one. Guesses can be off, so weigh the close calls."],
  map: ["The lake map", "Each day the lake fans out from the ramp in three routes. Your first stop picks your route. Solid lines go forward a row, and you can't double back. Dashed creek cuts cross to the next route when a spot dies, but cost more time. Better water is farther out, and so is the run home. Stars show how good a spot is (Sonar shows them ahead)."],
  offer: ["New tackle", "Every time you move, you can add a new card or restock a bait. Skipping keeps your box lean, so your best cards come up more often."],
  talk: ["Dock talk", "Rumors from the field: who's catching, who's leading, and roughly where the cut line is. If you're short late in the day, it might be time to swing for a big one."],
  rules: ["Length limits", "Every stage posts length rules, like a minimum size or only one fish over a certain length. Weights and lengths are guesses until you weigh and measure a fish. Bring an illegal fish to weigh-in and it won't count, and it costs you a pound."],
  dock: ["The dock", "Spend your winnings between days. Boat upgrades last the whole season. The tackle shop has new cards, the bait shop sells extra supply, and paying to remove weak cards keeps your box lean."],
  board: ["The leaderboard", "Finish above the dashed line to make the cut and move up the trail. Miss it and your season ends. Win the Championship to win the season."],
};
const TIP_KEY = "cull.tips";
let tipState = (() => { try { return JSON.parse(localStorage.getItem(TIP_KEY)) || { seen: [], off: false }; } catch { return { seen: [], off: false }; } })();
const saveTips = () => { try { localStorage.setItem(TIP_KEY, JSON.stringify(tipState)); } catch {} };
const tipQueue = [];
let tipOpen = false;

function showTip(id, then) {
  if (tipState.off || tipState.seen.includes(id)) { then?.(); return; }
  tipQueue.push({ id, then });
  if (!tipOpen) nextTip();
}
function nextTip() {
  const t = tipQueue.shift();
  if (!t) { tipOpen = false; $("#tip").hidden = true; return; }
  if (tipState.off || tipState.seen.includes(t.id)) { t.then?.(); return nextTip(); }
  tipOpen = true;
  const [title, text] = TIPS[t.id];
  $("#tip-title").textContent = title;
  $("#tip-text").textContent = text;
  $("#tip").hidden = false;
  $("#tip").dataset.id = t.id;
  $("#tip")._then = t.then;
}
function closeTip(skipAll) {
  const id = $("#tip").dataset.id;
  if (skipAll) tipState.off = true; else if (!tipState.seen.includes(id)) tipState.seen.push(id);
  saveTips();
  const then = $("#tip")._then;
  $("#tip").hidden = true;
  then?.();
  if (skipAll) { while (tipQueue.length) tipQueue.shift().then?.(); tipOpen = false; return; }
  nextTip();
}
$("#btn-tip-ok").addEventListener("click", () => closeTip(false));
$("#btn-tip-skip").addEventListener("click", () => closeTip(true));

// ---------- Pause, how to play, end season ----------
let paused = false;
function openPause() {
  if (paused) return;
  paused = true;
  fight?.pause();
  spread?.stop();
  $("#btn-end-season").textContent = "End season";
  $("#btn-end-season").dataset.armed = "";
  $("#pause").hidden = false;
}
function closePause() {
  paused = false;
  $("#pause").hidden = true;
  fight?.resume();
  resumeSpread();
}
function autoPause() {
  if (!$("#screen-day").hidden && !paused) openPause();
}
$("#btn-pause").addEventListener("click", openPause);
$("#btn-resume").addEventListener("click", closePause);
$("#btn-save-quit").addEventListener("click", () => {
  paused = false;
  $("#pause").hidden = true;
  hideFight();
  sound.calm();
  paintContinue();
  show("title");
});
// End season from the results, dock or briefing: tap twice to confirm.
const END_IDS = ["#btn-results-end", "#btn-dock-end", "#btn-brief-end"];
function resetEndButtons() {
  for (const id of END_IDS) { const b = $(id); b.textContent = "End season"; b.dataset.armed = ""; }
}
for (const id of END_IDS) {
  $(id).addEventListener("click", () => {
    const b = $(id);
    if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Tap again to end your season"; return; }
    clearSeason();
    season = null;
    sound.calm();
    resetEndButtons();
    paintContinue();
    show("title");
  });
}

$("#btn-end-season").addEventListener("click", () => {
  const b = $("#btn-end-season");
  if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Tap again to end your season"; return; }
  paused = false;
  $("#pause").hidden = true;
  hideFight();
  sound.calm();
  clearSeason();
  season = null;
  paintContinue();
  show("title");
});
function howToTab(id) {
  for (const t of document.querySelectorAll("#howto .tab")) t.classList.toggle("active", t.dataset.tab === id);
  for (const p of document.querySelectorAll("#howto .tab-panel")) p.hidden = p.dataset.panel !== id;
  $("#howto .overlay-card").scrollTop = 0;
}
for (const t of document.querySelectorAll("#howto .tab")) t.addEventListener("click", () => howToTab(t.dataset.tab));
const openHowTo = (tab = "basics") => { howToTab(tab); $("#howto").hidden = false; };
$("#btn-howto-title").addEventListener("click", () => openHowTo("basics"));
$("#btn-howto-pause").addEventListener("click", () => openHowTo(mode?.id || "basics")); // opens on the mode you're playing
$("#btn-howto-close").addEventListener("click", () => { $("#howto").hidden = true; });
$("#btn-replay-tips").addEventListener("click", () => {
  tipState = { seen: [], off: false };
  saveTips();
  $("#btn-replay-tips").textContent = "Tips are back on";
  $("#replay-note").textContent = "Done. You'll see the tips again as you play.";
});

show("title");

// Offline support and "Add to Home Screen" on iPad. Skipped when opened as a local file.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register(`sw.js?v=${VERSION}`).catch(() => {});
}
