// Simulates a rival angler's tournament day with the same rules the player fishes by:
// same cards, same conditions, same bite and size math. Their results are earned, not invented.
import { CARDS, POOLS } from "../data/cards.js";
import { STYLES } from "../data/anglers.js";
import { TackleBox, shuffle } from "./deck.js";
import { Clock } from "./clock.js";
import { conditionTags } from "./conditions.js";
import { bestLegalBag } from "./rules.js";
import { biteChance, playCard, hookset, rollFish, freshBoosts, applyBoost, baitUsed, catchBait, CATCH_BAIT_MINUTES } from "./fishing.js";

const START = 6 * 60, WEIGH_IN = 15 * 60;

function styleOf(angler) { return STYLES[angler.style]; }

// How good a card looks for this angler today.
function cardScore(c, st, tagsAM, tagsMid) {
  if (c.kind === "boost") return 0.9 + Math.random() * 0.4;
  let s = c.bite * Math.pow(c.size, st.sizeLove);
  let cond = 1;
  for (const tags of [tagsAM, tagsMid]) {
    for (const t of c.good) if (tags.has(t)) cond *= 1.35;
    for (const t of c.bad) if (tags.has(t)) cond *= 0.65;
  }
  s *= Math.pow(cond, st.readsLake / 2);
  return s * (0.8 + Math.random() * 0.4);
}

export function pickBox(angler, mode, cond, size = 5) {
  const st = styleOf(angler);
  const pool = POOLS[mode.id].filter((id) => !(cond.artificialOnly && CARDS[id].live));
  if (angler.style === "weekend") return shuffle(pool).slice(0, size);
  const am = conditionTags(cond, "morning"), mid = conditionTags(cond, "midday");
  return pool
    .map((id) => [id, cardScore(CARDS[id], st, am, mid)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, size)
    .map(([id]) => id);
}

function spotFor(mode) {
  let r = Math.random();
  for (const [k, v] of Object.entries(mode.spotMix)) { r -= v; if (r <= 0) return k; }
  return "deepHoles";
}

// Returns every fish they boated with the clock time it was caught.
// Options let the season sim model a player with boat upgrades: travel, handSize, sonar.
export function simulateDay(angler, mode, cond, { landBonus = 0, box: boxIds, travel, handSize = 3, sonar = false } = {}) {
  const st = styleOf(angler);
  const land = Math.min(0.97, st.land + landBonus);
  const box = new TackleBox(boxIds || pickBox(angler, mode, cond), CARDS);
  const clock = new Clock({ start: START, weighIn: WEIGH_IN });
  const catches = [];
  let first = true;

  const travelMin = travel ?? mode.travelMinutes;
  while (clock.remaining > travelMin + 40) {
    if (!first) {
      clock.spend(travelMin);
      // They get card offers too, picked by style.
      const offers = POOLS[mode.id].filter((id) => !box.box.includes(id) && !(cond.artificialOnly && CARDS[id].live));
      if (offers.length && Math.random() < 0.7) {
        const am = conditionTags(cond, clock.period);
        const best = offers.map((id) => [id, cardScore(CARDS[id], st, am, am)]).sort((a, b) => b[1] - a[1])[0][0];
        box.addCard(best);
      }
    }
    first = false;
    clock.spend(st.waste || 0);
    let spot = spotFor(mode);
    const hand = box.draw(handSize);
    if (sonar) { // pick the better of 2 spots for this hand
      const alt = spotFor(mode);
      const fit = (sp) => Math.max(...hand.map((id) => (CARDS[id].spots?.includes(sp) ? CARDS[id].bite : 0)));
      if (fit(alt) > fit(spot)) spot = alt;
    }
    const boosts = freshBoosts();
    let caughtHere = 0, misses = 0;
    for (const id of hand) {
      const c = CARDS[id];
      if (c.kind === "boost" && c.spots.includes(spot)) { clock.spend(c.minutes); applyBoost(boosts, c.boost); }
    }

    while (misses < 2 && clock.remaining > travelMin + 30) {
      const tags = conditionTags(cond, clock.period);
      const opts = hand.filter((id) => {
        const c = CARDS[id];
        return c.kind !== "boost" && box.box.includes(id) && box.usesLeft(id) > 0 && !(cond.artificialOnly && c.live);
      });
      if (!opts.length) {
        if (mode.canCatchBait && clock.remaining > CATCH_BAIT_MINUTES + travelMin + 30) {
          clock.spend(CATCH_BAIT_MINUTES);
          for (const [id, n] of catchBait(spot).gains) { box.addBait(id, n); if (!hand.includes(id)) hand.push(id); }
          continue;
        }
        break;
      }
      const value = (id) => biteChance({ card: CARDS[id], mode, spot, tags, boosts, caughtHere }) * Math.pow(CARDS[id].size, st.sizeLove);
      opts.sort((a, b) => value(b) - value(a));
      const id = opts[0];
      const c = CARDS[id];
      const r = playCard({ card: c, mode, spot, tags, boosts, caughtHere });
      clock.spend(r.minutes);
      if (baitUsed(c, r, mode.castsPerPlay)) box.spend(id);
      else if (c.kind === "lure" && !r.bite && Math.random() < c.snag) box.lose(id);
      if (r.bite && hookset(c, boosts)) {
        clock.spend(mode.tempo === "slow" ? 8 : 2);
        if (Math.random() < land) {
          const fish = rollFish(mode, c, boosts);
          catches.push({ t: clock.now, weightLb: fish.weightLb, lengthIn: fish.lengthIn, species: fish.species, name: fish.name, spot, card: id });
          caughtHere++;
          misses = 0;
        } else misses++;
      } else misses++;
    }
  }
  return catches;
}

// Their bag at a given time: the best legal fish caught so far, culled to the bag size.
export function bagAt(catches, t, bagSize, rule = null) {
  return bestLegalBag(rule, catches.filter((c) => c.t <= t), bagSize);
}
