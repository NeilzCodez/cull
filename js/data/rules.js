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
  // Catfish tournaments weigh 2 or 3 fish, and they follow state law on top of their own rules.
  catfish: [
    // Tournament rule, modeled on trails that cap blues over 32 inches (1 for a solo angler).
    { id: "c32", name: "Only 1 blue over 32 inches", parts: [{ oneOver: { len: 32, max: 1 }, species: ["blueCat"] }] },
    // State-style trophy limit, like Tennessee's 1 catfish over 34 inches a day.
    { id: "c34", name: "Only 1 catfish over 34 inches", parts: [{ oneOver: { len: 34, max: 1 } }] },
    // Kentucky-style trophy limits: 1 blue and 1 flathead over 35, 1 channel over 28.
    { id: "c35", name: "1 blue and 1 flathead over 35 inches, 1 channel over 28", parts: [
      { oneOver: { len: 35, max: 1 }, species: ["blueCat"] },
      { oneOver: { len: 35, max: 1 }, species: ["flathead"] },
      { oneOver: { len: 28, max: 1 }, species: ["channelCat"] },
    ] },
    // Illinois-style 15 inch statewide minimum, plus the tournament's blues-over-32 rule.
    { id: "c15", name: "15-inch minimum, only 1 blue over 32 inches", parts: [{ min: 15 }, { oneOver: { len: 32, max: 1 }, species: ["blueCat"] }] },
    // Missouri-style protected slot (Truman Lake, Lake of the Ozarks): blues 26 to 34 inches go back.
    { id: "cslot", name: "Blues 26 to 34 inches go back, 2 blues over 34 allowed", parts: [{ slot: [26, 34], oneOver: { len: 34, max: 2 }, species: ["blueCat"] }] },
  ],
};

export const SHORT_PENALTY_LB = 1;

// Length from weight with a standard cube relationship (weight = length^3 / k).
// Gives about 2 lb for a 15 inch largemouth and about 20 lb for a 34 inch blue cat.
const K = { largemouth: 1600, smallmouth: 1700, channelCat: 2450, blueCat: 2000, flathead: 1900 };
export function lengthFor(species, weightLb) {
  return Math.round(Math.cbrt(weightLb * (K[species] || 1800)) * 4) / 4;
}
