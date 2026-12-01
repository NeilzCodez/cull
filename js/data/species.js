// Species data. Weights are in pounds and are rough game tuning values, not records.
// fight: pull = how hard the fish surges, stamina = how long it fights, burst = how sudden its runs are.

export const SPECIES = {
  largemouth: { name: "Largemouth Bass", minLb: 1, maxLb: 9, fight: { pull: 0.45, stamina: 0.35, burst: 0.6 } },
  smallmouth: { name: "Smallmouth Bass", minLb: 1, maxLb: 6, fight: { pull: 0.5, stamina: 0.45, burst: 0.7 } },
  channelCat: { name: "Channel Catfish", minLb: 2, maxLb: 25, fight: { pull: 0.6, stamina: 0.6, burst: 0.4 } },
  blueCat: { name: "Blue Catfish", minLb: 5, maxLb: 80, fight: { pull: 0.85, stamina: 0.85, burst: 0.5 } },
  flathead: { name: "Flathead Catfish", minLb: 5, maxLb: 60, fight: { pull: 0.8, stamina: 0.75, burst: 0.65 } },
};
