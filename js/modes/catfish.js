// Catfish mode: slow lunker hunting until the bite, then a burst of adrenaline.

export const catfishMode = {
  id: "catfish",
  name: "Catfishing",
  tagline: "Slow and patient until the rod loads up. Then hang on.",
  tempo: "slow",
  bagSize: 5, // to tune: real catfish formats vary, revisit during playtests
  species: ["channelCat", "blueCat", "flathead"],
  castsPerPlay: 2, // one card play = a couple of long waits
  travelMinutes: 20,
  quotaLb: 60, // from day sims (v0.2.2 bait rules): big swings, a simple bot with random picks clears this about two thirds of the time
  spotMix: { deepHoles: 0.55, openWater: 0.3, shallowCover: 0.15 },
  canCatchBait: true,
  available: true,
};
