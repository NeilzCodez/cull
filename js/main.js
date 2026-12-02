import { VERSION } from "./version.js";
import { MODES } from "./modes/index.js";
import { CARDS, POOLS, SPOT_NAMES } from "./data/cards.js";
import { Clock } from "./engine/clock.js";
import { Livewell } from "./engine/livewell.js";
import { TackleBox, shuffle } from "./engine/deck.js";
import { rollConditions, conditionTags, describeConditions } from "./engine/conditions.js";
import { biteChance, BASE_BITE, playCard, hookset, rollFish, freshBoosts, applyBoost, baitUsed, catchBait, CATCH_BAIT_MINUTES, WEIGH_MINUTES } from "./engine/fishing.js";
import { startFight } from "./engine/fight.js";
import { loadSave, writeSave } from "./engine/save.js";
import { sound } from "./engine/audio.js";

const $ = (sel) => document.querySelector(sel);
const SCREENS = ["title", "modes", "loadout", "day", "results"];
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
document.addEventListener("pointerdown", () => { sound.unlock(); }, { once: true });

// ---------- Mode select ----------
function renderModes() {
  const list = $("#mode-list");
  list.innerHTML = "";
  for (const m of MODES) {
    const b = document.createElement("button");
    b.className = "mode-card";
    b.disabled = !m.available;
    b.innerHTML = `<strong>${m.name}</strong><span>${m.tagline}</span>${m.available ? "" : "<em>Coming soon</em>"}`;
    if (m.available) b.addEventListener("click", () => openLoadout(m));
    list.appendChild(b);
  }
}
$("#btn-back-title").addEventListener("click", () => show("title"));

// ---------- Loadout: read the conditions, pick 5 cards ----------
let mode, cond, picked;

function openLoadout(m) {
  mode = m;
  cond = rollConditions(m.id);
  picked = new Set();
  $("#loadout-mode").textContent = m.name;
  renderChips($("#loadout-conditions"), cond);
  $("#loadout-quota").textContent = `Today's quota: ${m.quotaLb} lb. Weigh-in at ${Clock.format(WEIGH_IN)}.`;
  renderLoadout();
  show("loadout");
}

function renderChips(el, c) {
  el.innerHTML = describeConditions(c).map((t) => `<span class="chip${t === "Artificial only" || t === "Cold front" ? " warn" : ""}">${t}</span>`).join("");
}

function renderLoadout() {
  const grid = $("#loadout-grid");
  grid.innerHTML = "";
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

$("#btn-back-modes-1").addEventListener("click", () => { renderModes(); show("modes"); });
$("#btn-start-day").addEventListener("click", startDay);

// ---------- Tournament day ----------
let clock, livewell, box, spot, hand, boosts, caughtHere, pending, fight, busy, offer, culling;

function startDay() {
  clock = new Clock({ start: START, weighIn: WEIGH_IN });
  livewell = new Livewell(mode.bagSize);
  box = new TackleBox([...picked], CARDS);
  $("#day-mode").textContent = mode.name;
  renderChips($("#day-conditions"), cond);
  show("day");
  newSpot(true);
}

function spotFor() {
  let r = Math.random();
  for (const [k, v] of Object.entries(mode.spotMix)) { r -= v; if (r <= 0) return k; }
  return "deepHoles";
}

function newSpot(first = false) {
  if (!first) { clock.spend(mode.travelMinutes); sound.motor(); }
  spot = spotFor();
  hand = box.draw();
  boosts = freshBoosts();
  caughtHere = 0;
  pending = null;
  culling = false;
  busy = false;
  offer = first ? null : buildOffer();
  hideFight();
  const arrive = first ? `Boats away. First stop: ${SPOT_NAMES[spot]}.` : `Ran ${mode.travelMinutes} minutes to ${SPOT_NAMES[spot]}.`;
  setMsg(offer ? `${arrive} Pick a card for your tackle box, or skip.` : arrive);
  if (offer) setTimeout(() => sound.offer(), 900);
  render();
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

function render() {
  const tags = conditionTags(cond, clock.period);
  $("#hud-time").textContent = Clock.format(clock.now);
  const left = clock.remaining;
  const hudLeft = $("#hud-left");
  hudLeft.textContent = left >= 0 ? `${Math.floor(left / 60)}h ${left % 60}m to weigh-in` : `${-left} min late`;
  hudLeft.classList.toggle("late", left < mode.travelMinutes);
  const bag = livewell.estimatedBag();
  const exact = livewell.allWeighed;
  $("#hud-bag").textContent = `${exact ? "" : "~"}${bag} lb`;
  $("#hud-quota").textContent = `Quota ${mode.quotaLb} lb${bag >= mode.quotaLb ? (exact ? " · made it" : " · looks like it") : ""}${exact ? "" : " · ~ = your guess"}`;

  const slots = $("#livewell");
  slots.innerHTML = "";
  for (let i = 0; i < livewell.bagSize; i++) {
    const f = livewell.fish[i];
    const d = document.createElement("button");
    d.className = "slot" + (f ? " filled" : "") + (f?.weighed ? " weighed" : "") + (culling && f ? " cullable" : "");
    d.textContent = f ? (f.weighed ? `${f.weightLb}` : `~${f.estLb}`) : "";
    d.title = f ? f.name : "Empty";
    d.disabled = !f || busy || (!culling && (f.weighed || !!pending || !!offer));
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

  $("#spot-name").textContent = SPOT_NAMES[spot];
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
      const p = biteChance({ card: c, mode, spot, tags, boosts, caughtHere }) / BASE_BITE[mode.tempo];
      const read = p >= 1.2 ? ["Strong", "good"] : p >= 0.75 ? ["Fair", "fair"] : ["Poor", "poor"];
      footer = `<span class="card-read ${read[1]}">Read: ${read[0]}</span>`;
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
  $("#btn-keep").hidden = culling;
  $("#btn-scale").hidden = !pending || pending.weighed;
  $("#btn-scale").textContent = `Weigh it (${WEIGH_MINUTES} min)`;
}

// Tapping a livewell fish: cull it (when choosing what to cull) or put it on the scale.
function slotTap(i) {
  const f = livewell.fish[i];
  if (culling) {
    sound.cull();
    const culled = livewell.cullAt(i, pending);
    caughtHere++;
    setMsg(`Culled the ${shown(culled)} lb ${culled.name}. ${pending.name} goes in the livewell.${culled.weighed ? "" : ` (It actually weighed ${culled.weightLb} lb.)`}`);
    pending = null;
    culling = false;
    hideFight();
    return render();
  }
  sound.weigh();
  clock.spend(WEIGH_MINUTES);
  f.weighed = true;
  setMsg(`On the scale: ${f.name}, ${f.weightLb} lb. You guessed ${f.estLb}.`);
  render();
}

const later = (fn) => setTimeout(fn, 1200);
const shown = (f) => (f.weighed ? f.weightLb : `~${f.estLb}`);

function play(id) {
  const c = CARDS[id];
  if (c.kind === "boost") {
    sound.card();
    clock.spend(c.minutes);
    applyBoost(boosts, c.boost);
    boosts.used = [...(boosts.used || []), id];
    setMsg(`${c.name} set. ${c.text}`);
    return render();
  }

  sound.cast();
  const tags = conditionTags(cond, clock.period);
  const r = playCard({ card: c, mode, spot, tags, boosts, caughtHere });
  clock.spend(r.minutes);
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
    sound.miss();
    setMsg(mode.tempo === "slow" ? "The rod loaded up, then went slack. Missed it." : "Blowup! Swung and missed.");
    return render();
  }

  const fish = rollFish(mode, c, boosts);
  busy = true;
  sound.bite();
  sound.fight();
  setMsg(mode.tempo === "slow" ? `Rod tip loads up after ${r.minutes} minutes. Fish on!` : `Fish on after ${r.minutes} minutes!`);
  render();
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
      if (result === "landed") {
        pending = fish;
        setMsg(`Landed a ${fish.name}. Looks like about ${fish.estLb} lb. Keep it, weigh it, or release it?`);
        $("#keep-row").hidden = false;
      } else {
        setMsg(result === "snapped" ? "Too much pressure. The line snapped." : "It ran and spooled you.");
        setTimeout(hideFight, 900);
      }
      render();
    },
  });
}

function decide(keep) {
  if (keep && !livewell.full) {
    sound.keep();
    livewell.place(pending);
    caughtHere++;
    setMsg(`Into the livewell: ${shown(pending)} lb.`);
  } else if (keep) {
    // Livewell is full: the player chooses what to cull.
    culling = true;
    setMsg(`Livewell's full. Tap the fish you want to cull for this ${shown(pending)} lb ${pending.name}, or release it.`);
    return render();
  } else {
    sound.release();
    setMsg(culling ? `Released the ${shown(pending)} lb ${pending.name}. The livewell stays the same.` : "Released.");
  }
  pending = null;
  culling = false;
  $("#keep-row").hidden = true;
  hideFight();
  render();
}

function weighPending() {
  sound.weigh();
  clock.spend(WEIGH_MINUTES);
  pending.weighed = true;
  setMsg(`On the scale: ${pending.weightLb} lb. You guessed ${pending.estLb}. Keep it or release it?`);
  render();
}

function showFight() { $("#fight-wrap").hidden = false; $("#hand").hidden = true; }
function hideFight() { fight?.stop(); $("#fight-wrap").hidden = true; $("#hand").hidden = false; $("#keep-row").hidden = true; }
function setMsg(t) { $("#day-msg").textContent = t; }

$("#btn-keep").addEventListener("click", () => decide(true));
$("#btn-release").addEventListener("click", () => decide(false));
$("#btn-scale").addEventListener("click", weighPending);
$("#btn-skip-offer").addEventListener("click", skipOffer);
$("#btn-move").addEventListener("click", () => newSpot());
$("#btn-catch-bait").addEventListener("click", () => {
  clock.spend(CATCH_BAIT_MINUTES);
  const res = catchBait(spot);
  for (const [id, n] of res.gains) {
    box.addBait(id, n);
    if (!hand.includes(id)) hand.push(id); // fresh bait goes straight into your hand here
  }
  const got = res.gains.map(([id, n]) => `+${n} ${CARDS[id].name}`).join(", ");
  setMsg(got ? `${res.text} ${got}.` : res.text);
  render();
});
$("#btn-weigh").addEventListener("click", weighIn);
$("#btn-quit-day").addEventListener("click", () => { hideFight(); sound.calm(); renderModes(); show("modes"); });

// ---------- Weigh-in ----------
function weighIn() {
  clock.spend(mode.travelMinutes);
  const late = clock.lateResult();
  const raw = livewell.bagWeight();
  const final = late.disqualified ? 0 : Math.max(0, Math.round((raw - late.penaltyLb) * 100) / 100);
  const made = !late.disqualified && final >= mode.quotaLb;

  const save = loadSave();
  save.best = save.best || {};
  const isBest = final > (save.best[mode.id] || 0);
  if (isBest) { save.best[mode.id] = final; writeSave(save); }

  later(made ? () => sound.madeIt() : () => sound.missedQuota());
  $("#results-title").textContent = late.disqualified ? "Disqualified" : made ? "Made the cut" : "Short of the quota";
  const lines = [
    `Checked in at ${Clock.format(clock.now)}.`,
    `Bag: ${livewell.fish.length} fish, ${raw} lb on the official scale.`,
  ];
  if (!livewell.allWeighed) lines.push(`Your eyeball total was ${livewell.estimatedBag()} lb.`);
  if (late.late) lines.push(late.disqualified ? `${late.late} minutes late. Past the 15 minute cutoff.` : `${late.late} minutes late: minus ${late.penaltyLb} lb.`);
  lines.push(`Final weight: ${final} lb. Quota: ${mode.quotaLb} lb.`);
  if (isBest && final > 0) lines.push("New personal best for this mode.");
  $("#results-body").innerHTML = lines.map((l) => `<p>${l}</p>`).join("");
  $("#results-fish").innerHTML = [...livewell.fish].sort((a, b) => b.weightLb - a.weightLb)
    .map((f) => `<li><span>${f.name}</span><span>${f.weightLb} lb${f.weighed ? "" : ` <em>(guessed ${f.estLb})</em>`}</span></li>`).join("");
  show("results");
}

$("#btn-again").addEventListener("click", () => openLoadout(mode));
$("#btn-results-modes").addEventListener("click", () => { renderModes(); show("modes"); });

show("title");

// Offline support and "Add to Home Screen" on iPad. Skipped when opened as a local file.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register(`sw.js?v=${VERSION}`).catch(() => {});
}
