// Pure fishing math, kept separate from the UI so it can be tested and tuned on its own.
import { SPECIES } from "../data/species.js";
import { lengthFor } from "../data/rules.js";

export const BASE_BITE = { fast: 0.12, slow: 0.3 }; // per cast (bass) or per wait (catfish)
const GOOD = 1.35, BAD = 0.65, OFF_SPOT = 0.55, SPOOK = 0.8;

// Chance a single cast or wait draws a bite.
export function biteChance({ card, mode, spot, tags, boosts, caughtHere }) {
  let p = BASE_BITE[mode.tempo] * card.bite * (card.wildcard ? (card.todayMult ?? 1) : 1);
  if (!card.spots.includes(spot)) p *= OFF_SPOT;
  for (const t of card.good) if (tags.has(t)) p *= GOOD;
  for (const t of card.bad) if (tags.has(t)) p *= BAD;
  p *= boosts.bite;
  if (mode.tempo === "fast") p *= Math.pow(SPOOK, caughtHere); // schools spook as you catch them
  return Math.min(0.9, Math.max(0.02, p));
}

// One card play = several casts (bass) or a couple of waits (catfish).
// Returns how many minutes it took and whether a fish bit.
export function playCard({ card, mode, spot, tags, boosts, caughtHere }) {
  const p = biteChance({ card, mode, spot, tags, boosts, caughtHere });
  let minutes = 0;
  for (let i = 0; i < mode.castsPerPlay; i++) {
    minutes += card.minutes;
    if (Math.random() < p) return { bite: true, minutes, p };
  }
  return { bite: false, minutes, p };
}

export function hookset(card, boosts) {
  return Math.random() < Math.min(0.98, card.hookup + boosts.hookup);
}

export function rollFish(mode, card, boosts) {
  const weights = mode.species.map((id) => (card.targets?.[id] ?? 1));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  let id = mode.species[0];
  for (let i = 0; i < mode.species.length; i++) {
    r -= weights[i];
    if (r <= 0) { id = mode.species[i]; break; }
  }
  const sp = SPECIES[id];
  const size = card.size * boosts.size;
  let weightLb, roll;
  if (sp.median) {
    // Log-normal: most fish near the median, a rare trophy tail. Big-fish baits push the median up.
    const g = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    weightLb = Math.min(sp.maxLb, Math.max(sp.minLb, sp.median * size * Math.exp(sp.sigma * g)));
    roll = (weightLb - sp.minLb) / (sp.maxLb - sp.minLb);
  } else {
    roll = Math.pow(Math.random(), 2.2 / size); // bigger size skew = bigger fish
    weightLb = sp.minLb + roll * (sp.maxLb - sp.minLb);
  }
  weightLb = Math.round(weightLb * 100) / 100;
  const scale = 0.75 + 0.5 * roll; // bigger fish of a species pull harder and last longer
  const fight = {
    ...sp.fight,
    pull: Math.min(0.95, sp.fight.pull * scale),
    stamina: Math.min(0.95, sp.fight.stamina * scale),
    tension: card.tension || 1,
  };
  const lengthIn = lengthFor(id, weightLb);
  return { species: id, name: sp.name, weightLb, lengthIn, estLb: eyeball(weightLb), estLen: eyeballLength(lengthIn), weighed: false, alive: true, fight };
}

// Eyeballing a fish: usually within about 12%, rounded to the quarter pound.
export function eyeball(weightLb) {
  const g = (Math.random() + Math.random() + Math.random() - 1.5) * 0.24; // rough bell curve, about +/-12%
  return Math.max(0.25, Math.round(weightLb * (1 + g) * 4) / 4);
}

// Eyeballing length is easier than weight: usually within about 5%, rounded to the quarter inch.
export function eyeballLength(lengthIn) {
  const g = (Math.random() + Math.random() + Math.random() - 1.5) * 0.1;
  return Math.round(lengthIn * (1 + g) * 4) / 4;
}

export const WEIGH_MINUTES = 1;

// Wild card baits (Doctored Chicken): roll once a day whether the fish love it or ignore it.
export function rollWildcards(cards) {
  for (const c of Object.values(cards)) if (c.wildcard) c.todayMult = Math.random() < 0.5 ? 1.9 : 0.35;
}

export function freshBoosts() {
  return { bite: 1, size: 1, hookup: 0 };
}

export function applyBoost(boosts, b) {
  if (b.bite) boosts.bite *= b.bite;
  if (b.size) boosts.size *= b.size;
  if (b.hookup) boosts.hookup += b.hookup;
}

// Bait is used up when a fish takes it. If nothing bit, it may still have washed off.
export function baitUsed(card, result, casts) {
  if (card.kind !== "bait") return false;
  if (result.bite) return true;
  return Math.random() < 1 - Math.pow(1 - (card.washOff || 0), casts);
}

// Catch your own bait (catfish mode). Cast net for shad in shallow or open water,
// a sabiki rig for skipjack over the deep holes.
export const CATCH_BAIT_MINUTES = 25;
export function catchBait(spot) {
  const r = Math.random();
  if (spot === "deepHoles") {
    if (r < 0.55) return { text: "The sabiki rig loaded up with skipjack.", gains: [["cutSkipjack", 3]] };
    if (r < 0.85) return { text: "No skipjack, but you jigged up some shad.", gains: [["cutShad", 2]] };
    return { text: "Nothing on the sabiki. The bait fish moved off.", gains: [] };
  }
  if (r < 0.7) {
    const gains = [["cutShad", 4]];
    if (Math.random() < 0.35) gains.push(["shinersCat", 2]);
    return { text: "Good throw. The cast net came up full of bait.", gains };
  }
  if (r < 0.9) return { text: "Thin pickings. The cast net caught a few shad.", gains: [["cutShad", 2]] };
  return { text: "Empty net. The bait wasn't here.", gains: [] };
}
