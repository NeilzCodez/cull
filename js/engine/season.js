// A run is one season on the tournament trail: 4 stages, each with a field of rival anglers and a cut.
import { ANGLERS, RIVALS, STYLES } from "../data/anglers.js";
import { CARDS } from "../data/cards.js";
import { shuffle } from "./deck.js";
import { simulateDay, bagAt } from "./fieldsim.js";
import { RULES } from "../data/rules.js";
import { ruleById } from "./rules.js";

export const STAGES = [
  { id: "local", name: "Local Jackpot", days: 1, field: 20, cut: 10, landBonus: -0.14 }, // easier: learn the game here
  { id: "club", name: "Club Tournament", days: 2, field: 16, cut: 8, landBonus: -0.02 },
  { id: "regional", name: "Regional", days: 2, field: 12, cut: 5, landBonus: 0.02 },
  { id: "champ", name: "Championship", days: 3, field: 8, cut: 1, landBonus: 0.03 },
];

export const PLAYER = "you";
export const WEIGH_IN = 15 * 60;
export const DOCK_TALK_TIMES = [8 * 60, 9 * 60 + 30, 11 * 60, 12 * 60 + 30, 14 * 60];

const SAVE_KEY = "cull.season.v1";

export function anglerById(id, season) {
  if (id === season.rival.id) return season.rival;
  return ANGLERS.find((a) => a.id === id);
}

export function styleLabel(a) {
  return STYLES[a.style].label;
}

// Later stages draw stronger anglers: fewer weekend warriors.
function fillRoster(exclude, count, stageIdx) {
  const pool = shuffle(ANGLERS.filter((a) => !exclude.includes(a.id)));
  const weekendOdds = [1, 0.5, 0.25, 0.1][stageIdx];
  const picked = [];
  for (const a of pool) {
    if (picked.length >= count) break;
    if (a.style === "weekend" && Math.random() > weekendOdds) continue;
    picked.push(a.id);
  }
  for (const a of pool) { // top up if the filter left us short
    if (picked.length >= count) break;
    if (!picked.includes(a.id)) picked.push(a.id);
  }
  return picked;
}

export function newSeason(mode) {
  const rival = RIVALS[Math.floor(Math.random() * RIVALS.length)];
  const s = {
    modeId: mode.id,
    stage: 0,
    day: 0,
    rival,
    roster: [],
    totals: {},
    box: null, // { box: [...], uses: {...} } once the player picks cards
    cash: 0,
    upgrades: [],
    removals: 0,
    stock: null, // tackle shop inventory for the current dock visit
    over: false,
    champion: false,
    lastStandings: null,
  };
  startStage(s, []);
  return s;
}

function startStage(s, advancing) {
  const st = STAGES[s.stage];
  const ai = advancing.filter((id) => id !== PLAYER && id !== s.rival.id);
  const need = st.field - 1 - 1 - ai.length; // minus the player and the rival
  s.roster = [s.rival.id, ...ai, ...fillRoster([s.rival.id, ...ai], Math.max(0, need), s.stage)];
  s.totals = { [PLAYER]: 0 };
  for (const id of s.roster) s.totals[id] = 0;
  s.day = 0;
  // Each stage posts its own length rules.
  const list = RULES[s.modeId];
  s.rule = list[Math.floor(Math.random() * list.length)].id;
}

export const seasonRule = (s) => ruleById(s.rule);

// Simulate every rival's day up front so dock talk and the leaderboard come from the same results.
export function simulateField(s, mode, cond) {
  const st = STAGES[s.stage];
  const days = {};
  for (const id of s.roster) {
    const a = anglerById(id, s);
    const rivalBoost = id === s.rival.id ? 0.02 * s.stage : 0;
    days[id] = simulateDay(a, mode, cond, { landBonus: st.landBonus + rivalBoost });
  }
  return days;
}

// Standings at a moment in the day: running totals plus each bag so far.
export function standingsAt(s, field, t, bagSize, playerBag) {
  const rows = s.roster.map((id) => ({ id, total: s.totals[id] + bagAt(field[id], t, bagSize, ruleById(s.rule)) }));
  rows.push({ id: PLAYER, total: s.totals[PLAYER] + playerBag });
  return rows.sort((a, b) => b.total - a.total);
}

const roughly = (lb) => Math.max(0.5, Math.round(lb * (0.9 + Math.random() * 0.2) * 2) / 2);

// Dock talk: rumors from the field. Roughly right, never exact.
export function dockTalk(s, field, from, to, bagSize) {
  const msgs = [];
  const st = STAGES[s.stage];
  let big = null;
  for (const id of s.roster) {
    for (const c of field[id]) {
      if (c.t > from && c.t <= to && (!big || c.weightLb > big.c.weightLb)) big = { id, c };
    }
  }
  const bigThreshold = s.modeId === "catfish" ? 15 : 4;
  if (big && big.c.weightLb >= bigThreshold) {
    msgs.push(`${anglerById(big.id, s).name} just boated a ${big.c.name.toLowerCase()} around ${roughly(big.c.weightLb)} lb.`);
  }
  const ai = standingsAt(s, field, to, bagSize, 0).filter((r) => r.id !== PLAYER);
  const leader = ai[0];
  const multi = st.days > 1 && s.day > 0;
  const leaderEst = roughly(leader.total);
  msgs.push(`Word is ${anglerById(leader.id, s).name} is leading with about ${leaderEst} lb${multi ? " total" : ""}.`);
  let cutEst = null;
  if (st.cut > 1 && to >= 11 * 60) {
    const cutRow = ai[Math.min(ai.length - 1, st.cut - 1)];
    cutEst = roughly(cutRow.total);
    msgs.push(`The cut line looks like about ${cutEst} lb${multi ? " total" : ""}.`);
  }
  // Your rival brags, and brags big: their claim runs 10 to 30% heavy.
  const rival = ai.find((r) => r.id === s.rival.id);
  if (rival && rival.total >= 1 && rival.id !== leader.id && Math.random() < 0.5) {
    const claim = Math.round(rival.total * (1.1 + Math.random() * 0.2) * 2) / 2;
    msgs.push(`${s.rival.name} is telling everyone they've got ${claim} lb. Sure they do.`);
  }
  return { msgs, leaderEst, cutEst };
}

// Prize money. Everything pays more further up the trail.
export const STAGE_PURSE = [1, 1.5, 2, 3];
const DAY_PAY = [300, 200, 150, 100, 100]; // 1st to 5th by today's bag
const TOP_HALF_PAY = 50;
const SHOW_UP_PAY = 20;
export const BIG_FISH_PAY = 100;
export const CUT_PAY = 150;
export const CHAMP_PAY = 1000;

function dayPay(rank, fieldSize) {
  if (rank <= DAY_PAY.length) return DAY_PAY[rank - 1];
  if (rank <= Math.ceil(fieldSize / 2)) return TOP_HALF_PAY;
  return SHOW_UP_PAY;
}

// End of a day: add today's bags to the totals and work out what happens next.
export function finishDay(s, field, bagSize, playerFinal, playerBiggest = 0) {
  const st = STAGES[s.stage];
  const today = { [PLAYER]: playerFinal };
  for (const id of s.roster) today[id] = bagAt(field[id], WEIGH_IN, bagSize, ruleById(s.rule));
  for (const id of Object.keys(today)) s.totals[id] = Math.round((s.totals[id] + today[id]) * 100) / 100;

  // Ties go to the player: you beat them at the scale.
  const rows = Object.keys(s.totals)
    .map((id) => ({ id, today: today[id], total: s.totals[id] }))
    .sort((a, b) => b.total - a.total || (a.id === PLAYER ? -1 : b.id === PLAYER ? 1 : 0));
  const place = rows.findIndex((r) => r.id === PLAYER) + 1;
  const stageOver = s.day + 1 >= st.days;
  let outcome = "nextDay";
  if (stageOver) {
    if (place <= st.cut) outcome = s.stage === STAGES.length - 1 ? "champion" : "madeCut";
    else outcome = "missedCut";
  }
  // Payouts
  const mult = STAGE_PURSE[s.stage];
  const todayRank = [...rows].sort((a, b) => b.today - a.today || (a.id === PLAYER ? -1 : 1)).findIndex((r) => r.id === PLAYER) + 1;
  const pay = [];
  pay.push({ label: `${ordinalOf(todayRank)} best bag today`, amount: Math.round(dayPay(todayRank, rows.length) * mult) });
  let fieldBig = 0;
  for (const id of s.roster) for (const c of field[id]) if (c.t <= WEIGH_IN) fieldBig = Math.max(fieldBig, c.weightLb);
  if (playerBiggest > 0 && playerBiggest >= fieldBig) pay.push({ label: `Big fish of the day (${playerBiggest} lb)`, amount: Math.round(BIG_FISH_PAY * mult) });
  if (outcome === "madeCut") pay.push({ label: "Made the cut", amount: Math.round(CUT_PAY * mult) });
  if (outcome === "champion") pay.push({ label: "Season champion", amount: CHAMP_PAY });
  const earned = pay.reduce((a, p) => a + p.amount, 0);
  s.cash = (s.cash || 0) + earned;

  s.lastStandings = { rows, place, outcome, stage: s.stage, day: s.day, pay, earned, fieldBig };
  return s.lastStandings;
}

const ordinalOf = (n) => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");

export function advance(s) {
  s.stock = null; // fresh tackle shop at the next dock visit
  const out = s.lastStandings.outcome;
  if (out === "nextDay") { s.day += 1; return; }
  if (out === "missedCut") { s.over = true; return; }
  if (out === "champion") { s.over = true; s.champion = true; return; }
  const st = STAGES[s.stage];
  const advancing = s.lastStandings.rows.slice(0, st.cut).map((r) => r.id);
  s.stage += 1;
  startStage(s, advancing);
}

// Bait shop in the morning: every bait in your box starts the day with at least its normal supply.
export function morningRestock(s) {
  if (!s.box) return;
  for (const id of s.box.box) {
    const c = CARDS[id];
    if (c.uses) s.box.uses[id] = Math.max(s.box.uses[id] || 0, c.uses);
  }
}

export function saveSeason(s) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch {}
}
export function loadSeason() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && !s.over ? s : null; } catch { return null; }
}
export function clearSeason() {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
}
