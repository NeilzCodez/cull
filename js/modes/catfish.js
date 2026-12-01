// Catfish mode: slow lunker hunting until the bite, then a burst of adrenaline.

export const catfishMode = {
  id: "catfish",
  name: "Catfishing",
  tagline: "Slow and patient until the rod loads up. Then hang on.",
  tempo: "slow",
  bagSize: 5, // to tune: real catfish formats vary, revisit during playtests
  species: ["channelCat", "blueCat", "flathead"],
  minutesPerWait: 10,
  spotMix: { deepHoles: 0.5, openWater: 0.2, shallowCover: 0.1, hazards: 0.2 },
  available: true,
};
