// Applying tournament length rules to fish. Fish need { species, weightLb, lengthIn }.
import { RULES, SHORT_PENALTY_LB } from "../data/rules.js";

export function ruleById(id) {
  for (const list of Object.values(RULES)) for (const r of list) if (r.id === id) return r;
  return null;
}

// Each rule part applies to some species. A rule can carry one extra part (for example, channel cats).
function parts(rule) {
  const out = [{ min: rule.min, slot: rule.slot, oneOver: rule.oneOver, species: rule.species }];
  if (rule.extra) out.push(rule.extra);
  return out;
}
const covers = (part, sp) => !part.species || part.species.includes(sp);

// Is this single fish legal to keep on its own (minimum and slot)?
export function sizeProblem(rule, fish, len = fish.lengthIn) {
  if (!rule) return null;
  for (const p of parts(rule)) {
    if (!covers(p, fish.species)) continue;
    if (p.min && len < p.min) return `short (under ${p.min} in)`;
    if (p.slot && len >= p.slot[0] && len <= p.slot[1]) return `in the protected slot (${p.slot[0]} to ${p.slot[1]} in)`;
  }
  return null;
}

// The "one over" limit this fish falls under, if it is over the length.
export function overLimit(rule, fish, len = fish.lengthIn) {
  if (!rule) return null;
  for (const p of parts(rule)) {
    if (p.oneOver && covers(p, fish.species) && len > p.oneOver.len) return { key: `${p.oneOver.len}:${(p.species || []).join(",")}`, ...p.oneOver };
  }
  return null;
}

// Weigh-in: which fish count and which are penalized. Heaviest fish win any "one over" tie-break.
export function judgeBag(rule, fish) {
  const counted = [], tossed = [];
  const used = {};
  for (const f of [...fish].sort((a, b) => b.weightLb - a.weightLb)) {
    const prob = sizeProblem(rule, f);
    if (prob) { tossed.push({ fish: f, why: prob }); continue; }
    const o = overLimit(rule, f);
    if (o) {
      used[o.key] = (used[o.key] || 0) + 1;
      if (used[o.key] > o.max) { tossed.push({ fish: f, why: `one too many over ${o.len} in` }); continue; }
    }
    counted.push(f);
  }
  const weight = Math.round(counted.reduce((a, f) => a + f.weightLb, 0) * 100) / 100;
  const penalty = tossed.length * SHORT_PENALTY_LB;
  return { counted, tossed, weight, penalty };
}

// The best legal bag an angler could cull down to from all their catches (rivals cull perfectly).
export function bestLegalBag(rule, catches, bagSize) {
  const used = {};
  const bag = [];
  for (const c of [...catches].sort((a, b) => b.weightLb - a.weightLb)) {
    if (bag.length >= bagSize) break;
    if (sizeProblem(rule, c)) continue;
    const o = overLimit(rule, c);
    if (o) {
      if ((used[o.key] || 0) >= o.max) continue;
      used[o.key] = (used[o.key] || 0) + 1;
    }
    bag.push(c);
  }
  return Math.round(bag.reduce((a, c) => a + c.weightLb, 0) * 100) / 100;
}
