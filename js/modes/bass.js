// Bass mode: fast, high-rep, combo-driven.
// A mode is just settings on top of the shared engine (board, clock, livewell, shop).

export const bassMode = {
  id: "bass",
  name: "Bass Fishing",
  tagline: "Fast and high-rep. Build a streak before the school spooks.",
  tempo: "fast",
  bagSize: 5,
  species: ["largemouth", "smallmouth"],
  castsPerPlay: 5, // one card play = a flurry of casts
  travelMinutes: 20,
  quotaLb: 18, // from day sims (v0.3.0): a simple bot with random picks clears this about 70% of the time
  spotMix: { shallowCover: 0.45, openWater: 0.35, deepHoles: 0.2 },
  available: true,
};
