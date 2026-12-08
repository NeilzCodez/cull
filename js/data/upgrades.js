// Boat upgrades bought at the dock. They last the rest of the season.

export const UPGRADES = {
  trolling: { name: "Trolling Motor", price: 250, text: "Moving spots takes 12 minutes instead of 20." },
  sonar: { name: "Sonar", price: 300, text: "Before each move, see 2 spots and pick where to go." },
  bag: { name: "Bigger Tackle Bag", price: 300, text: "Draw 4 cards at every spot instead of 3." },
  drag: { name: "Heavy-Duty Drag", price: 200, text: "Line tension builds 20% slower in fights." },
  scale: { name: "Digital Scale", price: 100, text: "Weighing a fish takes no time." },
  rods: { name: "Extra Rod Holder", price: 250, text: "Fish 4 rods in your spread instead of 3.", modes: ["catfish"] },
};

export const TRAVEL_WITH_TROLLING = 12;

// Card prices at the tackle shop.
export function cardPrice(c) {
  if (c.kind === "boost") return 80;
  if (c.live || c.size >= 1.35) return 150;
  return 100;
}

export const BAIT_RESTOCK = { n: 3, price: 30 };
export const REMOVE_BASE = 75;
export const REMOVE_STEP = 25;
