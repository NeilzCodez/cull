// The tackle box. Every card costs clock minutes (per cast for lures, per wait for baits).
//
// kind:    "lure" (reusable, can snag and be lost), "bait" (limited supply: a bait is used up
//          when a fish takes it, or when it washes off the hook, see washOff),
//          "boost" (played once at a spot, helps every cast there until you move).
// spots:   where the card works best. Elsewhere it still works, just worse.
// good/bad: condition tags that help or hurt it (see engine/conditions.js).
// bite:    bite odds multiplier. size: >1 skews toward bigger fish. hookup: chance a bite sticks.
// targets: species weights, so cut skipjack draws blues and bluegill draws flatheads.
// live:    live bait, locked out on artificial-only days.

const ALL = ["shallowCover", "openWater", "deepHoles"];

export const CARDS = {
  // ---------- Bass pool (lures) ----------
  worm:        { name: "Plastic Worm", kind: "lure", minutes: 3, bite: 1.0, size: 1.0, hookup: 0.9, snag: 0.03, spots: ALL, good: [], bad: [], where: "Any cover", text: "Steady, reliable bites. The safe pick." },
  frog:        { name: "Topwater Frog", kind: "lure", minutes: 3, bite: 0.9, size: 1.35, hookup: 0.6, snag: 0.01, spots: ["shallowCover"], good: ["warm", "lowLight"], bad: ["cold", "front"], where: "Pads and grass, low light", text: "Explosive blowups, bigger fish, more misses." },
  buzzbait:    { name: "Buzzbait", kind: "lure", minutes: 2, bite: 0.85, size: 1.1, hookup: 0.7, snag: 0.01, spots: ["shallowCover"], good: ["lowLight", "warm"], bad: ["cold"], where: "Shallow, low light", text: "Aggressive strikes, covers water fast." },
  spinnerbait: { name: "Spinnerbait", kind: "lure", minutes: 2, bite: 1.0, size: 1.0, hookup: 0.85, snag: 0.03, spots: ["shallowCover", "openWater"], good: ["windy", "stained"], bad: ["clear", "calm"], where: "Wind, stained water", text: "Fast search bait. Best on windy days." },
  bladedJig:   { name: "Bladed Jig", kind: "lure", minutes: 2, bite: 1.0, size: 1.15, hookup: 0.85, snag: 0.04, spots: ["shallowCover"], good: ["stained", "windy"], bad: ["front"], where: "Grass, stained water", text: "Fast with good size when fish are active." },
  crankbait:   { name: "Crankbait", kind: "lure", minutes: 2, bite: 1.1, size: 0.95, hookup: 0.85, snag: 0.06, spots: ["openWater"], good: ["windy"], bad: ["cold"], targets: { smallmouth: 2 }, where: "Points and rock", text: "Numbers fast. Smallmouth love it." },
  jerkbait:    { name: "Jerkbait", kind: "lure", minutes: 3, bite: 0.9, size: 1.1, hookup: 0.8, snag: 0.02, spots: ["openWater"], good: ["cold", "clear"], bad: ["warm"], where: "Cold, clear water", text: "Pulls suspended fish in cold water." },
  jig:         { name: "Jig", kind: "lure", minutes: 4, bite: 0.8, size: 1.35, hookup: 0.9, snag: 0.07, spots: ["shallowCover", "deepHoles"], good: ["cold"], bad: [], where: "Wood, rock, docks", text: "Slower, but bigger fish." },
  swimbait:    { name: "Swimbait", kind: "lure", minutes: 4, bite: 0.5, size: 1.7, hookup: 0.8, snag: 0.03, spots: ["openWater"], good: [], bad: ["front"], where: "Open water, points", text: "Few bites. Best shot at a giant." },
  dropShot:    { name: "Drop Shot", kind: "lure", minutes: 3, bite: 1.1, size: 0.85, hookup: 0.95, snag: 0.03, spots: ["deepHoles", "openWater"], good: ["clear"], bad: [], tension: 1.15, targets: { smallmouth: 2 }, where: "Deep, clear water", text: "High hookups, light line snaps easier." },
  ned:         { name: "Ned Rig", kind: "lure", minutes: 2, bite: 1.0, size: 0.7, hookup: 0.95, snag: 0.03, spots: ALL, good: ["front", "cold"], bad: [], where: "Tough bite, cold front", text: "Bites when nothing else works. Small fish." },
  shinersBass: { name: "Live Shiners", kind: "bait", live: true, uses: 6, washOff: 0.15, minutes: 5, bite: 1.2, size: 1.5, hookup: 0.85, spots: ALL, good: [], bad: [], where: "Anywhere, trophy bass", text: "Bigger fish, limited supply." },

  // ---------- Catfish pool (baits and rigs) ----------
  livers:      { name: "Chicken Livers", kind: "bait", castOff: 0.12, uses: 6, washOff: 0.35, minutes: 10, bite: 1.3, size: 0.7, hookup: 0.75, spots: ["deepHoles", "openWater"], good: [], bad: [], targets: { channelCat: 5 }, where: "Channel cats", text: "Lots of bites, washes off fast. Can fly off on a hard cast." },
  hotdogs:     { name: "Hot Dogs", kind: "bait", castOff: 0.06, uses: 8, washOff: 0.05, minutes: 8, bite: 1.0, size: 0.75, hookup: 0.85, spots: ALL, good: [], bad: [], targets: { channelCat: 5 }, where: "Channel cats", text: "Cheap and durable. A soft one can fly off the cast." },
  crawlers:    { name: "Nightcrawlers", kind: "bait", castOff: 0.03, uses: 8, washOff: 0.2, minutes: 6, bite: 1.2, size: 0.55, hookup: 0.85, spots: ALL, good: [], bad: [], targets: { channelCat: 3 }, where: "Anywhere", text: "Frequent bites, small fish." },
  shrimp:      { name: "Shrimp", kind: "bait", castOff: 0.03, uses: 6, washOff: 0.1, minutes: 8, bite: 1.05, size: 0.75, hookup: 0.9, spots: ALL, good: [], bad: [], targets: { channelCat: 4 }, where: "Channel cats", text: "Steady bites, stays on the hook." },
  stink:       { name: "Stink Bait", kind: "bait", castOff: 0.05, uses: 8, washOff: 0.15, minutes: 8, bite: 1.2, size: 0.7, hookup: 0.8, spots: ["deepHoles", "openWater"], good: ["warm"], bad: ["cold"], targets: { channelCat: 5 }, where: "Channel cats, warm water", text: "Numbers in summer, weak when cold." },
  cutShad:     { name: "Cut Shad", kind: "bait", castOff: 0.02, uses: 6, washOff: 0.15, minutes: 12, bite: 1.0, size: 1.1, hookup: 0.85, spots: ["deepHoles", "openWater"], good: [], bad: [], targets: { blueCat: 2, channelCat: 2 }, where: "Blues and channels", text: "All-around cut bait, good size." },
  cutSkipjack: { name: "Cut Skipjack", kind: "bait", castOff: 0.02, uses: 5, washOff: 0.15, minutes: 15, bite: 0.9, size: 1.45, hookup: 0.85, spots: ["deepHoles"], good: [], bad: [], targets: { blueCat: 5 }, where: "Blue cats, channels", text: "Oily scent trail. Best trophy blue bait." },
  shinersCat:  { name: "Live Shiners", kind: "bait", castOff: 0.02, live: true, uses: 6, washOff: 0.2, minutes: 15, bite: 0.7, size: 1.35, hookup: 0.85, spots: ALL, good: [], bad: [], targets: { flathead: 3, blueCat: 2 }, where: "Flatheads and blues", text: "Live bait trophy chance." },
  bluegill:    { name: "Live Bluegill", kind: "bait", castOff: 0.01, live: true, uses: 4, washOff: 0.15, minutes: 20, bite: 0.5, size: 1.7, hookup: 0.85, spots: ["shallowCover", "deepHoles"], good: [], bad: [], targets: { flathead: 6 }, where: "Flatheads in heavy cover", text: "Rare monster flatheads, slowest bite." },
  chicken:     { name: "Chicken Breast", kind: "bait", castOff: 0.01, uses: 8, washOff: 0.05, minutes: 8, bite: 1.0, size: 0.75, hookup: 0.9, spots: ["deepHoles", "openWater"], good: [], bad: [], targets: { channelCat: 5 }, where: "Channel cats", text: "Cheap, tough chunks that stay on the hook." },
  // Meme bait: chicken soaked in Jello or grape Kool-Aid with garlic. Each day the fish love it or ignore it.
  doctored:    { name: "Doctored Chicken", kind: "bait", castOff: 0.04, wildcard: true, uses: 6, washOff: 0.1, minutes: 8, bite: 1.0, size: 0.8, hookup: 0.85, spots: ["deepHoles", "openWater"], good: [], bad: [], targets: { channelCat: 5 }, where: "Channel cats, on the right day", text: "Grandpa's secret recipe. Results may vary." },
  chum:        { name: "Chum the Hole", kind: "boost", minutes: 10, boost: { bite: 1.5 }, spots: ["deepHoles"], where: "Any deep hole", text: "Better bite odds here until you move." },
  santee:      { name: "Santee Rig Drift", kind: "boost", minutes: 6, boost: { bite: 1.3, size: 0.85 }, spots: ["openWater"], where: "Flats, channel edges", text: "More bites here, smaller average fish." },
  circleHooks: { name: "Circle Hooks", kind: "boost", minutes: 0, boost: { hookup: 0.1 }, spots: ALL, where: "Any bait", text: "Fewer lost fish on the hookset here." },
};

export const POOLS = {
  bass: ["worm", "frog", "buzzbait", "spinnerbait", "bladedJig", "crankbait", "jerkbait", "jig", "swimbait", "dropShot", "ned", "shinersBass"],
  catfish: ["livers", "hotdogs", "chicken", "doctored", "crawlers", "shrimp", "stink", "cutShad", "cutSkipjack", "shinersCat", "bluegill", "chum", "santee", "circleHooks"],
};

export const SPOT_NAMES = {
  shallowCover: "Shallow Cover",
  openWater: "Open Water and Points",
  deepHoles: "Deep Hole",
};
