// Tournament length rules, modeled on real state regulations and tournament formats.
// Each stage of a season draws one rule set for its mode.
//
// min:     minimum length in inches (shorter fish don't count and cost a penalty)
// slot:    [low, high] protected slot: fish in this range must be released
// oneOver: { len, max } only `max` fish longer than `len` may be weighed
// species: which species the rule covers (omit = every species in the mode)

export const RULES = {
  bass: [
    { id: "b12", name: "12-inch minimum", min: 12 },
    { id: "b14", name: "14-inch minimum", min: 14 },
    { id: "b15", name: "15-inch minimum", min: 15 },
    { id: "b14o20", name: "14-inch minimum, only 1 over 20 inches", min: 14, oneOver: { len: 20, max: 1 } },
    { id: "b12s15", name: "12-inch minimum, 15 to 17 inch fish go back", min: 12, slot: [15, 17] },
  ],
  catfish: [
    { id: "c34", name: "Only 1 blue or flathead over 34 inches", oneOver: { len: 34, max: 1 }, species: ["blueCat", "flathead"] },
    { id: "c15o34", name: "15-inch minimum, only 1 blue or flathead over 34 inches", min: 15, oneOver: { len: 34, max: 1 }, species: ["blueCat", "flathead"] },
    { id: "c35", name: "Only 1 blue or flathead over 35 inches, 1 channel over 28", oneOver: { len: 35, max: 1 }, species: ["blueCat", "flathead"], extra: { oneOver: { len: 28, max: 1 }, species: ["channelCat"] } },
    { id: "cslot", name: "Blues 26 to 34 inches go back, only 2 over 34", slot: [26, 34], oneOver: { len: 34, max: 2 }, species: ["blueCat"] },
  ],
};

export const SHORT_PENALTY_LB = 1;

// Length from weight with a standard cube relationship (weight = length^3 / k).
// Gives about 2 lb for a 15 inch largemouth and about 20 lb for a 34 inch blue cat.
const K = { largemouth: 1600, smallmouth: 1700, channelCat: 2450, blueCat: 2000, flathead: 1900 };
export function lengthFor(species, weightLb) {
  return Math.round(Math.cbrt(weightLb * (K[species] || 1800)) * 4) / 4;
}
