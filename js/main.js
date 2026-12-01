import { VERSION } from "./version.js";
import { MODES } from "./modes/index.js";
import { SPECIES } from "./data/species.js";
import { Clock } from "./engine/clock.js";
import { Livewell } from "./engine/livewell.js";
import { startFight } from "./engine/fight.js";
import { loadSave, writeSave } from "./engine/save.js";

const $ = (sel) => document.querySelector(sel);
const screens = ["title", "modes", "fish"];

function show(id) {
  for (const s of screens) $(`#screen-${s}`).hidden = s !== id;
}

// ---------- Title ----------
$("#version").textContent = `v${VERSION}`;
$("#btn-play").addEventListener("click", () => { renderModes(); show("modes"); });

// ---------- Mode select ----------
function renderModes() {
  const list = $("#mode-list");
  list.innerHTML = "";
  for (const m of MODES) {
    const b = document.createElement("button");
    b.className = "mode-card";
    b.disabled = !m.available;
    b.innerHTML = `<strong>${m.name}</strong><span>${m.tagline}</span>${m.available ? "" : "<em>Coming soon</em>"}`;
    if (m.available) b.addEventListener("click", () => startTest(m));
    list.appendChild(b);
  }
}
$("#btn-back-title").addEventListener("click", () => show("title"));

// ---------- Fight test (prototype of one tournament day) ----------
let mode, clock, livewell, fight, pending;

function startTest(m) {
  mode = m;
  clock = new Clock();
  livewell = new Livewell(m.bagSize);
  $("#fish-mode").textContent = m.name;
  show("fish");
  nextFish();
}

function rollFish() {
  const id = mode.species[Math.floor(Math.random() * mode.species.length)];
  const sp = SPECIES[id];
  // Skew toward smaller fish so trophies feel rare.
  const r = Math.pow(Math.random(), 2.2);
  const weightLb = Math.round((sp.minLb + r * (sp.maxLb - sp.minLb)) * 100) / 100;
  // Bigger fish of a species pull harder and last longer.
  const size = 0.75 + 0.5 * r;
  const fight = { ...sp.fight, pull: Math.min(0.95, sp.fight.pull * size), stamina: Math.min(0.95, sp.fight.stamina * size) };
  return { species: id, name: sp.name, weightLb, alive: true, fight };
}

function nextFish() {
  pending = null;
  $("#keep-row").hidden = true;
  $("#btn-next").hidden = true;
  // Time spent finding the bite: quick casts for bass, a long wait for catfish.
  const wait = mode.tempo === "slow"
    ? 10 + Math.floor(Math.random() * 30)
    : mode.minutesPerCast + Math.floor(Math.random() * 6);
  clock.spend(wait);
  setMsg(mode.tempo === "slow" ? `Rod tip loads up after ${wait} minutes. Fish on!` : "Fish on!");
  updateHud();

  const fish = rollFish();
  fight?.stop();
  fight = startFight($("#fight-canvas"), {
    fish,
    fight: fish.fight,
    onEnd: (result) => {
      clock.spend(mode.tempo === "slow" ? 8 : 2);
      if (result === "landed") {
        pending = fish;
        setMsg(`Landed a ${fish.weightLb} lb ${fish.name}. Keep it or release it?`);
        $("#keep-row").hidden = false;
      } else {
        setMsg(result === "snapped" ? "Too much pressure. The line snapped." : "It ran and spooled you.");
        $("#btn-next").hidden = false;
      }
      updateHud();
    },
  });
}

function decide(keep) {
  const res = livewell.offer(pending, keep);
  if (res.action === "kept") setMsg(`Into the livewell: ${pending.weightLb} lb.`);
  else if (res.action === "culled") setMsg(`Culled a ${res.culled.weightLb} lb fish for this ${pending.weightLb} lb one.`);
  else setMsg(res.reason ? `Released. It was ${res.reason}.` : "Released.");
  $("#keep-row").hidden = true;
  $("#btn-next").hidden = false;
  updateHud();
  saveBest();
}

function saveBest() {
  const save = loadSave();
  save.best = save.best || {};
  const bag = livewell.bagWeight();
  if (bag > (save.best[mode.id] || 0)) {
    save.best[mode.id] = bag;
    writeSave(save);
  }
}

function updateHud() {
  $("#hud-time").textContent = Clock.format(clock.now);
  const left = clock.remaining;
  $("#hud-left").textContent = left >= 0 ? `${Math.floor(left / 60)}h ${left % 60}m to weigh-in` : `${-left} min late`;
  $("#hud-left").classList.toggle("late", left < 0);
  $("#hud-bag").textContent = `${livewell.bagWeight()} lb`;
  const best = (loadSave().best || {})[mode.id];
  $("#hud-best").textContent = best ? `Best: ${best} lb` : "";

  const slots = $("#livewell");
  slots.innerHTML = "";
  for (let i = 0; i < livewell.bagSize; i++) {
    const f = livewell.fish[i];
    const d = document.createElement("div");
    d.className = "slot" + (f ? " filled" : "");
    d.textContent = f ? `${f.weightLb}` : "";
    slots.appendChild(d);
  }
}

function setMsg(t) { $("#fish-msg").textContent = t; }

$("#btn-keep").addEventListener("click", () => decide(true));
$("#btn-release").addEventListener("click", () => decide(false));
$("#btn-next").addEventListener("click", nextFish);
$("#btn-back-modes").addEventListener("click", () => { fight?.stop(); renderModes(); show("modes"); });

show("title");

// Offline support and "Add to Home Screen" on iPad. Skipped when opened as a local file.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register(`sw.js?v=${VERSION}`).catch(() => {});
}
