// Species data. Weights are in pounds and are rough game tuning values, not records.
// fight: pull = how hard the fish surges, stamina = how long it fights, burst = how sudden its runs are.
// median + sigma (catfish): sizes follow a bell curve on a log scale, so most fish are average and giants are rare.

export const SPECIES = {
  largemouth: { name: "Largemouth Bass", minLb: 1, maxLb: 9, fight: { pull: 0.45, stamina: 0.35, burst: 0.6 } },
  smallmouth: { name: "Smallmouth Bass", minLb: 1, maxLb: 6, fight: { pull: 0.5, stamina: 0.45, burst: 0.7 } },
  channelCat: { name: "Channel Catfish", minLb: 1, maxLb: 30, median: 3, sigma: 0.7, fight: { pull: 0.6, stamina: 0.6, burst: 0.4 } },
  blueCat: { name: "Blue Catfish", minLb: 2, maxLb: 90, median: 7, sigma: 0.85, fight: { pull: 0.85, stamina: 0.85, burst: 0.5 } },
  flathead: { name: "Flathead Catfish", minLb: 2, maxLb: 70, median: 8, sigma: 0.8, fight: { pull: 0.8, stamina: 0.75, burst: 0.65 } },
};
