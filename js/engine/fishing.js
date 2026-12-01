// Pure fishing math, kept separate from the UI so it can be tested and tuned on its own.
import { SPECIES } from "../data/species.js";

export const BASE_BITE = { fast: 0.12, slow: 0.3 }; // per cast (bass) or per wait (catfish)
const GOOD = 1.35, BAD = 0.65, OFF_SPOT = 0.55, SPOOK = 0.8;

// Chance a single cast or wait draws a bite.
export function biteChance({ card, mode, spot, tags, boosts, caughtHere }) {
  let p = BASE_BITE[mode.tempo] * card.bite;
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
  const roll = Math.pow(Math.random(), 2.2 / size); // bigger size skew = bigger fish
  const weightLb = Math.round((sp.minLb + roll * (sp.maxLb - sp.minLb)) * 100) / 100;
  const scale = 0.75 + 0.5 * roll; // bigger fish of a species pull harder and last longer
  const fight = {
    ...sp.fight,
    pull: Math.min(0.95, sp.fight.pull * scale),
    stamina: Math.min(0.95, sp.fight.stamina * scale),
    tension: card.tension || 1,
  };
  return { species: id, name: sp.name, weightLb, alive: true, fight };
}

export function freshBoosts() {
  return { bite: 1, size: 1, hookup: 0 };
}

export function applyBoost(boosts, b) {
  if (b.bite) boosts.bite *= b.bite;
  if (b.size) boosts.size *= b.size;
  if (b.hookup) boosts.hookup += b.hookup;
}
