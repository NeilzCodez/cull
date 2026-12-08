// Catfish mode: slow lunker hunting until the bite, then a burst of adrenaline.

export const catfishMode = {
  id: "catfish",
  name: "Catfishing",
  tagline: "Slow and patient until the rod loads up. Then hang on.",
  tempo: "slow",
  bagSize: 3, // real catfish tournaments weigh 2 or 3 fish
  species: ["channelCat", "blueCat", "flathead"],
  castsPerPlay: 2, // one card play = a couple of long waits
  travelMinutes: 20,
  quotaLb: 60, // from day sims (v0.2.2 bait rules): big swings, a simple bot with random picks clears this about two thirds of the time
  spotMix: { deepHoles: 0.55, openWater: 0.3, shallowCover: 0.15 },
  canCatchBait: true,
  spread: true, // fished as a live rod spread instead of one card at a time
  available: true,
};
